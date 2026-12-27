// The 13 weeks: one record, its saving, and every screen drawn from it. Phone opens on Today; PC opens on 4 weeks.
// Saved apart from Patch's own record: localStorage 'thirteen-<uid>' and users/{uid}/thirteen/state.
import * as T from './thirteen-core.js';
import { openHelp } from './help.js';
import { createCheck } from './check.js';
import { createWeek } from './week.js';
import { createRow } from './row.js';
import { goalIndex, dutyTag, dutyCrests, setTag } from './row-core.js';
import { chip, defs } from './crests.js';
import { store } from './store.js';

const DESK = window.matchMedia('(min-width: 1024px)');
let root = null;
let state = T.emptyState();
let cloud = null;            // { ref, db, runTransaction, unsub }
let storeKey = 'thirteen';
let syncNote = 'Saved on this device only until you are signed in.';
let tab = 'home';            // home and reset are the Long Row (row.js), plan, setup, and full screens: check | start | numbers (check.js), week (week.js).
let origin = 'home';         // where closing a check or a reset leads back to: home or reset
let shownToday = '';
let shownPhase = '';
let toTop = false;           // a new screen starts at its top, not where the last one was scrolled to
let saveTimer = null;
const drafts = {};           // typed into a form but not saved yet, by data-k
let hint = null;             // { k, text }: a short reply beside the control that was just pressed
let stale = false;           // another device changed something while a field had focus

const todayKey = () => T.keyOf(new Date());
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (key, o) => T.dateOf(key).toLocaleDateString('en-GB', o);
// Always later than the one before, so lists sorted by id keep the order things were added in.
let lastId = 0;
const newId = () => (lastId = Math.max(Date.now(), lastId + 1)).toString(36) + Math.random().toString(36).slice(2, 6);

const FULL = ['check', 'start', 'numbers', 'week'];
// 'home' means "done here": back to where it was opened from.
function openScreen(name) {
  if (!FULL.includes(tab)) origin = tab === 'reset' ? 'reset' : 'home';
  tab = name === 'home' ? origin : name; toTop = true;
}
// The nightly check draws its own screens; the data, saving and redraws stay here.
const check = createCheck({ state: () => state, save, render, open: openScreen, tab: () => tab, root: () => root, nudge, newId: () => newId(), drafts, todayKey, esc, fmt });
// On Sundays the weekly reset takes its place.
const week = createWeek({ state: () => state, save, open: openScreen, root: () => root, newId: () => newId(), todayKey, evening: check.evening, esc, fmt });
const checkCard = (first) => (week.on() ? week : check).card(first);
const row = createRow({ state: () => state, save, render, root: () => root, isDesk: () => DESK.matches, open: (name) => { tab = name; toTop = true; }, todayKey, newId: () => newId(), esc, fmt, hint: (k) => hintFor(k),
  checkStatus: () => check.status(), weekStatus: () => week.status(),
  parts: { get help() { return helpButton; }, sync: () => `<p class="t13-sync">${esc(syncNote)}</p>`, due: () => checkCard(true), check: checkCard, restart: () => restartNote(todayKey()), startRow: (key, it) => check.startRow(key, it),
    scoreboard: () => scoreboard(T.progress(state, todayKey()), todayKey()), tactics: (day) => tacticsBlock(todayKey(), day), coming: () => comingUp(todayKey()), parked: () => parkedBlock(true) } });
// The cards (goals, vision, crests, entries) come from another box. Several changes at once are drawn once.
let cardsT = null, heardCloud = false;
function cardsChanged() {
  clearTimeout(cardsT);
  cardsT = setTimeout(() => { settle(); render(true); });
}
const settle = () => row.sync(heardCloud && storeKey === 'thirteen-' + store.uid);

// ── storage ──
function loadLocal() {
  try { return T.merge(T.emptyState(), JSON.parse(localStorage.getItem(storeKey))); }
  catch { return T.emptyState(); }
}
function saveLocal() {
  try { localStorage.setItem(storeKey, JSON.stringify(state)); }
  catch (e) { console.warn('Thirteen could not save on this device:', e); }
}
function save() {
  saveLocal();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(push, 600);
}
async function push() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!cloud) return;
  const { db, ref, runTransaction } = cloud, mine = state;
  // The server copy is read and merged inside the write. Offline it fails and is tried again later.
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      tx.set(ref, T.merge(snap.exists() ? snap.data() : null, mine));
    });
    setNote('');
  } catch (e) {
    console.warn('Thirteen sync failed:', e);
    setNote('Not syncing (' + (e.code || 'error') + '). Saved on this device only.');
  }
}
function setNote(text) {
  if (text === syncNote) return;
  syncNote = text;
  const el = root?.querySelector('.t13-sync');
  if (el) el.textContent = text;
}

export function connectUser({ db, uid, doc, runTransaction, onSnapshot }) {
  // Already on screen, and maybe being used, since before sign-in answered: nothing is closed.
  // What another window saved on this device since is added.
  const same = storeKey === 'thirteen-' + uid && !cloud;
  if (!same) disconnectUser(storeKey === 'thirteen-' + uid);
  storeKey = 'thirteen-' + uid;
  try { localStorage.setItem('thirteen-uid', uid); } catch { /* storage full: sign-in still works */ }
  state = same ? T.merge(loadLocal(), state) : loadLocal();
  const ref = doc(db, 'users', uid, 'thirteen', 'state');
  cloud = { ref, db, runTransaction, unsub: null };
  cloud.unsub = onSnapshot(ref, (snap) => {
    // An offline cache saying "no document" is not news; wait for the server before writing.
    if (!snap.exists() && snap.metadata?.fromCache) return;
    const remote = T.clean(snap.exists() ? snap.data() : null);
    state = T.merge(state, remote);
    saveLocal();
    setNote(''); heardCloud = true;
    if (!T.same(state, remote)) save();
    settle();
    render(true);
  }, (e) => {
    console.warn('Thirteen sync failed:', e);
    setNote('Not syncing (' + (e.code || 'error') + '). Saved on this device only.');
  });
  render(same);
}
// same: the account whose copy was already on screen has just signed in, so the tab you opened meanwhile stays.
export function disconnectUser(same = false) {
  if (saveTimer) push();
  heardCloud = false; if (!same) row.forget();
  cloud?.unsub?.();
  cloud = null;
  undo = null;
  some = null; panelOpen = false; back = ''; areasOff.clear(); entry = null;
  check.forget();
  week.forget();
  state = T.emptyState();
  storeKey = 'thirteen';
}
export const exportData = () => state;
export function importData(data) {
  if (!data || typeof data !== 'object') return;      // a backup from before the 13 weeks leaves them as they are
  state = T.restore(state, data, Date.now());
  undo = null; entry = null; closePanel();
  for (const k of Object.keys(drafts)) delete drafts[k];
  save();
  render();
}

