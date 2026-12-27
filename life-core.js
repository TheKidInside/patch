// My life, the rules only: what was given to each crest, week by week. No screens, so node can test it.
import * as T from './thirteen-core.js';
import { log, goalCards, habitCrests, count } from './row-core.js';

// "Did it today" on a hobby: one small record a day, so two devices never overwrite each other's.
export const sessionId = (crest, day) => `s-${day}-${crest}`;
export const didSession = (cards, crest, day) => !!cards.get('tags', sessionId(crest, day))?.s;
export const setSession = (cards, crest, day, on) => cards.put('tags', sessionId(crest, day), on ? { s: day, crests: [crest], gone: undefined } : { gone: true });
export const sessions = (cards, nameOf = () => '') => cards.list('tags').filter((r) => r.s && r.crests?.[0]).map((r) => ({ id: r.id, date: r.s, k: 'session', title: nameOf(r.crests[0]) || 'Session', text: '', crests: r.crests }));

// Everything with a crest on it. The calendar goes back three years at most, what you wrote goes back all the way.
export function story(state, cards, { today, notes = [], habits = [], status = () => null }) {
  const low = T.addDays(today, -1095), dates = [...Object.keys(state.days), ...Object.values(state.duties).filter((d) => !d.gone).map((d) => d.date)].filter((d) => d >= low).sort();
  const from = dates[0] && dates[0] < today ? dates[0] : today, end = T.addDays(today, 60), out = log(state, cards, { from, to: end, today });
  const start = state.settings.start, ticks = habits.length && start <= today ? log({ ...state, days: {}, drives: {}, duties: {} }, cards, { from: start, to: today, today, habits, status }).filter((e) => e.k === 'habit') : [];
  return { all: [...out, ...notes.map((e) => ({ ...e, note: true, done: true }))].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), ticks };
}
// Which of the 13 weeks this crest was given something. `now` is the week you are in, -1 before the first.
export function weeks(state, S, id, today) {
  const at = T.dayIndex(state, today), now = at < 0 ? -1 : Math.min(T.WEEKS - 1, Math.floor(at / 7)), w = Array(T.WEEKS).fill(false);
  for (const e of [...S.all, ...S.ticks]) if (e.done && e.date <= today && T.inCycle(state, e.date) && e.crests?.includes(id)) w[Math.floor(T.dayIndex(state, e.date) / 7)] = true;
  return { w, now, n: w.filter(Boolean).length };
}
export const weekSay = ({ n, now }) => (now < 0 ? 'Its first week is still ahead' : n ? `Given something in ${n} of the ${now + 1} ${now ? 'weeks' : 'week'} so far` : 'Nothing yet in these 13 weeks. One small thing counts');

const planned = (e, today) => (e.k === 'event' ? e.date > today : e.k === 'task' && !e.done && e.date >= today);
export function crestDay(S, id, today) {
  const L = S.all.filter((e) => e.crests?.includes(id)), past = L.filter((e) => e.done && e.date <= today);
  return { past: past.reverse(), last: [...past].find((e) => !e.note || e.k === 'session') || null, ahead: L.filter((e) => planned(e, today)) };
}
// Tasks: this week's open ones without a crest first, then the rest, then what was finished.
export function tasks(S, today) {
  const L = S.all.filter((e) => e.k === 'task' && !e.note), from = T.weekStart(today), to = T.addDays(today, 7), open = L.filter((e) => !e.done && e.date >= from && e.date <= to);
  return { loose: open.filter((e) => !e.crests.length), linked: open.filter((e) => e.crests.length), done: L.filter((e) => e.done && e.date <= today).reverse().slice(0, 12) };
}
export function goalsOf(state, cards, id, today) {
  const start = state.settings.start;
  return goalCards(cards).filter((g) => g.crests?.includes(id)).map((g) => {
    const c = g.cycles?.[start], live = c?.g && state.goals[c.g] && !state.goals[c.g].gone ? state.goals[c.g] : null;
    if (c?.r && c.r !== 'open') return { id: g.id, t: g.t, x: `${{ done: 'Done', carried: 'Carried on', dropped: 'Dropped' }[c.r] || ''}${c.of ? `, ${c.n} of ${c.of}` : ''}` };
    if (!live) return { id: g.id, t: g.t, x: 'Not in these 13 weeks' };
    const s = count(state, live, start, T.keyAt(state, T.DAYS - 1), today); return { id: g.id, t: g.t, x: `${s.n} of ${s.of} in these 13 weeks`, now: true };
  }).sort((a, b) => !!b.now - !!a.now);
}
export const habitsOf = (cards, id, habits, status, today) => habits.filter((h) => habitCrests(cards, h.id).includes(id)).map((h) => { let n = 0; for (let i = 0; i < 30; i++) if (/^(full|never-zero)$/.test(status(h.id, T.addDays(today, -i)) || '')) n++; return { id: h.id, t: h.name, x: `${n} of the last 30 days` }; });
