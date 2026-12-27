// node tests/cards-fuzz.mjs   random stories: two devices (one with a fast clock, one with two tabs), lost answers, no connection, closed and reopened
import { makeCards, memoryBox, text, bare } from '../cards.js'; import { cloud } from './cards.test.mjs';
console.warn = () => {}; let bad = 0; const rounds = 2500;
for (let seed = 1; seed <= rounds; seed++) {
  let x = seed, clock = 1e6; const rnd = (n) => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; }, w = cloud(), made = new Set(), killed = new Set(); let n = 0;
  const open = async (d) => { const tab = {}; tab.c = makeCards({ box: { ...d.box, tell: (keys) => d.tabs.forEach((t) => t !== tab && t.c.reread(keys)), close() {} }, wait: 1e7, retry: 1e7, now: () => clock + d.skew }); const r = w.remote(); d.tabs.push(tab);
    await tab.c.connect({ listen: (c, since, got) => r.listen(c, since, (rows, n) => (d.off || d.held.length ? d.held.push(() => got(rows, n)) : got(rows, n))), send: async (...a) => { if (d.off || d.mode === 'fail') throw new Error('x'); await r.send(...a); if (d.mode === 'deaf') throw new Error('lost answer'); } }); return tab; };
  const D = [{ box: memoryBox(), skew: 36e5, tabs: [], mode: 'ok', off: false, held: [] }, { box: memoryBox(), skew: 0, tabs: [], mode: 'ok', off: false, held: [] }]; await open(D[0]); await open(D[1]); await open(D[1]);
  const top = {}, best = (r) => { if (!(top[r.id]?.u > r.u)) top[r.id] = r; }, back = (d) => { d.off = false; d.held.splice(0).forEach((f) => f()); };
  for (let step = 0; step < 50; step++) { clock += rnd(50); const d = D[rnd(2)], t = d.tabs[rnd(d.tabs.length)], c = t.c, what = rnd(10); d.mode = ['ok', 'ok', 'fail', 'deaf'][rnd(4)];
    if (what < 2) { const id = 'e' + n++; made.add(id); best(await c.put('journal', id, { v: step })); }
    if (what === 2 || what === 3) { const L = c.list('journal'); if (L.length) { const e = L[rnd(L.length)]; const o = await c.put('journal', e.id, { v: step }); best(o); } }
    if (what === 4) { const L = c.list('journal'); if (L.length && rnd(2)) { const e = L[rnd(L.length)]; killed.add(e.id); best(await c.put('journal', e.id, { gone: true })); } }
    if (what === 5 || what === 9) await c.push();
    if (what === 6) { t.c.close(); d.tabs.splice(d.tabs.indexOf(t), 1); await open(d); }
    if (what === 7 || what === 8) { if (!d.off) d.off = true; else if (rnd(2)) back(d); else d.off = false; } }
  D.forEach(back);
  for (let k = 0; k < 3; k++) for (const d of D) { d.mode = 'ok'; for (const t of d.tabs) await t.c.push(); }
  const show = (c) => text(Object.fromEntries(c.list('journal').map((r) => [r.id, bare(r)]))), all = D.flatMap((d) => d.tabs.map((t) => show(t.c))), W = text(Object.fromEntries(Object.entries(w.docs).filter(([, r]) => !r.gone).map(([, r]) => [r.id, bare(r)])));
  const lost = [...made].filter((id) => !killed.has(id) && !w.docs['journal/' + id]);
  const older = Object.values(top).filter((r) => w.docs['journal/' + r.id].u < r.u);
  if (older.length || all.some((s) => s !== W) || lost.length || D.some((d) => d.tabs.some((t) => t.c.waiting()))) { if (!bad++) console.log('seed', seed, { lost, W, all, waiting: D.map((d) => d.tabs.map((t) => t.c.waiting())) }); }
  D.forEach((d) => d.tabs.forEach((t) => t.c.close()));
}
console.log(bad ? `${bad} of ${rounds} WRONG` : `${rounds} stories, all right`); process.exit(bad ? 1 : 0);
