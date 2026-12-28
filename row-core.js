// The Long Row's rules: how vision, goals, crests, tags and resets hang together. No screens, no storage.
// `cards` is the card box (cards.js), `state` the 13-week record (thirteen-core.js).
import * as T from './thirteen-core.js';
const { addDays, diffDays, dayIndex, keyAt, weekStart, dayItems, DAYS, WEEKS } = T;

export const PILLARS = { Mastery: '#c2255c', Meaning: '#4a3fc0', Creation: '#d9480f', Connection: '#0a7d76', Rest: '#4b6a94' };
// A pillar without a goal keeps one small habit, so no part of you is left out for 13 weeks.
export const FLOOR = { Mastery: 'Ten minutes of practice', Meaning: 'One verse before the phone', Creation: 'Write down one idea', Connection: 'Ten minutes, phone away', Rest: 'Phone sleeps outside the bedroom' };
export const PICKS = T.MAX_GOALS;

// ── time ──
export const nextStart = (state, today) => { let n = addDays(state.settings.start, DAYS); while (addDays(n, DAYS) <= today) n = addDays(n, DAYS); return n; };
export const cycleNo = (start) => Math.floor(diffDays(start.slice(0, 4) + '-01-01', start) / DAYS) + 1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// Weeks are 0 to 12. Three blocks of four, and week 13 belongs with the last one it closes.
export function block(state, today) {
  const w = clamp(Math.floor(dayIndex(state, today) / 7), 0, WEEKS - 1), n = Math.min(2, Math.floor(w / 4)), from = keyAt(state, n * 28), weeks = Array.from({ length: w === 12 ? 5 : 4 }, (_, k) => n * 4 + k);
  return { n, from, to: keyAt(state, weeks.at(-1) * 7 + 6), weeks };
}
export const weekName = (n) => (n === 12 ? 'Big reset' : T.WEEK_TYPES[n % 4].name);
export const isReset = (n) => n === 12 || n % 4 === 3;
// The 39 blocks of three years: 13 blocks of four weeks a year.
export function spine(state, today, from) {
  const y = +today.slice(0, 4), days = diffDays(`${y}-01-01`, today), at = (y - from) * 13 + Math.min(12, Math.floor(days / 28));
  return Array.from({ length: 39 }, (_, i) => (i === at ? 'h' : i < at ? 'b' : i % 13 % 4 === 3 || i % 13 === 12 ? 'rs' : ''));
}
// The words kept for each level: vision and decisions are filed under these.
export const period = (level, state, today, day = today) => ({ three: 'three', year: T.yearNow(state, today), cycle: state.settings.start, block: 'b' + block(state, today).from, week: 'w' + weekStart(day), day: 'd' + day }[level]);

