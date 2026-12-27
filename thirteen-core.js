// Thirteen: pure logic for the 13-week views. No DOM, no Firebase, so node can test it.
//
// State: { v, goals:{id:goal}, days:{'YYYY-MM-DD':{items:[{t,g,done, w,at,f}],u}}, parked:{id:{t,u,gone}},
//          years:{'YYYY':{t,u}}, tactics:{id:{w:sunday,t,g,u,gone}}, drives:{'goal~day':{n,u}}, marks:{'goal~day':{v,u,gone}},
//          duties:{id:{title,date,u,gone, kind,area,repeat,on:[0-6],until,end,time,cost:1-100,why,prep:[{t,n}],ex:{original:''|movedTo}}},
//          checks:{'YYYY-MM-DD':{s,n,ok,fix,j,ga,gr,u}} (the nightly check, see check-core.js),
//          resets:{sunday:{glad,v,her,ex,q,d,u}} (Sunday's reset, see week-core.js),
//          levels:{id:{w:sunday,r:row,l:1|2|3,t,o:owner,u,gone}},
//          someday:{id:{m:'YYYY-MM',t,area,u,gone}} (a month but no date yet), settings:{start,awayFrom,awayTo,u} }
// Every record carries `u` (when it last changed). Two copies merge record by record, newest wins,
// so a tab that has been open for a week cannot wipe what another device saved since.

export const DAYS = 91;
export const WEEKS = 13;
export const DEFAULT_START = '2027-01-03';
export const MAX_GOALS = 3;            // an existing fourth stays until its cycle ends
export const GOAL_COLORS = ['#58A6FF', '#F2B134', '#BC8CFF', '#FF8FAB'];

export function emptyState() {
  return { v: 1, goals: {}, days: {}, parked: {}, duties: {}, years: {}, tactics: {}, drives: {}, marks: {}, checks: {}, resets: {}, levels: {}, someday: {}, settings: { start: DEFAULT_START, awayFrom: '', awayTo: '', u: 0 } };
}