// ── shared pieces ──
const hintFor = (k) => (hint?.k === k ? `<p class="t13-hint" role="status">${esc(hint.text)}</p>` : '');
// A press that cannot do anything yet says why and puts the cursor where the answer goes.
function nudge(k, text, focus) {
  hint = { k, text };
  render();
  root.querySelector(`[data-k="${focus}"]`)?.focus();
  return false;
}
const goalOptions = (goals, cur) => `<option value="">No goal</option>${goals.map((g) => `<option value="${esc(g.id)}"${g.id === cur ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}`;

function parkedBlock(plain) {
  const checkpoint = [28, 56, 91].map((d) => T.keyAt(state, d - 1)).find((d) => d >= todayKey());
  return `<section class="t13-park">
    <h2>${plain ? 'Parking box' : 'Parked until the next checkpoint'}</h2>
    ${plain ? `<p class="t13-muted">Drop ideas here so they stop distracting you.${checkpoint ? ` Look at them again on ${fmt(checkpoint, { day: 'numeric', month: 'long' })}.` : ''}</p>` : ''}
    <form data-form="park"><input type="text" name="t" data-k="park" placeholder="Brain dump here" aria-label="Brain dump" maxlength="200" autocomplete="off"><button type="submit">Park</button></form>${hintFor('park')}
    <ul>${T.parkedList(state).map((p) => `<li><span>${esc(p.t)}</span><button type="button" data-act="unpark" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.t)}">Remove</button></li>`).join('')}</ul>
  </section>`;
}

function restartNote(today) {
  const q = T.quietDays(state, today);
  if (q < 2) return '';
  return `<p class="t13-restart"><b>Start again here.</b> One must-do is enough. Nothing to catch up${q >= 7 ? '; make this week’s steps smaller' : ''}.</p>`;
}

const helpButton = '<button type="button" class="t13-help" data-act="help" data-k="help" aria-label="What is on this screen?">?</button>';

// ── the week's tactics: picked once a week, pulled onto a day when you do them ──
function tacticsBlock(today, sel) {
  const sunday = T.weekStart(sel), current = T.weekStart(today), now = sunday === current, week = T.weekInfo(state, sel);
  const list = T.tacticsFor(state, sunday), goals = T.goalList(state), onToday = T.dayItems(state, today).map((it) => it.w);
  const left = now ? T.tacticsFor(state, T.addDays(sunday, -7)).filter((t) => !t.done && !onToday.includes(t.id)) : [];
  const area = (t) => { const g = goals.find((x) => x.id === t.g); return g ? ` <small>${esc(g.name)}</small>` : ''; };
  const row = (t) => `<li><span>${esc(t.t)}${area(t)}</span>${t.done ? '<em>Done ✓</em>' : !now ? '' : onToday.includes(t.id) ? '<em>On today</em>' : `<button type="button" data-act="pull" data-id="${esc(t.id)}" data-k="pull-${esc(t.id)}" aria-label="Do today: ${esc(t.t)}">Do today</button>`}${
    sunday >= current && !t.done ? `<button type="button" data-act="droptactic" data-id="${esc(t.id)}" aria-label="Remove ${esc(t.t)}">×</button>` : ''}</li>`;
  return `<section class="t13-tactics"><h2 tabindex="-1">${now ? 'This week’s tactics' : 'Tactics for that week'}</h2>
    <p class="t13-muted">${week ? `${week.name} week: aim for about ${week.aim}. ` : ''}${list.length ? `${list.filter((t) => t.done).length} of ${list.length} done.` : 'Small finishable jobs that move a goal.'}</p>
    ${list.length ? `<ul>${list.map(row).join('')}</ul>` : ''}
    ${left.map((t) => `<button type="button" class="t13-carry" data-act="bring" data-id="${esc(t.id)}">Left from last week: ${esc(t.t)}. Bring it here</button>`).join('')}
    ${sunday >= current && list.length < T.MAX_TACTICS ? `<form data-form="tactic" data-week="${sunday}"><input type="text" name="t" data-k="tt" placeholder="Start with a verb" aria-label="New tactic" maxlength="200" autocomplete="off">
      ${goals.length ? `<select name="g" data-k="tg" aria-label="Goal for the new tactic">${goalOptions(goals, '')}</select>` : ''}<button type="submit">Add</button></form>` : ''}${hintFor('tactic')}
  </section>`;
}

// ── the scoreboard: one card per goal, readable in five seconds ──
const plainNumber = (v) => String(Math.round(v * 100) / 100);
function scoreCard(g, s, today) {
  const { drive: d, result: r } = s, unit = g.unit ? ' ' + esc(g.unit) : '';
  const word = !s.live ? '' : d ? (!d.target ? 'Vacation week' : d.n >= d.target ? 'Done this week' : d.ok ? 'On track' : `${d.target - d.n} left this week`) : r.ok === null ? 'Not measured yet' : r.ok ? 'On track' : 'Needs a step';
  const driver = d ? `<div class="t13-drive"><b>${d.n}<small> of ${d.target}</small></b><span>${esc(g.drive)}</span>
      <button type="button" data-act="drive" data-by="-1" data-id="${esc(g.id)}" data-k="du-${esc(g.id)}" aria-label="Take one back: ${esc(g.drive)}"${d.today ? '' : ' disabled'}>−</button>
      <button type="button" class="t13-plus" data-act="drive" data-by="1" data-id="${esc(g.id)}" data-k="dr-${esc(g.id)}" aria-label="Did it: ${esc(g.drive)}">+1</button></div>
    <div class="t13-weeks" role="img" aria-label="${d.weeks.filter((w) => w === 'hit').length} weeks reached so far">${d.weeks.map((w, i) => `<i class="${w}" title="Week ${i + 1}"></i>`).join('')}</div>`
    : `<button type="button" data-act="scoregoal" data-id="${esc(g.id)}" data-k="nodrive-${esc(g.id)}">Choose the weekly action that drives it</button>`;
  const said = r.kind === 'steps' ? `${r.now} of ${g.total} steps`
    : `${plainNumber(r.now)}${unit} ${T.lastMark(state, g.id, today) ? 'now' : 'at the start'}, going to ${plainNumber(g.to)}${unit}`;
  const measure = r.kind === 'measure' ? `<form data-form="mark" data-id="${esc(g.id)}"><input type="number" step="any" name="v" data-k="mk-${esc(g.id)}" placeholder="${r.stale ? 'Time to measure' : 'New number'}" aria-label="Today’s number for ${esc(g.title)}"><button type="submit">Save</button></form>${hintFor('mark-' + g.id)}` : '';
  return `<article class="t13-score${s.live && s.ok ? ' ok' : ''}"><div class="t13-between"><small>${esc(g.name)}</small><strong>${word}</strong></div><h3>${esc(g.title)}</h3>${g.why ? `<p class="t13-muted">${esc(g.why)}</p>` : ''}
    ${driver}${s.live && s.ok === false && g.ifthen ? `<p class="t13-ifthen">${esc(g.ifthen)}</p>` : ''}
    <div class="t13-result"><div style="width:${Math.round(r.share * 100)}%"></div>${s.live && r.should ? `<i style="left:${Math.round(r.should * 100)}%"></i>` : ''}</div>
    <p class="t13-muted">${said}</p>${measure}</article>`;
}
function scoreboard(p, today) {
  if (!p.goals.length) return '';
  const all = p.goals.map((g) => [g, T.score(state, g, today)]), live = all[0][1].live;
  const judged = all.filter(([, s]) => s.ok !== null);
  const head = live ? (judged.length ? `${judged.filter(([, s]) => s.ok).length} of ${judged.length} on track` : 'Nothing measured yet') : p.index < 0 ? T.paceText(p) : 'Cycle finished';
  return `<section class="t13-board"><div class="t13-between"><h2>Scoreboard</h2><b>${head}</b></div>
    <div class="t13-scores">${all.map(([g, s]) => scoreCard(g, s, today)).join('')}</div></section>`;
}

function comingUp(today) {
  const next = T.duties(state, today, T.addDays(today, T.DAYS - 1)).filter((d) => d.kind !== 'commitment' && !d.cont).slice(0, 3);
  return `<section class="t13-coming"><h2>Coming up</h2>${next.map((d) => {
    const n = T.diffDays(today, d.date);
    const row = `<span>${esc(d.title)}${d.of ? ` (for ${esc(d.of)})` : ''}</span><em>${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}</em>`;
    return `<button type="button" class="t13-row" data-act="lrday" data-v="${d.date}" data-k="cu-${esc(d.id || d.title)}-${d.date}">${row}</button>`;
  }).join('') || '<p class="t13-muted">Nothing plotted.</p>'}</section>`;
}

// ── dates, vacation and duties ──
function setupView() {
  const s = state.settings;
  const mine = Object.entries(state.duties).filter(([, d]) => !d.gone).sort((a, b) => (a[1].date < b[1].date ? -1 : 1));
  return `<div class="t13 t13-light t13-setup">
    <div class="t13-between"><h2>Dates and duties</h2><button type="button" class="t13-btn" data-act="tab" data-tab="home">Back</button></div>
    <h2>Cycle and vacation</h2>
    <form data-form="dates" class="t13-goalform">
      <label>Cycle starts (a Sunday)<input type="date" name="start" value="${s.start}" data-k="start" required></label>
      <label>Vacation from<input type="date" name="awayFrom" value="${s.awayFrom}" data-k="from"></label>
      <label>Vacation to<input type="date" name="awayTo" value="${s.awayTo}" data-k="to"></label>
      <button type="submit">Save dates</button>${hintFor('dates')}
    </form>
    <h2>Duties</h2>
    <p class="t13-muted">Draft report (5th working day) and final report (9th) are added for you. Public holidays after 1 January are not allowed for. For repeats and preparation, use Plan in the menu.</p>
    <form data-form="duty" class="t13-goalform">
      <label class="wide">Duty<input type="text" name="title" data-k="dt" placeholder="Preaching" maxlength="60" required></label>
      <label>Date<input type="date" name="date" data-k="dd" required></label>
      <button type="submit">Add duty</button>${hintFor('duty')}
    </form>
    <ul class="t13-duties">${mine.map(([id, d]) => `<li><span>${areaTag(d.area)}${esc(d.title)}, ${fmt(d.date, { day: 'numeric', month: 'long', year: 'numeric' })}${d.repeat ? '. ' + T.REPEATS[d.repeat] : ''}</span><button type="button" data-act="dropduty" data-id="${esc(id)}">Remove</button></li>`).join('')}</ul>
    <p class="t13-sync">${esc(syncNote)}</p>
  </div>`;
}

// ── PC: Plan, the quarter on one page. Rows are weeks, Sunday to Saturday; this is also the A4 sheet. ──
const FIT = 4;               // entries that fit in one printed square
const blankEntry = (date) => ({ id: '', title: '', kind: 'event', area: '', date, time: '', end: '', repeat: '', on: [], until: '', cost: '', why: '', prep: [], occ: '', moveto: '', cr: [] });
let entry = null;            // what is in the form, kept here so a redraw never loses it
let trayN = 0;               // 0 is this cycle, 1 the 13 weeks after it
let planMode = 'dates';      // dates | year (the linear year) | energy | table
let panelOpen = false;       // linear year: the form floats over the page, only when asked for
let some = null;             // { id, m, t, area }: the Sometime line being written, instead of the date form
let back = '';               // data-k of what opened the form, so closing it gives the keyboard its place back
const areasOff = new Set();  // linear year: areas switched off, 'none' is entries with no area
let yearN = 0;               // 0 is the year this cycle is in
let areaFilter = '';         // '' is every area, 'none' is entries with no area
let tableWeek = null;        // Sunday of the week table; null follows today
let blankPaper = false;      // the next print is an empty sheet to fill in by pen
let panelTop = false;        // another entry was opened: show its form from the top
let undo = null;             // { map, id, prev, text }: the last removal, skip or move

function readEntry(form) {
  const data = new FormData(form), v = Object.fromEntries(data);
  for (const k of ['title', 'kind', 'area', 'date', 'time', 'end', 'repeat', 'until', 'moveto', 'cost', 'why']) entry[k] = v[k] || '';
  entry.on = data.getAll('on').map(Number); entry.cr = data.getAll('cr');
  entry.prep = entry.prep.map((_, i) => ({ t: v['pt' + i] || '', n: Math.min(T.MAX_LEAD, Math.max(0, Math.round(+v['pn' + i]) || 0)) }));
}
const areaTag = (key) => { const a = T.AREAS[key]; return a ? `<b class="t13-tag" style="--area:${a.color}" title="${a.name}">${a.tag}</b> ` : ''; };
const shown = (d) => !areaFilter || (areaFilter === 'none' ? !d.area : d.area === areaFilter);
const trayDates = () => { const from = T.addDays(state.settings.start, trayN * T.DAYS); return [from, T.addDays(from, T.DAYS - 1)]; };
const trayOf = (key) => Math.min(8, Math.max(-8, Math.floor(T.dayIndex(state, key) / T.DAYS)));
const dayName = (key) => fmt(key, { weekday: 'short', day: 'numeric', month: 'short' });
const byDay = (list) => list.reduce((by, d) => { (by[d.date] ||= []).push(d); return by; }, {});

// Removing never asks first: the undo bar is the safety net.
function remove(map, id) {
  const prev = T.removeRecord(state, map, id, Date.now());
  if (!prev) return;
  undo = { map, id, prev, text: `Removed “${prev.title || prev.t}”.` };
  save();
}
function changeOne(to, word) {
  const { id, occ } = entry, prev = T.setOccurrence(state, id, occ, to, Date.now());
  if (!prev) return;
  undo = { map: 'duties', id, prev, text: `${word} “${prev.title}” of ${dayName(occ)}${to ? ' to ' + dayName(to) : ''}.` };
  entry = null;
  save();
}
const undoBar = () => (undo ? `<div class="t13-undo t13-noprint" role="status"><span>${esc(undo.text)}</span><button type="button" data-act="undo" data-k="undo">Undo</button><button type="button" data-act="undoclose" aria-label="Close this message">×</button></div>` : '');

// One entry, as a button if it was typed in and as plain text if it was added for you.
function planEntry(d, cls) {
  const label = `${d.time ? d.time + ' ' : ''}${d.title}`, area = T.AREAS[d.area];
  const tip = esc(`${label}${d.of ? `, for ${d.of}` : ''}${area ? `, ${area.name}` : ''}`);
  const body = `${area ? `<b>${area.tag}</b> ` : ''}${esc(label)}`, style = area ? ` style="--area:${area.color}"` : '';
  cls += ` ${d.kind}${area ? ' area' : ''}`;
  return d.id ? `<button type="button" class="${cls}" data-act="planopen" data-id="${esc(d.id)}" data-day="${d.orig}" title="${tip}" aria-label="${tip}"${style}>${body}</button>`
    : `<span class="${cls}" title="${tip}, added for you"${style}>${body}</span>`;
}

// The quarter on one page. Rows are weeks, Sunday to Saturday; this is also the A4 sheet.
function planSheet(today) {
  const [from, to] = trayDates(), all = byDay(blankPaper ? [] : T.duties(state, from, to)), hidden = [];
  let cells = '<div class="ph"></div>' + T.WEEKDAYS.map((d) => `<div class="ph">${d}</div>`).join('');
  for (let w = 0; w < T.WEEKS; w++) {
    const week = Array.from({ length: 7 }, (_, k) => T.addDays(from, w * 7 + k));
    const busy = T.isBusy(week.flatMap((key) => all[key] || []));
    const cls = `${w && w % 4 === 0 ? ' block' : ''}${w === 12 ? ' last' : ''}${busy ? ' busy' : ''}`;
    cells += `<div class="pw${cls}"><b>${w + 1}</b><span>${w === 12 ? 'Review' : T.WEEK_TYPES[w % 4].name}</span>${busy ? '<em>BUSY</em>' : ''}</div>`;
    week.forEach((key, k) => {
      const list = (all[key] || []).filter(shown), n = +key.slice(8);
      const fit = list.length > FIT ? FIT : list.length;
      if (list.length > fit) hidden.push(`${dayName(key)}: ${list.slice(fit).map((d) => d.title).join(', ')}`);
      const more = list.length > fit ? `<i>+${list.length - fit}</i>` : '';
      cells += `<div class="pd${cls}${!blankPaper && key === today ? ' now' : ''}${!blankPaper && T.isAway(state, key) ? ' away' : ''}${entry.date === key ? ' picked' : ''}" data-act="planday" data-day="${key}"><button type="button" class="pn" data-act="planday" data-day="${key}" data-k="pd-${key}" aria-label="${fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })}">${n === 1 || (!w && !k) ? `<b>${n} ${fmt(key, { month: 'short' })}</b>` : n}</button>${more}${list.slice(0, fit).map((d) => planEntry(d, 'pe')).join('')}</div>`;
    });
  }
  const only = !blankPaper && areaFilter ? `<p class="pmore"><b>Showing only: ${areaFilter === 'none' ? 'entries with no area' : T.AREAS[areaFilter].name}</b></p>` : '';
  return `<section class="t13-plan"><header><h2>Baker’s: ${fmt(from, { day: 'numeric', month: 'long' })} to ${fmt(to, { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
    <span class="t13-noprint"><button type="button" data-act="traymove" data-n="-1" data-k="tprev" aria-label="Previous 13 weeks">‹</button><button type="button" data-act="traymove" data-n="1" data-k="tnext" aria-label="Next 13 weeks">›</button></span></header>
    ${only}<div class="pg">${cells}</div>
    ${hidden.length ? `<p class="pmore">Did not fit: ${esc(hidden.join('; '))}</p>` : ''}
    <p class="pk">${Object.entries(T.KINDS).map(([k, v]) => `<span class="pe ${k}">${v}</span>`).join('')}<span class="pe prep">Preparation</span></p>
    <p class="pk">${Object.values(T.AREAS).map((a) => `<span class="pe area" style="--area:${a.color}"><b>${a.tag}</b> ${a.name}</span>`).join('')}</p>
    <p class="pnote">BUSY: two or more events or deadlines in the week. Weekly repeats are not counted.</p></section>`;
}

// The phone has no room for the grid, so the same quarter is a list by week.
function planList(today) {
  const [from, to] = trayDates(), first = !trayN && today < from ? today : from;
  const all = T.duties(state, first, to), weeks = [];
  for (let s = T.weekStart(first); s <= to; s = T.addDays(s, 7)) {
    const inWeek = all.filter((d) => T.weekStart(d.date) === s), list = inWeek.filter(shown).filter((d) => !d.cont);
    if (!list.length) continue;
    const info = T.weekInfo(state, s);
    weeks.push(`<section class="${T.isBusy(inWeek) ? 'busy' : ''}"><h3>${info ? `Week ${info.n}, ` : ''}${fmt(s, { day: 'numeric', month: 'short' })}${T.isBusy(inWeek) ? ' <em>BUSY</em>' : ''}</h3>
      ${list.map((d) => `<div><span>${dayName(d.date)}</span>${planEntry(d, 'pl')}</div>`).join('')}</section>`);
  }
  return `<div class="t13-agenda t13-noprint"><div class="t13-between"><h2>${fmt(from, { day: 'numeric', month: 'short' })} to ${fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}</h2>
    <span><button type="button" data-act="traymove" data-n="-1" data-k="aprev" aria-label="Previous 13 weeks">‹</button> <button type="button" data-act="traymove" data-n="1" data-k="anext" aria-label="Next 13 weeks">›</button></span></div>${weeks.join('') || '<p class="t13-muted">Nothing in these weeks.</p>'}</div>`;
}

// What is on the day that was clicked, including anything too crowded to show in its square.
function dayList() {
  if (!entry.date || entry.id) return '';
  const list = T.duties(state, entry.date, entry.date).filter((d) => planMode === 'year' || shown(d));   // the year has its own area switches
  return list.length ? `<div class="t13-onday"><h3>On ${dayName(entry.date)}</h3>${list.map((d) => planEntry(d, 'pl')).join('')}</div>` : '';
}

function oneRound(x) {
  const d = state.duties[x.id];
  if (!d?.repeat) return '';
  const changed = Object.entries(d.ex || {});
  const one = x.occ ? `<h3>Only the one of ${dayName(x.occ)}</h3><div class="pbtns"><button type="button" data-act="skip">Skip it</button></div>
    <div class="two"><label>Or move it to<input type="date" name="moveto" data-k="moveto" value="${x.moveto}"></label><button type="button" data-act="moveone">Move</button></div>${hintFor('occ')}` : '';
  const list = changed.length ? `<ul class="t13-duties">${changed.map(([orig, to]) => `<li><span>${dayName(orig)}: ${to ? 'moved to ' + dayName(to) : 'skipped'}</span><button type="button" data-act="putback" data-day="${orig}">Put back</button></li>`).join('')}</ul>` : '';
  return `<div class="occ">${one}${list}<p class="t13-muted">The fields above change every one.</p></div>`;
}

// ── the linear year ──
// Look: Nick Milo's Linear Calendar, chosen for this app. A row per month, a column per day. Shape and colour
// both say the area, so black-and-white paper loses nothing.
const MARKS = {
  faith: ['#5b2e91', '#bc8cff', 'M6 1 11.5 11H.5Z'], family: ['#d81e5b', '#ff9f45', 'M1 1h10v10H1Z'],
  health: ['#1b8f4d', '#5fe0c0', 'M6 11 1.2 6.1A2.9 2.9 0 0 1 6 2.8a2.9 2.9 0 0 1 4.8 3.3Z'], work: ['#4b2e91', '#25a9e0', 'M6 .8a5.2 5.2 0 1 1 0 10.4A5.2 5.2 0 0 1 6 .8Z'],
  build: ['#b45309', '#ffcf34', 'M6 .2 11.8 6 6 11.8.2 6Z'], none: ['#6b7280', '#aab0bb', 'M1 4h10v4H1Z'],
};
const markOf = (area) => (MARKS[area] ? area : 'none');
const markSvg = (area) => `<svg class="mk" viewBox="0 0 12 12" aria-hidden="true"><path d="${MARKS[markOf(area)][2]}" fill="url(#mk-${markOf(area)})"/></svg>`;
const markDefs = () => `<svg class="mkdefs" aria-hidden="true"><defs>${Object.entries(MARKS).map(([k, [a, b]]) => `<linearGradient id="mk-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join('')}</defs></svg>`;
const lineStyle = (area) => `--g1:${MARKS[markOf(area)][0]};--g2:${MARKS[markOf(area)][1]}`;
const ROUTINE_KEY = 'thirteen-routine';
const BYDAY_KEY = 'thirteen-byday';
// Day names unless this device was switched to dates: Baker's weeks run Sunday to Saturday.
const byName = () => { try { return localStorage.getItem(BYDAY_KEY) !== '0'; } catch { return true; } };
// Weekly repeats show unless switched off; preparation and the month-end reports only when asked for.
const WEEKLY_KEY = 'thirteen-weekly';
const showWeekly = () => { try { return localStorage.getItem(WEEKLY_KEY) !== '0'; } catch { return true; } };
const isWeekly = (x) => !!x.id && x.kind !== 'prep';
const showRoutine = () => { try { return localStorage.getItem(ROUTINE_KEY) === '1'; } catch { return false; } };

function linearSeg(x, shift, m) {
  const when = x.day === x.end ? dayName(x.day) : `${dayName(x.day)} to ${dayName(x.end)}`, tip = esc(`${x.title}, ${when}${T.AREAS[x.area] ? ', ' + T.AREAS[x.area].name : ''}`);
  const label = x.name ? `<span class="nm">${esc(x.title)}</span>` : '', run = x.day !== x.end;
  const bar = run ? `${x.head ? markSvg(x.area) : '<i class="stub"></i>'}${x.name === 'in' ? label : ''}<i class="ln"></i>${x.tail ? markSvg(x.area) : ''}${x.name === 'in' ? '' : label}` : markSvg(x.area) + label;
  return `<button type="button" class="ls ${run ? 'run' : 'one'} n-${x.name || 'off'}${x.head ? ' head' : ' cont'}${x.tail ? ' tail' : ''}${x.room === undefined ? '' : ' cut'}" style="grid-column:${x.a + shift + 1}/${x.b + shift + 2};grid-row:${x.lane + 2};--n:${x.b - x.a + 1};${x.room === undefined ? '' : `--room:${x.room};`}${lineStyle(x.area)}" data-k="ls-${esc(x.id)}-${x.orig}-${m}" data-act="planopen" data-id="${esc(x.id)}" data-day="${x.orig}" title="${tip}" aria-label="${tip}">${bar}</button>`;
}
function linearSheet(today) {
  const year = +T.yearNow(state, todayKey()) + yearN, weekly = showWeekly() && !blankPaper, prep = showRoutine() && !blankPaper, routine = weekly || prep;
  const months = T.linearYear(blankPaper ? T.emptyState() : state, year, [...areasOff], byName()), cols = T.yearCols(byName());
  // Paper: one A4 page however full the year is. Heights in mm, and everything shrinks together when they add up to more.
  const tall = months.reduce((sum, mo) => sum + Math.max(4.4 + (routine ? 2.6 : 0) + 3.4 * Math.max(1, mo.lanes) + .6, 1.4 + 4 * mo.some.length), 0);
  const tabDay = today.startsWith(year + '-') ? today : year + '-01-01';
  const rows = months.map((mo) => {
    const long = fmt(mo.m + '-01', { month: 'long' }), name = long.slice(0, 3);
    const cells = Array.from({ length: cols }, (_, c) => {
      const i = c - mo.shift;
      if (i < 0 || i >= mo.days) return `<div class="ld nil" style="grid-column:${c + 2}"></div>`;
      const key = `${mo.m}-${String(i + 1).padStart(2, '0')}`, small = (mo.small[i + 1] || []).filter((x) => (isWeekly(x) ? weekly : prep));
      return `<button type="button" tabindex="${key === tabDay ? 0 : -1}" data-k="ld-${key}" class="ld${T.dateOf(key).getDay() % 6 ? '' : ' we'}${!blankPaper && key === today ? ' now' : ''}${panelOpen && !some && entry.date === key ? ' picked' : ''}" style="grid-column:${c + 2}" data-act="planday" data-day="${key}" aria-label="${fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })}"${small.length ? ` title="${esc(small.map((x) => x.title).join(', '))}"` : ''}><b>${i + 1}</b>${small.length ? `<span class="sm">${small.slice(0, 3).map((x) => markSvg(x.area)).join('')}${small.length > 3 ? '<i>+</i>' : ''}</span>` : ''}</button>`;
    }).join('');
    const side = blankPaper ? '' : `${mo.some.map((x) => `<button type="button" class="sch${x.off ? ' off' : ''}" data-k="so-${esc(x.id)}" data-act="someopen" data-id="${esc(x.id)}" title="${esc(x.t)}">${markSvg(x.area)}<span>${esc(x.t)}</span></button>`).join('')}<button type="button" class="add t13-noprint" data-act="someadd" data-m="${mo.m}" data-k="some-${mo.m}" aria-label="Add something for sometime in ${long}">+ Sometime</button>`;
    return `<div class="lm${routine ? ' routine' : ''}" style="--lanes:${Math.max(1, mo.lanes)}"><h3 class="lmn">${name}</h3>${cells}${mo.segs.map((x) => linearSeg(x, mo.shift, mo.m)).join('')}<div class="some">${side}</div></div>`;
  }).join('');
  // The marks are too small for names, so each weekly repeat is named once, above the months.
  const ids = new Set(months.flatMap((mo) => Object.values(mo.small).flat().filter(isWeekly).map((x) => x.id)));
  const names = weekly && ids.size ? `<div class="lweek" aria-label="Weekly repeats"><b>Every week</b>${[...ids].map((id) => { const d = state.duties[id]; return `<button type="button" data-act="planopen" data-id="${esc(id)}" data-k="lw-${esc(id)}">${markSvg(d.area)}<span>${esc(d.title)}</span><small>${howOften(d).replace(/^Every (?=(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\b)/, '')}</small></button>`; }).join('')}</div>` : '';
  const strip = names ? 5 * Math.ceil(ids.size / 4) + 2 : 0;      // mm of paper the names take, four to a line at most
  return `<section class="t13-lin" aria-label="The year ${year}">${markDefs()}<h2 class="lprint">${year}</h2>${names}<div class="lin-scroll"><div class="lin-grid${byName() ? ' byday' : ''}" style="--cols:${cols};--strip:${strip}mm;--k:${Math.min(1, (172 - strip) / tall).toFixed(3)}"><div class="lm heads">${byName() ? Array.from({ length: cols }, (_, c) => `<span class="wd${c % 7 % 6 ? '' : ' we'}" style="grid-column:${c + 2}">${T.WEEKDAYS[c % 7]}</span>`).join('') : ''}<span class="sl">Sometime</span></div>${rows}</div></div></section>`;
}
function someForm() {
  const months = Array.from({ length: 12 }, (_, i) => `${some.m.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`);
  const pick = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
  return `<form data-form="some" class="t13-planform"><h2>Sometime in ${fmt(some.m + '-01', { month: 'long' })}</h2>
    <p class="t13-muted">For what belongs in a month but has no date yet.</p>
    <label>What is it?<input type="text" name="t" value="${esc(some.t)}" maxlength="60" required autocomplete="off"></label>
    <div class="two"><label>Month<select name="m">${months.map((m) => pick(m, fmt(m + '-01', { month: 'long' }), some.m)).join('')}</select></label>
    <label>Area<select name="area">${pick('', 'No area', some.area)}${Object.entries(T.AREAS).map(([k, a]) => pick(k, a.name, some.area)).join('')}</select></label></div>
    ${some.id ? '<button type="button" data-act="somedate">Give it a date</button>' : ''}
    <div class="pfoot">${hintFor('some')}<div class="pbtns"><button type="submit">${some.id ? 'Save' : 'Add'}</button><button type="button" data-act="panelclose">Cancel</button>${some.id ? `<button type="button" data-act="somedrop" data-id="${esc(some.id)}">Remove</button>` : ''}</div></div></form>`;
}
function linearView(today, sync) {
  const year = +T.yearNow(state, todayKey()) + yearN;
  const mode = (key, label) => `<button type="button" data-act="planmode" data-mode="${key}" data-k="pm-${key}" aria-pressed="${planMode === key}">${label}</button>`;
  const cat = (key, label) => `<button type="button" class="cat${areasOff.has(key) ? ' off' : ''}" data-act="areaoff" data-area="${key}" data-k="cat-${key}" aria-pressed="${!areasOff.has(key)}" title="${areasOff.has(key) ? 'Show' : 'Hide'} ${label}">${markSvg(key)}${label}</button>`;
  const head = `<header class="lhead t13-noprint"><span class="motif" aria-hidden="true">${markSvg('work')}<i></i>${markSvg('family')}</span><h1>Year plan</h1>
    <span class="yr"><button type="button" data-act="yearmove" data-n="-1" data-k="yprev" aria-label="Previous year">‹</button><b>${year}</b><button type="button" data-act="yearmove" data-n="1" data-k="ynext" aria-label="Next year">›</button></span>
    <span class="modes">${mode('dates', 'Dates')}${mode('year', 'Year')}${mode('energy', 'Energy')}${mode('table', 'Week table')}</span>
    <span class="tools"><button type="button" data-act="lineadd" data-k="lineadd">Add a date</button><button type="button" data-act="print" data-k="pprint">Print</button><button type="button" data-act="printblank" data-k="pblank">Print blank</button>${helpButton}</span></header>`;
  const cats = `<div class="lcats t13-noprint" role="group" aria-label="Show or hide an area"><span>Areas</span>${Object.entries(T.AREAS).map(([k, a]) => cat(k, a.name)).join('')}${cat('none', 'No area')}
    <span class="arr" role="group" aria-label="Arrange the days">${[['0', 'By date'], ['1', 'By day name']].map(([v, label]) => `<button type="button" data-act="arrange" data-v="${v}" data-k="arr-${v}" aria-pressed="${byName() === (v === '1')}">${label}</button>`).join('')}</span>
    <span class="rt"><button type="button" class="cat link" data-act="weekly" data-k="weekly" aria-pressed="${showWeekly()}">${showWeekly() ? 'Hide' : 'Show'} weekly repeats</button><button type="button" class="cat link" data-act="routine" data-k="routine" aria-pressed="${showRoutine()}">${showRoutine() ? 'Hide' : 'Show'} preparation and reports</button></span></div>`;
  const panel = panelOpen ? `<aside class="t13-side2 lpanel t13-noprint" tabindex="-1" aria-label="Add or change"><button type="button" class="lclose" data-act="panelclose" aria-label="Close">×</button>${some ? someForm() : planForm(today) + dayList()}</aside>` : '';
  return `<div class="t13 t13-light t13-linear">${head}${cats}${linearSheet(today)}${sync}${panel}</div>`;
}

// The energy view, also a year on one page. Columns are weekdays, rows are weeks, so a weekly commitment runs down its whole
// column. The full width of a column is one day's energy; each band is as wide as what it costs.
function howOften(d) {
  const on = (d.on?.length ? d.on : [T.dateOf(d.date).getDay()]).map((i) => T.WEEKDAYS[i]).join(', ');
  return { weekdays: 'Every weekday', week: `Every ${on}`, week2: `Every 2 weeks, ${on}`, week4: `Every 4 weeks, ${on}`, month: `Every month on day ${+d.date.slice(8)}`,
    monthday: `Every month on a ${fmt(d.date, { weekday: 'long' })}`, year: `Every year on ${fmt(d.date, { day: 'numeric', month: 'long' })}` }[d.repeat] || dayName(d.date);
}
const costText = (n) => (n ? `${n}% (${T.costLevel(n).name})` : 'No energy cost yet');
const areaStyle = (key) => (T.AREAS[key] ? `--area:${T.AREAS[key].color};` : '');
function yearSheet(today) {
  const year = +T.yearNow(state, todayKey()) + yearN, y = T.yearLoad(state, year, shown);
  const top = y.weekdays.indexOf(Math.max(...y.weekdays)), missing = y.list.filter((d) => !d.cost).length;
  const onDay = (wd) => y.list.filter((d) => (d.repeat === 'weekdays' ? wd % 6 : (d.repeat === 'week' || d.repeat === 'week2' || d.repeat === 'week4') && (d.on?.length ? d.on.includes(wd) : T.dateOf(d.date).getDay() === wd)));
  // "?" only when a cost is missing; a small load is not the same as none.
  const pct = (wd) => (y.weekdays[wd] ? y.weekdays[wd] + '%' : onDay(wd).some((d) => !d.cost) ? '?' : onDay(wd).length ? '&lt;1%' : '0%');
  let cells = '<div class="yh"></div>' + T.WEEKDAYS.map((name, wd) => `<div class="yh"><b>${name}</b><span class="ypc">${pct(wd)}</span>${onDay(wd).map((d) => `<span class="yn" style="${areaStyle(d.area)}">${esc(d.title)}</span>`).join('')}</div>`).join('');
  for (let s = T.weekStart(y.from); s <= y.to; s = T.addDays(s, 7)) {
    const week = Array.from({ length: 7 }, (_, k) => T.addDays(s, k)), first = week.find((key) => key.endsWith('-01') && key >= y.from && key <= y.to);
    const cls = first ? ' month' : '';
    cells += `<div class="ym${cls}">${first ? fmt(first, { month: 'short' }) : ''}</div>` + week.map((key) => {
      if (key < y.from || key > y.to) return `<div class="yd out${cls}"></div>`;
      const list = y.days[key] || [], load = list.reduce((a, x) => a + x.cost, 0);
      return `<div class="yd${cls}${key === today ? ' now' : ''}${load > 100 ? ' over' : ''}">${list.map((x) => `<i class="${x.cost ? '' : 'none'}" style="${areaStyle(x.area)}${x.cost ? `width:${(x.cost * 100) / Math.max(100, load)}%` : ''}" data-act="planopen" data-id="${esc(x.id)}" data-day="${x.orig}" title="${esc(`${dayName(key)}: ${x.title}, ${costText(x.cost)}. Whole day: ${load}%`)}"></i>`).join('')}</div>`;
    }).join('');
  }
  const only = areaFilter ? `Showing only ${areaFilter === 'none' ? 'entries with no area' : T.AREAS[areaFilter].name}. ` : '';
  const said = !y.list.length ? 'No commitments in this year yet. Add one, choose how often it comes round, and give it an energy cost.'
    : `${missing < y.list.length ? `${areaFilter ? 'These' : 'Commitments'} take <b>${y.average ? y.average + '%' : 'under 1%'}</b> of your energy on an average day. ${y.weekdays[top] ? `${T.WEEKDAYS_LONG[top]} is the fullest at <b>${y.weekdays[top]}%</b>. ` : ''}` : ''}${y.over ? `<b>${y.over} ${y.over === 1 ? 'day asks' : 'days ask'} for more than 100%.</b> ` : ''}${missing ? `${missing} ${missing === 1 ? 'has' : 'have'} no energy cost yet, so ${missing === 1 ? 'it is' : 'they are'} striped and not counted.` : ''}`;
  return `<section class="t13-year"><header class="t13-between"><h2>Commitments in ${year}</h2>
    <span class="t13-noprint"><button type="button" data-act="yearmove" data-n="-1" data-k="yprev" aria-label="Previous year">‹</button> <button type="button" data-act="yearmove" data-n="1" data-k="ynext" aria-label="Next year">›</button></span></header>
    <p class="ysay">${only}${said}</p>
    ${y.list.length ? `<p class="t13-muted">A full column is all your energy for that day. White space is ${areaFilter ? 'what is left before your other areas' : 'what you have left'}. The percentages are averages over the whole year.</p>
    <div class="yg" aria-hidden="true">${cells}</div>
    <h3>What each one takes</h3><ul class="yl">${y.list.map((d) => `<li><button type="button" data-act="planopen" data-id="${esc(d.id)}" data-k="yl-${esc(d.id)}" style="${areaStyle(d.area)}"><b>${esc(d.title)}</b><span>${howOften(d)}, ${d.count} ${d.count === 1 ? 'time' : 'times'} in ${year}</span><strong>${costText(d.cost)}</strong>${d.why ? `<em>Why: ${esc(d.why)}</em>` : ''}</button></li>`).join('')}</ul>` : ''}
    <p class="pnote">Shows anything that repeats, is a Commitment, or has an energy cost. Preparation and the two month-end reports are not counted.</p></section>`;
}

const costButtons = (cur) => T.COSTS.map((c) => `<button type="button" data-act="cost" data-n="${c.n}" data-k="cost-${c.n}" aria-pressed="${T.costLevel(+cur) === c}"><b>${c.name}, ${c.n}%</b><span>${c.text}</span></button>`).join('');

function planForm(today) {
  const x = entry, options = (map, cur) => Object.entries(map).map(([k, v]) => `<option value="${k}"${k === cur ? ' selected' : ''}>${v}</option>`).join('');
  const areas = { '': 'No area', ...Object.fromEntries(Object.entries(T.AREAS).map(([k, a]) => [k, `${a.name} (${a.tag})`])) };
  const late = x.date && x.date >= today ? x.prep.filter((p) => p.t.trim() && T.addDays(x.date, -p.n) < today).length : 0;
  const nothing = !Object.values(state.duties).some((d) => !d.gone);
  return `<form data-form="plan" class="t13-planform"><h2>${x.id ? 'Change this' : 'Add to the plan'}</h2>
    ${nothing && !x.id ? '<p class="t13-muted">Nothing added yet. Start with fixed dates: deadlines, events, time away.</p>' : ''}
    <label>What is it?<input type="text" name="title" value="${esc(x.title)}" maxlength="60" required autocomplete="off"></label>
    <div class="two"><label>Date<input type="date" name="date" value="${x.date}" required></label><label>Time, optional<input type="time" name="time" value="${x.time}"></label></div>
    <div class="two"><label>Type<select name="kind">${options(T.KINDS, x.kind)}</select></label><label>Area<select name="area">${options(areas, x.area)}</select></label></div>
    <fieldset class="crp"><legend>Which part of your life is it for?</legend>${defs}${store.crests().filter((c) => c.state !== 'want' || x.cr?.includes(c.id)).map((c) => `<label><input type="checkbox" name="cr" value="${esc(c.id)}"${x.cr?.includes(c.id) ? ' checked' : ''}>${chip(c, 20)}<span>${esc(c.n)}</span></label>`).join('')}</fieldset>
    <label>How often?<select name="repeat">${options(T.REPEATS, x.repeat)}</select></label>
    <fieldset class="days"><legend>On which days? None ticked means the same day as the date.</legend>${T.WEEKDAYS.map((n, i) => `<label><input type="checkbox" name="on" value="${i}"${x.on?.includes(i) ? ' checked' : ''}>${n}</label>`).join('')}</fieldset>
    <label class="until">Repeat until, optional<input type="date" name="until" value="${x.until}"></label>
    <label>Last day, only if it runs over several days<input type="date" name="end" value="${x.end}"></label>
    <h3>Energy cost</h3>
    <p class="t13-muted">How much of one day’s energy it takes. 100% is everything you have that day. Count getting ready, travel and recovery, not only the hours.</p>
    <div class="costs" role="group" aria-label="Energy cost">${costButtons(x.cost)}</div>
    <label>Or your own percentage<input type="number" name="cost" value="${x.cost || ''}" min="0" max="100" step="1" placeholder="None yet"></label>
    <label>Why that much?<input type="text" name="why" value="${esc(x.why)}" maxlength="140" autocomplete="off" placeholder="Two hours and the drive"></label>
    <h3>Preparation</h3>${x.prep.map((p, i) => `<div class="prow"><input type="text" name="pt${i}" value="${esc(p.t)}" maxlength="60" aria-label="Preparation ${i + 1}"><input type="number" name="pn${i}" value="${p.n}" min="0" max="${T.MAX_LEAD}" aria-label="Days before"><span>days before</span><button type="button" data-act="unprep" data-i="${i}" aria-label="Remove preparation ${i + 1}">×</button></div>`).join('')}
    <button type="button" data-act="addprep" data-k="addprep"${x.prep.length > 11 ? ' disabled' : ''}>Add preparation</button>
    ${late ? `<p class="t13-warn">${late === 1 ? 'One preparation date has' : late + ' preparation dates have'} already passed.</p>` : ''}
    ${x.id ? oneRound(x) : ''}
    <div class="pfoot">${hintFor('plan')}<div class="pbtns"><button type="submit">${x.id ? 'Save' : 'Add'}</button><button type="button" data-act="planclear">${x.id ? 'Cancel' : 'Clear'}</button>${x.id ? `<button type="button" data-act="dropduty" data-id="${esc(x.id)}">Remove</button>` : ''}</div></div></form>`;
}

// ── the week table ──
function tableSunday() {
  if (tableWeek) return tableWeek;
  const today = todayKey();
  return today < state.settings.start ? state.settings.start : T.weekStart(today);
}
function setLevel(id, patch) {
  const old = state.levels[id];
  if (!old || old.gone) return;
  const next = { ...old, ...patch, u: Math.max(Date.now(), old.u + 1) };
  if (!next.o) delete next.o;
  state.levels[id] = next;
  save();
}
function levelCell(sunday, row, l) {
  const where = `${T.LEVEL_ROWS[row]}, ${T.LEVELS[l - 1]}`;
  if (blankPaper) return `<div class="lvc"><div class="lines">${'<i></i>'.repeat(4)}</div></div>`;
  const items = T.levelItems(state, sunday, row, l).map((x) => `<div class="lvi"><textarea rows="1" class="t13-text" data-k="lvt-${esc(x.id)}" data-input="level" data-id="${esc(x.id)}" maxlength="120" aria-label="${where}">${esc(x.t)}</textarea><span class="lvp">${esc(x.t)}</span>
    <select data-k="lvo-${esc(x.id)}" data-change="owner" data-id="${esc(x.id)}" aria-label="Owner of ${esc(x.t)}">${Object.entries(T.OWNERS).map(([k, v]) => `<option value="${k}"${k === (x.o || '') ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <span class="lvo">${x.o ? T.OWNERS[x.o] : ''}</span><button type="button" data-act="droplevel" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.t)}">×</button></div>`).join('');
  return `<div class="lvc"><span class="lvlab">${T.LEVELS[l - 1]}</span>${items}<form data-form="level" data-r="${row}" data-l="${l}" data-week="${sunday}"><input type="text" name="t" data-k="lv-${sunday}-${row}-${l}" maxlength="120" placeholder="Add" aria-label="Add to ${where}" autocomplete="off"><button type="submit" aria-label="Add to ${where}">+</button></form>${hintFor('lv-' + row + l)}</div>`;
}
function tableSheet() {
  const sunday = tableSunday(), info = T.weekInfo(state, sunday), before = T.addDays(sunday, -7);
  const empty = !T.levelItems(state, sunday).length;
  const range = `${fmt(sunday, { day: 'numeric', month: 'long' })} to ${fmt(T.addDays(sunday, 6), { day: 'numeric', month: 'long', year: 'numeric' })}`;
  const title = blankPaper ? 'Week of ______________________' : `${info ? `Week ${info.n}, ${info.name}: ` : ''}${range}`;
  let cells = '<div class="lvh"></div>' + T.LEVELS.map((n, i) => `<div class="lvh">${i + 1}. ${n}</div>`).join('');
  for (const [row, name] of Object.entries(T.LEVEL_ROWS)) cells += `<div class="lvr">${name}</div>` + [1, 2, 3].map((l) => levelCell(sunday, row, l)).join('');
  return `<section class="t13-table"><header><h2>${title}</h2>
    <span class="t13-noprint"><button type="button" data-act="tablemove" data-n="-7" data-k="wprev" aria-label="Previous week">‹</button><button type="button" data-act="tablemove" data-n="7" data-k="wnext" aria-label="Next week">›</button></span></header>
    <p class="lvnote">Start at Bare minimum. When that is done, rest or move up. Both are right.${blankPaper ? ' Write who beside each: Me, Her or Both.' : ''}</p>
    ${empty && !blankPaper ? `<p class="t13-muted t13-noprint">Nothing here yet. Fill the Bare minimum column first.</p>${T.levelItems(state, before).length ? '<button type="button" class="t13-btn t13-noprint" data-act="copyweek">Copy the week before</button>' : ''}` : ''}
    <div class="lv">${cells}</div></section>`;
}

// What Start, Build, Push and Reset are for, where they are used.
const RHYTHM = { Start: 'Month-end first. Keep goals ticking over.', Build: 'Get back into your goals.', Push: 'Your big week. Mostly your main goal.', Reset: 'Finish loose ends, check in, rest.' };
const RHYTHM_KEY = 'bakers-rhythm-hidden';
const rhythmHidden = () => { try { return localStorage.getItem(RHYTHM_KEY) === '1'; } catch { return false; } };
function rhythm(today) {
  if (rhythmHidden()) return '<button type="button" class="t13-link t13-noprint" data-act="rhythm" data-k="rhythm">What do Start, Build, Push and Reset mean?</button>';
  const now = T.weekInfo(state, today)?.name;
  return `<section class="t13-rhythm t13-noprint"><div class="t13-between"><h2>Every four weeks have the same rhythm</h2><button type="button" class="t13-link" data-act="rhythm" data-k="rhythm">Hide</button></div>
    <div class="cols">${T.WEEK_TYPES.map((w) => `<div${w.name === now ? ' class="now"' : ''}><span class="bars" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i${i <= w.aim ? ' class="on"' : ''}></i>`).join('')}</span>
      <h3>${w.name}${w.name === now ? ' <em>This week</em>' : ''}</h3><p><b>${w.aim} goal ${w.aim === 1 ? 'step' : 'steps'}.</b> ${RHYTHM[w.name]}</p></div>`).join('')}</div>
    <p><b>How to use it:</b> put your hardest goal work in Push weeks and keep Start weeks clear for month-end. If a Push week says BUSY, push in the Build week before it instead. Week 13 is for review.</p></section>`;
}

function planView(today) {
  if (!entry && !some) panelOpen = false;      // saved, removed or cancelled
  entry ||= blankEntry('');
  if (planMode === 'year') return linearView(today, `<p class="t13-sync">${esc(syncNote)}</p>`);
  const tab2 = (mode, label) => `<button type="button" data-act="planmode" data-mode="${mode}" data-k="pm-${mode}" aria-pressed="${planMode === mode}">${label}</button>`;
  const bar = `<div class="t13-planbar t13-noprint"><span class="seg">${tab2('dates', 'Dates')}${tab2('year', 'Year')}${tab2('energy', 'Energy')}${tab2('table', 'Week table')}</span>
    <span class="seg"><button type="button" data-act="print" data-k="pprint">Print</button>${planMode === 'energy' ? '' : '<button type="button" data-act="printblank" data-k="pblank">Print blank</button>'}${helpButton}</span></div>`;
  const sync = `<p class="t13-sync">${esc(syncNote)}</p>`;
  if (planMode === 'table') return `<div class="t13 t13-light t13-tablev">${bar}${tableSheet()}${sync}</div>`;
  const chip = (key, label, style = '') => `<button type="button" data-act="area" data-area="${key}" data-k="area-${key || 'all'}" aria-pressed="${areaFilter === key}"${style}>${label}</button>`;
  const chips = `<div class="t13-chips t13-noprint" role="group" aria-label="Show one area">${chip('', 'All')}${Object.entries(T.AREAS).map(([k, a]) => chip(k, `<b>${a.tag}</b> ${a.name}`, ` style="--area:${a.color}"`)).join('')}${chip('none', 'No area')}</div>`;
  const side = `<aside class="t13-side2 t13-noprint" aria-label="Add or change">${planForm(today)}${dayList()}</aside></div>`;
  if (planMode === 'energy') return `<div class="t13 t13-light t13-planv"><div class="t13-planmain">${bar}${chips}${yearSheet(today)}${sync}</div>${side}`;
  return `<div class="t13 t13-light t13-planv"><div class="t13-planmain">${bar}${rhythm(today)}${chips}<p class="t13-muted t13-noprint">${DESK.matches ? 'Click a day to set the date, or an entry to change it.' : 'Tap an entry to change it.'} Put fixed dates in first, then the preparation for each.</p>
    ${planSheet(today)}${planList(today)}${sync}</div>${side}`;
}

// Text lines grow with what is in them, so a long must-do stays readable.
function fitText() {
  root.querySelectorAll('textarea.t13-text').forEach((el) => {
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  });
}

// Arrows walk the year: left and right by day, up and down by month.
function dayKeys(e) {
  const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  const [y, m, d] = e.target.dataset.day.split('-').map(Number), month = m - 1 + by[0];
  const key = by[1] ? T.addDays(e.target.dataset.day, by[1]) : T.keyOf(new Date(y, month, Math.min(d, new Date(y, month + 1, 0).getDate())));
  root.querySelector(`[data-k="ld-${key}"]`)?.focus();
}

// ── render ──
export function render(fromSync) {
  if (!root) return;
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  // Do not rebuild under someone's fingers when the change came from another device.
  if (fromSync && active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) { stale = true; return; }
  stale = false;
  const focus = active?.dataset?.k, onPanel = active?.matches('.lpanel');
  const today = todayKey();
  if (shownToday && shownToday !== today) { row.newDay(); settle(); }
  shownToday = today;
  shownPhase = check.phase();
  // A redraw rebuilds the inner scrollers, so put them back where they were.
  const SCROLLERS = ['.t13-planmain', '.t13-side2'], was = SCROLLERS.map((q) => root.querySelector(q)?.scrollTop || 0), across = root.querySelector('.lin-scroll')?.scrollLeft || 0, side = [...root.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollLeft]), top = root.scrollTop;
  const full = check.screen(tab) || week.screen(tab);
  if (!full && FULL.includes(tab)) tab = origin;      // its night is over
  root.innerHTML = (full || (tab === 'plan' ? planView(today) : tab === 'setup' ? setupView() : row.draw(tab === 'reset'))) + undoBar();
  for (const [k, v] of Object.entries(drafts)) { const el = root.querySelector(`form [data-k="${k}"]`); if (el) el.value = v; }
  fitText();
  for (const [k, x] of side) { const el = x && root.querySelector(`[data-scroll="${k}"]`); if (el) el.scrollLeft = x; }
  // The year is wider than a phone: start at today, then stay where it was moved to.
  const yr = root.querySelector('.l-year'), cell = yr && !side.some(([k]) => k === 'year') && yr.querySelector('.now'); if (cell) yr.scrollLeft = cell.offsetLeft - yr.clientWidth / 2;
  if (toTop) { root.scrollTop = 0; toTop = false; } else if (root.scrollTop !== top) root.scrollTop = top;
  else SCROLLERS.forEach((q, i) => { const el = root.querySelector(q); if (el && was[i] && !(panelTop && q === '.t13-side2')) el.scrollTop = was[i]; });
  panelTop = false;
  if (across) { const el = root.querySelector('.lin-scroll'); if (el) el.scrollLeft = across; }
  if (focus) root.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  // The floating form keeps the keyboard while it is open, so Escape works, and hands it back when it closes.
  if (tab === 'plan' && planMode === 'year' && (!fromSync || onPanel)) {
    if (panelOpen) { if (!root.contains(document.activeElement)) root.querySelector('.lpanel')?.focus({ preventScroll: true }); }
    else if (back) { root.querySelector(`[data-k="${back}"]`)?.focus({ preventScroll: true }); back = ''; }
  }
}

// A half-done "Give it a date" must not outlive its form: the next thing saved would remove that Sometime line.
function dropLink() { if (entry?.some) entry = null; }
function closePanel() { panelOpen = false; some = null; back = ''; dropLink(); }
// The linear year's floating form, ready to type in. A phone waits for a tap, so its keyboard does not jump up.
function openPanel(el, forSome) {
  if (!forSome) some = null;
  if (el && !el.closest('.lpanel')) back = el.dataset.k || '';
  panelOpen = panelTop = true;
  render();
  if (DESK.matches) root.querySelector('.lpanel input[type="text"]')?.focus({ preventScroll: true });
  return false;
}

// Below 1280 px the form has no column of its own, so go to it.
const WIDE = window.matchMedia('(min-width: 1280px)');
function toForm() {
  if (WIDE.matches) return true;
  render();
  root.querySelector('.t13-side2').scrollIntoView();
  return false;
}

const ACTIONS = {
  tab: (el) => { tab = el.dataset.tab; blankPaper = false; toTop = true; },
  help: () => { openHelp(tab === 'plan' || tab === 'reset' ? tab : 't13'); return false; },
  scoregoal: (el) => { const card = goalIndex(store.cards).get(el.dataset.id); if (!card) return false; row.edit(card.id); toTop = true; },
  rhythm: () => { try { localStorage.setItem(RHYTHM_KEY, rhythmHidden() ? '0' : '1'); } catch { /* it just shows again next time */ } },
  print: () => { window.print(); return false; },
  // The page stays blank until the print dialog closes, then comes back.
  printblank: () => { blankPaper = true; render(); window.print(); return false; },
  planmode: (el) => { planMode = el.dataset.mode; blankPaper = false; toTop = true; closePanel(); },
  area: (el) => { areaFilter = el.dataset.area; },
  tablemove: (el) => { tableWeek = T.addDays(tableSunday(), +el.dataset.n); },
  copyweek: () => { const w = tableSunday(); T.copyLevels(state, T.addDays(w, -7), w, newId, Date.now()); save(); },
  droplevel: (el) => { remove('levels', el.dataset.id); },
  undo: () => { if (undo) { T.restoreRecord(state, undo.map, undo.id, undo.prev, Date.now()); undo = null; entry = null; save(); } },
  undoclose: () => { undo = null; },
  skip: () => { changeOne('', 'Skipped'); },
  moveone: () => {
    if (!entry.moveto) return nudge('occ', 'Pick the new date first, then press Move.', 'moveto');
    changeOne(entry.moveto, 'Moved');
  },
  putback: (el) => { const prev = T.setOccurrence(state, entry.id, el.dataset.day, null, Date.now()); if (prev) { entry = null; save(); } },
  done: (el) => {
    const day = el.dataset.day;
    if (day !== todayKey()) return;                 // only today can be ticked: no backfilling
    const i = +el.dataset.i, it = T.dayItems(state, day)[i];
    if (!it.t.trim() && !it.done) return nudge('done-' + i, 'Write the task first, then tap Done.', 'text-' + i);
    T.setItem(state, day, i, { done: !it.done }, Date.now());
    save();
  },
  carry: () => {
    const c = T.carryOver(state, todayKey());
    if (c) { const from = [1, 2, 3, 4, 5, 6, 7].map((n) => T.addDays(todayKey(), -n)).find((k) => T.dayItems(state, k)[0].t); if (from) row.carry(from, todayKey(), c.t); T.setItem(state, todayKey(), 0, { t: c.t, g: c.g, w: c.w, done: false }, Date.now()); save(); }
  },
  drive: (el) => { if (T.goalList(state).some((g) => g.id === el.dataset.id)) { T.addDrive(state, el.dataset.id, todayKey(), +el.dataset.by, Date.now()); save(); } },
  pull: (el) => {
    if (!T.pullTactic(state, el.dataset.id, todayKey(), Date.now())) return nudge('tactic', 'All three lines for today are used. Leave it for another day, or clear a line you will not do.', 'pull-' + el.dataset.id);
    save();
  },
  bring: (el) => {
    const t = state.tactics[el.dataset.id], sunday = T.weekStart(todayKey());
    if (!t) return;
    if (T.tacticsFor(state, sunday).length >= T.MAX_TACTICS) return nudge('tactic', `${T.MAX_TACTICS} is the most for one week. Remove one first.`, 'tt');
    state.tactics[el.dataset.id] = { ...t, w: sunday, u: Date.now() };
    save();
  },
  droptactic: (el) => { const t = state.tactics[el.dataset.id]; if (t && window.confirm(`Remove "${t.t}"?`)) { state.tactics[el.dataset.id] = { ...t, gone: true, u: Date.now() }; save(); } },
  unpark: (el) => { const p = state.parked[el.dataset.id]; if (p && window.confirm(`Remove "${p.t}"?`)) { state.parked[el.dataset.id] = { ...p, gone: true, u: Date.now() }; save(); } },
  dropduty: (el) => { remove('duties', el.dataset.id); if (entry?.id === el.dataset.id) entry = null; },
  planday: (el) => { if (entry.id) entry = blankEntry(el.dataset.day); else entry.date = el.dataset.day; if (planMode === 'year') return openPanel(el); return toForm(); },
  lineadd: (el) => { if (entry.id || entry.some) entry = blankEntry(''); return openPanel(el); },
  panelclose: () => { panelOpen = false; some = null; if (entry.id || entry.some) entry = null; },
  areaoff: (el) => { const k = el.dataset.area; if (!areasOff.delete(k)) areasOff.add(k); },
  weekly: () => { try { localStorage.setItem(WEEKLY_KEY, showWeekly() ? '0' : '1'); } catch { /* it just shows again next time */ } },
  routine: () => { try { localStorage.setItem(ROUTINE_KEY, showRoutine() ? '0' : '1'); } catch { /* it just shows again next time */ } },
  arrange: (el) => { try { localStorage.setItem(BYDAY_KEY, el.dataset.v); } catch { /* back to day names next time */ } },
  someadd: (el) => { dropLink(); some = { id: '', m: el.dataset.m, t: '', area: '' }; return openPanel(el, true); },
  someopen: (el) => { const x = state.someday[el.dataset.id]; if (!x) return; dropLink(); some = { area: '', ...x, id: el.dataset.id }; return openPanel(el, true); },
  // The dated entry takes over when it is saved; until then the Sometime line stays.
  somedate: () => { entry = { ...blankEntry(''), title: some.t, area: some.area, some: some.id }; return openPanel(); },
  somedrop: (el) => { remove('someday', el.dataset.id); some = null; panelOpen = false; },
  planopen: (el) => { panelTop = true; delete drafts.moveto; const d = state.duties[el.dataset.id]; if (d) entry = { ...blankEntry(d.date), ...structuredClone(d), id: el.dataset.id, occ: el.dataset.day || '', cr: [...dutyCrests(store.cards, { ...d, id: el.dataset.id })] };
    if (planMode === 'year') return openPanel(el);
    return toForm();
  },
  cost: (el) => { entry.cost = +el.dataset.n; },
  yearmove: (el) => { yearN = Math.min(5, Math.max(-5, yearN + +el.dataset.n)); },
  planclear: () => { entry = null; },
  traymove: (el) => { trayN = Math.min(8, Math.max(-8, trayN + +el.dataset.n)); },
  addprep: () => { entry.prep.push({ t: '', n: 7 }); render(); const line = root.querySelector(`[name=pt${entry.prep.length - 1}]`); line?.focus({ preventScroll: true }); line?.scrollIntoView({ block: 'nearest' }); return false; },
  unprep: (el) => { entry.prep.splice(+el.dataset.i, 1); },
};

Object.assign(ACTIONS, check.actions, week.actions, row.actions);

const FORMS = {
  ...check.forms,
  park: (form, data) => {
    const t = data.t.trim();
    if (!t) return nudge('park', 'Write the idea first, then tap Park.', 'park');
    state.parked[newId()] = { t, u: Date.now() };
  },
  ...row.forms,
  tactic: (form, data) => {
    const t = data.t.trim(), w = form.dataset.week;
    if (!t) return nudge('tactic', 'Write the tactic first, then press Add.', 'tt');
    if (T.tacticsFor(state, w).length >= T.MAX_TACTICS) return false;
    state.tactics[newId()] = { w, t, g: data.g || '', u: Date.now() };
  },
  mark: (form, data) => {
    const id = form.dataset.id;
    if (!data.v.trim() || !Number.isFinite(+data.v)) return nudge('mark-' + id, 'Type the number first.', 'mk-' + id);
    T.setMark(state, id, todayKey(), +data.v, Date.now());
  },
  dates: (form, data) => {
    if (!data.start) return false;
    let { awayFrom, awayTo } = data;
    if (awayFrom && awayTo && awayTo < awayFrom) [awayFrom, awayTo] = [awayTo, awayFrom];
    state.settings = { start: T.weekStart(data.start), awayFrom: awayFrom || awayTo || '', awayTo: awayTo || awayFrom || '', u: Date.now() };
    hint = { k: 'dates', text: `Saved. Starts ${fmt(state.settings.start, { weekday: 'long', day: 'numeric', month: 'long' })}.` };
  },
  duty: (form, data) => {
    const title = data.title.trim();
    if (!title) return nudge('duty', 'Write what it is first.', 'dt');
    if (!data.date) return false;
    state.duties[newId()] = { title, date: data.date, u: Date.now() };
    hint = { k: 'duty', text: 'Added below.' };
  },
  plan: (form) => {
    readEntry(form);
    const { id, occ, moveto, ex, cr = [], some: was, ...d } = entry;
    const say = (text) => { hint = { k: 'plan', text }; render(); return false; };
    if (!d.title.trim() || !d.date) return say('Give it a name and a date first.');
    if (d.end && d.end < d.date) return say('The last day is before the date.');
    if (d.end && T.diffDays(d.date, d.end) >= T.DAYS) return say(`One entry can run for up to ${T.DAYS} days. For something longer, add a second one.`);
    if (d.repeat && d.until && d.until < d.date) return say('"Repeat until" is before the date.');
    if (id && state.duties[id]?.gone) return say('This was removed on another device. Press Cancel, then add it again.');
    if (was && (!state.someday[was] || state.someday[was].gone)) return say('This was already moved or removed on another device. Press Cancel.');
    const key = id || newId();
    // Skips and moves are changed by their own buttons, so the saved ones are kept.
    state.duties[key] = T.clean({ duties: { [key]: { ...d, ex: state.duties[id]?.ex, title: d.title.trim(), u: Date.now() } } }).duties[key];
    const had = dutyCrests(store.cards, { ...d, id: key }), crests = [...cr, ...had.filter((x) => !store.crest(x))];       // one you retired is not shown, and stays
    if (crests.join() !== had.join()) setTag(store.cards, dutyTag({ id: key }), crests);
    if (was) state.someday[was] = { ...state.someday[was], gone: true, u: Date.now() };
    hint = { k: 'plan', text: `Saved "${d.title.trim()}".` };
    // Turn to the 13 weeks it is in, so it can be seen.
    const [from, to] = trayDates();
    if (planMode === 'dates' && !T.rounds(state.duties[key], from, to).length) trayN = trayOf(d.date);
    entry = null;
  },
  some: (form, data) => {
    const t = data.t.trim();
    if (!t) return nudge('some', 'Write what it is first.', '');
    if (some.id && state.someday[some.id]?.gone) return nudge('some', 'This was moved or removed on another device. Press Cancel.', '');
    const key = some.id || newId();
    state.someday[key] = T.clean({ someday: { [key]: { m: data.m, t, area: data.area, u: Date.now() } } }).someday[key];
    some = null; panelOpen = false;
  },
  level: (form, data) => {
    const t = data.t.trim(), { r, l, week } = form.dataset;
    if (!t) return nudge('lv-' + r + l, 'Write it first, then press Add.', `lv-${week}-${r}-${l}`);
    state.levels[newId()] = { w: week, r, l: +l, t, u: Date.now() };
  },
};

// The 13 weeks button in the menu leads home: 4 weeks on a PC, Today on a phone. Coming back from another screen keeps your place.
export function home(again) {
  if (tab !== 'home') { tab = 'home'; toTop = true; if (!again) return render(); }
  if (again) { row.home(); toTop = true; }
  render();
}
export function openReset() {
  if (tab !== 'reset') { row.due(); tab = 'reset'; toTop = true; }
  render();
}
// goals | three | year | cycle | block | week | today | reset
export function openTab(name) {
  if (name === 'reset') return openReset();
  row.show(name); tab = 'home'; toTop = true; render();
}
// A new goal in the editor, already wearing the crests it was asked for with.
export function addGoal(o) { row.add(o); tab = 'home'; toTop = true; render(); }
export function openMonth(crestId) { row.month(crestId); tab = 'home'; toTop = true; render(); }
// Ticked from another screen. A finished line with a goal is a step, the same as on Today; a day still to come cannot be done yet.
export function tickTask(day, i, done) {
  if (day > todayKey() || !T.dayItems(state, day)[i]?.t.trim()) return;
  T.setItem(state, day, i, { done: !!done }, Date.now()); save(); render(true);
}
export function editGoal(id) { row.edit(id); tab = 'home'; toTop = true; render(); }
// Plan has its own place in the menu but shares this view, its data and its redraws.
export function openPlan() {
  if (tab !== 'plan') { if (!trayN) trayN = Math.max(0, trayOf(todayKey())); tab = 'plan'; blankPaper = false; toTop = true; closePanel(); }
  render();
}

export function mount(el) {
  root = el;
  const last = localStorage.getItem('thirteen-uid');
  if (last) storeKey = 'thirteen-' + last;   // show your own data before sign-in has answered
  state = loadLocal();
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t) hint = null;
    const inTactics = t?.closest('.t13-tactics');
    const did = t ? ACTIONS[t.dataset.act]?.(t) : false;
    if (did === 'top') toTop = true;
    if (did !== false) {
      render();
      // The pressed button may be gone or switched off now: keep the keyboard's place next to it.
      if (!root.contains(document.activeElement)) (t.dataset.act === 'drive' ? root.querySelector(`[data-k="dr-${t.dataset.id}"]`) : inTactics ? root.querySelector('.t13-tactics h2') : root.querySelector(/^(ck|wk)home$/.test(t.dataset.act) ? '.t13-checkcard' : '.t13c h1, .l-title h1'))?.focus({ preventScroll: true });
    }
  });
  store.on(cardsChanged);
  // Typing saves as you go and never redraws, so a button pressed straight after still gets its click.
  root.addEventListener('input', (e) => {
    if (e.target.dataset.row) { row.input(e.target); fitText(); return; }
    if (e.target.form?.dataset.form === 'plan') {
      readEntry(e.target.form);
      if (e.target.name === 'cost') root.querySelectorAll('[data-act="cost"]').forEach((b) => b.setAttribute('aria-pressed', String(T.costLevel(+entry.cost)?.n === +b.dataset.n)));
    }
    if (e.target.form?.dataset.form === 'some') some[e.target.name] = e.target.value;
    if (e.target.form && e.target.dataset.k) drafts[e.target.dataset.k] = e.target.value;
    if (e.target.dataset.check) { check.input(e.target); return; }
    if (e.target.dataset.week) { week.input(e.target); return; }
    const lv = e.target.closest('[data-input="level"]');
    if (lv) {
      if (/[\r\n]/.test(lv.value)) lv.value = lv.value.replace(/[\r\n]+/g, ' ');
      fitText();
      lv.nextElementSibling.textContent = lv.value;
      // An emptied line is dealt with when the field is left, so it can be retyped in peace.
      if (lv.value.trim()) setLevel(lv.dataset.id, { t: lv.value });
      return;
    }
    const t = e.target.closest('[data-input="text"]');
    if (!t) return;
    if (/[\r\n]/.test(t.value)) t.value = t.value.replace(/[\r\n]+/g, ' ');
    fitText();
    T.setItem(state, t.dataset.day, +t.dataset.i, { t: t.value }, Date.now());
    save();
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('textarea.t13-text')) { e.preventDefault(); e.target.blur(); }
    else if (e.key === 'Escape' && panelOpen) { ACTIONS.panelclose(); render(); }
    else if (e.target.matches('button.ld')) dayKeys(e);
    else row.keys(e);
  });
  document.fonts?.ready.then(() => fitText());      // text measured in the stand-in font can come out a line short
  // Refit when the view is first shown or its width changes.
  let width = 0;
  new ResizeObserver(() => { if (root.clientWidth !== width) { width = root.clientWidth; fitText(); } }).observe(root);
  root.addEventListener('change', (e) => {
    if (e.target.dataset.row) { row.changed(e.target); return; }
    // A time is saved piece by piece as it is typed, so it must not redraw.
    const at = e.target.closest('[data-change="at"]');
    if (at) { T.setItem(state, at.dataset.day, +at.dataset.i, { at: at.value }, Date.now()); save(); return; }
    const lv = e.target.closest('[data-input="level"]');
    if (lv) {
      if (!lv.value.trim()) {
        remove('levels', lv.dataset.id);
        // Undo brings back what the line said before it was rubbed out, not its last letter.
        if (undo?.id === lv.dataset.id) undo = { ...undo, prev: { ...undo.prev, t: lv.defaultValue }, text: `Removed “${lv.defaultValue}”.` };
        setTimeout(() => render(), 250);
      }
      return;
    }
    const owner = e.target.closest('[data-change="owner"]');
    if (owner) { setLevel(owner.dataset.id, { o: owner.value }); render(); return; }
    const t = e.target.closest('[data-change="goal"]');
    if (!t) return;
    T.setItem(state, t.dataset.day, +t.dataset.i, { g: t.value }, Date.now());
    save();
    render();
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const handler = FORMS[form.dataset.form];
    hint = null;
    if (!handler || handler(form, Object.fromEntries(new FormData(form))) === false) return;
    save();
    form.querySelectorAll('[data-k]').forEach((el) => delete drafts[el.dataset.k]);
    form.reset();
    document.activeElement?.blur();
    render();
    // Ready for the next one straight away.
    const again = { newgoal: '[data-k="newgoal"]', decide: `[data-k="dec-${form.dataset.v}"]`, park: '[data-k="park"]', level: `[data-k="${form.querySelector('input')?.dataset.k}"]` }[form.dataset.form];
    if (form.dataset.form === 'ckown') root.querySelector('.t13c h1')?.focus({ preventScroll: true });
    if (again) root.querySelector(again)?.focus({ preventScroll: true });
  });
  // Catch up once the field is left. The pause lets the press that took the focus land first.
  root.addEventListener('focusout', () => setTimeout(() => { if (stale) render(true); }, 250));
  // Paper is narrower than the PC layout. Printing must not switch the page to the phone view.
  DESK.addEventListener('change', () => { if (!window.matchMedia('print').matches) render(); });
  window.addEventListener('online', () => { if (cloud) push(); });
  window.addEventListener('afterprint', () => { if (blankPaper) { blankPaper = false; render(); } });
  // Left open overnight, the screen moves to the new day by itself.
  const rollover = () => { if (shownToday && todayKey() !== shownToday) { document.activeElement?.blur(); render(); } else if (check.phase() !== shownPhase) render(true); };
  setInterval(rollover, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rollover(); else if (saveTimer) push(); });
  render();
}
