// The nightly check: pure logic, no DOM. One record a day in state.checks:
//   { s: started today's must-do, n: times drifted (3 means 3 or more), ok: the check was finished, fix: barrier for tonight, j: the must-do this check wrote,
//     ga: the area and gr: the thing he was grateful for (the thing is optional), u }
// Checks from before 27 December 2026 have `sure` (0-10) in place of `ok`.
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
export const finished = (state, key) => { const c = state.checks[key]; return c?.ok === true || c?.sure !== undefined; };
// At most one question, and only when an answer asks for it.
export function signal(state, key, a) {
  if (a.s === false && started(state, addDays(key, -1)) === false) return 'stuck';
  if (a.n === 3) return 'drift';
  return '';
}
// What could be on tomorrow's list: the must-do already written there, what today left unfinished, then the week's lines, except those waiting for a later day.
export function choices(state, key) {
  const next = addDays(key, 1), there = dayItems(state, next)[0], out = [];
  const add = (t, g, w) => { t = t.trim(); if (t && !out.some((x) => x.t === t)) out.push({ t, g: g || '', w: w || '' }); };
  add(there.t, there.g, there.w);
  for (const it of dayItems(state, key)) if (!it.done) add(it.t, it.g, it.w);
  for (const t of tacticsFor(state, weekStart(next))) if (!t.done && !(t.day > next)) add(t.t, t.g, t.id);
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
    if (free > 0) { const { u, ...old } = was; setItem(state, next, free, old, now); kept = `“${was.t.trim()}” moved to line ${free + 1}.`; }
    else { state.parked[spareId] = { t: was.t.trim(), u: now }; kept = `“${was.t.trim()}” moved to the parking box.`; }
  }
  setItem(state, next, 0, { t: job.t, g: job.g, w: job.w, at: job.at, f: job.f || '', done: was.t.trim() === job.t ? was.done : false }, now);
  return kept;
}

// The nightly check's three lines for tomorrow. A line is { t, g, w, f, seen }, or null when it was not touched here.
// `seen` is what stood there when it was first touched: replacing that is his choice, but anything
// written since on another device moves to a free line, or to the parking box.
export function planDay(state, key, lines, at, now, newId) {
  const next = addDays(key, 1), was = dayItems(state, next), name = (it) => it.t.trim();
  const texts = lines.map((l, i) => name(l || was[i]));
  const lost = was.filter((it, i) => lines[i] && name(it) && name(it) !== lines[i].seen && !texts.includes(name(it)));
  lines.forEach((l, i) => {
    if (!l && i) {
      // Written higher up now, so this copy goes.
      const first = texts.indexOf(name(was[i]));
      if (name(was[i]) && first < i && lines[first]) setItem(state, next, i, { t: '', g: '', at: '' }, now);
      return;
    }
    const old = l ? was.find((it) => name(l) && name(it) === name(l)) : was[0];
    const twice = l && name(l) && texts.indexOf(name(l)) < i;
    const want = l ? { t: twice ? '' : name(l), g: twice ? '' : l.g || old?.g || '', w: twice ? '' : l.w || old?.w || '', f: l.f || '', at: i ? old?.at || '' : at, done: !!old?.done } : { at };
    if (Object.keys(want).some((k) => want[k] !== was[i][k])) setItem(state, next, i, want, now);
  });
  return lost.map((it) => {
    const free = dayItems(state, next).findIndex((x, i) => i && !name(x));
    if (free > 0) { const { u, ...old } = it; setItem(state, next, free, old, now); return `“${name(it)}” moved to line ${free + 1}.`; }
    state.parked[newId()] = { t: name(it), u: now };
    return `“${name(it)}” moved to the parking box.`;
  }).join(' ');
}

// ── the numbers ──
export const PARTS = [['Morning', '00:00', '12:00'], ['Afternoon', '12:00', '17:00'], ['Evening', '17:00', '24:00']];
const NIGHTS = 14, ENOUGH = 3;
export function numbers(state, key) {
  const nights = [];
  for (let i = 0; i < NIGHTS; i++) {
    const day = addDays(key, -i), s = started(state, day), must = dayItems(state, day)[0];
    if (s !== null && must.t.trim()) nights.push({ s, at: must.at, n: state.checks[day]?.n });
  }
  const row = (name, list) => ({ name, n: list.filter((x) => x.s).length, of: list.length });
  const byTime = PARTS.map(([name, a, b]) => row(name, nights.filter((x) => x.at && x.at >= a && x.at < b))).filter((r) => r.of);
  // A pattern is only named when both sides have enough days and the gap is plain. Otherwise it says so.
  const rate = (r) => r.n / r.of, known = byTime.filter((r) => r.of >= ENOUGH).sort((a, b) => rate(b) - rate(a));
  const best = known[0], worst = known.at(-1), found = known.length > 1 && rate(best) - rate(worst) >= 0.4 ? { best: best.name, worst: worst.name } : null;
  return { answered: nights.length, started: nights.filter((x) => x.s).length, drifts: nights.reduce((a, x) => a + (x.n || 0), 0), byTime, found, nights: NIGHTS };
}
