import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../thirteen-core.js';
import * as C from '../check-core.js';

test('tapping a must-do that was already there does not make it ours to replace', () => {
  const s = T.emptyState(), K = '2027-01-21', N = '2027-01-22', pick = (t) => { const mine = C.wrote(s, K, t); C.planNext(s, K, { t, g: '', w: '', at: '08:00' }, 5, 'p1'); C.setCheck(s, K, mine ? { j: t } : {}, 5); };
  T.setItem(s, N, 0, { t: 'Dentist' }, 1);
  pick('Dentist'); pick('Sermon');
  assert.deepEqual(T.dayItems(s, N).map((i) => i.t), ['Sermon', 'Dentist', '']);
  pick('Bank');
  assert.deepEqual(T.dayItems(s, N).map((i) => i.t), ['Bank', 'Dentist', '']);
});

const D = '2027-01-21';
const withMust = (days) => { const s = T.emptyState(); for (const [k, at] of days) T.setItem(s, k, 0, { t: 'Job ' + k, at }, 1); return s; };

test('a night belongs to the day before until 4 am', () => {
  assert.equal(C.checkDay(new Date(2027, 0, 21, 22)), D);
  assert.equal(C.checkDay(new Date(2027, 0, 22, 3, 59)), D);
  assert.equal(C.checkDay(new Date(2027, 0, 22, 4)), '2027-01-22');
});

test('started: ticked means started, silence is not a no', () => {
  const s = withMust([[D, '08:00']]);
  assert.equal(C.started(s, D), null);
  C.setCheck(s, D, { s: false }, 2);
  assert.equal(C.started(s, D), false);
  T.setItem(s, D, 0, { done: true }, 3);
  assert.equal(C.started(s, D), true);
});

test('gratitude survives checking and merging, an unknown area is dropped', () => {
  const s = T.emptyState(); C.setCheck(s, D, { ga: 'family', gr: 'Dinner', sure: 8 }, 3);
  assert.deepEqual(T.merge(T.emptyState(), JSON.parse(JSON.stringify(s))).checks[D], { ga: 'family', gr: 'Dinner', sure: 8, u: 3 });
  assert.deepEqual(T.clean({ checks: { [D]: { ga: 'toString', gr: ' ', u: 1 } } }).checks[D], { u: 1 });
});
test('three lines: only touched ones are written, the rest and newer edits stay', () => {
  const s = T.emptyState(), N = '2027-01-22', L = (t, seen = '', w = '') => ({ t, g: '', w, f: '', seen }), names = () => T.dayItems(s, N).map((i) => i.t);
  let id = 0; const plan = (lines, at = '08:00') => C.planDay(s, D, lines, at, ++id + 10, () => 'p' + id);
  T.setItem(s, N, 1, { t: 'Gym', done: true }, 1);
  assert.equal(plan([L('Report'), null, null]), '');
  assert.deepEqual([names(), T.dayItems(s, N)[0].at, T.dayItems(s, N)[1].done], [['Report', 'Gym', ''], '08:00', true]);
  plan([L('Gym', 'Report'), L('Report', 'Gym'), null]);
  assert.deepEqual([names(), T.dayItems(s, N)[0].done], [['Gym', 'Report', ''], true], 'a swap keeps the tick');
  assert.match(plan([L('Bank', 'something older'), null, null]), /Gym.*line 3/);
  assert.deepEqual(names(), ['Bank', 'Report', 'Gym']);
  assert.match(plan([null, L('Milk', 'older'), null]), /Report.*parking/);
  assert.equal(Object.values(s.parked)[0].t, 'Report');
  plan([null, L('Bank', 'Milk'), null]);
  assert.deepEqual(names(), ['Bank', '', 'Gym'], 'the same thing twice is kept once');
  plan([L('Gym', 'Bank'), null, null]); assert.deepEqual([names(), T.dayItems(s, N)[0].done], [['Gym', '', ''], true], 'typed higher up, it moves there');
  const u = s.days[N].u; plan([null, null, null]); assert.equal(s.days[N].u, u, 'nothing changed, nothing written');
  plan([null, null, null], '09:00'); assert.equal(T.dayItems(s, N)[0].at, '09:00');
});
test('finished: new checks and old ones', () => {
  const s = T.emptyState(); C.setCheck(s, D, { s: true, n: 0 }, 1); assert.equal(C.finished(s, D), false);
  C.setCheck(s, D, { ok: true }, 2); assert.equal(C.finished(T.clean(s), D), true);
  C.setCheck(s, '2027-01-20', { sure: 0 }, 2); assert.equal(C.finished(s, '2027-01-20'), true);
});
test('one question at most, and only when an answer calls for it', () => {
  const s = T.emptyState(), ask = (a) => C.signal(s, D, { s: true, n: 0, sure: 8, ...a });
  assert.equal(ask({}), '');
  assert.equal(ask({ sure: 0 }), '', 'how sure is no longer asked');
  assert.equal(ask({ n: 3 }), 'drift');
  assert.equal(ask({ s: false }), '', 'one no is not a pattern');
  C.setCheck(s, '2027-01-19', { s: false }, 1);
  assert.equal(ask({ s: false }), '', 'a blank night between breaks the run');
  C.setCheck(s, '2027-01-20', { s: false }, 1);
  assert.equal(ask({ s: false, sure: 2, n: 3 }), 'stuck');
  assert.equal(ask({ s: null }), '');
});

