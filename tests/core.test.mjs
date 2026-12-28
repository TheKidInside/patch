// node --test tests/core.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../thirteen-core.js';

const goal = (id, total, u = 1) => ({ id, name: id, title: id, total, color: '#000', order: 1, u });
function state() { const s = T.emptyState(); s.goals.a = goal('a', 26); s.goals.b = goal('b', 26); return s; }

test('dates are local calendar days across month ends', () => {
  assert.equal(T.addDays('2027-01-31', 1), '2027-02-01');
  assert.equal(T.addDays('2027-01-04', 90), '2027-04-04');
  assert.equal(T.diffDays('2027-03-01', '2027-04-04'), 34);
  assert.equal(T.weekStart('2027-01-10'), '2027-01-10');
  assert.equal(T.weekStart('2027-01-09'), '2027-01-03');
  assert.equal(T.clean({ settings: { start: '2027-01-04', u: 5 } }).settings.start, '2027-01-03');
});

test('only finished items with a live goal count, up to today', () => {
  const s = state();
  T.setItem(s, '2027-01-04', 0, { t: 'x', g: 'a', done: true }, 2);
  T.setItem(s, '2027-01-04', 1, { t: 'y', g: '', done: true }, 3);
  T.setItem(s, '2027-01-05', 0, { t: 'z', g: 'b', done: false }, 4);
  T.setItem(s, '2027-01-09', 0, { t: 'later', g: 'b', done: true }, 5);
  assert.equal(T.progress(s, '2027-01-05').done, 1);
  assert.equal(T.stepsOn(s, '2027-01-04'), 1);
  s.goals.a.gone = true;
  assert.equal(T.progress(s, '2027-01-05').done, 0);
});

test('pace and countdown', () => {
  const s = state();
  assert.equal(T.paceText(T.progress(s, '2026-12-24')), 'Starts in 10 days');
  assert.equal(T.progress(s, '2027-01-09').pace, -4);      // day 7 of 91 with 52 steps: 4 due
  assert.equal(T.paceText(T.progress(T.emptyState(), '2027-01-09')), 'No goals yet');
});

test('duties fall on real working days', () => {
  const d = T.duties(state());
  const of = (title) => d.filter((x) => x.title === title).map((x) => x.date);
  assert.deepEqual(of('Draft report'), ['2027-01-08', '2027-02-05', '2027-03-05']);
  assert.deepEqual(of('Final report'), ['2027-01-14', '2027-02-11', '2027-03-11']);
});

test('merge keeps the newest record on each side and a removal stays removed', () => {
  const phone = state(), pc = state();
  T.setItem(phone, '2027-01-04', 0, { t: 'from phone', done: true, g: 'a' }, 10);
  T.setItem(pc, '2027-01-05', 0, { t: 'from pc' }, 11);
  pc.parked.p = { t: 'idea', u: 5, gone: true };
  phone.parked.p = { t: 'idea', u: 1 };
  const m = T.merge(phone, pc);
  assert.equal(m.days['2027-01-04'].items[0].t, 'from phone');
  assert.equal(m.days['2027-01-05'].items[0].t, 'from pc');
  assert.equal(T.parkedList(m).length, 0);
  assert.ok(T.same(m, T.merge(pc, phone)));
  // a tab left open with old data cannot undo newer work
  assert.equal(T.merge(m, state()).days['2027-01-04'].items[0].done, true);
});

test('a tick on one device and an edit on another to the same day both stay', () => {
  const phone = state(), pc = state();
  T.setItem(phone, '2027-01-04', 0, { t: 'must', g: 'a', done: true }, 10);
  T.setItem(pc, '2027-01-04', 1, { t: 'extra' }, 20);
  const items = T.merge(phone, pc).days['2027-01-04'].items;
  assert.equal(items[0].done, true);
  assert.equal(items[1].t, 'extra');
});

test('a hostile or broken backup is stripped to plain data', () => {
  const bad = '"><img src=x onerror=alert(1)>';
  const c = T.merge(T.emptyState(), {
    goals: { ok1: { name: bad, title: 't', total: '5', color: bad }, ok2: { total: bad }, [bad]: { total: 1 }, n: null },
    days: { '2027-01-04': { items: 'nope' }, [bad]: { items: [] }, '2027-01-05': { items: [null, { g: bad, done: 'yes' }] } },
    duties: { d1: { date: bad, title: 'x' } },
    settings: { start: bad, awayFrom: bad, awayTo: '2027-02-30', u: 9 },
  });
  assert.deepEqual(Object.keys(c.goals), ['ok1']);
  assert.equal(c.goals.ok1.total, 5);
  assert.ok(T.GOAL_COLORS.includes(c.goals.ok1.color));
  assert.deepEqual(Object.keys(c.days), ['2027-01-05']);
  assert.equal(c.days['2027-01-05'].items[1].g, '');
  assert.equal(c.days['2027-01-05'].items[1].done, false);
  assert.deepEqual(c.duties, {});
  assert.deepEqual(c.settings, { start: T.DEFAULT_START, awayFrom: '', awayTo: '', u: 9 });
  assert.doesNotThrow(() => T.merge('rubbish', [1, 2]));
});

