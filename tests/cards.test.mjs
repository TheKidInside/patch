import test from 'node:test'; import assert from 'node:assert/strict';
import { makeCards, memoryBox, newer, bare } from '../cards.js';
import { fromOld, moveOld, oldUnsent, allThere, dayHeard, kindHeard, crestsHeard, find, split } from '../journal-core.js';
console.warn = () => {};
const copy = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
export function cloud() { let tick = 0; const docs = {}, subs = []; const w = { docs, down: false, writes: 0,
  remote: () => ({ send: async (c, id, make) => { if (w.down) throw new Error('offline'); const k = c + '/' + id, o = make(copy(docs[k] ?? null)); if (o) { docs[k] = { ...copy(o), at: ++tick }; w.writes++; subs.forEach((s) => s.c === c && s.got([copy(docs[k])], tick)); } },
    listen: (c, since, got) => { const s = { c, got }; subs.push(s); const rows = Object.entries(docs).filter(([k, d]) => k.startsWith(c + '/') && d.at > since).map(([, d]) => copy(d)); got(rows, rows.reduce((n, r) => Math.max(n, r.at), 0)); return () => subs.splice(subs.indexOf(s), 1); } }) }; return w; }
const dev = async (w, { box = memoryBox(), now } = {}) => { const c = makeCards({ box, wait: 1e7, retry: 1e7, ...(now ? { now } : {}) }); await c.connect(w.remote()); return Object.assign(c, { box }); };
const old = (id, x = {}) => ({ id, timestamp: 1000 + +id.slice(1), date: '2027-01-02', prompt: '', tag: null, title: 'A title', content: 'Words', customTags: [], ...x });