test('planning tomorrow keeps the goal, the tactic and the first move, and never doubles a tactic', () => {
  const s = T.emptyState();
  s.tactics = { t1: { w: '2027-01-17', t: 'Draft page', g: 'g1', u: 1 }, t2: { w: '2027-01-24', t: 'Next week', g: '', u: 1 } };
  T.setItem(s, D, 0, { t: 'Finish pack' }, 1);
  assert.deepEqual(C.choices(s, D).map((x) => x.t), ['Finish pack', 'Draft page']);
  T.pullTactic(s, 't1', '2027-01-22', 1);
  T.setItem(s, '2027-01-22', 1, { t: 'Draft page', g: 'g1', w: 't1' }, 1);
  C.planNext(s, D, { t: 'Draft page', g: 'g1', w: 't1', at: '08:00', f: 'Open it' }, 2);
  const it = T.dayItems(s, '2027-01-22');
  assert.deepEqual([it[0].t, it[0].g, it[0].w, it[0].at, it[0].f, it[0].done, it[1].t, it[1].w], ['Draft page', 'g1', 't1', '08:00', 'Open it', false, '', '']);
  T.setItem(s, '2027-01-22', 0, { t: 'Something else entirely' }, 3);
  assert.equal(T.dayItems(s, '2027-01-22')[0].f, '');
  // Saturday night plans the new week
  assert.ok(C.choices(s, '2027-01-23').some((x) => x.t === 'Next week'));
});

test('checks survive cleaning and merging, bad ones are dropped, nothing is undefined', () => {
  const a = T.emptyState(), b = T.emptyState();
  C.setCheck(a, D, { s: true, n: 0, sure: undefined }, 5);
  C.setCheck(b, '2027-01-20', { s: false, n: 3, sure: 0, fix: 'Phone away' }, 6);
  T.setItem(b, D, 0, { t: 'x', f: 'open it' }, 6);
  const m = T.merge(a, b);
  assert.ok(T.same(m, T.merge(b, a)));
  assert.deepEqual(m.checks[D], { s: true, n: 0, u: 5 });
  assert.deepEqual(m.checks['2027-01-20'], { s: false, n: 3, sure: 0, fix: 'Phone away', u: 6 });
  assert.equal(m.days[D].items[0].f, 'open it');
  assert.ok(!JSON.stringify(m, (k, v) => (v === undefined ? 'UNDEF' : v)).includes('UNDEF'));
  const c = T.clean({ checks: { [D]: { s: 'yes', n: 9, sure: '8', fix: 4, u: 'x' }, '<b>': { s: true }, '2027-02-01': null } }).checks;
  assert.deepEqual(c, { [D]: { u: 0 } });
});

test('the numbers: counts add up, and a pattern needs enough days on both sides', () => {
  const s = T.emptyState(), add = (i, at, ok, sure) => { const k = T.addDays(D, -i); T.setItem(s, k, 0, { t: 'Job', at }, 1); C.setCheck(s, k, { s: ok, n: 1 }, 1); C.setCheck(s, T.addDays(k, -1), { sure }, 1); };
  [1, 1, 1, 1, 0].forEach((ok, i) => add(i, '08:00', !!ok, 8));
  [0, 0].forEach((ok, i) => add(5 + i, '13:30', !!ok, 3));
  let r = C.numbers(s, D);
  assert.deepEqual([r.answered, r.started, r.found], [7, 4, null]);
  add(7, '13:30', false, 3);
  r = C.numbers(s, D);
  assert.deepEqual(r.found, { best: 'Morning', worst: 'Afternoon' });
  assert.deepEqual(r.byTime.map((x) => [x.name, x.n, x.of]), [['Morning', 4, 5], ['Afternoon', 0, 3]]);
  assert.equal(r.drifts, 8);
  assert.equal(C.numbers(T.emptyState(), D).answered, 0);
});

test('a must-do already written for tomorrow makes room and is never lost', () => {
  const N = '2027-01-22', s = T.emptyState(), plan = (t, now) => { const k = C.planNext(s, D, { t, g: '', w: '', at: '08:00' }, now, 'p' + now); C.setCheck(s, D, { sure: 8, j: t }, now); return k; };
  T.setItem(s, N, 0, { t: 'Dentist', g: 'g1', at: '13:30', done: true }, 1);
  assert.match(plan('Report', 2), /Dentist.*If there is room/);
  let it = T.dayItems(s, N);
  assert.deepEqual([it[0].t, it[0].done, it[1].t, it[1].g, it[1].at, it[1].done], ['Report', false, 'Dentist', 'g1', '13:30', true]);
  assert.equal(plan('Report', 3), '');
  assert.equal(plan('Workout', 4), '', 'its own earlier pick is simply replaced');
  assert.deepEqual(T.dayItems(s, N).map((x) => x.t), ['Workout', 'Dentist', '']);
  T.setItem(s, N, 0, { t: 'Typed by hand' }, 5); T.setItem(s, N, 2, { t: 'Third' }, 5);
  assert.match(plan('Report', 6), /parking box/);
  assert.equal(s.parked.p6.t, 'Typed by hand');
  assert.equal(T.clean(s).checks[D].j, 'Report');
});
