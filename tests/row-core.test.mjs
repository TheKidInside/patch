import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as T from '../thirteen-core.js'; import * as R from '../row-core.js';
import { makeCards, memoryBox } from '../cards.js'; import { cloud } from './cards.test.mjs'; import { splitGoals } from '../speech.js';
const S = '2027-01-03', N = '2027-04-04', now = 1e12;
const box = async () => { const c = makeCards({ box: memoryBox(), now: () => now }); await c.ready; return c; };
const goal = (c, id, x = {}) => c.put('goals', id, { t: 'Goal ' + id, pillar: 'Mastery', crests: ['kids'], order: 1, ...x });

test('time: blocks, week 13, cycle numbers, the next start', () => {
  const s = T.emptyState();
  assert.deepEqual(R.block(s, '2027-02-10'), { n: 1, from: '2027-01-31', to: '2027-02-27', weeks: [4, 5, 6, 7] });
  assert.deepEqual(R.block(s, '2027-03-30').weeks, [8, 9, 10, 11, 12]); assert.equal(R.block(s, '2026-12-28').from, S); assert.equal(R.block(s, '2027-03-30').to, '2027-04-03');
  assert.equal(R.cycleNo(S), 1); assert.equal(R.cycleNo(N), 2); assert.equal(R.cycleNo('2027-10-03'), 4); assert.equal(R.nextStart(s, '2027-04-03'), N); assert.equal(R.nextStart(s, '2027-08-01'), '2027-07-04');
  const sp = R.spine(s, '2027-02-10', 2026); assert.equal(sp.length, 39); assert.equal(sp.indexOf('h'), 14);
});
test('a fourth choice is refused, an existing fourth stays', async () => {
  const s = T.emptyState(), c = await box(); for (const id of ['g1', 'g2', 'g3', 'g4']) goal(c, id);
  assert.equal(R.choose(s, c, 'g1', S, now), 'ok'); R.choose(s, c, 'g2', S, now); R.choose(s, c, 'g3', S, now); assert.equal(R.choose(s, c, 'g4', S, now), 'full'); assert.equal(T.goalList(s).length, 3);
  s.goals.old4 = { id: 'old4', name: 'Old', title: 'Old goal', total: 5, color: '#58A6FF', order: 1, u: 1 }; R.adopt(s, c); assert.equal(R.goalIndex(c).get('old4').t, 'Old goal'); assert.equal(T.goalList(s).length, 4); assert.equal(R.adopt(s, c), 0);
});
test('one goal chosen on two offline devices is in the 13 weeks once', async () => {
  const w = cloud(), mk = async () => { const c = makeCards({ box: memoryBox(), now: () => now, wait: 1e6 }); await c.ready; await c.connect(w.remote()); return c; };
  const a = await mk(); goal(a, 'g1'); await a.push(); const b = await mk(), sa = T.emptyState(), sb = T.emptyState();
  await new Promise((r) => setTimeout(r, 5)); R.choose(sa, a, 'g1', S, now); R.choose(sb, b, 'g1', S, now + 5); await a.push(); await b.push();
  const m = T.merge(sa, sb); assert.equal(T.goalList(m).length, 1); assert.equal(R.adopt(m, a), 0); a.close(); b.close();
});
test('taking a goal off and putting it back keeps its details and its steps', async () => {
  const s = T.emptyState(), c = await box(); goal(c, 'g1'); R.choose(s, c, 'g1', S, now); const id = c.get('goals', 'g1').cycles[S].g;
  R.writeGoal(s, id, { ...s.goals[id], title: 'Ten songs', total: 20 }, now); T.setItem(s, '2027-01-05', 0, { t: 'Practise', g: id, done: true }, now);
  R.unchoose(s, c, 'g1', S, now); assert.equal(T.goalList(s).length, 0); R.choose(s, c, 'g1', S, now); assert.equal(s.goals[id].title, 'Ten songs'); assert.equal(R.count(s, s.goals[id], S, '2027-04-03', '2027-02-01').n, 1);
});
test('into cycle two: only the new goals show, cycle one keeps its result, twice is the same as once', async () => {
  const s = T.emptyState(), c = await box(); for (const id of ['g1', 'g2', 'g3', 'g4']) goal(c, id); ['g1', 'g2', 'g3'].forEach((id) => R.choose(s, c, id, S, now));
  const g1 = c.get('goals', 'g1').cycles[S].g; T.setItem(s, '2027-01-05', 0, { t: 'x', g: g1, done: true }, now);
  const day = '2027-03-30'; assert.equal(R.close(s, c, 'g1', 'carried', day, now), 'ok'); R.close(s, c, 'g2', 'done', day, now); R.close(s, c, 'g3', 'dropped', day, now); assert.equal(R.choose(s, c, 'g4', N, now), 'ok');
  assert.equal(R.roll(s, c, '2027-04-03', now), false); assert.equal(T.goalList(s).length, 3);
  assert.equal(R.roll(s, c, N, now), true); assert.equal(s.settings.start, N); assert.deepEqual(T.goalList(s).map((g) => g.title).sort(), ['Goal g1', 'Goal g4']);
  assert.deepEqual(c.get('goals', 'g1').cycles[S], { g: g1, r: 'carried', n: 1, of: 13 }); assert.equal(c.get('goals', 'g2').cycles[S].r, 'done'); assert.equal(s.days['2027-01-05'].items[0].done, true);
  const again = JSON.stringify(s); assert.equal(R.roll(s, c, N, now + 9), false); assert.equal(JSON.stringify(s), again);
});
test('no plan, no roll; a plan opened a cycle late still counts', async () => {
  const s = T.emptyState(), c = await box(); goal(c, 'g1'); R.choose(s, c, 'g1', S, now); assert.equal(R.roll(s, c, '2027-04-20', now), false);
  R.close(s, c, 'g1', 'carried', '2027-03-30', now); assert.equal(R.roll(s, c, '2027-08-01', now), true); assert.equal(s.settings.start, '2027-07-04'); assert.equal(T.goalList(s).length, 1); assert.deepEqual(Object.keys(c.get('goals', 'g1').cycles), [S, '2027-07-04']);
});
test('a tag follows its task to another line and leaves when it is rewritten', async () => {
  const s = T.emptyState(), c = await box(), day = '2027-01-05'; T.setItem(s, day, 0, { t: 'Buy a gift' }, now); T.setItem(s, day, 1, { t: 'Call' }, now); R.setTag(c, R.taskTag(day, 'Buy a gift'), ['marriage']);
  const by = R.goalIndex(c), at = (i) => R.taskCrests(c, by, day, T.dayItems(s, day)[i]); assert.deepEqual(at(0), ['marriage']);
  T.setItem(s, day, 0, { t: 'Call' }, now); T.setItem(s, day, 1, { t: 'buy a  gift' }, now); assert.deepEqual(at(0), []); assert.deepEqual(at(1), ['marriage']); T.setItem(s, day, 1, { t: 'Something else' }, now); assert.deepEqual(at(1), []);
});
test('the log gathers dates, tasks, weekly actions, habits and notes for a crest', async () => {
  const s = T.emptyState(), c = await box(); goal(c, 'g1'); R.choose(s, c, 'g1', S, now); const g = c.get('goals', 'g1').cycles[S].g; R.writeGoal(s, g, { ...s.goals[g], drive: 'Breakfast', per: 1 }, now); T.addDrive(s, g, '2027-01-09', 1, now);
  T.setItem(s, '2027-01-06', 0, { t: 'Read aloud', g, done: true }, now); s.duties.d1 = { title: 'Beach day', date: '2027-01-08', u: 1 }; R.setTag(c, 'd-d1', ['kids']); R.setTag(c, 'h-hx', ['kids']);
  const L = R.log(s, c, { from: S, to: '2027-01-31', today: '2027-01-12', habits: [{ id: 'hx', name: 'Story' }], status: (id, k) => (k === '2027-01-10' ? 'full' : null), notes: [{ id: 'j1', date: '2027-01-11', k: 'memory', text: 'x', crests: ['kids'] }] }).filter((x) => x.crests.includes('kids'));
  assert.deepEqual(L.map((x) => x.k), ['task', 'event', 'task', 'habit', 'memory']);
});
test('a lift counts what was done and shrinking halves what is left', () => {
  const s = T.emptyState(); s.goals.g = { id: 'g', name: 'G', title: 'G', total: 26, color: '#58A6FF', order: 1, u: 1 }; for (const d of ['04', '05', '06']) T.setItem(s, '2027-01-' + d, 0, { t: 'x', g: 'g', done: true }, now);
  const l = R.lift(s, T.goalList(s), '2027-01-12'); assert.deepEqual([l.left, l.total, l.days, l.last, l.away], [5, 3, 3, '2027-01-06', 5]); assert.deepEqual(R.shrunk(s, s.goals.g, '2027-01-12'), { total: 15 });
});
test('which reset is due', () => { const s = T.emptyState(); assert.equal(R.dueReset(s, '2027-01-26').block, true); assert.equal(R.dueReset(s, '2027-02-10').block, false); assert.equal(R.dueReset(s, '2027-03-29').cycle, true); assert.equal(R.dueReset(s, '2027-12-28').year, true); assert.equal(R.closingYear('2028-01-02'), '2027'); });
test('ten goals said with "next" between them become ten', () => {
  const say = ['I want to be strong', 'play ten songs', 'read more', 'rest on Sundays', 'date my wife', 'write a book', 'finish the app', 'pay the loan', 'learn to cook', 'travel once a year'];
  assert.equal(splitGoals(say.join(' next ')).length, 10); assert.equal(splitGoals(say.join(', next goal, ')).length, 10); assert.equal(splitGoals(say.join('\n')).length, 10); assert.deepEqual(splitGoals('Magpahinga susunod Magluto'), ['Magpahinga', 'Magluto']); assert.deepEqual(splitGoals('Get ready for the next step up'), ['Get ready for the next step up']);
});
test('a hobby session has a name in the log, and the time a note was written is left alone', async () => {
  const L = R.log(T.emptyState(), await box(), { from: S, to: S, today: S, notes: [{ id: 's1', date: S, k: 'session', title: 'Drums', crests: ['drums'] }, { id: 'j1', date: S, k: 'idea', t: 5, crests: [] }] });
  assert.equal(L.find((e) => e.id === 's1').t, 'Drums'); assert.equal(L.find((e) => e.id === 'j1').t, 5); assert.ok(L.every((e) => e.note && e.done));
});
test('parking a goal does not take back what it already did', async () => {
  const s = T.emptyState(), c = await box(); goal(c, 'g1'); R.choose(s, c, 'g1', S, now); const id = c.get('goals', 'g1').cycles[S].g;
  T.setItem(s, '2027-01-05', 0, { t: 'Practise', g: id, done: true }, now); assert.equal(R.lift(s, T.goalList(s), '2027-01-07').total, 1);
  R.unchoose(s, c, 'g1', S, now); const l = R.lift(s, T.goalList(s), '2027-01-07'); assert.equal(l.total, 1); assert.equal(l.days, 1); assert.equal(l.left, 0); assert.ok(l.lastWhat[0].name);
});
test('the year goes on by itself when no new cycle was chosen', () => {
  const s = T.emptyState(); assert.equal(T.yearNow(s, '2027-03-01'), '2027'); assert.equal(T.yearNow(s, '2026-12-28'), '2027'); assert.equal(T.yearNow(s, '2028-01-09'), '2028'); assert.equal(R.period('year', s, '2028-01-09'), '2028');
});
