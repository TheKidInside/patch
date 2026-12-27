// One place that every new screen reads and writes: the card box of the account that is signed in.
// It opens the last account's box at once, so the screens have something to show before sign-in answers.
import { makeCards, openBox, memoryBox, fireRemote } from './cards.js';
import { fromOld, oldUnsent, moveOld, allThere } from './journal-core.js';
import { crestList } from './crests.js';

const seen = new Set();
const say = (col, keys) => { store.v++; for (const f of seen) try { f(col, keys); } catch (e) { console.error('Screen:', e); } };
export const store = {
  uid: '', v: 0, note: '', moved: false, durable: true, old: null,        // old: the old journal list as the account holds it
  app: {},                                                               // what index.html lends: habits, logs, go, Thirteen's data
  cards: makeCards({ box: memoryBox() }), box: null, remote: null,
  on(f) { seen.add(f); return () => seen.delete(f); },
  changed: () => say('', []),
  crests: () => { if (store._cv !== store.v) { store._cv = store.v; store._c = crestList(store.cards); store._cm = new Map(store._c.map((c) => [c.id, c])); } return store._c; },
  crest: (id) => { store.crests(); return store._cm.get(id); },
};
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// ── the old journal, on this device ──
// Called before anything can touch the old records: what was written here and never sent is kept apart, once.
const held = {};                                                          // when this device is full it is held here instead
export function keepUnsent(uid) {
  if (!uid || localStorage.getItem('patch-jmoved-' + uid) || localStorage.getItem('patch-jput-' + uid) || localStorage.getItem('patch-jleft-' + uid) || held[uid]) return;
  // No list at all here is not an empty list: only an empty one means you deleted them.
  const rec = get('patch-sync-' + uid), mine = get('journal'), left = oldUnsent(mine && Array.isArray(rec?.base?.journal) ? rec.base.journal : null, mine || []);
  if (!set('patch-jleft-' + uid, left)) held[uid] = left;
}
// Until the account's own list has been copied, the entries on this device are shown as they were, to read only.
export const oldHere = () => (store.moved ? [] : (get('journal') || []).filter((e) => e?.id && !store.cards.has('journal', String(e.id))).map((e) => ({ ...fromOld(e), ro: 'old' })));

// Written to this device, or failing that to the account.
const safe = async (cards) => { if (store.durable && !cards.full()) return true; await cards.sent(); return !cards.waiting(); };
// This device's own unsent changes went in. They must never go in twice: by then something newer may be there.
const done = (uid) => { try { localStorage.setItem('patch-jput-' + uid, '1'); localStorage.removeItem('patch-jleft-' + uid); } catch { /* removing always fits */ } delete held[uid]; };
let moving = Promise.resolve(), asked = 0;
// list = the old journal in the account, each time it arrives. Entries an old window still adds there are picked up too.
export function oldArrived(list) {
  store.old = Array.isArray(list) ? list : [];
  const uid = store.uid, cards = store.cards, n = ++asked;
  moving = moving.then(async () => {
    if (uid !== store.uid || cards !== store.cards || !cards.heard('journal') || n !== asked) return;
    const old = store.old, first = !store.moved;
    if (first) { const left = get('patch-jleft-' + uid) || held[uid] || null; await moveOld(cards, old, left); if (left && await safe(cards)) done(uid); }
    else await moveOld(cards, old, null);
    if (uid !== store.uid || !first || !allThere(cards, old)) return;
    if (!await safe(cards) || uid !== store.uid) return;
    try { localStorage.setItem('patch-jmoved-' + uid, '1'); localStorage.removeItem('patch-jleft-' + uid); localStorage.removeItem('patch-jput-' + uid); } catch { /* done again next time; it only ever creates */ }
    delete held[uid]; store.moved = true; say('journal', []);
  }).catch((e) => console.warn('Old entries not copied yet:', e));
  return moving;
}

