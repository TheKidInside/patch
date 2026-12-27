import test from 'node:test';
import assert from 'node:assert/strict';
import { makeSync, replay } from '../sync-merge.js';
const rec = (o = {}) => ({ habits: [{ id: 'a' }, { id: 'b' }], logs: {}, journal: [], ...o });

test('nothing changed here: the cloud copy wins whole', () => {
  const old = rec({ logs: { d1: { habits: { a: 'missed' }, jdi: 0 } } });
  const cloud = rec({ logs: { d1: { habits: { a: 'full' }, jdi: 3 }, d2: { habits: {}, jdi: 1 } }, journal: [{ id: 'j1' }] });
  assert.deepEqual(replay(old, structuredClone(old), cloud), cloud);
});
test('a tap before the cloud arrives lands on top and keeps the rest', () => {
  const base = rec(), mine = rec({ logs: { d1: { habits: { a: 'full' }, jdi: 0 } } });
  const cloud = rec({ logs: { d1: { habits: { b: 'full' }, jdi: 2, snack: { core: 1 } } } });
  const out = replay(base, mine, cloud).logs.d1;
  assert.deepEqual(out.habits, { b: 'full', a: 'full' });
  assert.deepEqual(out.snack, { core: 1 });
});
test('clearing a status here clears it there', () => {
  const base = rec({ logs: { d1: { habits: { a: 'full', b: 'full' } } } }), mine = rec({ logs: { d1: { habits: { b: 'full' } } } });
  assert.deepEqual(replay(base, mine, structuredClone(base)).logs.d1.habits, { b: 'full' });
});
test('journal: new here and new there both stay, an edit here wins, a removal here holds', () => {
  const base = rec({ journal: [{ id: 'j1', t: 'x' }, { id: 'j2' }] }), mine = rec({ journal: [{ id: 'j3' }, { id: 'j1', t: 'y' }] });
  const cloud = rec({ journal: [{ id: 'j4' }, { id: 'j1', t: 'x' }, { id: 'j2' }] });
  assert.deepEqual(replay(base, mine, cloud).journal, [{ id: 'j4' }, { id: 'j1', t: 'y' }, { id: 'j3' }]);
});
test('just opening a screen before the cloud arrives changes no counts', () => {
  const cloud = rec({ logs: { d1: { habits: { a: 'full' }, jdi: 3, snack: { sets: { row: [10, 10] }, core: 1, walk: 30, pass: {} } } } });
  const mine = rec({ logs: { d1: { habits: {}, jdi: 0, snack: { sets: {}, core: 0, walk: 0, pass: {} } } } });
  assert.deepEqual(replay(rec(), mine, cloud), cloud);
});
test('counts and sets added early are added to what the cloud has', () => {
  const cloud = rec({ logs: { d1: { habits: {}, jdi: 3, snack: { sets: { row: [10, 10] } } } } });
  const mine = rec({ logs: { d1: { habits: {}, jdi: 1, snack: { sets: { row: [5] } } } } });
  const out = replay(rec(), mine, cloud).logs.d1;
  assert.equal(out.jdi, 4);
  assert.deepEqual(out.snack.sets.row, [10, 10, 5]);
});
test('a cloud copy with no logs or journal does not drop what is here', () => {
  const base = rec({ logs: { d1: { habits: {}, jdi: 2 } }, journal: [{ id: 'j1' }] });
  assert.deepEqual(replay(base, structuredClone(base), { habits: base.habits }), base);
});

// ── a whole device: its record, its storage, and a cloud that can be down or lose its answer ──
const clone = (v) => JSON.parse(JSON.stringify(v));
function world(start) {
  const w = { doc: start && clone(start), down: false, deaf: false, devices: [] };
  w.device = (rec, box = {}) => {
    const d = { rec: clone(rec), box, notes: [], sets: 0 };
    const store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } };
    d.sync = makeSync({ get: () => d.rec, set: (r) => { d.rec = r; d.sets++; }, store, note: (t) => d.notes.push(t), wait: 1e6, retry: 1e6 });
    d.open = () => { d.sync.open('u1', async (make) => { if (w.down) throw Object.assign(new Error('x'), { code: 'unavailable' }); await null; w.doc = clone(make(w.doc && clone(w.doc))); if (d.during) { d.during(); d.during = null; } if (w.deaf) throw Object.assign(new Error('lost'), { code: 'unavailable' }); }); };
    d.hear = () => d.sync.arrive(w.doc && clone(w.doc));
    d.change = (f) => { f(d.rec); d.sync.changed(); };
    d.again = () => { d.sync.close(); return w.device(d.rec, box); };     // the app is closed and opened
    return d;
  };
  return w;
}
const day = (habits = {}, jdi = 0) => ({ habits, jdi });

