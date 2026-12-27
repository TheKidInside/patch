// Puts changes made before the cloud copy arrived on top of that copy, instead of writing over it.
// base = the last copy this device and the server agreed on, mine = this device's record now, cloud = what the server holds.
// Any key order counts as equal: Firestore does not keep it.
const sorted = (v) => Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
export const same = (a, b) => a === b || JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function overlay(base, mine, cloud) {
  const out = { ...cloud };
  for (const k of new Set([...Object.keys(base || {}), ...Object.keys(mine || {})])) {
    const b = base?.[k], m = mine?.[k];
    if (same(b, m)) continue;
    const c = out[k];
    // Drawing a day fills in zeros. A zero nobody tapped is not a change.
    if (b === undefined && m === 0 && c !== undefined) continue;
    // Just Do It is a tally: add what was tapped here to what the cloud has.
    if (k === 'jdi' && typeof m === 'number' && typeof c === 'number') { out[k] = Math.max(0, c + m - (b || 0)); continue; }
    // Workout sets added here go after the ones the cloud has.
    if (Array.isArray(m) && Array.isArray(c) && same(m.slice(0, (b || []).length), b || [])) { out[k] = [...c, ...m.slice((b || []).length)]; continue; }
    if (m === undefined) delete out[k];
    else out[k] = isObj(m) && isObj(out[k]) ? overlay(b, m, out[k]) : m;
  }
  return out;
}
function overlayList(base, mine, cloud) {
  const was = new Map(base.map((x) => [x.id, x])), now = new Map(mine.map((x) => [x.id, x]));
  const out = cloud
    .filter((x) => now.has(x.id) || !was.has(x.id))
    .map((x) => (now.has(x.id) && was.has(x.id) && !same(was.get(x.id), now.get(x.id)) ? now.get(x.id) : x));
  const have = new Set(cloud.map((x) => x.id));
  const all = [...out, ...mine.filter((x) => !was.has(x.id) && !have.has(x.id))];
  // Dragged into another order here: that order holds, and what only the cloud has comes after it.
  const both = (list, other) => list.map((x) => x.id).filter((id) => other.has(id));
  if (same(both(base, now), both(mine, was))) return all;
  const at = new Map(mine.map((x, i) => [x.id, i]));
  return all.sort((x, y) => (at.get(x.id) ?? 1e9) - (at.get(y.id) ?? 1e9));
}
export function replay(base, mine, cloud) {
  return {
    habits: overlayList(base.habits, mine.habits, cloud.habits || mine.habits),
    logs: overlay(base.logs, mine.logs, cloud.logs || mine.logs),
  };
}

