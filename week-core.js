// Sunday's reset: pure logic, no DOM. One record a week in state.resets, by its Sunday:
//   { glad, v: { tacticId: 'a' keep | 'b' only the first step | 'c' drop }, her: talked about her week, ex: [extras done], q: true for the two-tap version, d: the day it was done if later than Sunday, u }
// Monday's must-do (the next day's, when done late) is written on the day line and the leftovers on the tactics themselves, so nothing is stored twice.
import { MAX_TACTICS, addDays, dateOf, dayItems, drivesIn, duties, goalList, setItem, tacticDone, tacticsFor, weekStart } from './thirteen-core.js';
import { PARTS, started } from './check-core.js';

const STEP = ': first step', WEEKLY = ['weekdays', 'week'];
export const isSunday = (key) => dateOf(key).getDay() === 0;

// The week that ended yesterday: seven boxes and one sentence.
export function lookBack(state, sunday) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(sunday, i - 7)).map((key) => {
    const must = dayItems(state, key)[0];
    return { key, s: must.t.trim() ? started(state, key) : null, at: must.at };
  });
  const said = days.filter((d) => d.s !== null), yes = said.filter((d) => d.s);
  const most = PARTS.map(([, a, b]) => yes.filter((d) => d.at && d.at >= a && d.at < b).length);
  const i = most.findIndex((n) => n >= 2 && n > yes.length / 2);
  return { days, of: said.length, n: yes.length, when: i < 0 ? '' : ['before noon', 'in the afternoon', 'in the evening'][i] };
}
// What could be the good thing: finished tactics, finished lines, and weekly actions that were done.
export function gladChoices(state, sunday) {
  const last = addDays(sunday, -7), out = [];
  const add = (t) => { t = t.trim(); if (t && !out.includes(t)) out.push(t); };
  tacticsFor(state, last).filter((t) => t.done).forEach((t) => add(t.t));
  for (let i = 0; i < 7; i++) dayItems(state, addDays(last, i)).forEach((it) => { if (it.done) add(it.t); });
  goalList(state).forEach((g) => { if (g.drive && drivesIn(state, g.id, last)) add(g.drive); });
  return out.slice(0, 4);
}
// Unfinished bare-minimum lines (what was extra is never owed) since the last full reset (four weeks at most), so a tired or missed Sunday loses nothing, and the ones this reset already decided on, so an answer can be changed.
export function leftovers(state, sunday) {
  const v = state.resets[sunday]?.v || {};
  const list = [];
  for (let k = 1; k <= 4; k++) {
    const w = addDays(sunday, -7 * k), r = state.resets[w];
    tacticsFor(state, w).forEach((t) => { if (!t.done && t.l === 1) list.push({ id: t.id, t: t.t, g: t.g }); });
    if (r && !r.q) break;
  }
  for (const [id, was] of Object.entries(v)) {
    const t = state.tactics[id];
    if (!t || list.some((x) => x.id === id) || tacticDone(state, id) || (t.gone && was !== 'c') || (!t.gone && t.w !== sunday)) continue;
    list.push({ id, t: was === 'b' && t.t.endsWith(STEP) ? t.t.slice(0, -STEP.length) : t.t, g: t.g });
  }
  return list.sort((a, b) => (a.id < b.id ? -1 : 1));
}
const named = (t, how) => (how === 'b' && !t.endsWith(STEP) ? t.slice(0, 200 - STEP.length) + STEP : t);
// `on` is the night it is done: the Sunday itself, or a later day of that week.
export function decide(state, sunday, v, now, on = sunday) {
  for (const { id, t } of leftovers(state, sunday)) {
    const how = v[id];
    if (!how) continue;
    const { gone, d, ...old } = state.tactics[id];              // the day it had was last week's
    const next = how === 'c' ? { ...old, t, gone: true } : { ...old, t: named(t, how), w: sunday };
    if (next.t !== old.t || next.w !== old.w || !!next.gone !== !!gone) state.tactics[id] = { ...next, u: Math.max(now, (old.u || 0) + 1) };
    // Lines already planned from it this week follow: renamed with it, or cleared when it is dropped.
    // A line in his own words is left as he wrote it, and only lets go of a dropped tactic.
    for (let key = addDays(on, 1); key <= addDays(sunday, 6); key = addDays(key, 1)) {
      dayItems(state, key).forEach((it, n) => {
        if (it.w !== id || it.done) return;
        if (how === 'c') setItem(state, key, n, it.t === old.t ? { t: '', g: '', at: '' } : { w: '' }, now);
        else if (it.t === old.t && it.t !== next.t) setItem(state, key, n, { t: next.t }, now);
      });
    }
  }
}
// This week's own tactics, without the leftovers.
const own = (state, sunday) => { const ids = new Set(leftovers(state, sunday).map((l) => l.id)); return tacticsFor(state, sunday).filter((t) => !ids.has(t.id)); };
// How many bare-minimum lines over the limit the week would be. The limit is never a reason to refuse a week that kept nothing.
export function tooMany(state, sunday, v) {
  const kept = leftovers(state, sunday).filter((l) => v[l.id] === 'a' || v[l.id] === 'b').length;
  return Math.min(kept, Math.max(0, own(state, sunday).filter((t) => t.l === 1).length + kept - MAX_TACTICS));
}
// What Monday can start with: what is already written there, what was kept, then the week's own lines, except those waiting for a later day.
export function jobs(state, sunday, v, on = sunday) {
  const mon = dayItems(state, addDays(on, 1))[0], left = leftovers(state, sunday), out = [];
  const add = (t, g, w) => { t = t.trim(); if (t && !out.some((x) => x.t === t || (w && x.w === w))) out.push({ t, g: g || '', w: w || '' }); };
  const kept = left.filter((l) => v[l.id] !== 'c').map((l) => ({ ...l, t: named(l.t, v[l.id]) }));
  const same = left.find((l) => l.id === mon.w);
  // A leftover on Monday's line shows with its newest name, or not at all once it is dropped. His own wording stays.
  if (!mon.done && (!same || mon.t !== state.tactics[same.id].t)) add(mon.t, mon.g, same && v[same.id] === 'c' ? '' : mon.w);
  if (same) kept.sort((a, b) => (b.id === same.id) - (a.id === same.id));
  kept.forEach((l) => add(l.t, l.g, l.id));
  own(state, sunday).filter((t) => !t.done && !(t.day > addDays(on, 1))).forEach((t) => add(t.t, t.g, t.id));
  return out.slice(0, MAX_TACTICS);
}
// Dated things in the next two weeks. Weekly repeats are the normal load, so they stay out.
export function comingUp(state, sunday, on = sunday) {
  const all = duties(state, addDays(on, 1), addDays(on, 14)), end = addDays(sunday, 6), soon = (e) => e.kind === 'prep' && e.date <= end;
  const main = all.filter((e) => e.kind !== 'prep' && !e.cont && !WEEKLY.includes(e.repeat));
  const own = (p, e) => p.id && p.id === e.id && p.orig === e.orig;
  return [
    ...main.map((e) => ({ date: e.date, t: e.title, prep: all.some((p) => soon(p) && own(p, e)) })),
    // Preparation that falls this week for something further away.
    ...all.filter((p) => soon(p) && !WEEKLY.includes(p.repeat) && !main.some((e) => own(p, e))).map((p) => ({ date: p.date, t: `${p.title} (for ${p.of})`, prep: false })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export function setReset(state, sunday, patch, now) {
  const old = state.resets[sunday], next = { ...old, ...patch, u: Math.max(now, (old?.u || 0) + 1) };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  state.resets[weekStart(sunday)] = next;
}