// ── dates (local calendar days, never UTC) ──
export function keyOf(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dateOf(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(key, n) {
  const d = dateOf(key);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}
// Whole days from a to b. Rounded so a daylight-saving hour does not drop a day.
export function diffDays(a, b) {
  return Math.round((dateOf(b) - dateOf(a)) / 86400000);
}
// Weeks run Sunday to Saturday.
export function weekStart(key) {
  return addDays(key, -dateOf(key).getDay());
}
export const dayIndex = (state, key) => diffDays(state.settings.start, key);
export const keyAt = (state, i) => addDays(state.settings.start, i);
export function isAway(state, key) {
  const { awayFrom, awayTo } = state.settings;
  return !!awayFrom && key >= awayFrom && key <= (awayTo || awayFrom);
}

// ── records ──
export const goalList = (state) => Object.values(state.goals).filter((g) => !g.gone).sort((a, b) => a.order - b.order);
export const parkedList = (state) => Object.entries(state.parked).filter(([, p]) => !p.gone).sort((a, b) => b[1].u - a[1].u).map(([id, p]) => ({ id, ...p }));

export function dayItems(state, key) {
  const saved = state.days[key]?.items || [];
  return [0, 1, 2].map((i) => ({ t: saved[i]?.t || '', g: saved[i]?.g || '', done: !!saved[i]?.done, w: saved[i]?.w || '', at: saved[i]?.at || '', f: saved[i]?.f || '', u: saved[i]?.u || 0 }));
}
// A line keeps its tactic while it still shares a main word with it. Rewritten into something else, it lets go.
export function sameJob(a, b) {
  const split = (v) => v.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const long = split(b).filter((w) => w.length > 3), want = long.length ? long : split(b), have = new Set(split(a));
  return !want.length || want.some((w) => have.has(w));
}
export function setItem(state, key, i, patch, now) {
  const items = dayItems(state, key);
  const before = items[i].t;
  items[i] = { ...items[i], ...patch, u: now };
  // A first move belongs to its job.
  if (patch.t !== undefined && patch.f === undefined && !sameJob(items[i].t, before)) items[i].f = '';
  if (!items[i].t.trim()) { items[i].done = false; items[i].w = ''; items[i].f = ''; }
  const tactic = state.tactics[items[i].w];
  if (tactic && patch.t !== undefined && !sameJob(items[i].t, tactic.t)) items[i].w = '';
  state.days[key] = { items, u: now };
}

// ── counting: a finished item tied to a live goal is one step ──
export const inCycle = (state, key) => { const i = dayIndex(state, key); return i >= 0 && i < DAYS; };
// Days outside the cycle never count, so no view can show a step the total leaves out.
export function stepsOn(state, key, goalId) {
  if (!inCycle(state, key)) return 0;
  const items = state.days[key]?.items || [];
  return items.filter((it) => it.done && it.g && (goalId ? it.g === goalId : state.goals[it.g] && !state.goals[it.g].gone)).length;
}
export function stepsFor(state, goalId, todayKey) {
  let n = 0;
  for (let i = 0; i < DAYS; i++) {
    const key = keyAt(state, i);
    if (key > todayKey) break;
    n += stepsOn(state, key, goalId);
  }
  return n;
}
export function progress(state, todayKey) {
  const goals = goalList(state);
  const target = goals.reduce((a, g) => a + g.total, 0);
  const done = goals.reduce((a, g) => a + stepsFor(state, g.id, todayKey), 0);
  const i = dayIndex(state, todayKey);
  // Vacation days ask for nothing, so time away never shows as falling behind.
  const home = Array.from({ length: DAYS }, (_, k) => keyAt(state, k)).filter((key) => !isAway(state, key));
  const pace = done - (home.length ? Math.ceil((home.filter((key) => key <= todayKey).length * target) / home.length) : 0);
  return { goals, target, done, pace, index: i };
}
export function paceText(p) {
  if (!p.target) return 'No goals yet';
  if (p.index < 0) return `Starts in ${-p.index} ${-p.index === 1 ? 'day' : 'days'}`;
  return p.pace > 0 ? `${p.pace} ahead of pace` : p.pace === 0 ? 'On pace' : `${-p.pace} behind, one step at a time`;
}
// Days since anything was last finished, within the cycle. Used for the restart note.
export function quietDays(state, todayKey) {
  const i = Math.min(DAYS - 1, dayIndex(state, todayKey));
  let quiet = 0;
  for (let k = i - 1; k >= 0; k--) {
    const key = keyAt(state, k);
    if ((state.days[key]?.items || []).some((it) => it.done)) break;
    if (!isAway(state, key)) quiet++;
  }
  return quiet;
}
// Yesterday's-or-earlier unfinished must-do, offered when today has none.
export function carryOver(state, todayKey) {
  if (dayItems(state, todayKey)[0].t) return null;
  for (let back = 1; back <= 7; back++) {
    const it = dayItems(state, addDays(todayKey, -back))[0];
    if (it.t) return it.done ? null : it;
  }
  return null;
}

// ── the chain: year, 13 weeks, week, day ──
// A year's aim is served by the goals, a goal by the week's tactics, a tactic by one line on a day.
// Only the day is ever ticked. Everything above it is worked out, so no two levels can disagree.
export const WEEK_TYPES = [{ name: 'Start', aim: 1 }, { name: 'Build', aim: 3 }, { name: 'Push', aim: 5 }, { name: 'Reset', aim: 1 }];
export const MAX_TACTICS = 5;
export function weekInfo(state, key) {
  const i = dayIndex(state, weekStart(key));
  if (i < 0 || i >= DAYS) return null;
  const n = i / 7;
  return { n: n + 1, ...(n === WEEKS - 1 ? { name: 'Review', aim: 1 } : WEEK_TYPES[n % 4]) };
}
// The year most of the cycle falls in.
export const cycleYear = (state) => keyAt(state, 45).slice(0, 4);
// The same while a cycle runs. Once it is over and nothing new was chosen, the year goes on by itself.
export const yearNow = (state, today) => (dayIndex(state, today) < DAYS ? cycleYear(state) : today.slice(0, 4));
export const tacticDone = (state, id) => Object.values(state.days).some((d) => d.items.some((it) => it.w === id && it.done));
export function tacticsFor(state, sunday) {
  return Object.entries(state.tactics).filter(([, t]) => !t.gone && t.w === sunday).sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([id, t]) => ({ id, ...t, done: tacticDone(state, id) }));
}
// Puts a tactic on the first empty line of a day. False when the day is full.
export function pullTactic(state, id, key, now) {
  const items = dayItems(state, key), tactic = state.tactics[id];
  if (!tactic || tactic.gone) return false;
  if (items.some((it) => it.w === id)) return true;
  const i = items.findIndex((it) => !it.t.trim());
  if (i < 0) return false;
  setItem(state, key, i, { t: tactic.t, g: tactic.g, w: id, done: false }, now);
  return true;
}

// ── scoreboard: the driver is what you do each week, the result is what it should move ──
const pair = (goalId, key) => `${goalId}~${key}`;
const weekDays = (sunday) => Array.from({ length: 7 }, (_, k) => addDays(sunday, k));
export const drivesOn = (state, goalId, key) => state.drives[pair(goalId, key)]?.n || 0;
export const drivesIn = (state, goalId, sunday) => weekDays(sunday).reduce((a, key) => a + drivesOn(state, goalId, key), 0);
export function addDrive(state, goalId, key, by, now) {
  state.drives[pair(goalId, key)] = { n: Math.min(20, Math.max(0, drivesOn(state, goalId, key) + by)), u: now };
}
export function setMark(state, goalId, key, v, now) { state.marks[pair(goalId, key)] = { v, u: now }; }
export function lastMark(state, goalId, todayKey) {
  let best = null;
  for (const [k, m] of Object.entries(state.marks)) {
    const [id, key] = k.split('~');
    if (!m.gone && id === goalId && key <= todayKey && (!best || key > best.key)) best = { key, v: m.v };
  }
  return best;
}
// Vacation days shrink the week's target, so time away never shows as falling behind.
function driveTarget(state, goal, sunday) {
  return Math.ceil((goal.per * weekDays(sunday).filter((key) => !isAway(state, key)).length) / 7);
}
export function score(state, goal, todayKey) {
  const index = dayIndex(state, todayKey), live = index >= 0 && index < DAYS;
  // Share of the 13 weeks already behind you. The day you are in is still open.
  const past = (i) => Math.min(1, Math.max(0, i / DAYS)), share = past(index), sunday = weekStart(todayKey);
  let drive = null;
  if (goal.drive) {
    const n = drivesIn(state, goal.id, sunday), target = driveTarget(state, goal, sunday);
    const home = weekDays(sunday).filter((key) => !isAway(state, key));
    // Only days already behind you are due; today is still open.
    const due = home.length ? Math.floor((target * home.filter((key) => key < todayKey).length) / home.length) : 0;
    const weeks = Array.from({ length: WEEKS }, (_, w) => {
      const s = keyAt(state, w * 7), want = driveTarget(state, goal, s), got = s > todayKey ? 0 : drivesIn(state, goal.id, s);
      return s > sunday ? 'later' : !want ? 'away' : got >= want ? 'hit' : got ? 'some' : s === sunday ? 'later' : 'none';
    });
    drive = { n, target, today: drivesOn(state, goal.id, todayKey), short: Math.max(0, due - n), ok: n >= due, weeks };
  }
  let result;
  if (goal.to !== undefined) {
    const m = lastMark(state, goal.id, todayKey), now = m ? m.v : goal.from, span = goal.to - goal.from;
    // Compared with the day it was measured, not with today.
    const at = m ? past(dayIndex(state, m.key)) : 0;
    const part = (now - goal.from) / span;
    result = { kind: 'measure', now, share: Math.min(1, Math.max(0, part)), should: at, ok: m ? part >= at - 1e-9 : null, stale: !m || diffDays(m.key, todayKey) > 14 };
  } else {
    const done = stepsFor(state, goal.id, todayKey);
    result = { kind: 'steps', now: done, share: Math.min(1, done / goal.total), should: share, ok: done >= Math.ceil(share * goal.total - 1e-9), stale: false };
  }
  return { live, drive, result, ok: drive ? drive.ok : result.ok };
}

// ── duties: the report dates are worked out, the rest are typed in ──
export function nthWorkingDay(year, month, n) {
  let count = 0;
  for (let d = 1; d <= 31; d++) {
    const date = new Date(year, month, d);
    const holiday = month === 0 && d === 1;
    if (date.getDay() % 6 && !holiday && ++count === n) return keyOf(date);
  }
  return null;
}
// How often a duty comes round. The keys are what is saved; the words are what the dropdown shows.
export const REPEATS = {
  '': 'Does not repeat', weekdays: 'Every weekday (Mon to Fri)', week: 'Every week', week2: 'Every 2 weeks', week4: 'Every 4 weeks',
  month: 'Every month, same date', monthday: 'Every month, same weekday (e.g. first Sunday)', year: 'Every year',
};
export const KINDS = { event: 'Event', deadline: 'Deadline', commitment: 'Commitment' };
export const MAX_LEAD = 120;
// The five areas. The two letters travel with the colour, so black-and-white paper loses nothing.
export const AREAS = {
  faith: { name: 'Faith', tag: 'Fa', color: '#BC8CFF' }, family: { name: 'Family', tag: 'Fm', color: '#FF8FAB' },
  health: { name: 'Health', tag: 'He', color: '#238636' }, work: { name: 'Work', tag: 'Wk', color: '#58A6FF' },
  build: { name: 'Build', tag: 'Bu', color: '#F2B134' },
};
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKLY = ['weekdays', 'week', 'week2', 'week4'];
const MAX_EXCEPTIONS = 60;

// The start date of every round of a duty that falls from..to.
export function occurrences(d, from, to) {
  const last = d.until && d.until < to ? d.until : to, out = [];
  const keep = (key) => { if (key >= d.date && key >= from && key <= last) out.push(key); };
  const days = { weekdays: 1, week: 7, week2: 14, week4: 28 }[d.repeat];
  if ((days === 7 || days === 14) && d.on?.length) {
    // Chosen weekdays. "Every 2 weeks" counts whole Sunday weeks from the week of the first date.
    const anchor = weekStart(d.date);
    for (let s = addDays(anchor, Math.max(0, Math.floor(diffDays(anchor, from) / days)) * days); s <= last; s = addDays(s, days)) for (const wd of d.on) keep(addDays(s, wd));
  } else if (days) {
    const skip = Math.max(0, Math.ceil(diffDays(d.date, from) / days)) * days;
    for (let key = addDays(d.date, skip); key <= last; key = addDays(key, days)) if (days > 1 || dateOf(key).getDay() % 6) keep(key);
  } else if (d.repeat) {
    const s = dateOf(d.date), nth = Math.ceil(s.getDate() / 7);
    for (let m = 0; ; m += d.repeat === 'year' ? 12 : 1) {
      const y = s.getFullYear(), mo = s.getMonth() + m, len = new Date(y, mo + 1, 0).getDate();
      if (keyOf(new Date(y, mo, 1)) > last) break;
      let day = Math.min(s.getDate(), len);            // the 31st becomes the last day of a short month
      if (d.repeat === 'monthday') {
        day = 1 + ((s.getDay() - new Date(y, mo, 1).getDay() + 7) % 7) + (nth - 1) * 7;
        if (day > len) day -= 7;                         // a fifth Sunday becomes the last one
      }
      keep(keyOf(new Date(y, mo, day)));
    }
  } else keep(d.date);
  return out;
}
// The rounds that show from..to once skipped and moved ones are applied. `orig` is the date the rule gave.
export function rounds(d, from, to) {
  const ex = d.ex || {};
  const out = occurrences(d, from, to).filter((key) => ex[key] === undefined).map((key) => ({ day: key, orig: key }));
  for (const [orig, moved] of Object.entries(ex)) {
    if (moved && moved >= from && moved <= to && occurrences(d, orig, orig).length) out.push({ day: moved, orig });
  }
  return out;
}
// '' skips that one round, a date moves it, null puts it back. Returns the record as it was, for undo.
export function setOccurrence(state, id, orig, to, now) {
  const prev = state.duties[id];
  if (!prev || prev.gone || !prev.repeat) return null;
  const ex = { ...prev.ex };
  if (to === null || to === orig) delete ex[orig]; else ex[orig] = to;
  const next = { ...prev, u: Math.max(now, prev.u + 1) };
  if (Object.keys(ex).length) next.ex = ex; else delete next.ex;
  state.duties[id] = next;
  return prev;
}
// A removal is a flag with a newer time, so undo is the old record with a newer time still.
export function removeRecord(state, map, id, now) {
  const prev = state[map][id];
  if (!prev || prev.gone) return null;
  state[map][id] = { ...prev, gone: true, u: Math.max(now, prev.u + 1) };
  return prev;
}
export function restoreRecord(state, map, id, prev, now) {
  state[map][id] = { ...prev, u: Math.max(now, (state[map][id]?.u || 0) + 1) };
}
// Two or more events or deadlines in one week. Weekly repeats are the normal load, so they do not count.
export const isBusy = (entries) => new Set(entries.filter((e) => (e.kind === 'event' || e.kind === 'deadline') && !WEEKLY.includes(e.repeat))
  .map((e) => (e.id ? e.id + e.orig : e.title + e.date))).size >= 2;

// ── the week table: what each part of home life gets at three levels ──
export const LEVEL_ROWS = { school: 'Homeschool', home: 'Home (chores and responsibilities)', goals: 'Goals', biz: 'Business ideas' };
export const LEVELS = ['Bare minimum', 'We have time', 'Best case'];
export const OWNERS = { '': 'No owner', me: 'Me', her: 'Her', both: 'Both' };
export const levelItems = (state, sunday, row, level) => Object.entries(state.levels)
  .filter(([, x]) => !x.gone && x.w === sunday && (!row || x.r === row) && (!level || x.l === level))
  .sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, x]) => ({ id, ...x }));
