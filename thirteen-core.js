// Thirteen: pure logic for the 13-week views. No DOM, no Firebase, so node can test it.
//
// State: { v, goals:{id:goal}, days:{'YYYY-MM-DD':{items:[{t,g,done}],u}}, parked:{id:{t,u,gone}},
//          duties:{id:{title,date,u,gone}}, settings:{start,awayFrom,awayTo,u} }
// Every record carries `u` (when it last changed). Two copies merge record by record, newest wins,
// so a tab that has been open for a week cannot wipe what another device saved since.

export const DAYS = 91;
export const WEEKS = 13;
export const DEFAULT_START = '2027-01-04';
export const MAX_GOALS = 4;
export const GOAL_COLORS = ['#58A6FF', '#F2B134', '#BC8CFF', '#FF8FAB'];

export function emptyState() {
  return { v: 1, goals: {}, days: {}, parked: {}, duties: {}, settings: { start: DEFAULT_START, awayFrom: '', awayTo: '', u: 0 } };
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
export function mondayOf(key) {
  return addDays(key, -((dateOf(key).getDay() + 6) % 7));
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
  return [0, 1, 2].map((i) => ({ t: saved[i]?.t || '', g: saved[i]?.g || '', done: !!saved[i]?.done, u: saved[i]?.u || 0 }));
}
export function setItem(state, key, i, patch, now) {
  const items = dayItems(state, key);
  items[i] = { ...items[i], ...patch, u: now };
  if (!items[i].t.trim()) items[i].done = false;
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
  const elapsed = Math.min(DAYS, Math.max(0, i + 1));
  const pace = done - Math.ceil((elapsed * target) / DAYS);
  return { goals, target, done, pace, index: i, station: target ? Math.min(WEEKS, (done / target) * WEEKS) : 0 };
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
export function duties(state) {
  const out = [];
  const end = addDays(state.settings.start, DAYS - 1);
  const s = dateOf(state.settings.start);
  for (let m = 0; m < 5; m++) {
    const first = new Date(s.getFullYear(), s.getMonth() + m, 1);
    for (const [n, title] of [[5, 'Draft report'], [9, 'Final report']]) {
      const date = nthWorkingDay(first.getFullYear(), first.getMonth(), n);
      if (date >= state.settings.start && date <= end) out.push({ date, title });
    }
  }
  for (const [id, d] of Object.entries(state.duties)) if (!d.gone) out.push({ id, date: d.date, title: d.title });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// ── checking: storage, the cloud and backup files are all treated as untrusted ──
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const isId = (v) => typeof v === 'string' && /^[a-z0-9]{1,40}$/i.test(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && keyOf(dateOf(v)) === v;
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
export function clean(raw) {
  const s = isObj(raw) ? raw : {};
  const set = isObj(s.settings) ? s.settings : {};
  return {
    v: 1,
    goals: cleanMap(s.goals, isId, (g, id) => {
      const total = Math.round(Number(g.total));
      if (!(total >= 1 && total <= 91)) return null;
      return { id, name: text(g.name, 20), title: text(g.title, 100), total, color: GOAL_COLORS.includes(g.color) ? g.color : GOAL_COLORS[0], order: num(g.order), u: num(g.u), ...flag(g) };
    }),
    days: cleanMap(s.days, isDate, (d) => {
      if (!Array.isArray(d.items)) return null;
      const items = [0, 1, 2].map((i) => {
        const it = isObj(d.items[i]) ? d.items[i] : {};
        return { t: text(it.t, 200), g: isId(it.g) ? it.g : '', done: it.done === true, u: num(it.u) };
      });
      return { items, u: num(d.u) };
    }),
    parked: cleanMap(s.parked, isId, (p) => ({ t: text(p.t, 200), u: num(p.u), ...flag(p) })),
    duties: cleanMap(s.duties, isId, (d) => (isDate(d.date) ? { title: text(d.title, 60), date: d.date, u: num(d.u), ...flag(d) } : null)),
    settings: {
      start: isDate(set.start) ? set.start : DEFAULT_START,
      awayFrom: isDate(set.awayFrom) ? set.awayFrom : '',
      awayTo: isDate(set.awayTo) ? set.awayTo : '',
      u: num(set.u),
    },
  };
}

// ── merge ──
function mergeMap(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (!out[k] || (v.u || 0) > (out[k].u || 0)) out[k] = v;
  return out;
}
// A day is merged item by item: a tick on the phone and an edit on the PC to another line both stay.
function mergeDays(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const mine = out[k];
    out[k] = mine ? { items: mine.items.map((it, i) => (v.items[i].u > it.u ? v.items[i] : it)), u: Math.max(mine.u, v.u) } : v;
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
    settings: y.settings.u > x.settings.u ? y.settings : x.settings,
  };
}
// Same records in any key order count as equal (Firestore does not keep key order).
export function same(a, b) {
  const sort = (v) => Array.isArray(v) ? v.map(sort) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;
  return JSON.stringify(sort(a)) === JSON.stringify(sort(b));
}