// Keeps this device and the cloud copy in step, one user at a time.
// What both last agreed on is kept on the device, so work done offline is still known to be new after the app was closed.
//   get() gives {habits, logs}; set(rec) puts one on the screen and on the device.
// The account's record also holds the old journal list. It is passed through as it is and never changed again: entries live in cards.js now.
//   store is localStorage; note(text) says when saving to the cloud is not working.
const pick = (d) => ({ habits: d.habits || [], logs: d.logs || {} });
const copy = (v) => JSON.parse(JSON.stringify(v));
const UNSENT = '"unsent"';   // no room for the whole record, only for the fact that something here was not sent
const FULL = 'This device is out of space. Keep the app open until you are online.';
export function makeSync({ get, set, store, note = () => {}, wait = 600, retry = 30000 }) {
  let key = '', rec = null, tx = null, timer = null, busy = false, again = false, later = null, turn = 0, full = false, heard = false;
  // This record must never disagree with what is saved beside it: a base newer than what is saved would read as habits
  // you deleted. So when either cannot be saved there is no record at all, and next time the cloud copy is simply taken.
  const drop = () => { if (key) store.removeItem(key); };
  const keep = () => { if (full) return; try { store.setItem(key, JSON.stringify(rec)); } catch { drop(); note(FULL); if (rec.dirty) try { store.setItem(key, UNSENT); } catch { /* not even that fits */ } } };
  function stored(ok) { full = !ok; if (full) { drop(); note(FULL); } }
  // A write can land without this device hearing back. Its id in the cloud copy says so, and then nothing is added twice.
  const baseFor = (cloud, last) => (last && cloud?.writes?.includes(last.id) ? last.mine : rec.base);
  const plan = (ms) => { clearTimeout(timer); timer = tx ? setTimeout(push, ms) : null; };

  // run = null: this device's data is on screen but sign-in has not answered yet. Changes are remembered, nothing is sent.
  function open(uid, run) {
    if (rec && !tx && key === 'patch-sync-' + uid) { tx = run; return; }      // the answer came: carry on with what was changed meanwhile
    close();
    key = 'patch-sync-' + uid;
    if (full) drop();                    // what is saved on this device is not to be trusted against an old base
    try { rec = JSON.parse(store.getItem(key)); } catch { rec = null; }
    // Habits only this device has are added. Counts are left to the cloud: there is no telling which were sent.
    if (rec === JSON.parse(UNSENT)) rec = { base: { habits: [], logs: copy(get().logs) }, dirty: true, last: null };
    if (!rec?.base) rec = { base: copy(get()), dirty: false, last: null };
    tx = run;
  }
  function close() { clearTimeout(timer); timer = null; tx = null; rec = null; busy = again = false; later = null; heard = false; turn++; }
  function changed() { if (!rec) return; if (busy) again = true; rec.dirty = true; keep(); plan(wait); }

  // The server's copy, at sign-in or because another device saved. Changes made here since go on top of it.
  function arrive(cloud) {
    if (!rec) return;
    heard = true;
    if (busy) { later = { cloud }; return; }
    if (!cloud) { rec.dirty = true; keep(); plan(0); return; }          // a new account: this device's record starts it
    const mine = get(), next = replay(baseFor(cloud, rec.last), copy(mine), copy(cloud));
    // A copy from before our last write says nothing about whether that write landed, so its id is not forgotten.
    if (rec.last && cloud.writes?.includes(rec.last.id)) rec.last = null;
    rec.base = copy(pick(cloud));
    if (rec.dirty && same(next, rec.base)) rec.dirty = false;
    note('');
    if (!same(next, mine)) set(next);
    keep();
    if (rec.dirty) plan(wait);
  }
  // Read, add this device's changes, write, all in one step, so two devices cannot write over each other.
  async function push() {
    clearTimeout(timer); timer = null;
    if (!tx || busy || !rec.dirty) return;
    busy = true; again = false;
    const mine = copy(get()), last = rec.last, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), me = turn;
    let out = null;
    try {
      await tx((cloud) => {
        if (me !== turn) throw new Error('signed out');
        // Run again by Firestore after a lost answer: this very write may be in there already.
        out = cloud ? replay(cloud.writes?.includes(id) ? mine : baseFor(cloud, last), copy(mine), copy(cloud)) : mine;
        // An earlier write that did land becomes the base, before its id gives way to this one.
        if (last && cloud?.writes?.includes(last.id)) rec.base = copy(last.mine);
        rec.last = { id, mine }; keep();
        return { ...(cloud || {}), ...out, lastUpdated: Date.now(), writes: [...(cloud?.writes || []).filter((x) => x !== id), id].slice(-12) };
      });
    } catch (e) {
      if (me !== turn) return;
      busy = false;
      console.warn('Sync failed:', e);
      note('Not syncing (' + (e.code || 'error') + '). Saved on this device only.');
      const l = later; later = null;
      if (l) arrive(l.cloud);
      plan(retry);
      return;
    }
    if (me !== turn) return;
    busy = false;
    const now = get(), next = replay(mine, copy(now), copy(out));       // anything tapped while it was being sent
    rec.base = copy(pick(out)); rec.last = null; rec.dirty = again;
    note('');
    if (!same(next, now)) set(next);
    keep();
    const l = later; later = null;
    if (l?.cloud?.writes?.includes(id)) arrive(l.cloud);                // an older copy that was on its way is skipped
    if (rec.dirty) plan(wait);
  }
  return { open, close, changed, arrive, push, stored, heard: () => heard, waiting: () => !!rec?.dirty };
}