// ── goals: the full list lives in cards, the 13-week details in the 13-week record ──
export const goalCards = (cards) => cards.list('goals').filter((g) => g.t).sort((a, b) => (a.order || 0) - (b.order || 0) || (a.id < b.id ? -1 : 1));
export const cycleGoalId = (cardId, start) => `${cardId.slice(0, 31)}c${start.replace(/-/g, '')}`;
export const chosenFor = (cards, start) => goalCards(cards).filter((g) => g.cycles?.[start]?.g && !g.cycles[start].r);
export function goalIndex(cards) { const by = new Map(); for (const g of cards.list('goals')) for (const c of Object.values(g.cycles || {})) if (c?.g) by.set(c.g, g); return by; }
const shortName = (t) => { const w = t.replace(/^(?:i (?:want|would like) to|to|a|an|the)\s+/i, '').split(/\s+/); let out = ''; for (const x of w) { if ((out + ' ' + x).trim().length > 18) break; out = (out + ' ' + x).trim(); } out = out || t.slice(0, 18); return out[0].toUpperCase() + out.slice(1); };
export const plainDetail = (card) => ({ name: (card.s || shortName(card.t)).slice(0, 20), title: card.t.slice(0, 100), total: 13 });
export const detail = (state, card, start) => { const c = card.cycles?.[start]; return c?.g && start === state.settings.start && state.goals[c.g] ? state.goals[c.g] : { ...plainDetail(card), ...(c?.d || {}) }; };
export function writeGoal(state, id, d, now) {
  const old = state.goals[id], live = T.goalList(state).filter((g) => g.id !== id), color = old?.color || T.GOAL_COLORS.find((c) => !live.some((g) => g.color === c)) || T.GOAL_COLORS[0];
  const made = T.clean({ goals: { [id]: { ...d, color, order: old?.order || now, u: Math.max(now, (old?.u || 0) + 1) } } }).goals[id];
  if (made) { delete made.gone; state.goals[id] = made; }
  return made;
}
// Goals that were typed into the 13 weeks before the full list existed join it by themselves.
export function adopt(state, cards) {
  const by = goalIndex(cards); let n = 0;
  for (const g of T.goalList(state)) {
    if (by.has(g.id) || /c\d{8}$/.test(g.id)) continue;             // made from a card that has not arrived yet
    const id = 'a' + g.id; if (cards.has('goals', id)) { const c = cards.get('goals', id); if (c && !c.cycles?.[state.settings.start]) cards.put('goals', id, { cycles: { ...c.cycles, [state.settings.start]: { g: g.id } } }); continue; }
    cards.create('goals', id, { t: g.title, s: g.name, pillar: '', area: '', crests: [], cycles: { [state.settings.start]: { g: g.id } }, order: g.order || 1, u: 1 }); n++;
  }
  return n;
}
// Choosing is filling a place, never adding one: a fourth is refused.
export function choose(state, cards, id, start, now) {
  const card = cards.get('goals', id); if (!card) return 'gone';
  const cur = start === state.settings.start, used = cur ? T.goalList(state).length : chosenFor(cards, start).length, has = card.cycles?.[start]?.g && !card.cycles[start].r;
  if (has) return 'has'; if (used >= PICKS) return 'full';
  const old = card.cycles?.[start], g = old?.g || cycleGoalId(id, start), last = Object.entries(card.cycles || {}).filter(([k, c]) => k < start && c.g && state.goals[c.g]).sort().at(-1);
  const from = old?.d || (last ? strip(state.goals[last[1].g]) : plainDetail(card));
  if (cur) { const was = state.goals[g]; writeGoal(state, g, was ? strip(was) : from, now); }
  cards.put('goals', id, { cycles: { ...card.cycles, [start]: { g, ...(cur ? {} : { d: from }) } } });
  return 'ok';
}
const strip = (g) => { const { id, u, gone, order, color, ...d } = g; return d; };
// Its place is given up, but what it was set up as stays, so choosing it again brings its details and its steps back.
export function unchoose(state, cards, id, start, now) {
  const card = cards.get('goals', id), c = card?.cycles?.[start]; if (!c) return;
  if (start === state.settings.start && state.goals[c.g]) state.goals[c.g] = { ...state.goals[c.g], gone: true, u: Math.max(now, state.goals[c.g].u + 1) };
  cards.put('goals', id, { cycles: { ...card.cycles, [start]: { ...c, r: 'off' } } });
}
// Done, carried or dropped, with the count it ended on. Carrying also gives it a place in the next 13 weeks.
export function close(state, cards, id, r, today, now) {
  const start = state.settings.start, card = cards.get('goals', id), c = card?.cycles?.[start]; if (!c) return '';
  const next = nextStart(state, today), g = state.goals[c.g], s = g ? count(state, g, start, keyAt(state, DAYS - 1), today) : { n: 0, of: 0 }, cycles = { ...card.cycles };
  const planned = cycles[next]?.g && !cycles[next].r;
  if (r === 'carried' && !planned && chosenFor(cards, next).length >= PICKS) return 'full';
  cycles[start] = { g: c.g, r, n: s.n, of: s.of };
  if (r === 'carried') cycles[next] = planned ? cycles[next] : { g: cycleGoalId(id, next), d: g ? strip(g) : plainDetail(card) }; else delete cycles[next];
  cards.put('goals', id, { cycles });
  return 'ok';
}
// The day the next 13 weeks begin. Every device does the same, so doing it twice changes nothing.
export function roll(state, cards, today, now) {
  if (dayIndex(state, today) < DAYS) return false;
  const start = state.settings.start, next = nextStart(state, today);
  // Planned for the very next cycle, but nobody opened Patch until the one after: the plan still counts.
  const plan = chosenFor(cards, next).length ? next : chosenFor(cards, addDays(start, DAYS)).length ? addDays(start, DAYS) : '';
  if (!plan) return false;
  const by = goalIndex(cards);
  for (const g of T.goalList(state)) {
    const card = by.get(g.id), c = card?.cycles?.[start];
    if (c && !c.r) { const s = count(state, g, start, keyAt(state, DAYS - 1), today); cards.put('goals', card.id, { cycles: { ...card.cycles, [start]: { g: c.g, r: [next, plan].some((k) => card.cycles[k]?.g && !card.cycles[k].r) ? 'carried' : 'open', n: s.n, of: s.of } } }); }
    state.goals[g.id] = { ...g, gone: true, u: Math.max(now, g.u + 1) };
  }
  for (const card of chosenFor(cards, plan)) {
    const c = card.cycles[plan], g = cycleGoalId(card.id, next);
    writeGoal(state, plan === next ? c.g : g, c.d || plainDetail(card), now);
    if (plan !== next) { const cycles = { ...cards.get('goals', card.id).cycles, [next]: { g } }; delete cycles[plan]; cards.put('goals', card.id, { cycles }); }
  }
  state.settings = { ...state.settings, start: next, u: Math.max(now, state.settings.u + 1) };
  return true;
}

