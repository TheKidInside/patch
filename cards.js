// One record per thing: journal entries, crests, goals, visions, decisions, tags, ratings.
// Each lives in users/{uid}/{col}/{id} and carries  u = last changed (device clock, always later than the version it replaces),
// at = when the server got it, gone = deleted. In memory and on this device it also carries  _p = not sent yet.
// box    this device's store:  { load() -> [[key, rec]], put([[key, rec]]), getMeta(k), setMeta(k, v), tell(keys), close() }
// remote the account:          { send(col, id, make(cloud|null) -> rec|null), listen(col, since, got, failed) -> stop }
const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
export const text = (v) => JSON.stringify(sorted(v));
export const COLS = ['journal', 'crests', 'goals', 'visions', 'decisions', 'tags', 'ratings'];
const OVERLAP = 5 * 60000;            // re-read this much before the last fetch: two writes can reach the server out of order
export const bare = (r) => { if (!r) return r; const { _p, at, ...x } = r; return x; };

// The newer change wins. The same moment on two devices: the same one of the two wins everywhere.
export function newer(a, b) {
  if (!a) return b; if (!b) return a;
  if ((a.u || 0) !== (b.u || 0)) return (a.u || 0) > (b.u || 0) ? a : b;
  return text(bare(a)) >= text(bare(b)) ? a : b;
}