// ── opening and closing ──
let opening = null;
const LOOSE = 'This device cannot keep a copy of your journal. Stay online until your entries are sent.';
const ready = new Map();                                                 // photos already read, for this account only
export async function openStore(uid) {
  if (store.uid === uid && opening) return opening;
  store.cards.close(); ready.clear();
  // Nothing of the last account stays readable while this one opens. What is written in that moment is carried over.
  const gap = store.cards = makeCards({ box: memoryBox() }); store.box = null; store.uid = uid; store.old = null; store.note = ''; store.remote = null; asked++;
  store.moved = !!localStorage.getItem('patch-jmoved-' + uid);
  say('', []);
  opening = (async () => {
    let box, durable = true, first = false;         // first: the account's journal has been read once
    const told = (keys) => { if (store.uid === uid) store.cards.reread(keys); };
    try { box = await openBox(uid, told); }
    catch (e) { console.warn('No database on this device:', e); box = memoryBox(); durable = false; }
    if (store.uid !== uid) { box.close?.(); return; }
    // A store that did not last has nothing to show for "already moved": the entries come from the account again.
    store.box = box; store.durable = durable; store.note = durable ? '' : LOOSE;
    store.cards = makeCards({ box, note: (t) => { t ||= durable ? '' : LOOSE; if (store.uid === uid && t !== store.note) { store.note = t; say('note', []); } }, changed: (col, keys) => { if (store.uid !== uid) return; say(col, keys); if (col === 'journal' && !first && store.cards.heard('journal')) { first = true; if (store.old) oldArrived(store.old); } } });
    await store.cards.ready;
    for (const [col, rows] of Object.entries(gap.dump())) for (const [id, x] of Object.entries(rows)) store.cards.put(col, id, x);
    gap.close(); say('', []);
  })();
  return opening;
}
export async function connectStore({ db, uid, fs }) {
  await openStore(uid);
  if (store.uid !== uid || store.remote) return;
  store.remote = fireRemote({ db, uid, fs });
  await store.cards.connect(store.remote);
  sendPhotos();
}
export function closeStore() { store.cards.close(); store.cards = makeCards({ box: memoryBox() }); store.uid = ''; store.box = null; store.remote = null; store.old = null; store.moved = false; opening = null; asked++; ready.clear(); say('', []); }
export function pushStore() { store.cards.push(); sendPhotos(); }

// ── photos: one shrunk picture each, kept apart and fetched only when it is shown ──
const MAX = 250 * 1024;
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not a picture')); i.src = url; });
    for (let side = 1400, q = .82; ; side = Math.round(side * .82), q = Math.max(.5, q - .06)) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', q);
      if (d.length * .75 <= MAX || side < 300) return d;
    }
  } finally { URL.revokeObjectURL(url); }
}
export async function putPhoto(id, d) { ready.set(id, d); await store.box?.putPhoto(id, { d, p: 1 }); if (sending) sending.finally(sendPhotos); else sendPhotos(); }
export async function getPhoto(id) {
  if (ready.has(id)) return ready.get(id);
  let r = null;
  try { r = await store.box?.getPhoto(id); } catch { /* asked from the account instead */ }
  if (!r && store.remote) { try { const c = await store.remote.getOne('photos', id); if (c?.d && !c.gone) { r = { d: c.d }; store.box?.putPhoto(id, r).catch(() => {}); } } catch { /* offline: shown later */ } }
  if (r?.d) { ready.set(id, r.d); if (ready.size > 60) ready.delete(ready.keys().next().value); }
  return r?.d || '';
}
let sending = null;
export function sendPhotos() {
  if (!store.remote || !store.box || sending) return sending;
  const { remote, box } = store;
  sending = (async () => {
    for (const [id, r] of await box.allPhotos()) if (r.p && store.remote === remote) { await remote.send('photos', id, (c) => (c?.d === r.d ? null : { id, d: r.d, u: Date.now() })); await box.putPhoto(id, { d: r.d }); }
  })().catch((e) => console.warn('Photo not sent yet:', e)).finally(() => { sending = null; });
  return sending;
}
export const photosWaiting = async () => { try { return (await store.box?.allPhotos() || []).filter(([, r]) => r.p).length; } catch { return 0; } };