test('work done offline survives closing the app, and goes up when the connection is back', async () => {
  const w = world(rec()); let d = w.device(rec()); d.open(); d.hear();
  w.down = true;
  d.change((r) => { r.journal.push({ id: 'j1' }); r.logs.d1 = day({ a: 'full' }, 2); });
  await d.sync.push();
  assert.match(d.notes.at(-1), /Not syncing \(unavailable\)/);
  d = d.again(); w.down = false; d.open(); d.hear();
  assert.deepEqual(d.rec.journal, [{ id: 'j1' }]);
  await d.sync.push();
  assert.deepEqual(w.doc.journal, [{ id: 'j1' }]); assert.equal(w.doc.logs.d1.jdi, 2);
  assert.equal(d.sync.waiting(), false); assert.equal(d.notes.at(-1), '');
});
test('a device that was offline for a week adds to newer work, it does not write over it', async () => {
  const w = world(rec()); const pc = w.device(rec()), phone = w.device(rec());
  pc.open(); pc.hear(); phone.open(); phone.hear();
  phone.change((r) => { r.logs.d1 = day({ a: 'full' }); r.journal.push({ id: 'p' }); }); await phone.sync.push();
  pc.change((r) => { r.logs.d1 = day({ b: 'full' }); }); await pc.sync.push();      // never heard about the phone
  assert.deepEqual(w.doc.logs.d1.habits, { a: 'full', b: 'full' }); assert.deepEqual(w.doc.journal, [{ id: 'p' }]);
  assert.deepEqual(pc.rec.journal, [{ id: 'p' }], 'and it shows the phone’s work');
});
test('a save that landed but whose answer was lost is not counted twice', async () => {
  const w = world(rec()); let d = w.device(rec()); d.open(); d.hear();
  w.deaf = true; d.change((r) => { r.logs.d1 = day({}, 3); }); await d.sync.push();
  assert.equal(w.doc.logs.d1.jdi, 3);
  w.deaf = false; await d.sync.push(); assert.equal(w.doc.logs.d1.jdi, 3);
  w.deaf = true; d.change((r) => { r.logs.d1.jdi = 4; }); await d.sync.push();
  w.deaf = false; d = d.again(); d.open(); d.hear(); await d.sync.push();
  assert.equal(w.doc.logs.d1.jdi, 4); assert.equal(d.rec.logs.d1.jdi, 4);
});
test('a tap while a save is on its way is kept, and an older copy arriving late changes nothing', async () => {
  const w = world(rec()), old = clone(rec()), d = w.device(rec()); d.open(); d.hear();
  d.change((r) => { r.logs.d1 = day({}, 1); });
  d.during = () => { d.change((r) => { r.logs.d1.jdi = 2; }); d.sync.arrive(old); };
  await d.sync.push();
  assert.equal(d.rec.logs.d1.jdi, 2); assert.equal(w.doc.logs.d1.jdi, 1);
  await d.sync.push(); assert.equal(w.doc.logs.d1.jdi, 2);
});
test('fields this version does not know are kept, a deleted entry stays deleted, a new account starts from this device', async () => {
  const w = world({ ...rec({ journal: [{ id: 'j1' }, { id: 'j2' }] }), later: { x: 1 } }), d = w.device(rec()); d.open(); d.hear();
  assert.equal(d.rec.journal.length, 2); assert.equal(d.sync.waiting(), false, 'only listening writes nothing');
  d.change((r) => { r.journal = r.journal.filter((e) => e.id !== 'j1'); }); await d.sync.push();
  assert.deepEqual(w.doc.journal, [{ id: 'j2' }]); assert.deepEqual(w.doc.later, { x: 1 });
  const n = world(null), e = n.device(rec({ journal: [{ id: 'mine' }] })); e.open(); e.hear(); await e.sync.push();
  assert.deepEqual(n.doc.journal, [{ id: 'mine' }]);
});
test('after signing out nothing more is written', async () => {
  const w = world(rec()), d = w.device(rec()); d.open(); d.hear();
  d.change((r) => { r.journal.push({ id: 'j' }); }); d.sync.close(); await d.sync.push(); d.hear();
  assert.deepEqual(w.doc.journal, []);
});
test('habits dragged into another order keep it, and one added elsewhere stays', () => {
  const mine = rec({ habits: [{ id: 'b' }, { id: 'a' }] }), cloud = rec({ habits: [{ id: 'a' }, { id: 'c' }, { id: 'b' }] });
  assert.deepEqual(replay(rec(), mine, cloud).habits.map((h) => h.id), ['b', 'a', 'c']);
  assert.deepEqual(replay(rec(), rec(), cloud).habits.map((h) => h.id), ['a', 'c', 'b']);
});