// Fills an empty week from another one. A week that already has something is left alone.
export function copyLevels(state, from, to, newId, now) {
  if (levelItems(state, to).length) return 0;
  const list = levelItems(state, from);
  for (const { id, ...x } of list) state.levels[newId()] = { ...x, w: to, u: now };
  return list.length;
}

// Every dated thing by day. Preparation is stored as "days before", so it moves with what it is for.
// With no range: the reports inside the cycle, and typed duties up to a cycle either side.
const RANK = { event: 0, deadline: 1, commitment: 2, prep: 3 };
export function duties(state, from, to) {
  const start = from || state.settings.start, end = to || addDays(state.settings.start, DAYS - 1), out = [];
  for (let m = 0, s = dateOf(start); ; m++) {
    const first = new Date(s.getFullYear(), s.getMonth() + m, 1);
    if (keyOf(first) > end) break;
    for (const [n, title] of [[5, 'Draft report'], [9, 'Final report']]) {
      const date = nthWorkingDay(first.getFullYear(), first.getMonth(), n);
      if (date >= start && date <= end) out.push({ date, title, kind: 'deadline', area: 'work' });
    }
  }
  const a = from || addDays(start, -DAYS), b = to || addDays(end, DAYS);
  const put = (entry) => { if (entry.date >= a && entry.date <= b) out.push(entry); };
  for (const [id, d] of Object.entries(state.duties)) {
    if (d.gone) continue;
    const span = d.end ? diffDays(d.date, d.end) : 0, prep = d.prep || [];
    for (const { day, orig } of rounds(d, addDays(a, -span), addDays(b, MAX_LEAD))) {
      const more = { orig, ...(d.area ? { area: d.area } : {}), ...(d.repeat ? { repeat: d.repeat } : {}) };
      for (let i = 0; i <= span; i++) put({ id, date: addDays(day, i), title: d.title, kind: d.kind || 'event', time: d.time || '', ...more, ...(i ? { cont: true } : {}) });
      for (const p of prep) put({ id, date: addDays(day, -p.n), title: p.t, kind: 'prep', of: d.title, ...more });
    }
  }
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : RANK[x.kind] - RANK[y.kind] || (x.time || '').localeCompare(y.time || '')));
}

