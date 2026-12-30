// The 13 weeks: one record, its saving, and every screen drawn from it. The menu has two ways in: Today, which opens first, and Plan.
// Saved apart from Patch's own record: localStorage 'thirteen-<uid>' and users/{uid}/thirteen/state.
import * as T from './thirteen-core.js';
import { openHelp } from './help.js';
import { createCheck } from './check.js';
import { createWeek } from './week.js';
import { createRow } from './row.js';
import { createDates } from './dates.js';
import { goalIndex } from './row-core.js';
import { store } from './store.js';

const DESK = window.matchMedia('(min-width: 1024px)');
let root = null;
let state = T.emptyState();
let cloud = null;            // { ref, db, runTransaction, unsub }
let storeKey = 'thirteen';
let syncNote = 'Saved on this device only until you are signed in.';
let tab = 'home';            // home (Today), reset and plan are the Long Row (row.js), setup is dates and vacation, and full screens: check | start | numbers (check.js), week (week.js).
let origin = 'home';         // where closing a check or a reset leads back to: home, reset or plan
let shownToday = '';
let shownPhase = '';
let toTop = false;           // a new screen starts at its top, not where the last one was scrolled to
let saveTimer = null;
const drafts = {};           // typed into a form but not saved yet, by data-k
let hint = null;             // { k, text }: a short reply beside the control that was just pressed
let undo = null;             // { map, id, prev, made, text }: the last removal, skip or change; made is a record that came with it, also() puts back what is kept elsewhere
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
  if (!FULL.includes(tab)) origin = tab === 'reset' || tab === 'plan' ? tab : 'home';
  tab = name === 'home' ? origin : name; toTop = true;
}
// The nightly check draws its own screens; the data, saving and redraws stay here.
const check = createCheck({ state: () => state, save, render, open: openScreen, tab: () => tab, root: () => root, nudge, newId: () => newId(), drafts, todayKey, esc, fmt });
// On Sundays the weekly reset takes its place.
const week = createWeek({ state: () => state, save, open: openScreen, root: () => root, newId: () => newId(), todayKey, evening: check.evening, esc, fmt });
const checkCard = (first) => (week.on() ? week : check).card(first);
// The bar shows at once, also while something else is being written and the page may not be redrawn.
const removed = (u) => { undo = u; root?.querySelector('.t13-undo')?.remove(); root?.insertAdjacentHTML('beforeend', undoBar()); };
const dates = createDates({ state: () => state, save, render, removed, newId: () => newId(), todayKey });
const row = createRow({ state: () => state, save, render, root: () => root, page: () => tab, open: (name) => { tab = name === 't13' ? 'home' : name; toTop = true; }, removed, dates, todayKey, newId: () => newId(), esc, fmt, hint: (k) => hintFor(k),
  checkStatus: () => check.status(), weekStatus: () => week.status(),
  parts: { get help() { return helpButton; }, sync: () => `<p class="t13-sync">${esc(syncNote)}</p>`, check: checkCard, restart: () => restartNote(todayKey()), startRow: (key, it) => check.startRow(key, it),
    scoreboard: () => scoreboard(T.progress(state, todayKey()), todayKey()), coming: () => comingUp(todayKey()), parked: () => parkedBlock(true) } });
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
  check.forget();
  week.forget();
  state = T.emptyState();
  storeKey = 'thirteen';
}
export const exportData = () => state;
export function importData(data) {
  if (!data || typeof data !== 'object') return;      // a backup from before the 13 weeks leaves them as they are
  state = T.restore(state, data, Date.now());
  undo = null;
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
  root.querySelector(`[data-k="${CSS.escape(focus)}"]`)?.focus();
  return false;
}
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