test('different entries on two devices both stay, and the same entry ends the same', async () => {
  const w = cloud(), a = await dev(w), b = await dev(w); a.put('journal', '1', { text: 'a' }); b.put('journal', '2', { text: 'b' }); await a.push(); await b.push();
  assert.equal(a.list('journal').length, 2); assert.equal(b.list('journal').length, 2);
  a.put('journal', '1', { text: 'from a' }, { stamp: 9e12 }); b.put('journal', '1', { text: 'from b' }, { stamp: 9e12 + 5 }); await b.push(); await a.push();
  assert.equal(a.get('journal', '1').text, 'from b'); assert.equal(w.docs['journal/1'].text, 'from b'); assert.equal(a.waiting() + b.waiting(), 0); a.close(); b.close();
});
test('a device whose clock is an hour fast does not win for ever', async () => {
  const w = cloud(), fast = await dev(w, { now: () => 5e6 + 36e5 }), ok = await dev(w, { now: () => 5e6 }); fast.put('journal', '1', { text: 'fast' }); await fast.push();
  ok.put('journal', '1', { text: 'later' }); await ok.push(); assert.equal(w.docs['journal/1'].text, 'later'); assert.equal(fast.get('journal', '1').text, 'later'); fast.close(); ok.close();
});
test('written offline, closed, reopened, then sent; a later reader who was away still gets it', async () => {
  const w = cloud(), pc = await dev(w); w.down = true; let ph = await dev(w); await ph.put('journal', '1', { text: 'offline' }); await ph.push(); assert.equal(ph.waiting(), 1); const box = ph.box; ph.close();
  w.down = false; pc.put('journal', '2', { text: 'meanwhile' }); await pc.push(); ph = await dev(w, { box }); assert.equal(ph.waiting(), 1); await ph.push();
  assert.equal(pc.get('journal', '1').text, 'offline'); assert.equal(ph.get('journal', '2').text, 'meanwhile'); pc.close(); ph.close();
});
test('a change made while the same record is being sent still goes up', async () => {
  const w = cloud(), r = w.remote(), a = makeCards({ box: memoryBox(), wait: 1e7 }); const send = r.send; let once = true;
  await a.connect({ ...r, send: async (...x) => { await send(...x); if (once) { once = false; a.put('journal', '1', { text: 'two' }); } } }); a.put('journal', '1', { text: 'one' }); await a.push(); assert.equal(a.waiting(), 1); await a.push(); assert.equal(w.docs['journal/1'].text, 'two'); a.close();
});
test('deleted stays deleted, undo brings it back', async () => {
  const w = cloud(), a = await dev(w), b = await dev(w); a.put('journal', '1', { text: 'x' }); await a.push(); b.put('journal', '1', { gone: true }); await b.push(); assert.equal(a.list('journal').length, 0);
  assert.equal(await a.create('journal', '1', { text: 'x', u: 1 }), false); b.put('journal', '1', { gone: undefined }); await b.push(); assert.equal(a.get('journal', '1').text, 'x'); assert.ok(!('gone' in w.docs['journal/1'])); a.close(); b.close();
});
test('old entries are copied once, word for word, and the old list is not touched', async () => {
  const w = cloud(), a = await dev(w), list = [old('j1', { tag: 'ideas', customTags: [{ label: 'Tom', category: 'people' }], prompt: 'P' }), old('j2', { title: 'Words', content: 'Words' })], before = copy(list);
  await moveOld(a, list, null); await a.push(); await moveOld(a, list, null); assert.equal(a.waiting(), 0); assert.ok(allThere(a, list)); assert.deepEqual(list, before); assert.equal(w.writes, 2);
  assert.deepEqual(bare(a.get('journal', 'j1')).was, { prompt: 'P', tags: [{ label: 'ideas', category: 'tags' }, { label: 'Tom', category: 'people' }] }); assert.equal(a.get('journal', 'j2').title, ''); a.close();
});
test('stopped halfway, it goes on, and says it is not all there until it is', async () => {
  const w = cloud(), a = await dev(w), list = [old('j1'), old('j2'), old('j3')]; await a.create('journal', 'j1', fromOld(list[0])); assert.equal(allThere(a, list), false); await moveOld(a, list, null); assert.ok(allThere(a, list)); a.close();
});
test('unsent old changes follow, on the first device and on one updated a week later', async () => {
  const w = cloud(), a = await dev(w), list = [old('j1'), old('j2'), old('j3')]; await moveOld(a, list, oldUnsent(list, [old('j9'), ...list])); await a.push(); a.put('journal', 'j3', { text: 'new words' }); await a.push();
  const b = await dev(w); await moveOld(b, list, oldUnsent(list, [old('j7'), old('j1', { content: 'edited offline' }), list[2]])); await b.push();
  assert.deepEqual(a.list('journal').map((e) => e.id).sort(), ['j1', 'j3', 'j7', 'j9']); assert.equal(a.get('journal', 'j1').text, 'edited offline'); assert.equal(a.get('journal', 'j3').text, 'new words'); a.close(); b.close();
});
test('with no record of what was agreed, nothing is deleted or written over', async () => {
  const w = cloud(), a = await dev(w), list = [old('j1'), old('j2')]; await moveOld(a, list, oldUnsent(null, [old('j1', { content: 'other' }), old('j5')])); assert.equal(a.list('journal').length, 3); assert.equal(a.get('journal', 'j1').text, 'Words'); a.close();
});
test('a backup puts every device back: deleted returns, later is gone, extra fields go', async () => {
  const w = cloud(), a = await dev(w), b = await dev(w); a.put('journal', '1', { text: 'one' }); a.put('journal', '2', { text: 'two' }); a.put('goals', 'g', { t: 'goal' }); await a.push(); const file = copy(a.dump());
  b.put('journal', '1', { gone: true }); b.put('journal', '2', { star: true, text: 'changed' }); b.put('journal', '3', { text: 'later' }); await b.push(); await a.restore(file); await a.push(); assert.deepEqual(Object.keys(b.dump().journal).sort(), ['1', '2']); assert.ok(!('star' in b.get('journal', '2'))); assert.equal(b.get('journal', '2').text, 'two');
  await a.restore({ journal: file.journal }); assert.equal(a.waiting(), 0, 'and the same file again changes nothing'); assert.equal(a.list('goals').length, 1); a.close(); b.close();
});
test('two versions of one moment: every device picks the same', () => { const x = { id: '1', u: 5, t: 'a' }, y = { id: '1', u: 5, t: 'b' }; assert.equal(newer(x, y), newer(y, x)); });
test('what it hears', () => {
  assert.equal(dayHeard('Yesterday we ate', '2027-02-10'), '2027-02-09'); assert.equal(dayHeard('last Sunday', '2027-02-10'), '2027-02-07'); assert.equal(dayHeard('last wednesday', '2027-02-10'), '2027-02-03'); assert.equal(dayHeard('noong lunes', '2027-02-10'), '2027-02-08'); assert.equal(dayHeard('today', '2027-02-10'), '');
  assert.equal(kindHeard('I am grateful'), 'gratitude'); assert.equal(kindHeard('Lord, help'), 'prayer'); assert.equal(kindHeard('Slow day'), '');
  const C = [{ id: 'a', n: 'Kids', words: ['son'] }, { id: 'b', n: 'C++ (code)' }, { id: 'c', n: 'Work' }]; assert.deepEqual(crestsHeard('My son sang', C), ['a']); assert.deepEqual(crestsHeard('some C++ (code) today', C), ['b']); assert.deepEqual(crestsHeard('homework person', C), []);
});
test('one search over words, crests, old labels and dates', () => {
  const L = [{ id: '1', k: 'journal', date: '2027-02-03', title: '', text: 'Rain', crests: ['a'], t: 1 }, { id: '2', k: 'prayer', date: '2027-02-04', text: 'Peace', crests: [], was: { tags: [{ label: 'Tom' }] }, t: 2, star: true }], n = () => 'Kids', ids = (o) => find(L, o, n).map((e) => e.id).join();
  assert.equal(ids({}), '2,1'); assert.equal(ids({ q: 'kids' }), '1'); assert.equal(ids({ q: 'tom' }), '2'); assert.equal(ids({ q: '3 february' }), '1'); assert.equal(ids({ kind: 'prayer' }), '2'); assert.equal(ids({ star: true }), '2'); assert.deepEqual(split('One\nTwo\nThree'), { title: 'One', text: 'Two\nThree' });
});
