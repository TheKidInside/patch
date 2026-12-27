import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../thirteen-core.js';
import { makeCards, memoryBox } from '../cards.js';
import { setTag, taskTag, dutyTag, habitTag } from '../row-core.js';
import { crestList, retired, painted } from '../crests.js';
import * as C from '../life-core.js';

const day = (n) => T.addDays('2027-01-03', n), NOW = day(15);                    // the third week
async function setup() {
  const cards = makeCards({ box: memoryBox(), wait: 1e6 }); await cards.ready; const s = T.emptyState();
  s.duties.a = { title: 'Service', date: day(0), repeat: 'week', u: 1 }; setTag(cards, dutyTag({ id: 'a' }), ['church']);
  T.setItem(s, day(2), 0, { t: 'Fix the tap', done: true }, 1); setTag(cards, taskTag(day(2), 'Fix the tap'), ['chores']);
  T.setItem(s, day(16), 0, { t: 'Buy a gift' }, 1); T.setItem(s, day(16), 1, { t: 'Send it' }, 1); setTag(cards, taskTag(day(16), 'Send it'), ['group']);
  return { cards, s };
}
test('a week lights up for calendar, tasks, words, habits and hobby sessions, and only for that crest', async () => {
  const { cards, s } = await setup(); setTag(cards, habitTag('h1'), ['kids']); await C.setSession(cards, 'drums', day(9), true);
  const S = C.story(s, cards, { today: NOW, habits: [{ id: 'h1', name: 'Read' }], status: (id, d) => (d === day(8) ? 'full' : null), notes: [{ id: 'j', date: day(1), k: 'memory', title: 'x', crests: ['marriage'], t: 5 }, ...C.sessions(cards, () => 'Drums')] });
  const w = (id) => C.weeks(s, S, id, NOW).w.map((x, i) => (x ? i : '')).join('');
  assert.equal(w('church'), '012'); assert.equal(w('chores'), '0'); assert.equal(w('kids'), '1'); assert.equal(w('marriage'), '0'); assert.equal(w('drums'), '1'); assert.equal(w('group'), '', 'planned is not given');
  assert.match(C.weekSay(C.weeks(s, S, 'church', NOW)), /3 of the 3 weeks/);
});
test('before the 13 weeks start nothing is counted, and it says so', async () => {
  const { cards, s } = await setup(), S = C.story(s, cards, { today: day(-7) }); assert.match(C.weekSay(C.weeks(s, S, 'church', day(-7))), /still ahead/);
});
test('last and next come from what is done and what is planned', async () => {
  const { cards, s } = await setup(), S = C.story(s, cards, { today: NOW }), k = C.crestDay(S, 'church', NOW);
  assert.equal(k.last.date, day(14)); assert.equal(k.ahead[0].date, day(21)); assert.equal(C.crestDay(S, 'group', NOW).ahead[0].t, 'Send it');
});
test('tasks without a crest come apart from the rest', async () => {
  const { cards, s } = await setup(), L = C.tasks(C.story(s, cards, { today: NOW }), NOW);
  assert.deepEqual([L.loose.map((e) => e.t), L.linked.map((e) => e.t), L.done.map((e) => e.t)], [['Buy a gift'], ['Send it'], ['Fix the tap']]);
});
test('a session counts once a day and can be taken back', async () => {
  const { cards } = await setup(); await C.setSession(cards, 'drums', NOW, true); await C.setSession(cards, 'drums', NOW, true); assert.equal(C.sessions(cards).length, 1);
  await C.setSession(cards, 'drums', NOW, false); assert.equal(C.sessions(cards).length, 0); assert.equal(C.didSession(cards, 'drums', NOW), false);
  await C.setSession(cards, 'drums', NOW, true); assert.equal(C.didSession(cards, 'drums', NOW), true);
});
test('a retired crest leaves the wall, keeps its words, and comes back as it was', async () => {
  const { cards } = await setup(); await cards.put('crests', 'church', { n: 'My church' }); await cards.put('crests', 'church', { off: true });
  assert.ok(!crestList(cards).some((c) => c.id === 'church')); assert.equal(retired(cards)[0].n, 'My church');
  await cards.put('crests', 'church', { off: undefined }); const c = crestList(cards).find((x) => x.id === 'church'); assert.equal(c.n, 'My church'); assert.equal(c.c, '#5b3fc4'); assert.ok(painted(c)); assert.ok(!painted({ ...c, flat: true }));
});
test('a goal shows its count, or how it ended', async () => {
  const { cards, s } = await setup(), start = s.settings.start;
  s.goals.g1 = { id: 'g1', name: 'A', title: 'A', total: 10, order: 1, u: 1, color: T.GOAL_COLORS[0] }; T.setItem(s, day(3), 0, { t: 'one', g: 'g1', done: true }, 1);
  await cards.put('goals', 'a', { t: 'Aim', crests: ['kids'], cycles: { [start]: { g: 'g1' } } }); await cards.put('goals', 'b', { t: 'Later', crests: ['kids'] }); await cards.put('goals', 'c', { t: 'Over', crests: ['kids'], cycles: { [start]: { g: 'g9', r: 'done', n: 4, of: 4 } } });
  assert.deepEqual(C.goalsOf(s, cards, 'kids', NOW).map((g) => g.x), ['1 of 10 in these 13 weeks', 'Not in these 13 weeks', 'Done, 4 of 4']);
});