// ── energy: what a commitment takes out of one day, as a share of that day ──
export const COSTS = [
  { n: 10, upTo: 15, name: 'Light', text: 'You barely notice it. The rest of the day stays as it was.' },
  { n: 25, upTo: 35, name: 'Steady', text: 'A clear part of the day, with plenty left for other work.' },
  { n: 50, upTo: 65, name: 'Heavy', text: 'Half the day’s energy. Room for one other big thing.' },
  { n: 80, upTo: 100, name: 'Draining', text: 'Little is left after it. Keep the rest of that day light.' },
];
export const costLevel = (n) => (n >= 1 ? COSTS.find((c) => n <= c.upTo) || COSTS[3] : null);
// One calendar year of whatever repeats, is a commitment, or has a cost. Preparation is not counted.
// The most frequent come first on every day, so a weekly one keeps its place all the way down its column.
export function yearLoad(state, year, keep = () => true) {
  const from = `${year}-01-01`, to = `${year}-12-31`, often = [...Object.keys(REPEATS).slice(1), ''], days = {}, list = [];
  for (const [id, d] of Object.entries(state.duties)) {
    if (d.gone || !(d.repeat || d.kind === 'commitment' || d.cost) || !keep(d)) continue;
    const span = d.end ? diffDays(d.date, d.end) : 0;
    const all = rounds(d, addDays(from, -span), to);
    if (all.length) list.push({ ...d, id, span, all, count: all.length });
  }
  list.sort((a, b) => often.indexOf(a.repeat || '') - often.indexOf(b.repeat || '') || (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  for (const { id, title, area, cost, span, all } of list) for (const { day, orig } of all) for (let i = 0; i <= span; i++) {
    const key = addDays(day, i);
    if (key >= from && key <= to) (days[key] ||= []).push({ id, orig, title, area, cost: cost || 0 });
  }
  const sum = Array(7).fill(0), n = Array(7).fill(0);
  let over = 0;
  for (let key = from; key <= to; key = addDays(key, 1)) {
    const load = (days[key] || []).reduce((a, x) => a + x.cost, 0), wd = dateOf(key).getDay();
    sum[wd] += load; n[wd]++;
    if (load > 100) over++;
  }
  const add = (a) => a.reduce((x, y) => x + y, 0);
  return { from, to, list, days, over, weekdays: sum.map((s, i) => Math.round(s / n[i])), average: Math.round(add(sum) / add(n)) };
}

// ── the linear year: a row per month, a column per day ──
// How many day columns a name needs at the narrowest the page gets. Too many only costs an extra line.
const nameCols = (t, px) => Math.ceil((t.length * 6.6 + 14) / px);
// By day name a month starts under its own weekday, so the widest needs 6 empty columns and 31 days.
export const yearCols = (byDay) => (byDay ? 37 : 31);
// Each month: `segs` are named dates and runs, `small` is the routine by day (weekly repeats, preparation,
// month-end reports), `some` is what has a month but no date. A run is cut at the end of a month and goes on
// in the next. `name` says where the name goes: in the line, right or left of it, or none if its area is off.
export function linearYear(state, year, off = [], byDay = false) {
  const from = `${year}-01-01`, to = `${year}-12-31`, isOff = (area) => off.includes(area || 'none');
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { m, shift: byDay ? new Date(year, i, 1).getDay() : 0, days: new Date(year, i + 1, 0).getDate(), segs: [], small: {}, lanes: 0,
      some: Object.entries(state.someday).filter(([, x]) => !x.gone && x.m === m).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, x]) => ({ id, ...x, off: isOff(x.area) })) };
  });
  for (const x of duties(state, from, to)) {
    if ((!x.id || x.kind === 'prep' || WEEKLY.includes(x.repeat)) && !isOff(x.area)) (months[+x.date.slice(5, 7) - 1].small[+x.date.slice(8)] ||= []).push(x);
  }
  for (const [id, d] of Object.entries(state.duties)) {
    if (d.gone || WEEKLY.includes(d.repeat)) continue;
    const span = d.end ? diffDays(d.date, d.end) : 0;
    for (const { day, orig } of rounds(d, addDays(from, -span), to)) {
      const end = addDays(day, span);
      for (const mo of months) {
        const first = `${mo.m}-01`, last = `${mo.m}-${mo.days}`;
        if (end < first || day > last) continue;
        const a = day < first ? 1 : +day.slice(8), b = end > last ? mo.days : +end.slice(8), need = nameCols(d.title, byDay ? 21 : 25);
        const after = yearCols(byDay) - b - mo.shift, before = a + mo.shift - 1, inside = b - a + 1 >= need + 2;
        // Beside the marks: right if it fits, else left, else the roomier side with the name cut short.
        const right = after >= need || (before < need && after >= before), room = right ? after : before, w = Math.min(need, room);
        const name = isOff(d.area) ? '' : inside ? 'in' : right ? 'right' : 'left';
        mo.segs.push({ id, orig, title: d.title, area: d.area || '', day, end, a, b, head: day >= first, tail: end <= last, name, ...(!inside && need > room ? { room } : {}), lo: name === 'left' ? a - w : a, hi: name === 'right' ? b + w : b });
      }
    }
  }
  for (const mo of months) {
    const full = [];                                     // the last column taken on each line
    mo.segs.sort((x, y) => x.lo - y.lo || y.hi - x.hi || (x.id < y.id ? -1 : 1));
    for (const x of mo.segs) {
      const free = full.findIndex((hi) => hi < x.lo);
      x.lane = free < 0 ? full.length : free;
      full[x.lane] = x.hi;
    }
    mo.lanes = full.length;
  }
  return months;
}