// ── counting ──
const homeDays = (state, from, to) => { let n = 0; for (let k = from; k <= to; k = addDays(k, 1)) if (!T.isAway(state, k)) n++; return n; };
export const moved = (state, g, key) => (T.stepsOn(state, key, g.id) || 0) + (g.drive && T.inCycle(state, key) ? T.drivesOn(state, g.id, key) : 0);
// How far one goal is between two days. A goal with a weekly action counts that action, any other its finished tasks.
export function count(state, g, from, to, today) {
  let n = 0; const end = to < today ? to : today;
  for (let k = from; k <= end; k = addDays(k, 1)) n += g.drive ? T.drivesOn(state, g.id, k) : T.stepsOn(state, k, g.id);
  const home = homeDays(state, from, to), all = homeDays(state, state.settings.start, keyAt(state, DAYS - 1));
  return { n, of: g.drive ? Math.ceil((g.per * home) / 7) : Math.max(1, Math.ceil((g.total * home) / Math.max(1, all))) };
}
// Did it, or planned: one mark per goal, and one per small habit that stands in for a pillar.
export function marks(state, goals, floors, status, key, today) {
  const did = [], todo = [], items = dayItems(state, key);
  for (const g of goals) {
    if (key <= today && moved(state, g, key)) did.push(g);
    else if (key >= today && T.inCycle(state, key) && items.some((it) => it.t.trim() && !it.done && it.g === g.id)) todo.push(g);
  }
  if (key <= today) for (const f of floors) if (f.habit && /^(full|never-zero)$/.test(status(f.habit, key) || '')) did.push(f);
  return { did, todo };
}
export const floorsFor = (cards, bare) => bare.map((p) => ({ id: 'floor' + p, floor: true, pillar: p, habit: cards.get('goals', 'floor' + p)?.habit || '' }));
export const barePillars = (cards, start) => { const has = new Set(chosenFor(cards, start).map((g) => g.pillar)); return Object.keys(PILLARS).filter((p) => !has.has(p)); };

// ── crests on things ──
const norm = (t) => t.trim().toLowerCase().replace(/\s+/g, ' ');
const hash = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
export const taskTag = (day, words) => `t-${day}-${hash(norm(words))}`;
export const dutyTag = (d) => 'd-' + (d.id || norm(d.title).replace(/[^a-z0-9]+/g, '-'));
export const habitTag = (id) => 'h-' + id;
const goalCrests = (by, g) => (g && by.get(g)?.crests) || [];
// A task's own crest wins, then the one its week's line wears, then its goal's. A tag that was emptied on purpose stays empty.
export function taskCrests(cards, by, day, it, tactics = {}) { const own = cards.get('tags', taskTag(day, it.t)); return own ? own.crests || [] : tactics[it.w]?.c || goalCrests(by, it.g); }
// A week's line wears what its line on the day wears.
export function lineCrests(state, cards, by, id) { const t = state.tactics[id], at = T.placeOf(state, id); return at ? taskCrests(cards, by, at.key, dayItems(state, at.key)[at.i], state.tactics) : t?.c || goalCrests(by, t?.g); }
export const dutyCrests = (cards, d) => cards.get('tags', dutyTag(d))?.crests || (d.id ? [] : ['work']);
export const habitCrests = (cards, id) => { const own = cards.get('tags', habitTag(id)); if (own) return own.crests || []; const g = goalCards(cards).find((x) => (x.habits || []).includes(id)); return g?.crests || []; };
export const setTag = (cards, id, crests) => cards.put('tags', id, { crests });