test('restart note counts quiet days but not vacation, and carry over offers only unfinished work', () => {
  const s = state();
  T.setItem(s, '2027-01-04', 0, { t: 'a', done: true }, 1);
  assert.equal(T.quietDays(s, '2027-01-08'), 3);
  s.settings.awayFrom = '2027-01-05'; s.settings.awayTo = '2027-01-07';
  assert.equal(T.quietDays(s, '2027-01-08'), 0);
  T.setItem(s, '2027-01-07', 0, { t: 'left over', g: 'a' }, 2);
  assert.equal(T.carryOver(s, '2027-01-08').t, 'left over');
  T.setItem(s, '2027-01-07', 0, { done: true }, 3);
  assert.equal(T.carryOver(s, '2027-01-08'), null);
});

test('a tick outside the 13 weeks counts nowhere', () => {
  const s = T.emptyState();
  s.goals.a = { id: 'a', name: 'A', title: 'A', total: 5, order: 1, u: 1 };
  for (const key of [T.addDays(s.settings.start, -1), s.settings.start, T.addDays(s.settings.start, T.DAYS)]) T.setItem(s, key, 0, { t: 'x', g: 'a', done: true }, 1);
  assert.equal(T.stepsOn(s, T.addDays(s.settings.start, -1), 'a'), 0);
  assert.equal(T.stepsOn(s, s.settings.start, 'a'), 1);
  assert.equal(T.stepsOn(s, T.addDays(s.settings.start, T.DAYS)), 0);
});

