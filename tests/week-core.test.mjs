import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../thirteen-core.js';
import * as C from '../check-core.js';
import * as W from '../week-core.js';

const S = '2027-01-24', MON = '2027-01-25', LAST = '2027-01-17';
const base = () => {
  const s = T.emptyState();
  s.tactics = { t1: { w: LAST, t: 'Book the venue', g: '', u: 1 }, t2: { w: LAST, t: 'Tidy the list', g: '', u: 1 }, t3: { w: LAST, t: 'Send the page', g: '', u: 1 }, t4: { w: S, t: 'Outline the sermon', g: '', u: 1 } };
  T.setItem(s, '2027-01-19', 0, { t: 'Send the page', w: 't3', at: '08:00', done: true }, 1);
  T.setItem(s, '2027-01-20', 0, { t: 'Other job', at: '09:00' }, 1); C.setCheck(s, '2027-01-20', { s: true }, 1);
  T.setItem(s, '2027-01-21', 0, { t: 'Third job', at: '14:00' }, 1); C.setCheck(s, '2027-01-21', { s: false }, 1);
  return s;
};

test('last week is counted from the nights, blanks left out', () => {
  const r = W.lookBack(base(), S);
  assert.deepEqual(r.days.map((d) => d.s), [null, null, true, true, false, null, null]);
  assert.deepEqual([r.n, r.of, r.when], [2, 3, 'before noon']);
  assert.equal(W.lookBack(T.emptyState(), S).of, 0);
});
test('glad: finished things once each, and weekly actions that were done', () => {
  const s = base();
  s.goals.g1 = { id: 'g1', name: 'Health', title: 'x', total: 5, drive: 'Full workout', per: 3, order: 1, u: 1 };
  assert.deepEqual(W.gladChoices(s, S), ['Send the page']);
  T.addDrive(s, 'g1', '2027-01-18', 1, 2);
  assert.deepEqual(W.gladChoices(s, S), ['Send the page', 'Full workout']);
});
test('keep, first step and drop, and every answer can be changed later', () => {
  const s = base(), put = (v) => { W.decide(s, S, v, 5); W.setReset(s, S, { v }, 5); };
  assert.deepEqual(W.leftovers(s, S).map((l) => l.id), ['t1', 't2']);
  put({ t1: 'b', t2: 'c' });
  assert.equal(s.tactics.t1.t, 'Book the venue: first step');
  assert.equal(s.tactics.t1.w, S);
  assert.equal(s.tactics.t2.gone, true);
  assert.deepEqual(W.leftovers(s, S).map((l) => l.t), ['Book the venue', 'Tidy the list']);
  const u = s.tactics.t1.u; put({ t1: 'b', t2: 'c' });
  assert.equal(s.tactics.t1.u, u, 'the same answer writes nothing');
  put({ t1: 'c', t2: 'a' });
  assert.equal(s.tactics.t1.gone, true);
  assert.deepEqual([s.tactics.t2.w, s.tactics.t2.gone, s.tactics.t2.t], [S, undefined, 'Tidy the list']);
  put({ t1: 'a', t2: 'a' });
  assert.equal(s.tactics.t1.t, 'Book the venue');
});
test('a leftover removed or moved elsewhere is not brought back', () => {
  const s = base(); W.decide(s, S, { t1: 'a', t2: 'a' }, 5); W.setReset(s, S, { v: { t1: 'a', t2: 'a' } }, 5);
  s.tactics.t1 = { ...s.tactics.t1, gone: true, u: 9 }; s.tactics.t2 = { ...s.tactics.t2, w: '2027-01-31', u: 9 };
  assert.deepEqual(W.leftovers(s, S), []);
});
test('lines already on this week follow the tactic', () => {
  const s = base(); T.setItem(s, MON, 0, { t: 'Book the venue', w: 't1', at: '08:00' }, 2); T.setItem(s, MON, 1, { t: 'Tidy the list', w: 't2' }, 2);
  W.decide(s, S, { t1: 'b', t2: 'c' }, 5);
  const [a, b] = T.dayItems(s, MON);
  assert.deepEqual([a.t, a.w, a.at, b.t], ['Book the venue: first step', 't1', '08:00', '']);
});
test('jobs: Monday first, dropped ones gone, new names used, five at most', () => {
  const s = base();
  assert.deepEqual(W.jobs(s, S, {}).map((j) => j.t), ['Book the venue', 'Tidy the list', 'Outline the sermon']);
  assert.deepEqual(W.jobs(s, S, { t1: 'c', t2: 'b' }).map((j) => j.t), ['Tidy the list: first step', 'Outline the sermon']);
  T.setItem(s, MON, 0, { t: 'Dentist' }, 2);
  assert.equal(W.jobs(s, S, {})[0].t, 'Dentist');
  T.setItem(s, MON, 0, { t: 'Tidy the list', w: 't2' }, 3);
  assert.deepEqual(W.jobs(s, S, {}).map((j) => j.w), ['t2', 't1', 't4']);
  for (let i = 0; i < 4; i++) s.tactics['n' + i] = { w: S, t: 'New ' + i, g: '', u: 1 };
  assert.equal(W.jobs(s, S, {}).length, 5);
  assert.equal(W.tooMany(s, S, { t1: 'a', t2: 'b' }), 2);
  assert.equal(W.tooMany(s, S, { t1: 'c', t2: 'c' }), 0);
});
test('coming up: dated things, preparation due now, weekly repeats left out', () => {
  const s = T.emptyState();
  s.duties = { a: { title: 'Preach', date: '2027-02-07', prep: [{ t: 'Outline', n: 12 }], u: 1 }, b: { title: 'Gym', date: '2027-01-04', repeat: 'week', u: 1 }, c: { title: 'Trip', date: '2027-03-01', prep: [{ t: 'Book beds', n: 32 }], u: 1 }, d: { title: 'Camp', date: '2027-02-01', end: '2027-02-03', u: 1 } };
  const list = W.comingUp(s, S);
  assert.deepEqual(list.filter((x) => !/report/.test(x.t)).map((x) => [x.date, x.t, x.prep]), [['2027-01-28', 'Book beds (for Trip)', false], ['2027-02-01', 'Camp', false], ['2027-02-07', 'Preach', true]]);
});
test('a line in his own words is neither doubled nor deleted', () => {
  const s = base(); T.setItem(s, MON, 0, { t: 'Phone venue about deposit', w: 't1' }, 2);
  assert.equal(s.days[MON].items[0].w, 't1');
  assert.deepEqual(W.jobs(s, S, { t1: 'a' }).filter((j) => j.w === 't1').map((j) => j.t), ['Phone venue about deposit']);
  W.decide(s, S, { t1: 'c' }, 5);
  assert.deepEqual([T.dayItems(s, MON)[0].t, T.dayItems(s, MON)[0].w], ['Phone venue about deposit', '']);
});
test('a tired or missed Sunday loses no tactic, a full one closes the books', () => {
  const s = base(), NEXT = '2027-01-31';
  W.setReset(s, S, { q: true }, 5);
  assert.deepEqual(W.leftovers(s, NEXT).map((l) => l.id), ['t1', 't2', 't4']);
  W.setReset(s, S, { q: undefined, sure: 8 }, 6);
  assert.deepEqual(W.leftovers(s, NEXT).map((l) => l.id), ['t4']);
});
test('the record survives checking and merging, and broken parts are dropped', () => {
  const r = { glad: 'x', v: { t1: 'a' }, her: false, sure: 5, fix: 'y', ex: [0, 2], u: 4 }, s = T.emptyState(); s.resets[S] = r;
  assert.deepEqual(T.clean(JSON.parse(JSON.stringify(s))).resets[S], r);
  assert.deepEqual(T.merge(T.emptyState(), s).resets[S], r);
  assert.deepEqual(T.clean({ resets: { [MON]: r, [S]: { glad: 3, v: { 'a b': 'a', t1: 'z' }, her: 'no', sure: 11, ex: [9, 'x'], q: 1, u: 2 } } }).resets, { [S]: { u: 2 } });
});