// ── answers that get lost, in every order a review could think of. Just Do It is a tally, so it shows any double count. ──
test('Firestore running the same write again does not count it twice', async () => {
  let doc = clone(rec()); const box = {}; let r = clone(rec());
  const s = makeSync({ get: () => r, set: (n) => { r = n; }, store: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } }, wait: 1e6, retry: 1e6 });
  s.open('u', async (make) => { doc = clone(make(clone(doc))); doc = clone(make(clone(doc))); });
  s.arrive(clone(doc)); r.logs.d1 = day({}, 3); s.changed(); await s.push();
  assert.equal(doc.logs.d1.jdi, 3); s.close();
});
test('landed without an answer, then a second try that fails, then a third: still once', async () => {
  let doc = clone(rec()), how = 'deaf'; const box = {}; let r = clone(rec());
  const s = makeSync({ get: () => r, set: (n) => { r = n; }, store: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } }, wait: 1e6, retry: 1e6 });
  s.open('u', async (make) => { const out = clone(make(clone(doc))); if (how !== 'fail') doc = out; if (how !== 'ok') throw new Error(how); });
  const old = clone(doc); s.arrive(clone(doc)); r.logs.d1 = day({}, 3); s.changed(); await s.push();
  how = 'fail'; await s.push();
  s.arrive(old);                                        // a copy from before any of it
  how = 'ok'; await s.push(); s.arrive(clone(doc));       // and the newest copy, which always follows
  assert.equal(doc.logs.d1.jdi, 3); assert.equal(r.logs.d1.jdi, 3); s.close();
});
test('a device out of space never turns what it could not save into a deletion', async () => {
  const w = world(rec()), box = {}; let d = w.device(rec(), box); d.open(); d.hear();
  d.sync.stored(false);                                 // the journal below stays in memory, never on the device
  d.change((r) => { r.journal.push({ id: 'j1' }); }); await d.sync.push();
  assert.deepEqual(w.doc.journal, [{ id: 'j1' }]); assert.deepEqual(box, {});
  d.rec = clone(rec()); d = d.again(); d.open(); d.hear();
  d.change((r) => { r.logs.d1 = day({ a: 'full' }); }); await d.sync.push();
  assert.deepEqual(w.doc.journal, [{ id: 'j1' }]); assert.deepEqual(d.rec.journal, [{ id: 'j1' }]);
});
test('no room for the sync record: an entry written offline still goes up, counts are not added twice', async () => {
  const start = rec({ logs: { d1: day({}, 2) }, journal: [{ id: 'j0' }] }), w = world(start); let r = clone(start), tight = false; const box = {};
  const store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { if (tight && v.length > 40) throw new Error('full'); box[k] = v; }, removeItem: (k) => { delete box[k]; } };
  const make = () => { const s = makeSync({ get: () => r, set: (n) => { r = n; }, store, wait: 1e6, retry: 1e6 }); s.open('u', async (f) => { if (w.down) throw new Error('offline'); w.doc = clone(f(clone(w.doc))); }); return s; };
  let s = make(); s.arrive(clone(w.doc)); tight = true; w.down = true;
  r.journal.push({ id: 'new' }); s.changed(); await s.push(); s.close();
  w.doc.journal.push({ id: 'phone' }); w.down = false; s = make(); s.arrive(clone(w.doc)); await s.push(); s.close();
  assert.deepEqual(w.doc.journal.map((e) => e.id).sort(), ['j0', 'new', 'phone']); assert.equal(w.doc.logs.d1.jdi, 2);
});
test('after a failed save, opening another account trusts no old record of it', () => {
  const box = { 'patch-sync-b': JSON.stringify({ base: rec({ journal: [{ id: 'b1' }] }), dirty: false, last: null }) }; let r = rec();
  const s = makeSync({ get: () => r, set: (n) => { r = n; }, store: { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } }, wait: 1e6 });
  s.stored(false); s.open('b', async () => {}); s.arrive(rec({ journal: [{ id: 'b1' }] }));
  assert.deepEqual(r.journal, [{ id: 'b1' }]); assert.equal(s.waiting(), false); s.close();
});