// ── dates and vacation ──
function setupView() {
  const s = state.settings;
  const mine = Object.entries(state.duties).filter(([, d]) => !d.gone).sort((a, b) => ((a[1].from || a[1].date) < (b[1].from || b[1].date) ? -1 : 1));
  const dmy = (k) => fmt(k, { day: 'numeric', month: 'short', year: 'numeric' });
  const some = Object.entries(state.someday).filter(([, x]) => !x.gone).sort((a, b) => (a[1].m < b[1].m ? -1 : 1));      // the year page shows one year, this shows them all
  return `<div class="t13 t13-light t13-setup">
    <div class="t13-between"><h2>Dates and vacation</h2><button type="button" class="t13-btn" data-act="tab" data-tab="plan" data-k="setupback">Back</button></div>
    <h2>The 13 weeks</h2>
    <form data-form="dates" class="t13-goalform">
      <label>They start on (a Sunday)<input type="date" name="start" value="${s.start}" data-k="start" required></label>
      <label>Vacation from<input type="date" name="awayFrom" value="${s.awayFrom}" data-k="from"></label>
      <label>Vacation to<input type="date" name="awayTo" value="${s.awayTo}" data-k="to"></label>
      <button type="submit">Save dates</button>${hintFor('dates')}
    </form>
    <div class="t13-between"><h2>Every date</h2><button type="button" class="t13-btn" data-act="dateadd" data-k="dateadd">Add a date</button></div>
    <p class="t13-muted">Draft report (5th working day) and final report (9th) are added for you. Public holidays after 1 January are not allowed for.</p>
    <div class="t13-dates">${mine.map(([id, d]) => `<button type="button" class="t13-row" data-act="dateopen" data-id="${esc(id)}" data-occ="" data-k="du-${esc(id)}"><span>${esc(d.title)}</span><em>${dmy(d.from || d.date)}${d.repeat ? ', ' + T.REPEATS[d.repeat].toLowerCase().replace(/ \(.*/, '') : ''}${d.until ? ', until ' + dmy(d.until) : ''}</em></button>`).join('') || '<p class="t13-muted">Nothing added yet.</p>'}</div>
    ${some.length ? `<h2>No day yet</h2><div class="t13-dates">${some.map(([id, x]) => `<button type="button" class="t13-row" data-act="dateopen" data-some="${esc(id)}" data-k="ds-${esc(id)}"><span>${esc(x.t)}</span><em>${fmt(x.m + '-01', { month: 'long', year: 'numeric' })}</em></button>`).join('')}</div>` : ''}
    <p class="t13-sync">${esc(syncNote)}</p>
  </div>`;
}

// Nothing here asks “are you sure”: this bar is the safety net.
const undoBar = () => (undo ? `<div class="t13-undo t13-noprint" role="status"><span>${esc(undo.text)}</span><button type="button" data-act="undo" data-k="undo">Undo</button><button type="button" data-act="undoclose" aria-label="Close this message">×</button></div>` : '');

// Text lines grow with what is in them, so a long must-do stays readable.
function fitText() {
  root.querySelectorAll('textarea.t13-text').forEach((el) => {
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  });
}

// ── render ──
export function render(fromSync) {
  if (!root) return;
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  // Do not rebuild under someone's fingers when the change came from another device.
  if (fromSync && active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) { stale = true; return; }
  stale = false;
  const caret = active?.tagName === 'TEXTAREA' ? [active.selectionStart, active.selectionEnd] : null, focus = active?.dataset?.k;
  const today = todayKey();
  if (shownToday && shownToday !== today) { row.newDay(); settle(); }
  shownToday = today;
  shownPhase = check.phase();
  // A redraw rebuilds the inner scrollers, so put them back where they were.
  const side = [...root.querySelectorAll('[data-scroll]')].map((el) => [el.dataset.scroll, el.scrollLeft, el.scrollTop]), top = root.scrollTop;
  const full = check.screen(tab) || week.screen(tab);
  if (!full && FULL.includes(tab)) tab = origin;      // its night is over
  root.innerHTML = (full || (tab === 'setup' ? setupView() : row.draw(tab === 'reset'))) + undoBar();
  for (const [k, v] of Object.entries(drafts)) { const el = root.querySelector(`form [data-k="${k}"]`); if (el) el.value = v; }
  fitText();
  for (const [k, x, y] of side) { const el = (x || y) && root.querySelector(`[data-scroll="${k}"]`); if (el) { el.scrollLeft = x; el.scrollTop = y; } }
  // The year is wider than a phone: start at today, then stay where it was moved to.
  const yr = root.querySelector('.l-year'), cell = yr && !side.some(([k]) => k === 'year') && yr.querySelector('.now'); if (cell) yr.scrollLeft = cell.offsetLeft - yr.clientWidth / 2;
  if (toTop) { root.scrollTop = 0; toTop = false; } else if (root.scrollTop !== top) root.scrollTop = top;
  if (focus) { const el = root.querySelector(`[data-k="${CSS.escape(focus)}"]`); el?.focus({ preventScroll: true }); if (caret && el?.tagName === 'TEXTAREA') el.setSelectionRange(...caret); }
}

const ACTIONS = {
  tab: (el) => { tab = el.dataset.tab; toTop = true; },
  help: () => { openHelp(tab === 'plan' || tab === 'reset' ? tab : 't13'); return false; },
  scoregoal: (el) => { const card = goalIndex(store.cards).get(el.dataset.id); if (!card) return false; row.edit(card.id); toTop = true; },
  print: () => { window.print(); return false; },
  undo: () => { if (undo) { const { map, id, prev, made, also } = undo; if (map === 'tactics') T.bringBack(state, id, prev, todayKey(), Date.now()); else { T.restoreRecord(state, map, id, prev, Date.now()); if (made) T.removeRecord(state, map, made, Date.now()); also?.(); } undo = null; save(); } },
  undoclose: () => { undo = null; },
  done: (el) => {
    const day = el.dataset.day, i = +el.dataset.i, it = T.dayItems(state, day)[i];
    if (day !== todayKey()) return;                 // only today can be ticked: no backfilling
    if (!it.t.trim() && !it.done) { root.querySelector(`[data-k="text-${i}"]`)?.focus(); return false; }      // an empty circle starts the line
    T.setItem(state, day, i, { done: !it.done }, Date.now());
    save();
  },
  carry: () => {
    const c = T.carryOver(state, todayKey());
    if (c) { const from = [1, 2, 3, 4, 5, 6, 7].map((n) => T.addDays(todayKey(), -n)).find((k) => T.dayItems(state, k)[0].t); if (from) row.carry(from, todayKey(), c.t); T.setItem(state, todayKey(), 0, { t: c.t, g: c.g, w: c.w, done: false }, Date.now()); save(); }
  },
  drive: (el) => { if (T.goalList(state).some((g) => g.id === el.dataset.id)) { T.addDrive(state, el.dataset.id, todayKey(), +el.dataset.by, Date.now()); save(); } },
  unpark: (el) => { const p = state.parked[el.dataset.id]; if (p && window.confirm(`Remove "${p.t}"?`)) { state.parked[el.dataset.id] = { ...p, gone: true, u: Date.now() }; save(); } },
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
};

// Today in the menu. Pressed while you are on it: today again, from the top. Coming back from another page keeps your place.
export function home(again) {
  if (again) row.today();
  if (again || tab !== 'home') { tab = 'home'; toTop = true; }
  render();
}
export function openReset() {
  if (tab !== 'reset') { row.due(); tab = 'reset'; toTop = true; }
  render();
}
// Plan in the menu: where you left it, or this week when you press it again.
export function openPlan(again) {
  if (again) row.show('week');
  if (again || tab !== 'plan') { tab = 'plan'; toTop = true; }
  render();
}
const planAt = (f) => { f(); tab = 'plan'; toTop = true; render(); };
// A new goal in the editor, already wearing the crests it was asked for with.
export const addGoal = (o) => planAt(() => row.add(o));
export const editGoal = (id) => planAt(() => row.edit(id));
export const openMonth = (crestId) => planAt(() => row.month(crestId));
// Ticked from another screen. A finished line with a goal is a step, the same as on Today; a day still to come cannot be done yet.
export function tickTask(day, i, done) {
  if (day > todayKey() || !T.dayItems(state, day)[i]?.t.trim()) return;
  T.setItem(state, day, i, { done: !!done }, Date.now()); save(); render(true);
}

export function mount(el) {
  root = el;
  const last = localStorage.getItem('thirteen-uid');
  if (last) storeKey = 'thirteen-' + last;   // show your own data before sign-in has answered
  state = loadLocal();
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t) hint = null;
    const did = t ? ACTIONS[t.dataset.act]?.(t) : false;
    if (did === 'top') toTop = true;
    if (did !== false) {
      render();
      // The pressed button may be gone or switched off now: keep the keyboard's place next to it.
      if (!root.contains(document.activeElement)) (t.dataset.act === 'drive' ? root.querySelector(`[data-k="dr-${t.dataset.id}"]`) : root.querySelector(/^(ck|wk)home$/.test(t.dataset.act) ? '.t13-checkcard' : '.t13c h1, .l-title h1'))?.focus({ preventScroll: true });
    }
  });
  store.on(cardsChanged);
  // Typing saves as you go and never redraws, so a button pressed straight after still gets its click.
  root.addEventListener('input', (e) => {
    if (e.target.dataset.row) { row.input(e.target); fitText(); return; }
    if (e.target.form && e.target.dataset.k) drafts[e.target.dataset.k] = e.target.value;
    if (e.target.dataset.check) { check.input(e.target); return; }
    if (e.target.dataset.week) { week.input(e.target); return; }
    const t = e.target.closest('[data-input="text"]');
    if (!t) return;
    if (/[\r\n]/.test(t.value)) t.value = t.value.replace(/[\r\n]+/g, ' ');
    fitText();
    T.setItem(state, t.dataset.day, +t.dataset.i, { t: t.value }, Date.now());
    row.typed();
    save();
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('textarea.t13-text')) { e.preventDefault(); if (e.target.dataset.input === 'text' || e.target.dataset.row === 'wl') row.enter(e.target); else e.target.blur(); }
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
    if (at) { T.setItem(state, at.dataset.day, +at.dataset.i, { at: at.value }, Date.now()); save(); row.timed(at.value); return; }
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
    const again = { newgoal: '[data-k="newgoal"]', decide: `[data-k="dec-${form.dataset.v}"]`, park: '[data-k="park"]' }[form.dataset.form];
    if (form.dataset.form === 'ckown') root.querySelector('.t13c h1')?.focus({ preventScroll: true });
    if (again) root.querySelector(again)?.focus({ preventScroll: true });
  });
  // Catch up once the field is left. The pause lets the press that took the focus land first.
  for (const [name, f] of Object.entries(row.lineEvents)) root.addEventListener(name, f);
  root.addEventListener('focusout', () => setTimeout(() => { if (stale) render(true); }, 250));
  // Paper is narrower than the PC layout. Printing must not switch the page to the phone view.
  DESK.addEventListener('change', () => { if (!window.matchMedia('print').matches) render(); });
  window.addEventListener('online', () => { if (cloud) push(); });
  // Left open overnight, the screen moves to the new day by itself.
  const rollover = () => { if (shownToday && todayKey() !== shownToday) { document.activeElement?.blur(); render(); } else if (check.phase() !== shownPhase) render(true); };
  setInterval(rollover, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rollover(); else if (saveTimer) push(); });
  render();
}
