import test from 'node:test';
import assert from 'node:assert/strict';
import { replay } from '../sync-merge.js';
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
