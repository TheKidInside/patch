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
  assert.equal(T.mondayOf('2027-01-10'), '2027-01-04');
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
  assert.equal(T.paceText(T.progress(s, '2026-12-24')), 'Starts in 11 days');
  assert.equal(T.progress(s, '2027-01-10').pace, -4);      // day 7 of 91 with 52 steps: 4 due
  assert.equal(T.paceText(T.progress(T.emptyState(), '2027-01-10')), 'No goals yet');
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