// Everything that happened or is planned between two days, oldest first, each with its crests.
export function log(state, cards, { from, to, today, habits = [], status = () => null, notes = [] }) {
  const by = goalIndex(cards), out = [];
  for (const d of T.duties(state, from, to)) if (!d.cont && d.kind !== 'prep') out.push({ k: 'event', id: `e-${d.id || d.title}-${d.date}`, date: d.date, time: d.time || '', t: d.title, crests: dutyCrests(cards, d), done: d.date <= today, tag: dutyTag(d) });
  for (const key of Object.keys(state.days)) if (key >= from && key <= to) dayItems(state, key).forEach((it, i) => { if (it.t.trim()) out.push({ k: 'task', id: `t-${key}-${i}`, date: key, time: it.at, t: it.t.trim(), g: it.g, i, crests: taskCrests(cards, by, key, it, state.tactics), done: it.done, tag: taskTag(key, it.t) }); });
  for (const [id, t] of Object.entries(state.tactics)) if (t.x && !t.gone && t.x >= from && t.x <= to) out.push({ k: 'task', id: `x-${id}`, date: t.x, time: '', t: t.t.trim(), g: t.g, crests: lineCrests(state, cards, by, id), done: true });
  for (const [pair, d] of Object.entries(state.drives)) { const [gid, key] = pair.split('~'), g = state.goals[gid]; if (d.n && g?.drive && key >= from && key <= to) out.push({ k: 'task', id: `w-${pair}`, date: key, time: '', t: g.drive + (d.n > 1 ? ` (${d.n} times)` : ''), g: gid, crests: by.get(gid)?.crests || [], done: true }); }
  for (const h of habits) { const c = habitCrests(cards, h.id); if (!c.length || h.id === 'h-journal') continue; for (let key = from; key <= to && key <= today; key = addDays(key, 1)) if (/^(full|never-zero)$/.test(status(h.id, key) || '')) out.push({ k: 'habit', id: `h-${h.id}-${key}`, date: key, time: '', t: h.name, crests: c, done: true }); }
  for (const e of notes) if (e.date >= from && e.date <= to) out.push({ ...e, ...(e.k === 'session' ? { t: e.title || 'Session' } : {}), note: true, done: true });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '').localeCompare(b.time || '') || (+a.t || 0) - (+b.t || 0)));
}

// ── the rating wheel ──
export const slices = (crests) => [...crests.filter((c) => !c.state).map((c) => ({ id: c.id, n: c.n, c: c.c })), { id: 'x-health', n: 'Health', c: '#a8372a' }, { id: 'x-build', n: 'Build', c: '#0a6f86' }];
export const wheels = (cards) => cards.list('ratings').filter((r) => r.v && Object.keys(r.v).length).sort((a, b) => (a.id < b.id ? 1 : -1));
// Points of one ring, for a chart of size 2r around 0,0.
export const ring = (list, v, r) => list.map((s, i) => { const a = (i / list.length) * Math.PI * 2 - Math.PI / 2, k = ((v[s.id] || 0) / 10) * r; return [Math.cos(a) * k, Math.sin(a) * k]; });

// ── which reset is due ──
export function dueReset(state, today) {
  const w = Math.floor(dayIndex(state, today) / 7), md = today.slice(5);
  return { cycle: w === 12 || w > 12, block: w === 3 || w === 7 || w === 11, year: md >= '12-26' || md <= '01-06' };
}
// The year a year reset closes: in early January it is the one that just ended.
export const closingYear = (today) => (today.slice(5) <= '01-06' ? String(+today.slice(0, 4) - 1) : today.slice(0, 4));

// ── a lift ──
export function lift(state, goals, today) {
  const b = block(state, today), left = goals.reduce((a, g) => { const c = count(state, g, b.from, b.to, today); return a + Math.max(0, c.of - c.n); }, 0);
  // Work on a goal you have since parked or swapped was still done.
  const all = [...goals, ...Object.entries(state.goals).filter(([id, g]) => g.gone && !goals.some((x) => x.id === id)).map(([id, g]) => ({ ...g, id }))];
  let days = 0, total = 0, last = '', lastWhat = [];
  for (let i = 0; i < DAYS; i++) { const key = keyAt(state, i); if (key > today) break; const m = all.filter((g) => moved(state, g, key)); if (m.length) { days++; total += m.reduce((a, g) => a + moved(state, g, key), 0); if (key < today || !last) { last = key; lastWhat = m; } } }
  return { left, total, days, last, lastWhat, away: last ? diffDays(last, today) - 1 : Math.max(0, dayIndex(state, today)) };
}
// Half of what is still open, and never less than one.
export const shrunk = (state, g, today) => (g.drive ? { per: Math.max(1, Math.ceil(g.per / 2)) } : { total: (() => { const done = T.stepsFor(state, g.id, today); return Math.max(1, done + Math.ceil(Math.max(0, g.total - done) / 2)); })() });
