// The nightly check: pure logic, no DOM. One record a day in state.checks:
//   { s: started today's must-do, n: times drifted (3 means 3 or more), sure: 0-10 for tomorrow, fix: barrier for tonight, j: the must-do this check wrote, u }
// Tomorrow's must-do, its time and its first move (`f`) live on the day line itself, so nothing is written twice.
import { addDays, dayItems, keyOf, setItem, tacticsFor, weekStart } from './thirteen-core.js';

// A night ends when you sleep, not at midnight: until 4 am the check still belongs to the day before.
export function checkDay(now = new Date()) {
  const key = keyOf(now);
  return now.getHours() < 4 ? addDays(key, -1) : key;
}
export function setCheck(state, key, patch, now) {
  const next = { ...state.checks[key], ...patch, u: now };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  state.checks[key] = next;
}
// true, false, or null when nobody said. A ticked must-do was certainly started.
export function started(state, key) {
  const must = dayItems(state, key)[0], c = state.checks[key];
  if (must.t.trim() && must.done) return true;
  return typeof c?.s === 'boolean' ? c.s : null;
}
// At most one question, and only when an answer asks for it.
export function signal(state, key, a) {
  if (a.s === false && started(state, addDays(key, -1)) === false) return 'stuck';
  if (a.sure < 7) return 'unsure';
  if (a.n === 3) return 'drift';
  return '';
}
// What could be tomorrow's must-do: what is already written there, today's unfinished one, then the week's tactics.
export function choices(state, key) {
  const next = addDays(key, 1), there = dayItems(state, next)[0], must = dayItems(state, key)[0], out = [];
  const add = (t, g, w) => { t = t.trim(); if (t && !out.some((x) => x.t === t)) out.push({ t, g: g || '', w: w || '' }); };
  add(there.t, there.g, there.w);
  if (!must.done) add(must.t, must.g, must.w);
  for (const t of tacticsFor(state, weekStart(next))) if (!t.done) add(t.t, t.g, t.id);
  return out.slice(0, 5);
}
// Did this check write tomorrow's must-do? Tapping a line that was already there does not make it ours to replace. Ask before planNext.
export const wrote = (state, key, t) => dayItems(state, addDays(key, 1))[0].t.trim() !== t || state.checks[key]?.j === t;
// Returns a line for the screen when something already planned had to make room, or ''.
export function planNext(state, key, job, now, spareId, mayReplace = true) {
  const next = addDays(key, 1), was = dayItems(state, next)[0];
  if (was.t.trim() === job.t && was.g === job.g && was.w === job.w && was.at === job.at && was.f === (job.f || '')) return '';
  // The same job on a second line would be there twice, so it moves up instead.
  if (job.w) dayItems(state, next).forEach((it, i) => { if (i && it.w === job.w) setItem(state, next, i, { t: '', g: '', w: '', at: '' }, now); });
  // What this check wrote itself may be replaced (not by a late weekly reset: that is another screen). Anything else moves down a line, or to the parking box when the day is full.
  let kept = '';
  const mine = mayReplace && was.t.trim() === state.checks[key]?.j;
  if (was.t.trim() && was.t.trim() !== job.t && !mine) {
    const free = dayItems(state, next).findIndex((it, i) => i && !it.t.trim());
    if (free > 0) { const { u, ...old } = was; setItem(state, next, free, old, now); kept = `“${was.t.trim()}” moved to “If there is room”.`; }
    else { state.parked[spareId] = { t: was.t.trim(), u: now }; kept = `“${was.t.trim()}” moved to the parking box.`; }
  }
  setItem(state, next, 0, { t: job.t, g: job.g, w: job.w, at: job.at, f: job.f || '', done: was.t.trim() === job.t ? was.done : false }, now);
  return kept;
}

// ── the numbers ──
export const PARTS = [['Morning', '00:00', '12:00'], ['Afternoon', '12:00', '17:00'], ['Evening', '17:00', '24:00']];
const NIGHTS = 14, ENOUGH = 3;
export function numbers(state, key) {
  const nights = [];
  for (let i = 0; i < NIGHTS; i++) {
    const day = addDays(key, -i), s = started(state, day), must = dayItems(state, day)[0];
    if (s !== null && must.t.trim()) nights.push({ s, at: must.at, sure: state.checks[addDays(day, -1)]?.sure, n: state.checks[day]?.n });
  }
  const row = (name, list) => ({ name, n: list.filter((x) => x.s).length, of: list.length });
  const byTime = PARTS.map(([name, a, b]) => row(name, nights.filter((x) => x.at && x.at >= a && x.at < b))).filter((r) => r.of);
  const bySure = [row('7 to 10 sure', nights.filter((x) => x.sure >= 7)), row('0 to 6 sure', nights.filter((x) => x.sure < 7))].filter((r) => r.of);
  // A pattern is only named when both sides have enough days and the gap is plain. Otherwise it says so.
  const rate = (r) => r.n / r.of, known = byTime.filter((r) => r.of >= ENOUGH).sort((a, b) => rate(b) - rate(a));
  const best = known[0], worst = known.at(-1), found = known.length > 1 && rate(best) - rate(worst) >= 0.4 ? { best: best.name, worst: worst.name } : null;
  return { answered: nights.length, started: nights.filter((x) => x.s).length, drifts: nights.reduce((a, x) => a + (x.n || 0), 0), byTime, bySure, found, nights: NIGHTS };
}