export function makeCards({ box, now = Date.now, note = () => {}, changed = () => {}, wait = 500, retry = 30000, cols = COLS }) {
  const recs = new Map(), heard = new Set(), at = {};
  let full = false, remote = null, stops = [], timer = null, busy = false, again = false, shut = false, waiters = [];
  const key = (col, id) => col + '/' + id;
  const store = async (keys) => {
    if (!keys.length) return;
    try { await box.put(keys.map((k) => [k, recs.get(k)])); box.tell?.(keys); }
    catch (e) { full = true; console.warn('Could not save on this device:', e); note('This device is out of space. Keep the app open until you are online.'); }
  };
  const plan = (ms) => { clearTimeout(timer); timer = remote && !shut ? setTimeout(push, ms) : null; };

  const ready = (async () => {
    for (const [k, r] of await box.load()) recs.set(k, newer(recs.get(k), r));
    for (const c of cols) at[c] = (await box.getMeta('at-' + c)) || 0;
  })();

  function put(col, id, patch, { stamp } = {}) {
    const k = key(col, id), old = recs.get(k);
    const rec = { ...bare(old), ...patch, id, u: stamp ?? Math.max(now(), (old?.u || 0) + 1), _p: 1 };
    for (const f of Object.keys(rec)) if (rec[f] === undefined) delete rec[f];     // the cloud refuses undefined
    recs.set(k, rec); const saved = store([k]); changed(col); plan(wait);
    return saved.then(() => rec);
  }
  const get = (col, id) => { const r = recs.get(key(col, id)); return r && !r.gone ? r : null; };
  const has = (col, id) => recs.has(key(col, id));
  const list = (col) => { const out = [], p = col + '/'; for (const [k, r] of recs) if (k.startsWith(p) && !r.gone) out.push(r); return out; };
  const waiting = () => [...recs.values()].filter((r) => r._p).length;

  // The cloud copy is read inside the write, so a later change made elsewhere is taken over, never written over.
  async function sendOne(k) {
    const cut = k.indexOf('/'), col = k.slice(0, cut), id = k.slice(cut + 1), mine = recs.get(k);
    let cloud = null;
    await remote.send(col, id, (c) => { cloud = c; return newer(c, mine) === mine && !(c && text(bare(c)) === text(bare(mine))) ? bare(mine) : null; });
    const cur = recs.get(k), won = newer(cloud, mine), mineWon = won === mine;
    if (cur.u !== mine.u || text(bare(cur)) !== text(bare(mine))) return;          // changed again while it was being sent: stays waiting
    recs.set(k, mineWon ? { ...bare(mine) } : { ...bare(won) });
    await store([k]); if (!mineWon) changed(col);
  }
  async function push() {
    clearTimeout(timer); timer = null;
    if (!remote || shut) return;
    if (busy) { again = true; return; }
    busy = true; again = false; const me = remote;
    const todo = [...recs].filter(([, r]) => r._p).map(([k]) => k); let broke = null;
    const run = async () => { for (let k; !broke && remote === me && (k = todo.shift());) { try { await sendOne(k); } catch (e) { broke = e; } } };
    await Promise.all([run(), run(), run(), run()]);
    busy = false;
    if (remote !== me) return;
    if (broke) { console.warn('Cards not sent:', broke); note('Not syncing (' + (broke.code || 'error') + '). Saved on this device only.'); plan(retry); }
    else { note(''); if (again || waiting()) plan(wait); }
    const w = waiters; waiters = []; w.forEach((f) => f());
  }

  function arrive(col, rows, newest) {
    const keys = [];
    for (const r of rows) {
      const k = key(col, r.id), old = recs.get(k), inc = bare(r);
      if (old && newer(old, inc) === old && text(bare(old)) !== text(inc)) continue;
      if (old && !old._p && text(bare(old)) === text(inc)) continue;
      recs.set(k, inc); keys.push(k);
    }
    const first = !heard.has(col); heard.add(col);
    const saved = store(keys);
    // The place to go on from is noted only after the records themselves are safe.
    if (newest > (at[col] || 0)) { at[col] = newest; saved.then(() => box.setMeta('at-' + col, newest)).catch(() => {}); }
    if (keys.length || first) changed(col, keys.map((k) => k.slice(col.length + 1)));
    return saved;
  }
  async function connect(r) {
    await ready; if (shut) return;
    remote = r;
    stops = cols.map((c) => r.listen(c, Math.max(0, (at[c] || 0) - OVERLAP), (rows, newest) => arrive(c, rows, newest), (e) => { console.warn('Cards not read:', c, e); note('Not syncing (' + (e.code || 'error') + '). Saved on this device only.'); }));
    if (waiting()) plan(0);
  }
  function close() { shut = true; clearTimeout(timer); stops.forEach((f) => f?.()); stops = []; remote = null; box.close?.(); }
  // Another tab of Patch wrote these.
  async function reread(keys) {
    const cols2 = new Set();
    for (const [k, r] of await box.load(keys)) { const old = recs.get(k); const w = newer(old, r); if (w === r) { recs.set(k, r); cols2.add(k.slice(0, k.indexOf('/'))); } }
    cols2.forEach((c) => changed(c));
  }
  // A record that must not replace one that is already there, deleted ones included. Resolves to true if it was made.
  function create(col, id, rec) { if (recs.has(key(col, id))) return Promise.resolve(false); return put(col, id, rec, { stamp: rec.u || 1 }).then(() => true); }

  const dump = () => Object.fromEntries(cols.map((c) => [c, Object.fromEntries(list(c).map((r) => [r.id, bare(r)]))]));
  // Everything back to how it was in the file, on every device: what is in it returns, what came later is marked deleted.
  function restore(data) {
    const jobs = [];
    for (const c of cols) {
      const want = data[c]; if (!want || typeof want !== 'object') continue;       // a part the file does not know about stays as it is
      for (const r of list(c)) if (!want[r.id]) jobs.push(put(c, r.id, { gone: true }));
      for (const [id, r] of Object.entries(want)) {
        const cur = recs.get(key(c, id)), { u, ...fields } = bare(r);
        const clear = Object.fromEntries(Object.keys(bare(cur) || {}).filter((f) => f !== 'id' && f !== 'u' && !(f in fields)).map((f) => [f, undefined]));
        const { u: _u, ...have } = bare(cur) || {}; if (cur && text(have) === text({ ...fields, id })) continue;
        jobs.push(put(c, id, { ...clear, ...fields }));
      }
    }
    return Promise.all(jobs);
  }
  return { ready, put, get, has, list, create, push, connect, close, reread, waiting, dump, restore, arrive, isWaiting: (c, id) => !!recs.get(key(c, id))?._p, heard: (c) => heard.has(c), full: () => full, raw: (c, id) => recs.get(key(c, id)), sent: () => (waiting() && remote ? new Promise((r) => { waiters.push(r); if (!busy) push(); }) : Promise.resolve()) };
}