test('repeats land on the right days', () => {
  const on = (repeat, date, from, to, until) => T.occurrences({ date, repeat, until }, from, to);
  assert.deepEqual(on('', '2027-02-01', '2027-01-03', '2027-04-03'), ['2027-02-01']);
  assert.deepEqual(on('week', '2026-12-01', '2027-01-03', '2027-01-20'), ['2027-01-05', '2027-01-12', '2027-01-19']);
  assert.deepEqual(on('week2', '2027-01-06', '2027-01-03', '2027-02-10', '2027-02-02'), ['2027-01-06', '2027-01-20']);
  assert.deepEqual(on('weekdays', '2027-01-07', '2027-01-03', '2027-01-12'), ['2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12']);
  assert.deepEqual(on('month', '2027-01-31', '2027-01-03', '2027-04-03'), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(on('monthday', '2027-01-03', '2027-01-03', '2027-04-04'), ['2027-01-03', '2027-02-07', '2027-03-07', '2027-04-04']);
  assert.deepEqual(on('monthday', '2027-01-31', '2027-02-01', '2027-03-31'), ['2027-02-28', '2027-03-28']);
  assert.deepEqual(on('year', '2020-03-01', '2027-01-03', '2028-04-01'), ['2027-03-01', '2028-03-01']);
});

test('preparation counts back from its event, across the edge of the page, and moves with it', () => {
  const s = T.emptyState();
  s.duties.a = { title: 'Preach', date: '2027-04-11', prep: [{ t: 'Outline', n: 10 }], u: 1 };
  const on = () => T.duties(s, '2027-01-03', '2027-04-03').filter((d) => d.id).map((d) => `${d.date} ${d.title}`);
  assert.deepEqual(on(), ['2027-04-01 Outline']);
  s.duties.a.date = '2027-02-14';
  assert.deepEqual(on(), ['2027-02-04 Outline', '2027-02-14 Preach']);
  s.duties.a = { title: 'Trip', date: '2027-01-01', end: '2027-01-04', u: 2 };
  assert.deepEqual(on(), ['2027-01-03 Trip', '2027-01-04 Trip']);
});

test('a duty keeps its plan fields through checking, and bad ones are dropped', () => {
  const full = { title: 'DGroup', date: '2027-01-08', u: 3, kind: 'commitment', repeat: 'week', until: '2027-03-01', time: '19:00', prep: [{ t: 'Read', n: 2 }] };
  const plain = { title: 'Old one', date: '2027-01-09', u: 1 };
  const bad = { title: 'x', date: '2027-01-09', u: 1, kind: 'toString', repeat: 'constructor', end: '2026-01-01', time: '25:00', prep: [null, { t: '' }] };
  assert.deepEqual(T.clean({ duties: { a: full, b: plain, c: bad } }).duties, { a: full, b: plain, c: { title: 'x', date: '2027-01-09', u: 1 } });
});

// ── the worksheet: chosen weekdays, single rounds, areas, undo, the week table ──
test('chosen weekdays, weekly and every 2 weeks, at both edges of the cycle', () => {
  const d = (repeat, on, extra) => ({ date: '2027-01-05', repeat, on, ...extra });
  assert.deepEqual(T.occurrences(d('week', [0, 2, 6]), '2027-01-03', '2027-01-16'), ['2027-01-05', '2027-01-09', '2027-01-10', '2027-01-12', '2027-01-16']);
  assert.deepEqual(T.occurrences(d('week2', [1, 5]), '2027-01-03', '2027-02-05'), ['2027-01-08', '2027-01-18', '2027-01-22', '2027-02-01', '2027-02-05']);
  assert.deepEqual(T.occurrences(d('week2', [6], { until: '2027-02-05' }), '2027-01-20', '2027-04-03'), ['2027-01-23']);
  // the last day of the cycle is a Saturday; a two-week rule started long before still lands on it or skips it
  assert.deepEqual(T.occurrences({ date: '2026-12-26', repeat: 'week2', on: [6] }, '2027-03-28', '2027-04-03'), ['2027-04-03']);
  // no days chosen keeps the old behaviour
  assert.deepEqual(T.occurrences(d('week', []), '2027-01-03', '2027-01-20'), ['2027-01-05', '2027-01-12', '2027-01-19']);
});

test('monthly rules hold at month ends and across a leap February', () => {
  assert.deepEqual(T.occurrences({ date: '2027-12-31', repeat: 'month' }, '2028-01-01', '2028-04-30'), ['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
  assert.deepEqual(T.occurrences({ date: '2027-01-30', repeat: 'month' }, '2027-02-01', '2027-03-31'), ['2027-02-28', '2027-03-30']);
});

test('one round can be skipped or moved, and its preparation follows', () => {
  const s = T.emptyState();
  s.duties.a = { title: 'Club', date: '2027-01-05', repeat: 'week', prep: [{ t: 'Pack', n: 1 }], u: 1 };
  const on = (from = '2027-01-03', to = '2027-01-23') => T.duties(s, from, to).filter((d) => d.id).map((d) => `${d.date} ${d.title}`);
  T.setOccurrence(s, 'a', '2027-01-12', '', 2);
  assert.deepEqual(on(), ['2027-01-04 Pack', '2027-01-05 Club', '2027-01-18 Pack', '2027-01-19 Club']);
  T.setOccurrence(s, 'a', '2027-01-12', '2027-01-15', 3);
  assert.deepEqual(on(), ['2027-01-04 Pack', '2027-01-05 Club', '2027-01-14 Pack', '2027-01-15 Club', '2027-01-18 Pack', '2027-01-19 Club']);
  // moved into another week range, out of the one its rule date is in
  T.setOccurrence(s, 'a', '2027-01-19', '2027-07-01', 4);
  assert.deepEqual(on('2027-06-27', '2027-07-03').filter((x) => x === '2027-07-01 Club'), ['2027-07-01 Club']);
  // a date the rule never gives is ignored
  s.duties.a.ex['2027-01-13'] = '2027-01-22';
  assert.ok(!on().includes('2027-01-22 Club'));
  const kept = T.clean(s).duties.a;
  assert.equal(kept.ex['2027-01-12'], '2027-01-15');
  T.setOccurrence(s, 'a', '2027-01-12', null, 5);
  assert.ok(on().includes('2027-01-12 Club'));
});

test('new duty fields are kept, bad ones dropped, and old records load unchanged', () => {
  const full = { title: 'Club', date: '2027-01-05', u: 3, repeat: 'week2', area: 'faith', on: [2, 4], ex: { '2027-01-05': '', '2027-01-07': '2027-01-09' } };
  const bad = { title: 'x', date: '2027-01-09', u: 1, area: 'toString', on: [9, 'a'], ex: { nope: '', '2027-01-09': 5 } };
  const old = { title: 'Old one', date: '2027-01-09', u: 1 };
  const c = T.clean({ duties: { a: full, b: bad, c: old } }).duties;
  assert.deepEqual(c, { a: full, b: { title: 'x', date: '2027-01-09', u: 1 }, c: old });
  const before = { v: 1, goals: {}, days: {}, parked: {}, duties: { c: old }, years: {}, tactics: {}, drives: {}, marks: {}, checks: {}, settings: { start: '2027-01-03', awayFrom: '', awayTo: '', u: 1 } };
  assert.deepEqual(T.clean(before), { ...before, levels: {}, resets: {}, someday: {} });
});

test('the week table survives checking, merging and a backup round trip', () => {
  const line = { w: '2027-01-17', r: 'school', l: 1, t: 'Read', o: 'both', u: 2 };
  const c = T.clean({ levels: { a: line, b: { ...line, r: 'nope' }, c: { ...line, l: 4 }, d: { ...line, t: ' ' }, e: { ...line, o: 'constructor' }, f: { ...line, w: '2027-01-20' } } }).levels;
  assert.deepEqual(Object.keys(c), ['a', 'e', 'f']);
  assert.deepEqual(c.a, line);
  assert.ok(!('o' in c.e));
  assert.equal(c.f.w, '2027-01-17');
  const s = T.merge(T.emptyState(), { levels: { a: line } });
  assert.deepEqual(T.merge(T.emptyState(), JSON.parse(JSON.stringify(s))).levels.a, line);
});

test('the old week table becomes lines of the week: same on every device, once, and a removed one stays removed', () => {
  const line = (r, l, more) => ({ w: '2027-01-17', r, l, t: r + l, u: 2, ...more });
  const old = { levels: { a: line('school', 1, { o: 'both' }), b: line('home', 2), c: line('goals', 3), d: line('biz', 1), e: line('home', 1, { gone: true }) } };
  const s = T.clean(old), list = T.tacticsFor(s, '2027-01-17');
  assert.deepEqual(list.map((t) => [t.id, t.l, t.c]), [['va', 1, ['school']], ['vd', 1, undefined], ['vb', 2, ['chores']], ['vc', 3, undefined]]);
  assert.equal(list[0].o, 'both');
  assert.deepEqual(T.clean(s), s, 'a second time changes nothing');
  assert.deepEqual(T.merge(s, T.clean(old)), s);
  T.dropLine(s, 'va', '2027-01-17', 9);
  assert.equal(T.tacticsFor(T.merge(s, old), '2027-01-17').some((t) => t.id === 'va'), false);
});

// ── the week's lines ──
const W = '2027-01-03', MON = '2027-01-04', TUE = '2027-01-05', FRI = '2027-01-08';
const lines = (more = {}) => { const s = state(); s.tactics = { a1: { w: W, t: 'Read aloud', g: 'a', u: 1 }, b2: { w: W, t: 'Third workout', g: 'b', l: 2, u: 1 }, ...more }; return s; };
const on = (s, key) => T.dayItems(s, key).map((it) => it.w || it.t);

test('a week line keeps its level, owner, crests and days through checking, and bad ones go', () => {
  const good = { w: W, t: 'x', g: '', l: 3, o: 'her', c: ['kids'], d: FRI, x: TUE, u: 1 };
  const c = T.clean({ tactics: { a: good, b: { ...good, l: 7, o: 'toString', c: ['<b>', 4], d: 'x', x: '2027-02-31' }, c: { ...good, l: 1 } } }).tactics;
  assert.deepEqual(c.a, good);
  assert.deepEqual(c.b, { w: W, t: 'x', g: '', c: [], u: 1 });
  assert.equal('l' in c.c, false);
});

test('giving a line a day writes it there, moving it leaves nothing behind', () => {
  const s = lines();
  assert.equal(T.giveDay(s, 'a1', TUE, MON, 2), true);
  assert.deepEqual(on(s, TUE), ['a1', '', '']);                          // the bare minimum may be the must-do
  assert.equal(T.giveDay(s, 'b2', TUE, MON, 3), true);
  assert.deepEqual(on(s, TUE), ['a1', 'b2', '']);
  T.giveDay(s, 'a1', FRI, MON, 4); T.giveDay(s, 'b2', FRI, MON, 5);
  assert.deepEqual([on(s, TUE), on(s, FRI)], [['', '', ''], ['a1', 'b2', '']]);
  T.giveDay(s, 'b2', '', MON, 6);
  assert.deepEqual([on(s, FRI), T.lineDay(s, 'b2')], [['a1', '', ''], '']);
  const more = lines(); T.giveDay(more, 'b2', TUE, MON, 2);
  assert.deepEqual(on(more, TUE), ['', 'b2', '']);                       // what is extra never takes the must-do
});

test('a full day keeps the line in the week only', () => {
  const s = lines(); for (const i of [0, 1, 2]) T.setItem(s, TUE, i, { t: 'full' }, 1);
  assert.equal(T.giveDay(s, 'a1', TUE, MON, 2), false);
  assert.equal(T.lineDay(s, 'a1'), TUE);
  assert.deepEqual(on(s, TUE), ['full', 'full', 'full']);
});

test('ticking in the week: today is today’s tick, a later day comes off its list, and both count once', () => {
  const s = lines(); T.giveDay(s, 'a1', MON, MON, 2); T.giveDay(s, 'b2', FRI, MON, 3);
  T.tickLine(s, 'a1', true, MON, 4); T.tickLine(s, 'b2', true, MON, 5);
  assert.equal(T.dayItems(s, MON)[0].done, true);
  assert.equal('x' in s.tactics.a1, false);
  assert.deepEqual([on(s, FRI), s.tactics.b2.x, T.lineDay(s, 'b2')], [['', '', ''], MON, MON]);
  assert.deepEqual([T.stepsOn(s, MON, 'a'), T.stepsOn(s, MON, 'b'), T.stepsFor(s, 'b', FRI)], [1, 1, 1]);
  assert.equal(T.quietDays(s, '2027-01-06'), 1);
  T.tickLine(s, 'b2', false, MON, 6); T.tickLine(s, 'a1', false, MON, 7);
  assert.deepEqual([on(s, FRI), T.tacticsFor(s, W).map((t) => t.done)], [['', 'b2', ''], [false, false]]);
  assert.equal(T.stepsOn(s, MON), 0);
});

test('a line left on a day behind you can be ticked today, once', () => {
  const s = lines(); T.giveDay(s, 'a1', MON, MON, 2);
  T.tickLine(s, 'a1', true, TUE, 3);
  assert.deepEqual([T.dayItems(s, MON)[0].done, s.tactics.a1.x], [false, TUE]);
  assert.equal(T.carryOver(s, TUE), null);
  T.giveDay(s, 'a1', FRI, TUE, 4);
  assert.deepEqual(on(s, FRI), ['', '', '']);                            // done: it stays where it was done
});

test('words, goals and removals in the week reach the day; the day’s own words are left alone', () => {
  const s = lines(); T.giveDay(s, 'a1', TUE, MON, 2); T.setItem(s, TUE, 0, { f: 'Get the book', at: '08:00' }, 2);
  for (const t of ['R', 'Re', 'Read aloud, 15 minutes']) T.renameLine(s, 'a1', t, TUE, 3);
  assert.deepEqual([T.dayItems(s, TUE)[0].t, T.dayItems(s, TUE)[0].w, T.dayItems(s, TUE)[0].f], ['Read aloud, 15 minutes', 'a1', 'Get the book']);
  T.setLine(s, 'a1', { g: 'b' }, 4);
  assert.equal(T.dayItems(s, TUE)[0].g, 'b');
  T.setItem(s, TUE, 0, { t: 'Read aloud in bed' }, 5); T.renameLine(s, 'a1', 'Read', TUE, 6);
  assert.equal(T.dayItems(s, TUE)[0].t, 'Read aloud in bed');
  const was = T.dropLine(s, 'a1', MON, 7);
  assert.deepEqual([on(s, TUE), T.tacticsFor(s, W).length, was.d], [['', '', ''], 1, TUE]);
  T.restoreRecord(s, 'tactics', 'a1', was, 8); T.pullTactic(s, 'a1', was.d, 9);
  assert.equal(T.lineDay(s, 'a1'), TUE);
});

test('a line emptied on its day goes back to the week without a day', () => {
  const s = lines(); T.giveDay(s, 'a1', TUE, MON, 2);
  T.setItem(s, TUE, 0, { t: '' }, 3);
  assert.deepEqual([T.lineDay(s, 'a1'), T.tacticsFor(s, W).length], ['', 2]);
});

test('copying a week takes the lines, not their days or ticks, and only into an empty one', () => {
  const s = lines(); T.setLine(s, 'b2', { o: 'both', c: ['kids'] }, 2); T.giveDay(s, 'b2', TUE, MON, 3); T.tickLine(s, 'a1', true, MON, 4);
  let n = 0; const id = () => 'n' + ++n;
  assert.equal(T.copyWeek(s, W, '2027-01-10', id, 9), 2);
  assert.equal(T.copyWeek(s, W, '2027-01-10', id, 9), 0);
  assert.deepEqual(T.tacticsFor(s, '2027-01-10').map((t) => [t.t, t.l, t.o, t.c, t.day, t.done]), [['Read aloud', 1, undefined, undefined, '', false], ['Third workout', 2, 'both', ['kids'], '', false]]);
});

test('undo puts a removed record back, and the put-back wins over the removal elsewhere', () => {
  const s = T.emptyState();
  s.duties.a = { title: 'Trip', date: '2027-02-01', area: 'family', u: 5 };
  s.levels.b = { w: '2027-01-17', r: 'home', l: 2, t: 'Floors', u: 5 };
  for (const map of ['duties', 'levels']) {
    const id = map === 'duties' ? 'a' : 'b', before = structuredClone(s[map][id]);
    const prev = T.removeRecord(s, map, id, 5);
    const other = structuredClone(s);
    assert.equal(other[map][id].gone, true);
    assert.equal(T.removeRecord(s, map, id, 6), null);
    T.restoreRecord(s, map, id, prev, 5);
    const merged = T.merge(other, s)[map][id];
    assert.ok(!merged.gone);
    assert.deepEqual({ ...merged, u: 5 }, before);
  }
});

test('an older window that strips new fields is repaired by the copy that still has them', () => {
  const rich = T.emptyState();
  rich.duties.a = { title: 'Club', date: '2027-01-05', u: 7, repeat: 'week', area: 'faith', on: [2] };
  rich.levels.b = { w: '2027-01-17', r: 'home', l: 1, t: 'Floors', u: 7 };
  T.setItem(rich, '2027-01-05', 0, { t: 'x', at: '06:30' }, 7);
  // what the version live today writes back: same times, fields it does not know left out
  const stripped = structuredClone(rich);
  delete stripped.levels;
  stripped.duties.a = { title: 'Club', date: '2027-01-05', u: 7 };
  delete stripped.days['2027-01-05'].items[0].at;
  for (const m of [T.merge(stripped, rich), T.merge(rich, stripped)]) {
    assert.deepEqual(m.duties.a, rich.duties.a);
    assert.deepEqual(m.levels.b, rich.levels.b);
    assert.equal(m.days['2027-01-05'].items[0].at, '06:30');
  }
});

// ── the chain and the scoreboard ──
function driven() { const s = state(); Object.assign(s.goals.a, { drive: 'Workout', per: 3, from: 100, to: 87 }); return s; }

test('a tactic is done when the day line it became is done, and counts once', () => {
  const s = state();
  s.tactics.t1 = { w: '2027-01-03', t: 'Draft page', g: 'a', u: 1 };
  assert.equal(T.pullTactic(s, 't1', '2027-01-05', 2), true);
  assert.equal(T.pullTactic(s, 't1', '2027-01-05', 3), true);           // pressing twice adds one line
  assert.equal(T.dayItems(s, '2027-01-05').filter((it) => it.t).length, 1);
  assert.equal(T.tacticsFor(s, '2027-01-03')[0].done, false);
  T.setItem(s, '2027-01-05', 0, { done: true }, 4);
  assert.equal(T.tacticsFor(s, '2027-01-03')[0].done, true);
  assert.equal(T.stepsFor(s, 'a', '2027-01-06'), 1);
  T.setItem(s, '2027-01-05', 0, { t: '' }, 5);                          // emptying the line lets the tactic go
  assert.equal(T.tacticsFor(s, '2027-01-03')[0].done, false);
  assert.equal(T.dayItems(s, '2027-01-05')[0].w, '');
  for (const i of [0, 1, 2]) T.setItem(s, '2027-01-06', i, { t: 'full' }, 6);
  assert.equal(T.pullTactic(s, 't1', '2027-01-06', 7), false);
});

test('week types follow the block, and week 13 is the review', () => {
  const s = state(), name = (w) => T.weekInfo(s, T.keyAt(s, (w - 1) * 7 + 3))?.name;
  assert.deepEqual([1, 2, 3, 4, 5, 12, 13].map(name), ['Start', 'Build', 'Push', 'Reset', 'Start', 'Reset', 'Review']);
  assert.equal(T.weekInfo(s, '2027-01-02'), null);
  assert.equal(T.weekInfo(s, '2027-04-04'), null);
  assert.equal(T.cycleYear(s), '2027');
});

test('a driver is only behind for days that have passed', () => {
  const s = driven(), at = (key) => T.score(s, s.goals.a, key).drive;
  assert.equal(at('2027-01-03').ok, true);                              // Sunday: nothing is due yet
  assert.equal(at('2027-01-05').ok, true);
  assert.deepEqual([at('2027-01-06').ok, at('2027-01-06').short], [false, 1]);
  T.addDrive(s, 'a', '2027-01-06', 1, 5);
  assert.deepEqual([at('2027-01-06').ok, at('2027-01-06').n, at('2027-01-06').today], [true, 1, 1]);
  T.addDrive(s, 'a', '2027-01-06', -1, 6); T.addDrive(s, 'a', '2027-01-06', -1, 7);
  assert.equal(at('2027-01-06').n, 0);
  T.addDrive(s, 'a', '2027-01-06', 3, 8);
  assert.deepEqual(at('2027-01-20').weeks.slice(0, 4), ['hit', 'none', 'later', 'later']);
});

test('vacation shrinks the week instead of counting as behind', () => {
  const s = driven();
  Object.assign(s.settings, { awayFrom: '2027-01-10', awayTo: '2027-01-19' });
  const d = T.score(s, s.goals.a, '2027-01-19').drive;
  assert.equal(d.ok, true);
  assert.equal(d.weeks[1], 'away');
  assert.equal(d.target, 2);                                            // four days at home of seven
});

test('a result is judged on the day it was measured, up or down', () => {
  const s = driven(), at = (key) => T.score(s, s.goals.a, key).result;
  assert.deepEqual([at('2027-01-20').ok, at('2027-01-20').stale], [null, true]);
  T.setMark(s, 'a', '2027-01-09', 99, 5);                               // week 1 of 13, one of 13 kilos
  assert.deepEqual([at('2027-01-09').ok, at('2027-01-20').ok, at('2027-01-20').stale], [true, true, false]);
  assert.equal(at('2027-01-24').stale, true);
  T.setMark(s, 'a', '2027-01-20', 101, 6);
  assert.deepEqual([at('2027-01-20').ok, at('2027-01-20').share], [false, 0]);
  assert.equal(T.score(s, s.goals.b, '2027-01-20').result.kind, 'steps');
  assert.equal(T.score(s, s.goals.a, '2026-12-30').live, false);
});

test('a line rewritten into another job lets its tactic go, a small edit does not', () => {
  const s = state(), key = '2027-01-05';
  s.tactics.t1 = { w: '2027-01-03', t: 'Draft the page', g: 'a', u: 1 };
  T.pullTactic(s, 't1', key, 2);
  T.setItem(s, key, 0, { t: 'Draft page two' }, 3);
  assert.equal(T.dayItems(s, key)[0].w, 't1');
  T.setItem(s, key, 0, { t: 'Buy the milk' }, 4); T.setItem(s, key, 0, { done: true }, 5);
  assert.equal(T.tacticsFor(s, '2027-01-03')[0].done, false);
});

test('today is never counted as already missed', () => {
  const s = driven(); s.goals.b.total = 13;
  const at = (id, key) => T.score(s, s.goals[id], key);
  assert.equal(at('b', '2027-01-03').ok, true);
  assert.equal(at('b', '2027-01-10').ok, false);
  T.setItem(s, '2027-01-04', 0, { t: 'x', g: 'b', done: true }, 2);
  assert.equal(at('b', '2027-01-10').ok, true);
  delete s.goals.a.drive;
  assert.equal(at('a', '2027-01-03').ok, null);
  T.setMark(s, 'a', '2027-01-03', 100, 3);
  assert.equal(at('a', '2027-01-03').ok, true);
});

test('new records survive checking and merging, and broken ones are dropped', () => {
  const phone = driven(), pc = driven(), bad = '"><b>';
  T.addDrive(phone, 'a', '2027-01-06', 1, 10);
  T.setMark(pc, 'a', '2027-01-06', 98.5, 11);
  pc.years['2027'] = { t: 'Strong and present', u: 12 };
  pc.tactics.t1 = { w: '2027-01-06', t: 'Draft', g: 'a', u: 13 };
  T.setItem(phone, '2027-01-06', 0, { t: 'x', w: 't1', at: '06:30' }, 14);
  const m = T.merge(phone, pc);
  assert.ok(T.same(m, T.merge(pc, phone)));
  assert.equal(T.drivesOn(m, 'a', '2027-01-06'), 1);
  assert.equal(T.lastMark(m, 'a', '2027-01-07').v, 98.5);
  assert.equal(m.tactics.t1.w, '2027-01-03');
  assert.deepEqual([m.goals.a.drive, m.goals.a.per, m.goals.a.from, m.goals.a.to], ['Workout', 3, 100, 87]);
  assert.deepEqual([m.days['2027-01-06'].items[0].w, m.days['2027-01-06'].items[0].at], ['t1', '06:30']);
  const c = T.clean({
    goals: { g1: { total: 5, drive: 'x', per: 0, from: 5, to: 5, why: 7 }, g2: { total: 5, from: '1', to: 2 } },
    drives: { 'a~nope': { n: 1 }, [bad]: { n: 1 }, 'a~2027-01-06~x': { n: 1 }, 'a~2027-01-06': { n: 1e9 } },
    marks: { 'a~2027-01-06': { v: 'NaN' } }, years: { [bad]: { t: 'x' } }, tactics: { t: { w: bad, t: 'x' } },
    days: { '2027-01-06': { items: [{ t: 'x', w: bad, at: '99:99' }] } },
  });
  assert.equal(JSON.stringify([c.goals.g1.drive, c.goals.g1.from, c.goals.g1.why, c.goals.g2.to]), '[null,null,null,null]');
  assert.deepEqual([c.drives, c.marks, c.years, c.tactics], [{ 'a~2027-01-06': { n: 20, u: 0 } }, {}, {}, {}]);
  assert.deepEqual(c.days['2027-01-06'].items[0], { t: 'x', g: '', done: false, u: 0 });
  // Firestore refuses undefined, so nothing may be saved as undefined
  assert.ok(!JSON.stringify(m, (k, v) => (v === undefined ? 'UNDEF' : v)).includes('UNDEF'));
});

test('two old fields of a date are carried along, and bad ones are dropped', () => {
  const d = (x) => T.clean({ duties: { a: { title: 'A', date: '2027-01-05', u: 1, ...x } } }).duties.a;
  assert.equal(d({ cost: '30', why: ' late ' }).cost, 30);
  assert.equal(d({ cost: 30, why: ' late ' }).why, 'late');
  assert.equal(d({ cost: 400 }).cost, 100);
  for (const cost of ['', 0, -5, 'x', null, NaN]) assert.equal('cost' in d({ cost }), false);
});

test('linear year: runs are cut by month, names never share a line, routine stays apart', () => {
  const s = T.emptyState();
  s.duties = {
    a: { title: 'Build', date: '2026-12-20', end: '2027-02-05', u: 1 }, b: { title: 'Late', date: '2027-01-31', area: 'work', u: 1 },
    c: { title: 'Gym', date: '2027-01-04', repeat: 'week', area: 'health', u: 1 }, d: { title: 'Rent', date: '2027-01-31', repeat: 'month', u: 1 },
    e: { title: 'Gone', date: '2027-03-01', gone: true, u: 1 },
  };
  s.someday = { x: { m: '2027-02', t: 'Read', area: 'health', u: 1 } };
  const y = T.linearYear(s, 2027), of = (i, id) => y[i].segs.find((x) => x.id === id);
  assert.deepEqual([of(0, 'a').a, of(0, 'a').b, of(0, 'a').head, of(0, 'a').tail], [1, 31, false, false]);
  assert.deepEqual([of(1, 'a').a, of(1, 'a').b, of(1, 'a').tail, of(2, 'a')], [1, 5, true, undefined]);
  assert.equal(of(0, 'b').name, 'left');
  assert.equal(of(1, 'd').a, 28);
  assert.ok(y.every((m) => !m.segs.some((x) => x.id === 'c' || x.id === 'e')) && y[0].small[4].some((x) => x.id === 'c'));
  for (const m of y) for (const p of m.segs) for (const q of m.segs) if (p !== q && p.lane === q.lane) assert.ok(p.hi < q.lo || q.hi < p.lo);
  const w = T.linearYear(s, 2027, [], true);
  assert.deepEqual([w[0].shift, w[7].shift, y[0].shift], [5, 0, 0]);       // 1 Jan 2027 is a Friday, 1 Aug a Sunday
  for (const m of w) for (const p of m.segs) assert.ok(p.hi + m.shift <= 37 && p.lo + m.shift >= 1);
  s.duties.f = { title: 'x'.repeat(60), date: '2027-05-01', end: '2027-05-21', u: 1 }; s.duties.g = { title: 'x'.repeat(60), date: '2027-06-16', u: 1 };
  for (const by of [true, false]) for (const m of T.linearYear(s, 2027, [], by)) for (const p of m.segs) assert.ok(p.hi + m.shift <= T.yearCols(by) && p.lo + m.shift >= 1, `${p.title} ${p.lo} ${p.hi}`);
  assert.equal(y[1].some[0].t, 'Read');
  assert.equal(T.linearYear(s, 2027, ['work'])[0].segs.find((x) => x.id === 'b').name, '');
});

test('someday: cleaned, merged newest wins, kept when an older window drops it', () => {
  const x = { m: '2027-08', t: 'Read', area: 'health', u: 5 };
  const c = T.clean({ someday: { a: x, b: { ...x, m: '2027-13' }, c: { ...x, t: ' ' }, d: { ...x, area: 'toString' } } }).someday;
  assert.deepEqual(Object.keys(c), ['a', 'd']); assert.equal('area' in c.d, false);
  assert.deepEqual(T.merge({ someday: { a: x } }, {}).someday.a, x);
  assert.equal(T.merge({ someday: { a: x } }, { someday: { a: { ...x, gone: true, u: 6 } } }).someday.a.gone, true);
});

test('restoring a backup puts everything back, and wins on the other devices too', () => {
  const s = T.emptyState();
  s.goals.a = { id: 'a', name: 'A', title: 'A', total: 5, order: 1, color: T.GOAL_COLORS[0], u: 10 };
  T.setItem(s, '2027-01-04', 0, { t: 'then', g: 'a', done: true }, 10);
  s.settings = { ...s.settings, awayFrom: '2027-02-01', awayTo: '2027-02-03', u: 10 };
  const backup = structuredClone(s);
  s.goals.a = { ...s.goals.a, title: 'changed', u: 50 };
  s.goals.b = { ...s.goals.a, id: 'b', u: 50 };
  T.setItem(s, '2027-01-04', 0, { t: 'later' }, 50); T.setItem(s, '2027-01-05', 0, { t: 'new day' }, 9000);
  T.setMark(s, 'a', '2027-01-05', 7, 50); T.addDrive(s, 'a', '2027-01-05', 2, 50); s.checks['2027-01-05'] = { s: true, ok: true, u: 50 };
  s.settings = { ...s.settings, awayFrom: '', awayTo: '', u: 50 };
  const other = structuredClone(s), back = T.merge(other, T.restore(s, backup, 100));
  assert.deepEqual(T.goalList(back).map((g) => g.title), ['A']);
  assert.equal(T.dayItems(back, '2027-01-04')[0].t, 'then'); assert.equal(T.dayItems(back, '2027-01-05')[0].t, '');
  assert.equal(T.lastMark(back, 'a', '2027-01-21'), null); assert.equal(T.drivesOn(back, 'a', '2027-01-05'), 0);
  assert.equal(back.checks['2027-01-05'].ok, undefined); assert.equal(back.settings.awayFrom, '2027-02-01');
  assert.ok(T.same(back, T.merge(back, other)));
});
test('a line of the old table that an older window removes or rewrites follows here', () => {
  const w = '2027-01-10', old = (more) => ({ levels: { a1: { w, r: 'home', l: 1, t: 'Fix tap', u: 10, ...more } } }), lines = (s) => T.tacticsFor(s, w).map((l) => l.t);
  for (const [a, b] of [[old(), old({ u: 20, gone: true })], [old({ u: 20, gone: true }), old()]]) assert.deepEqual(lines(T.merge(a, b)), []);
  assert.deepEqual(lines(T.merge(T.merge(T.emptyState(), old()), old({ t: 'Fix the tap', u: 20 }))), ['Fix the tap']);
  const s = T.clean(old()); T.renameLine(s, 'va1', 'Newer here', w, 30); assert.deepEqual(lines(T.merge(s, old({ t: 'Older there', u: 20 }))), ['Newer here']);
  const kept = T.clean(old()), back = T.restore(T.clean(old({ u: 20, gone: true })), kept, 100); assert.deepEqual(lines(T.merge(back, back)), ['Fix tap']);
});
test('a week line on more than one day', () => {
  const w = '2027-01-10', today = '2027-01-13', FRI = '2027-01-15', MON = '2027-01-11', fresh = () => { const s = T.emptyState(); s.tactics.l = { w, t: 'Call', g: '', u: 1 }; return s; };
  let s = fresh(); T.pullTactic(s, 'l', MON, 2); for (const i of [0, 1, 2]) T.setItem(s, FRI, i, { t: 'x' + i }, 3);
  assert.equal(T.giveDay(s, 'l', FRI, today, 4), false); assert.equal(T.lineDay(s, 'l'), FRI);
  for (const t of ['Cal', 'C']) T.renameLine(s, 'l', t, today, 5); assert.equal(T.dayItems(s, MON)[0].t, 'Call');
  s = fresh(); T.setItem(s, today, 0, { t: 'Call', w: 'l' }, 2); T.setItem(s, '2027-01-14', 0, { t: 'Call', w: 'l' }, 3); T.tickLine(s, 'l', true, today, 4);
  assert.ok(T.dayItems(s, today)[0].done && !T.dayItems(s, '2027-01-14')[0].t && T.tacticDone(s, 'l')); assert.equal(T.lineDay(s, 'l'), today);
  s = fresh(); T.setItem(s, FRI, 0, { t: 'Call', w: 'l' }, 2); T.tickLine(s, 'l', true, today, 3); T.tickLine(s, 'l', false, today, 4);
  assert.equal(T.lineDay(s, 'l'), FRI); assert.equal(T.dayItems(s, FRI)[0].t, 'Call');
});
test('vacation days ask for no steps', () => {
  const s = T.emptyState();
  s.goals.a = { id: 'a', name: 'A', title: 'A', total: 91, order: 1, u: 1 };
  assert.equal(T.progress(s, T.addDays(s.settings.start, 6)).pace, -7);
  s.settings = { ...s.settings, awayFrom: s.settings.start, awayTo: T.addDays(s.settings.start, 6) };
  assert.equal(T.progress(s, T.addDays(s.settings.start, 6)).pace, 0);
  assert.equal(T.progress(s, T.addDays(s.settings.start, 90)).pace, -91);
});