// ── checking: storage, the cloud and backup files are all treated as untrusted ──
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const isId = (v) => typeof v === 'string' && /^[a-z0-9]{1,40}$/i.test(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && keyOf(dateOf(v)) === v;
const isMonth = (v) => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
function cleanMap(map, isKey, fix) {
  const out = {};
  if (!isObj(map)) return out;
  for (const [k, v] of Object.entries(map)) {
    const good = isKey(k) && isObj(v) ? fix(v, k) : null;
    if (good) out[k] = good;
  }
  return out;
}
const flag = (v) => (v.gone ? { gone: true } : {});
const real = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;
const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const isPair = (v) => { const [id, key, more] = v.split('~'); return isId(id) && isDate(key) && more === undefined; };
const words = (k, v, max) => (text(v, max).trim() ? { [k]: text(v, max).trim() } : {});
// A goal's optional parts. A driver needs its weekly count, and a measure needs two different ends.
function goalExtras(g) {
  const per = Math.round(Number(g.per));
  return {
    ...words('why', g.why, 140), ...words('ifthen', g.ifthen, 160),
    ...(text(g.drive, 60).trim() && per >= 1 && per <= 21 ? { ...words('drive', g.drive, 60), per } : {}),
    ...(real(g.from) && real(g.to) && g.from !== g.to ? { from: g.from, to: g.to, ...words('unit', g.unit, 12) } : {}),
  };
}
// Fields that are not in use are left out, so a plain duty looks the same as it did before repeats existed.
function cleanDuty(d) {
  const prep = (Array.isArray(d.prep) ? d.prep : []).filter((p) => isObj(p) && text(p.t, 60).trim()).slice(0, 12)
    .map((p) => ({ t: text(p.t, 60), n: Math.min(MAX_LEAD, Math.round(num(p.n))) }));
  const repeat = d.repeat && typeof d.repeat === 'string' && Object.hasOwn(REPEATS, d.repeat) ? d.repeat : '';
  const on = (repeat === 'week' || repeat === 'week2') && Array.isArray(d.on) ? [...new Set(d.on.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : [];
  const ex = repeat && isObj(d.ex) ? Object.entries(d.ex).filter(([k, v]) => isDate(k) && (v === '' || isDate(v))).sort().slice(-MAX_EXCEPTIONS) : [];
  return {
    title: text(d.title, 60), date: d.date, u: num(d.u),
    ...(Object.hasOwn(KINDS, d.kind) && d.kind !== 'event' ? { kind: d.kind } : {}),
    ...(repeat ? { repeat, ...(isDate(d.until) && d.until >= d.date ? { until: d.until } : {}) } : {}),
    ...(typeof d.area === 'string' && Object.hasOwn(AREAS, d.area) ? { area: d.area } : {}),
    ...(on.length ? { on } : {}), ...(ex.length ? { ex: Object.fromEntries(ex) } : {}),
    ...(isDate(d.end) && d.end > d.date && diffDays(d.date, d.end) < DAYS ? { end: d.end } : {}),
    ...(isTime(d.time) ? { time: d.time } : {}),
    ...(num(Math.round(Number(d.cost))) ? { cost: Math.min(100, Math.round(Number(d.cost))) } : {}), ...words('why', d.why, 140),
    ...(prep.length ? { prep } : {}), ...flag(d),
  };
}
export function clean(raw) {
  const s = isObj(raw) ? raw : {};
  const set = isObj(s.settings) ? s.settings : {};
  return {
    v: 1,
    goals: cleanMap(s.goals, isId, (g, id) => {
      const total = Math.round(Number(g.total));
      if (!(total >= 1 && total <= 91)) return null;
      return { id, name: text(g.name, 20), title: text(g.title, 100), total, color: GOAL_COLORS.includes(g.color) ? g.color : GOAL_COLORS[0], order: num(g.order), u: num(g.u), ...goalExtras(g), ...flag(g) };
    }),
    days: cleanMap(s.days, isDate, (d) => {
      if (!Array.isArray(d.items)) return null;
      const items = [0, 1, 2].map((i) => {
        const it = isObj(d.items[i]) ? d.items[i] : {};
        return { t: text(it.t, 200), g: isId(it.g) ? it.g : '', done: it.done === true, u: num(it.u), ...(isId(it.w) ? { w: it.w } : {}), ...(isTime(it.at) ? { at: it.at } : {}), ...words('f', it.f, 120) };
      });
      return { items, u: num(d.u) };
    }),
    parked: cleanMap(s.parked, isId, (p) => ({ t: text(p.t, 200), u: num(p.u), ...flag(p) })),
    duties: cleanMap(s.duties, isId, (d) => (isDate(d.date) ? cleanDuty(d) : null)),
    years: cleanMap(s.years, (k) => /^\d{4}$/.test(k), (y) => ({ t: text(y.t, 140), u: num(y.u) })),
    tactics: cleanMap(s.tactics, isId, (t) => (isDate(t.w) && text(t.t, 200).trim() ? { w: weekStart(t.w), t: text(t.t, 200), g: isId(t.g) ? t.g : '', u: num(t.u), ...flag(t) } : null)),
    drives: cleanMap(s.drives, isPair, (d) => ({ n: Math.min(20, Math.round(num(d.n))), u: num(d.u) })),
    marks: cleanMap(s.marks, isPair, (m) => (real(m.v) ? { v: m.v, u: num(m.u), ...flag(m) } : null)),
    checks: cleanMap(s.checks, isDate, (c) => {
      const whole = (k, max) => (Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= max ? { [k]: c[k] } : {});
      return { ...(typeof c.s === 'boolean' ? { s: c.s } : {}), ...whole('n', 3), ...(c.ok === true ? { ok: true } : {}), ...whole('sure', 10), ...words('fix', c.fix, 120), ...words('j', c.j, 200),
        ...(typeof c.ga === 'string' && Object.hasOwn(AREAS, c.ga) ? { ga: c.ga } : {}), ...words('gr', c.gr, 200), u: num(c.u) };
    }),
    resets: cleanMap(s.resets, (k) => isDate(k) && weekStart(k) === k, (r) => {
      const v = isObj(r.v) ? Object.entries(r.v).filter(([id, how]) => isId(id) && ['a', 'b', 'c'].includes(how)).slice(0, 40) : [];
      const ex = Array.isArray(r.ex) ? [...new Set(r.ex.filter((n) => Number.isInteger(n) && n >= 0 && n <= 3))].sort() : [];
      return { ...words('glad', r.glad, 200), ...(v.length ? { v: Object.fromEntries(v) } : {}), ...(typeof r.her === 'boolean' ? { her: r.her } : {}),
        ...(Number.isInteger(r.sure) && r.sure >= 0 && r.sure <= 10 ? { sure: r.sure } : {}), ...words('fix', r.fix, 120), ...(ex.length ? { ex } : {}), ...(r.q === true ? { q: true } : {}), ...(isDate(r.d) ? { d: r.d } : {}), u: num(r.u) };
    }),
    levels: cleanMap(s.levels, isId, (x) => (isDate(x.w) && Object.hasOwn(LEVEL_ROWS, x.r) && [1, 2, 3].includes(x.l) && text(x.t, 120).trim()
      ? { w: weekStart(x.w), r: x.r, l: x.l, t: text(x.t, 120), ...(x.o && Object.hasOwn(OWNERS, x.o) ? { o: x.o } : {}), u: num(x.u), ...flag(x) } : null)),
    someday: cleanMap(s.someday, isId, (x) => (isMonth(x.m) && text(x.t, 60).trim()
      ? { m: x.m, t: text(x.t, 60), ...(typeof x.area === 'string' && Object.hasOwn(AREAS, x.area) ? { area: x.area } : {}), u: num(x.u), ...flag(x) } : null)),
    settings: {
      // A start saved when weeks began on Monday moves back to that week's Sunday.
      start: isDate(set.start) ? weekStart(set.start) : DEFAULT_START,
      awayFrom: isDate(set.awayFrom) ? set.awayFrom : '',
      awayTo: isDate(set.awayTo) ? set.awayTo : '',
      // A moved start counts as newer, and an untouched record as 1, so an app window from before the
      // move to Sundays takes this date instead of writing its Monday back for ever.
      u: isDate(set.start) && weekStart(set.start) !== set.start ? num(set.u) + 1 : num(set.u) || 1,
    },
  };
}

// ── merge ──
// Newer wins. At the same time, the copy with more fields wins: an older app window strips the fields
// it does not know without changing `u`, and this is what puts them back.
const beats = (v, old) => !old || (v.u || 0) > (old.u || 0) || ((v.u || 0) === (old.u || 0) && Object.keys(v).length > Object.keys(old).length);
function mergeMap(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (beats(v, out[k])) out[k] = v;
  return out;
}
// A day is merged item by item: a tick on the phone and an edit on the PC to another line both stay.
function mergeDays(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const mine = out[k];
    out[k] = mine ? { items: mine.items.map((it, i) => (beats(v.items[i], it) ? v.items[i] : it)), u: Math.max(mine.u, v.u) } : v;
  }
  return out;
}
export function merge(a, b) {
  const x = clean(a), y = clean(b);
  return {
    v: 1,
    goals: mergeMap(x.goals, y.goals),
    days: mergeDays(x.days, y.days),
    parked: mergeMap(x.parked, y.parked),
    duties: mergeMap(x.duties, y.duties),
    years: mergeMap(x.years, y.years),
    tactics: mergeMap(x.tactics, y.tactics),
    drives: mergeMap(x.drives, y.drives),
    marks: mergeMap(x.marks, y.marks),
    checks: mergeMap(x.checks, y.checks),
    resets: mergeMap(x.resets, y.resets),
    levels: mergeMap(x.levels, y.levels),
    someday: mergeMap(x.someday, y.someday),
    settings: y.settings.u > x.settings.u ? y.settings : x.settings,
  };
}
// Puts a backup back. Its records are stamped as changed now, and what the backup does not have is marked
// as removed, so the older copy also wins on the other devices instead of being merged away.
const EMPTY = { days: () => ({ items: [0, 1, 2].map(() => ({ t: '', g: '', done: false })) }), years: () => ({ t: '' }), drives: () => ({ n: 0 }), checks: () => ({}), resets: () => ({}) };
export function restore(state, raw, now) {
  const mine = clean(state), back = clean(raw), out = emptyState();
  for (const map of Object.keys(out)) {
    if (map === 'v' || map === 'settings') continue;
    for (const k of new Set([...Object.keys(mine[map]), ...Object.keys(back[map])])) {
      const old = mine[map][k], v = back[map][k] || (EMPTY[map] ? EMPTY[map]() : { ...old, gone: true });
      const u = Math.max(now, (old?.u || 0) + 1, ...(old?.items || []).map((it) => it.u + 1));
      out[map][k] = { ...v, u, ...(v.items ? { items: v.items.map((it) => ({ ...it, u })) } : {}) };
    }
  }
  out.settings = { ...back.settings, u: Math.max(now, mine.settings.u + 1) };
  return out;
}
// Same records in any key order count as equal (Firestore does not keep key order).
export function same(a, b) {
  const sort = (v) => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;
  return JSON.stringify(sort(a)) === JSON.stringify(sort(b));
}