const fits = (there, r) => !there || newer(there, r) === r || text(bare(there)) === text(bare(r));
// This device's store, one database per account. Every tab of Patch shares it and tells the others what it wrote.
export async function openBox(uid, onTold) {
  const db = await new Promise((ok, no) => {
    const q = indexedDB.open('patch-' + uid, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore('recs'); q.result.createObjectStore('meta'); q.result.createObjectStore('photos'); };
    // Safari sometimes never answers. Late is the same as no.
    const late = setTimeout(() => { no(new Error('no answer')); q.onsuccess = () => q.result.close(); }, 5000);
    q.onsuccess = () => { clearTimeout(late); ok(q.result); }; q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
  });
  db.onversionchange = () => db.close();
  const done = (tx) => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error); });
  const ask = (q) => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const line = 'BroadcastChannel' in window ? new BroadcastChannel('patch-' + uid) : null;
  if (line) line.onmessage = (e) => onTold(e.data);
  return {
    async load(keys) {
      const s = db.transaction('recs').objectStore('recs');
      if (keys) return (await Promise.all(keys.map(async (k) => [k, await ask(s.get(k))]))).filter(([, r]) => r);
      const [k, v] = await Promise.all([ask(s.getAllKeys()), ask(s.getAll())]); return k.map((x, i) => [x, v[i]]);
    },
    // Two tabs may hold different versions: the newer one stays, whichever tab writes last.
    async put(rows) {
      const tx = db.transaction('recs', 'readwrite'), s = tx.objectStore('recs'), end = done(tx);
      for (const [k, r] of rows) { const q = s.get(k); q.onsuccess = () => { if (fits(q.result, r)) s.put(r, k); }; }
      return end;
    },
    getMeta: (k) => ask(db.transaction('meta').objectStore('meta').get(k)),
    setMeta: (k, v) => { const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put(v, k); return done(tx); },
    getPhoto: (id) => ask(db.transaction('photos').objectStore('photos').get(id)),
    putPhoto: (id, v) => { const tx = db.transaction('photos', 'readwrite'); tx.objectStore('photos').put(v, id); return done(tx); },
    allPhotos: async () => { const s = db.transaction('photos').objectStore('photos'), [k, v] = await Promise.all([ask(s.getAllKeys()), ask(s.getAll())]); return k.map((x, i) => [x, v[i]]); },
    tell: (keys) => line?.postMessage(keys),
    close: () => { line?.close(); db.close(); },
  };
}
// Where the browser gives no database (some private windows): works while the page is open, and says so.
export function memoryBox() {
  const m = new Map(), meta = new Map(), pics = new Map();
  return { load: async (keys) => (keys ? keys.filter((k) => m.has(k)).map((k) => [k, m.get(k)]) : [...m]), put: async (rows) => rows.forEach(([k, r]) => { if (fits(m.get(k), r)) m.set(k, r); }), getMeta: async (k) => meta.get(k), setMeta: async (k, v) => { meta.set(k, v); }, getPhoto: async (k) => pics.get(k), putPhoto: async (k, v) => { pics.set(k, v); }, allPhotos: async () => [...pics] };
}
// The account side, over Firestore.
export function fireRemote({ db, uid, fs }) {
  const ref = (col, id) => fs.doc(db, 'users', uid, col, id), ms = (t) => (t?.toMillis ? t.toMillis() : 0);
  return {
    send: (col, id, make) => fs.runTransaction(db, async (tx) => {
      const s = await tx.get(ref(col, id)), out = make(s.exists() ? s.data() : null);
      if (out) tx.set(ref(col, id), { ...out, at: fs.serverTimestamp() });
    }),
    listen: (col, since, got, failed) => fs.onSnapshot(
      fs.query(fs.collection(db, 'users', uid, col), fs.where('at', '>', fs.Timestamp.fromMillis(since))),
      { includeMetadataChanges: true },                             // without it, a start offline is never followed by "the account is empty"
      (snap) => {
        if (snap.metadata?.fromCache) return;                       // an empty cache is not news
        const rows = snap.docChanges().filter((c) => c.type !== 'removed').map((c) => ({ ...c.doc.data(), id: c.doc.id }));
        got(rows, rows.reduce((n, r) => Math.max(n, ms(r.at)), 0));
      }, failed),
    getOne: async (col, id) => { const s = await fs.getDoc(ref(col, id)); return s.exists() ? s.data() : null; },
  };
}
