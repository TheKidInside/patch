// node tests/sync-fuzz.mjs   thousands of random stories: two devices, lost answers, failed saves, apps closed and reopened. Nothing may be lost or counted twice.
import { makeSync } from '../sync-merge.js';
console.warn = () => {};
const copy = (v) => JSON.parse(JSON.stringify(v)), blank = () => ({ habits: [{ id: 'a' }], logs: { d: { habits: {}, jdi: 0 } }, journal: [] });
let bad = 0; const rounds = 4000;
for (let seed = 1; seed <= rounds; seed++) {
  let x = seed; const rnd = (n) => { x = (x * 48271) % 2147483647; return x % n; };
  let doc = blank(), n = 0, gone = new Set(); const story = [], want = { jdi: 0, ids: new Set() };
  const dev = () => { const box = {}, d = { r: blank(), mode: 'ok' };
    d.make = () => { d.s = makeSync({ get: () => d.r, set: (v) => { d.r = v; }, store: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } }, wait: 1e7, retry: 1e7 });
      d.s.open('u', async (make) => { const run = () => { const out = copy(make(copy(doc))); if (d.mode !== 'fail') doc = out; }; run(); if (d.mode === 'twice') run(); if (d.mode === 'fail' || d.mode === 'deaf') throw new Error(d.mode); }); };
    d.make(); d.s.arrive(copy(doc)); return d; };
  const D = [dev(), dev()];
  for (let step = 0; step < 25; step++) { const i = rnd(2), d = D[i], what = rnd(6); d.mode = ['ok', 'ok', 'deaf', 'fail', 'twice'][rnd(5)]; story.push(i + ':' + what + ':' + d.mode);
    if (what === 0) { (d.r.logs.d ||= { habits: {}, jdi: 0 }).jdi++; want.jdi++; d.s.changed(); }
    if (what === 1) { const id = 'j' + n++; d.r.journal.push({ id }); want.ids.add(id); d.s.changed(); }
    if (what === 2 && d.r.journal.length) { const { id } = d.r.journal[rnd(d.r.journal.length)]; d.r.journal = d.r.journal.filter((e) => e.id !== id); gone.add(id); d.s.changed(); }
    if (what === 3 || what === 4) await d.s.push();
    if (what === 5) { if (rnd(2)) { d.s.close(); d.make(); } d.s.arrive(copy(doc)); } }
  for (let k = 0; k < 3; k++) for (const d of D) { d.mode = 'ok'; await d.s.push(); d.s.arrive(copy(doc)); }
  for (const id of gone) want.ids.delete(id);
  const ids = (r) => r.journal.map((e) => e.id).sort().join(), all = [...want.ids].sort().join();
  if (doc.logs.d.jdi !== want.jdi || ids(doc) !== all || D.some((d) => ids(d.r) !== all || d.r.logs.d.jdi !== want.jdi)) { if (!bad++) console.log('seed', seed, { jdi: doc.logs.d.jdi, want: want.jdi, ids: ids(doc), all }, story.join(' ')); }
  D.forEach((d) => d.s.close());
}
console.log(bad ? `${bad} of ${rounds} WRONG` : `${rounds} stories, all right`); process.exit(bad ? 1 : 0);
