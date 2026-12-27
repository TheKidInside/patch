// Thirteen: the 13-week views. Phone opens on Today; PC opens on The line, with Dial and Squares.
// Saved apart from Patch's own record: localStorage 'thirteen-<uid>' and users/{uid}/thirteen/state.
import * as T from './thirteen-core.js';
import { openHelp } from './help.js';
import { createCheck } from './check.js';
import { createWeek } from './week.js';

const DESK = window.matchMedia('(min-width: 1024px)');
let root = null;
let state = T.emptyState();
let cloud = null;            // { ref, db, runTransaction, unsub }
let storeKey = 'thirteen';
let syncNote = 'Saved on this device only until you are signed in.';
let tab = 'line';            // PC: line | dial | squares | plan | setup. Phone: line shows Today. Both: check | start | numbers (check.js), week (week.js), reset.
let origin = 'line';         // where closing a check or a reset leads back to: line or reset
let selected = null;         // day key; null follows today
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
// 'line' means "done here": back to where it was opened from.
function openScreen(name) {
  if (!FULL.includes(tab)) origin = tab === 'reset' ? 'reset' : 'line';
  tab = name === 'line' ? origin : name; selected = null; toTop = true;
}
// The nightly check draws its own screens; the data, saving and redraws stay here.
const check = createCheck({ state: () => state, save, render, open: openScreen, tab: () => tab, root: () => root, nudge, newId: () => newId(), drafts, todayKey, esc, fmt });
// On Sundays the weekly reset takes its place.
const week = createWeek({ state: () => state, save, open: openScreen, root: () => root, newId: () => newId(), todayKey, evening: check.evening, esc, fmt });
const checkCard = (first) => (week.on() ? week : check).card(first);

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
  disconnectUser();
  storeKey = 'thirteen-' + uid;
  try { localStorage.setItem('thirteen-uid', uid); } catch { /* storage full: sign-in still works */ }
  state = loadLocal();
  const ref = doc(db, 'users', uid, 'thirteen', 'state');
  cloud = { ref, db, runTransaction, unsub: null };
  cloud.unsub = onSnapshot(ref, (snap) => {
    // An offline cache saying "no document" is not news; wait for the server before writing.
    if (!snap.exists() && snap.metadata?.fromCache) return;
    const remote = T.clean(snap.exists() ? snap.data() : null);
    state = T.merge(state, remote);
    saveLocal();
    setNote('');
    if (!T.same(state, remote)) save();
    render(true);
  }, (e) => {
    console.warn('Thirteen sync failed:', e);
    setNote('Not syncing (' + (e.code || 'error') + '). Saved on this device only.');
  });
  render();
}
export function disconnectUser() {
  if (saveTimer) push();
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
  if (!data || typeof data !== 'object') return;
  state = T.merge(state, data);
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

// What the must-do is for, one level up.
function moves(it) {
  const g = it.t.trim() && T.goalList(state).find((x) => x.id === it.g);
  return g ? `<p class="t13-muted">${it.w ? 'One of this week’s tactics. ' : ''}Moves ${esc(g.name)}: ${esc(g.title)}</p>` : '';
}

function dayCard(key, big, plain) {
  const today = todayKey(), isToday = key === today, past = key < today;
  const items = T.dayItems(state, key), goals = T.goalList(state);
  const carry = isToday ? T.carryOver(state, today) : null;
  const label = isToday ? "Today's one must-do" : (past ? 'What moved on ' : 'The one must-do for ') + fmt(key, { weekday: 'long', day: 'numeric', month: 'long' });
  const counting = isToday && T.inCycle(state, key);
  const note = !isToday || counting ? '' : today < state.settings.start
    ? `Practice days. Steps start counting on ${fmt(state.settings.start, { weekday: 'long', day: 'numeric', month: 'long' })}.`
    : 'This cycle has finished. Ticks no longer count.';
  const row = (it, i) => {
    const name = i ? `If there is room ${i}` : 'Must-do';
    if (past) return it.t ? `<div class="t13-past">${it.done ? 'Done: ' : 'Not done: '}${esc(it.t)}</div>` : '';
    return `<div class="t13-item${i ? '' : ' must'}">
      <textarea rows="1" class="t13-text" data-k="text-${i}" data-input="text" data-i="${i}" data-day="${key}" placeholder="${i ? 'If there is room' : 'One must-do'}" aria-label="${name}" maxlength="200">${esc(it.t)}</textarea>
      <div class="t13-item-row">
        ${goals.length ? `<select data-k="goal-${i}" data-change="goal" data-i="${i}" data-day="${key}" aria-label="Goal for ${name}">${goalOptions(goals, it.g)}</select>` : ''}
        ${i ? '' : `<label class="t13-at">At<input type="time" value="${esc(it.at)}" data-k="at-0" data-change="at" data-i="0" data-day="${key}" aria-label="What time will you do the must-do?"></label>`}
        ${isToday ? `<button type="button" class="t13-done" data-k="done-${i}" data-act="done" data-i="${i}" data-day="${key}" aria-pressed="${it.done}">${it.done ? 'Done ✓' : 'Done'}</button>` : ''}
      </div>${i ? '' : check.startRow(key, it)}${hintFor('done-' + i)}${counting && goals.length && it.done && !goals.some((g) => g.id === it.g) ? '<p class="t13-warn">Not counted: pick a goal</p>' : ''}${i ? '' : moves(it)}</div>`;
  };
  const body = items.map(row).join('');
  return `<section class="t13-day${big ? ' big' : ''}">
    <p class="t13-muted">${label}</p>
    ${carry ? `<button type="button" class="t13-carry" data-act="carry">Carry over: ${esc(carry.t)}</button>` : ''}
    ${note ? `<p class="t13-muted">${note}</p>` : ''}
    ${body || '<p>Nothing was written.</p>'}
    ${isToday && !goals.length ? `<p class="t13-muted">Add your goals so finished items count.</p>${plain ? '<button type="button" class="t13-btn" data-act="tab" data-tab="setup">Add your goals</button>' : ''}` : ''}
    ${isToday ? '' : '<button type="button" class="t13-btn" data-act="today">Back to today</button>'}
  </section>`;
}

function parkedBlock(plain) {
  const gate = [28, 56, 91].map((d) => T.keyAt(state, d - 1)).find((d) => d >= todayKey());
  return `<section class="t13-park">
    <h2>${plain ? 'Parking box' : 'Parked until the next gate'}</h2>
    ${plain ? `<p class="t13-muted">Drop ideas here so they stop distracting you.${gate ? ` Look at them again on ${fmt(gate, { day: 'numeric', month: 'long' })}.` : ''}</p>` : ''}
    <form data-form="park"><input type="text" name="t" data-k="park" placeholder="Brain dump here" aria-label="Brain dump" maxlength="200" autocomplete="off"><button type="submit">Park</button></form>${hintFor('park')}
    <ul>${T.parkedList(state).map((p) => `<li><span>${esc(p.t)}</span><button type="button" data-act="unpark" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.t)}">Remove</button></li>`).join('')}</ul>
  </section>`;
}

function restartNote(today) {
  const q = T.quietDays(state, today);
  if (q < 2) return '';
  return `<p class="t13-restart"><b>Start again here.</b> One must-do is enough. Nothing to catch up${q >= 7 ? '; make this week’s steps smaller' : ''}.</p>`;
}

const squareColor = (n, key, today) => n > 1 ? 'two' : n ? 'one' : T.isAway(state, key) ? 'away' : key < today ? 'miss' : 'later';

const helpButton = '<button type="button" class="t13-help" data-act="help" data-k="help" aria-label="What is on this screen?">?</button>';

// ── the chain: year, 13 weeks, week, day on one strip ──
function chain(p, today) {
  const year = T.cycleYear(state), aim = state.years[year]?.t.trim(), week = T.weekInfo(state, today), must = T.dayItems(state, today)[0];
  const tactics = T.tacticsFor(state, T.weekStart(today)), done = tactics.filter((t) => t.done).length;
  const rung = (label, body, note) => `<div class="t13-rung"><small>${label}</small><b>${body}</b>${note ? `<span>${note}</span>` : ''}</div>`;
  return `<section class="t13-chain" aria-label="From the year to today">
    ${rung(year, aim ? esc(aim) : '<button type="button" data-act="tab" data-tab="setup" data-k="aim">Write your aim for the year</button>')}
    ${rung('These 13 weeks', p.goals.map((g) => esc(g.name)).join(', ') || 'No goals yet', p.goals.length ? `${p.done} of ${p.target} steps` : '')}
    ${rung(week ? `Week ${week.n}, ${week.name}` : 'This week', tactics.length ? `${done} of ${tactics.length} tactics done` : 'No tactics yet', !tactics.length && week ? `Aim for about ${week.aim}` : '')}
    ${rung('Today', esc(must.t.trim() || 'No must-do yet'), must.t.trim() ? (must.done ? 'Done' : must.at ? `At ${must.at}` : '') : '')}
  </section>`;
}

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
    ${sunday >= current && list.length < T.MAX_TACTICS ? `<form data-form="tactic" data-week="${sunday}"><input type="text" name="t" data-k="tt" placeholder="Start with a verb: Draft the page" aria-label="New tactic" maxlength="200" autocomplete="off">
      ${goals.length ? `<select name="g" data-k="tg" aria-label="Goal for the new tactic">${goalOptions(goals, '')}</select>` : ''}<button type="submit">Add</button></form>` : ''}${hintFor('tactic')}
  </section>`;
}

// ── the scoreboard: one card per goal, readable in five seconds ──
const plainNumber = (v) => String(Math.round(v * 100) / 100);
function scoreCard(g, s, today) {
  const { drive: d, result: r } = s, unit = g.unit ? ' ' + esc(g.unit) : '';
  const word = !s.live ? '' : d ? (!d.target ? 'Vacation week' : d.n >= d.target ? 'Done this week' : d.ok ? 'On track' : `${d.short} to catch up`) : r.ok === null ? 'Not measured yet' : r.ok ? 'On track' : 'Needs a step';
  const driver = d ? `<div class="t13-drive"><b>${d.n}<small> of ${d.target}</small></b><span>${esc(g.drive)}</span>
      <button type="button" data-act="drive" data-by="-1" data-id="${esc(g.id)}" data-k="du-${esc(g.id)}" aria-label="Take one back: ${esc(g.drive)}"${d.today ? '' : ' disabled'}>−</button>
      <button type="button" class="t13-plus" data-act="drive" data-by="1" data-id="${esc(g.id)}" data-k="dr-${esc(g.id)}" aria-label="Did it: ${esc(g.drive)}">+1</button></div>
    <div class="t13-weeks" role="img" aria-label="${d.weeks.filter((w) => w === 'hit').length} weeks reached so far">${d.weeks.map((w, i) => `<i class="${w}" title="Week ${i + 1}"></i>`).join('')}</div>`
    : `<button type="button" data-act="tab" data-tab="setup" data-k="nodrive-${esc(g.id)}">Choose the weekly action that drives it</button>`;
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

// ── phone: Today first ──
function phoneHome(p, today) {
  const rows = p.goals.map((g) => {
    const cells = Array.from({ length: 14 }, (_, k) => {
      const key = T.addDays(today, k - 13), n = T.stepsOn(state, key, g.id);
      return `<i class="sq ${squareColor(n, key, today)}"></i>`;
    }).join('');
    return `<div class="t13-last"><span>${esc(g.name)}</span><div aria-hidden="true">${cells}</div></div>`;
  }).join('');
  const week = Math.floor(p.index / 7) + 1;
  return `<div class="t13 t13-light t13-phone">
    <header class="t13-phone-head"><div><b>${fmt(today, { weekday: 'long', day: 'numeric' })}</b><span>${p.index < 0 ? 'Starts ' + fmt(state.settings.start, { day: 'numeric', month: 'short' }) : p.index >= T.DAYS ? 'Cycle finished' : `Week ${week} of 13`}</span></div>${helpButton}</header>
    ${restartNote(today)}
    ${checkCard(true)}
    ${dayCard(today, true, true)}
    ${checkCard(false)}
    ${scoreboard(p, today)}
    ${tacticsBlock(today, today)}
    ${p.goals.length ? `<section class="t13-progress"><div class="t13-between"><b>${p.done} of ${p.target} steps</b><span>${T.paceText(p)}</span></div>${rows}<p class="t13-muted">The last 14 days</p></section>` : ''}
    ${comingUp(today, true)}
    <button type="button" class="t13-btn outline" data-act="goplan">Plan: dates and week table</button>
    <button type="button" class="t13-btn outline" data-act="tab" data-tab="setup">Goals and dates</button>
    ${parkedBlock(true)}
    <p class="t13-sync">${esc(syncNote)}</p>
  </div>`;
}

// ── PC: The line ──
function lineMap(p) {
  const X = [100, 360, 620, 880, 1140];
  const P = [...X.map((x) => [x, 80]), ...[...X].reverse().map((x) => [x, 215]), ...X.slice(1).map((x) => [x, 350])];
  const at = (q) => {
    const i = Math.min(12, Math.floor(q)), t = q - i, a = P[i], b = P[i + 1];
    if (a[1] === b[1]) return { x: a[0] + (b[0] - a[0]) * t, y: a[1] };
    const right = a[0] > 640, r = (b[1] - a[1]) / 2, arc = Math.PI * r, run = Math.abs(b[0] - a[0]), d = t * (arc + run);
    if (d <= arc) { const th = d / r; return { x: a[0] + (right ? 1 : -1) * Math.sin(th) * r, y: a[1] + r - Math.cos(th) * r }; }
    return { x: a[0] + (b[0] > a[0] ? 1 : -1) * (d - arc), y: b[1] };
  };
  const path = (to) => { let o = ''; const N = Math.ceil(to * 40); for (let k = 0; k <= N; k++) { const c = at(N ? (to * k) / N : 0); o += (k ? ' L' : 'M') + c.x.toFixed(1) + ' ' + c.y.toFixed(1); } return o; };
  const q = p.station, me = at(q);
  const stations = P.map(([x, y], i) => {
    const gate = i === 4 || i === 8 || i === 13;
    const last = i ? T.addDays(state.settings.start, i * 7 - 1) : state.settings.start;
    const away = i && Array.from({ length: 7 }, (_, k) => T.isAway(state, T.addDays(last, -k))).some(Boolean);
    const sub = gate || !i ? fmt(last, { day: 'numeric', month: 'short' }) : away ? 'Vacation' : '';
    return `<circle cx="${x}" cy="${y}" r="${gate ? 19 : 13}" class="stn${i <= q && p.target ? ' on' : ''}" stroke-width="${gate ? 8 : 4}"></circle>
      <text x="${x}" y="${y + 42}" class="stn-n">${i || 'Start'}</text><text x="${x}" y="${y + 61}" class="stn-s">${sub}</text>`;
  }).join('');
  const per = p.target / T.WEEKS;
  const stops = per > 1 && p.target <= 104 ? Array.from({ length: p.target - 1 }, (_, k) => (k + 1) / per).filter((v) => Math.abs(v - Math.round(v)) > 0.01).map((v) => { const c = at(v); return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" class="stop"></circle>`; }).join('') : '';
  return `<svg viewBox="0 0 1280 430" role="img" aria-label="${p.done} of ${p.target} steps along 13 weekly stations">
    <path d="${path(13)}" class="track"></path>${q > 0 ? `<path d="${path(q)}" class="ridden"></path>` : ''}${stops}${stations}
    <path d="M${me.x} ${me.y - 18} l-9 -12 h-27 v-28 h72 v28 h-27 Z" class="pin"></path><circle cx="${me.x}" cy="${me.y}" r="11" class="me"></circle>
    <text x="${me.x}" y="${me.y - 38}" class="pin-t">You</text></svg>`;
}

function weekRows(today, sel) {
  const sunday = T.weekStart(sel), duty = T.duties(state);
  const rows = Array.from({ length: 7 }, (_, k) => {
    const key = T.addDays(sunday, k), n = T.stepsOn(state, key), must = T.dayItems(state, key)[0].t;
    const note = duty.filter((d) => d.date === key).map((d) => d.title).join(', ') || (n ? `${n} ${n === 1 ? 'step' : 'steps'}` : key === today ? 'Today' : '');
    return `<button type="button" class="t13-row${key === sel ? ' open' : n ? ' done' : T.isAway(state, key) ? ' away' : ''}" data-act="pick" data-day="${key}" data-k="row-${key}" aria-pressed="${key === sel}">
      <b>${fmt(key, { weekday: 'short', day: 'numeric' })}</b><span>${esc(must || (T.isAway(state, key) ? 'Vacation' : ''))}</span><em>${esc(note)}</em></button>`;
  }).join('');
  const i = T.dayIndex(state, sunday);
  return `<section class="t13-week"><div class="t13-between">
    <h2>${i >= 0 && i < T.DAYS ? `Week ${Math.floor(i / 7) + 1}, ` : ''}${fmt(sunday, { day: 'numeric', month: 'long' })} to ${fmt(T.addDays(sunday, 6), { day: 'numeric', month: 'long' })}</h2>
    <span><button type="button" data-act="week" data-n="-7" data-k="prev" aria-label="Previous week">‹</button><button type="button" data-act="week" data-n="7" data-k="next" aria-label="Next week">›</button></span>
  </div>${rows}</section>`;
}

// ── PC: The dial ──
function dialMap(p, today, sel) {
  const xy = (deg, r) => { const a = ((deg - 90) * Math.PI) / 180; return (400 + Math.cos(a) * r).toFixed(1) + ' ' + (400 + Math.sin(a) * r).toFixed(1); };
  const step = 360 / T.DAYS;
  let ticks = '';
  p.goals.forEach((g, ring) => {
    const r = 340 - ring * 24;
    for (let i = 0; i < T.DAYS; i++) {
      const key = T.keyAt(state, i), lit = T.stepsOn(state, key, g.id);
      const color = lit ? g.color : T.isAway(state, key) ? '#6B5322' : key > today ? '#262A31' : '#3B404A';
      ticks += `<path d="M${xy((i + 0.5) * step, r)} L${xy((i + 0.5) * step, r - 18)}" stroke="${color}"></path>`;
    }
  });
  const sw = Math.floor(T.dayIndex(state, sel) / 7);
  const weeks = Array.from({ length: 13 }, (_, w) => { const [x, y] = xy((w * 7 + 3.5) * step, 366).split(' '); return `<text x="${x}" y="${+y + 6}" class="${w === sw ? 'on' : ''}">${w + 1}</text>`; }).join('');
  const arc = sw >= 0 && sw < 13 ? `<path d="M${xy(sw * 7 * step + 0.8, 350)} A350 350 0 0 1 ${xy((sw + 1) * 7 * step - 0.8, 350)}" class="arc"></path>` : '';
  const hand = p.index >= 0 && p.index < T.DAYS ? `<path d="M${xy((p.index + 0.5) * step, 208)} L${xy((p.index + 0.5) * step, 244)}" class="hand"></path>` : '';
  const gates = [28, 56, 91].map((d) => `<path d="M${xy(d * step, 244)} L${xy(d * step, 346)}" class="gate"></path>`).join('');
  return `<svg viewBox="0 0 800 800" role="img" aria-label="${p.done} of ${p.target} steps over 91 days">
    <g class="ticks">${ticks}</g>${arc}${gates}${hand}<g class="weeks">${weeks}</g>
    <text x="400" y="392" class="count">${p.done}</text><text x="400" y="434" class="of">of ${p.target} steps</text><text x="400" y="480" class="pace">${T.paceText(p)}</text></svg>`;
}

// ── PC: Squares ──
function squares(p, today, sel) {
  const duty = T.duties(state), byDate = new Set(duty.filter((d) => d.kind === 'event' || d.kind === 'deadline').map((d) => d.date));
  const end = T.keyAt(state, T.DAYS - 1);
  const cursor = sel < state.settings.start ? state.settings.start : sel > end ? end : sel;
  const lane = (name, note, cls, n) => `<div class="t13-lane"><span><b>${esc(name)}</b> <small>${note}</small></span><div>${
    Array.from({ length: 13 }, (_, w) => `<div>${Array.from({ length: 7 }, (_, k) => {
      const key = T.keyAt(state, w * 7 + k);
      const label = `${name}, ${fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })}`;
      return `<button type="button" tabindex="${key === cursor ? 0 : -1}" data-k="sq-${n}-${key}" data-lane="${n}" class="sq ${cls(key)}${key === sel ? ' sel' : ''}${key === today ? ' now' : ''}" data-act="pick" data-day="${key}" title="${esc(label)}" aria-label="${esc(label)}"></button>`;
    }).join('')}</div>`).join('')
  }</div></div>`;
  const months = Array.from({ length: 13 }, (_, w) => { const m = fmt(T.keyAt(state, w * 7), { month: 'short' }); return `<span>${w === 0 || m !== fmt(T.keyAt(state, (w - 1) * 7), { month: 'short' }) ? m : ''}</span>`; }).join('');
  const lanes = p.goals.map((g, n) => lane(g.name, `${T.stepsFor(state, g.id, today)}/${g.total}`, (key) => squareColor(T.stepsOn(state, key, g.id), key, today), n)).join('')
    + lane('Duties', '', (key) => (byDate.has(key) ? 'duty' : squareColor(0, key, today)), p.goals.length);
  const cards = p.goals.map((g) => {
    const n = T.stepsFor(state, g.id, today);
    return `<section class="t13-card"><div class="t13-between"><small>${esc(g.name)}</small><small>${n} of ${g.total} steps</small></div><h2>${esc(g.title)}</h2><div class="bar"><div style="width:${Math.min(100, Math.round((n / g.total) * 100))}%;background:${g.color}"></div></div></section>`;
  }).join('');
  return `<section class="t13-graph"><p class="t13-wrapnote">Top row: weeks 1 to 7. Bottom row: weeks 8 to 13.</p><div class="t13-months"><span></span><div>${months}</div></div>${lanes}
    <p class="t13-key"><i class="sq miss"></i>Nothing moved <i class="sq one"></i>One step <i class="sq two"></i>Two or more <i class="sq duty"></i>Duty <i class="sq away"></i>Vacation</p></section>
    <div class="t13-cards">${cards}</div>`;
}

// The phone has no day picker, so its rows are plain text.
function comingUp(today, plain) {
  const next = T.duties(state).filter((d) => d.date >= today && d.kind !== 'commitment' && !d.cont).slice(0, 3);
  return `<section class="t13-coming"><h2>Coming up</h2>${next.map((d) => {
    const n = T.diffDays(today, d.date);
    const row = `<span>${esc(d.title)}${d.of ? ` (for ${esc(d.of)})` : ''}</span><em>${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}</em>`;
    return plain ? `<div>${row}</div>` : `<button type="button" class="t13-row" data-act="pick" data-day="${d.date}">${row}</button>`;
  }).join('') || '<p class="t13-muted">Nothing plotted.</p>'}</section>`;
}

// ── goals and dates ──
const opened = new Map();    // goal id to true or false: sections stay as you left them when the page redraws
function setupView() {
  const goals = T.goalList(state), s = state.settings;
  const goalForm = (g) => `<form data-form="goal" data-id="${g ? esc(g.id) : ''}" class="t13-goalform">
    <label>Area<input type="text" name="name" value="${esc(g?.name)}" data-k="gn-${g ? g.id : 'new'}" placeholder="Work" maxlength="20" required></label>
    <label class="wide">What do you want to finish by ${fmt(T.addDays(s.start, T.DAYS - 1), { day: 'numeric', month: 'long' })}?<input type="text" name="title" value="${esc(g?.title)}" data-k="gt-${g ? g.id : 'new'}" placeholder="Trend pages for the monthly pack" maxlength="100" required></label>
    <label>Finished tasks it needs<input type="number" name="total" value="${g ? g.total : 13}" data-k="gs-${g ? g.id : 'new'}" min="1" max="91" required></label>
    <details data-goal="${g ? esc(g.id) : 'new'}"${opened.get(g ? g.id : 'new') ?? (g && !g.drive) ? ' open' : ''}><summary>Driver, measure and why</summary><div>
      <label class="wide">The weekly action that moves it<input type="text" name="drive" value="${esc(g?.drive)}" data-k="gd-${g ? g.id : 'new'}" placeholder="Full workout" maxlength="60"></label>
      <label>Times a week<input type="number" name="per" value="${esc(g?.per)}" data-k="gp-${g ? g.id : 'new'}" min="1" max="21"></label>
      <label>Result now<input type="number" step="any" name="from" value="${esc(g?.from)}" data-k="gf-${g ? g.id : 'new'}" placeholder="98"></label>
      <label>Result at the end<input type="number" step="any" name="to" value="${esc(g?.to)}" data-k="ge-${g ? g.id : 'new'}" placeholder="94"></label>
      <label>Unit<input type="text" name="unit" value="${esc(g?.unit)}" data-k="gu-${g ? g.id : 'new'}" placeholder="kg" maxlength="12"></label>
      <label class="wide">Why it matters<input type="text" name="why" value="${esc(g?.why)}" data-k="gw-${g ? g.id : 'new'}" maxlength="140"></label>
      <label class="wide">When it gets hard<input type="text" name="ifthen" value="${esc(g?.ifthen)}" data-k="gi-${g ? g.id : 'new'}" placeholder="If I miss the morning, then I do one set at lunch" maxlength="160"></label>
    </div></details>
    <button type="submit">${g ? 'Save' : 'Add goal'}</button>
    ${g ? `<button type="button" class="outline" data-act="dropgoal" data-id="${esc(g.id)}">Remove</button>` : ''}${hintFor(g ? 'goal-' + g.id : 'goal-new')}
  </form>`;
  const mine = Object.entries(state.duties).filter(([, d]) => !d.gone).sort((a, b) => (a[1].date < b[1].date ? -1 : 1));
  return `<div class="t13 t13-light t13-setup">
    <div class="t13-between"><h2>Goals and dates</h2><button type="button" class="t13-btn" data-act="tab" data-tab="line">Back</button></div>
    <p class="t13-muted">Up to ${T.MAX_GOALS} goals for 13 weeks. Each finished task you tie to a goal moves it one step.</p>
    <form data-form="year" class="t13-goalform">
      <label class="wide">Your aim for ${T.cycleYear(state)}, in one line<input type="text" name="t" value="${esc(state.years[T.cycleYear(state)]?.t)}" data-k="year" placeholder="Strong, present and ahead of month-end" maxlength="140"></label>
      <button type="submit">Save aim</button>${hintFor('year')}
    </form>
    ${goals.map((g) => goalForm(g)).join('')}${goals.length < T.MAX_GOALS ? goalForm(null) : ''}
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
const blankEntry = (date) => ({ id: '', title: '', kind: 'event', area: '', date, time: '', end: '', repeat: '', on: [], until: '', cost: '', why: '', prep: [], occ: '', moveto: '' });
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
  entry.on = data.getAll('on').map(Number);
  entry.prep = entry.prep.map((_, i) => ({ t: v['pt' + i] || '', n: Math.min(T.MAX_LEAD, Math.max(0, Math.round(+v['pn' + i]) || 0)) }));
}
const areaTag = (key) => { const a = T.AREAS[key]; return a ? `<b class="t13-tag" style="--area:${a.color}" title="${a.name}">${a.tag}</b> ` : ''; };
const shown = (d) => !areaFilter || (areaFilter === 'none' ? !d.area : d.area === areaFilter);
const trayDates = () => { const from = T.addDays(state.settings.start, trayN * T.DAYS); return [from, T.addDays(from, T.DAYS - 1)]; };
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
// Look: Nick Milo's Linear Calendar, at Kevin's request. A row per month, a column per day. Shape and colour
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
const showRoutine = () => { try { return localStorage.getItem(ROUTINE_KEY) === '1'; } catch { return false; } };

function linearSeg(x, shift, m) {
  const when = x.day === x.end ? dayName(x.day) : `${dayName(x.day)} to ${dayName(x.end)}`, tip = esc(`${x.title}, ${when}${T.AREAS[x.area] ? ', ' + T.AREAS[x.area].name : ''}`);
  const label = x.name ? `<span class="nm">${esc(x.title)}</span>` : '', run = x.day !== x.end;
  const bar = run ? `${x.head ? markSvg(x.area) : '<i class="stub"></i>'}${x.name === 'in' ? label : ''}<i class="ln"></i>${x.tail ? markSvg(x.area) : ''}${x.name === 'in' ? '' : label}` : markSvg(x.area) + label;
  return `<button type="button" class="ls ${run ? 'run' : 'one'} n-${x.name || 'off'}${x.head ? ' head' : ' cont'}${x.tail ? ' tail' : ''}${x.room === undefined ? '' : ' cut'}" style="grid-column:${x.a + shift + 1}/${x.b + shift + 2};grid-row:${x.lane + 2};--n:${x.b - x.a + 1};${x.room === undefined ? '' : `--room:${x.room};`}${lineStyle(x.area)}" data-k="ls-${esc(x.id)}-${x.orig}-${m}" data-act="planopen" data-id="${esc(x.id)}" data-day="${x.orig}" title="${tip}" aria-label="${tip}">${bar}</button>`;
}
function linearSheet(today) {
  const year = +T.cycleYear(state) + yearN, routine = showRoutine() && !blankPaper;
  const months = T.linearYear(blankPaper ? T.emptyState() : state, year, [...areasOff], byName()), cols = T.yearCols(byName());
  // Paper: one A4 page however full the year is. Heights in mm, and everything shrinks together when they add up to more.
  const tall = months.reduce((sum, mo) => sum + Math.max(4.4 + (routine ? 2.6 : 0) + 3.4 * Math.max(1, mo.lanes) + .6, 1.4 + 4 * mo.some.length), 0);
  const tabDay = today.startsWith(year + '-') ? today : year + '-01-01';
  const rows = months.map((mo) => {
    const long = fmt(mo.m + '-01', { month: 'long' }), name = long.slice(0, 3);
    const cells = Array.from({ length: cols }, (_, c) => {
      const i = c - mo.shift;
      if (i < 0 || i >= mo.days) return `<div class="ld nil" style="grid-column:${c + 2}"></div>`;
      const key = `${mo.m}-${String(i + 1).padStart(2, '0')}`, small = routine ? mo.small[i + 1] || [] : [];
      return `<button type="button" tabindex="${key === tabDay ? 0 : -1}" data-k="ld-${key}" class="ld${T.dateOf(key).getDay() % 6 ? '' : ' we'}${!blankPaper && key === today ? ' now' : ''}${panelOpen && !some && entry.date === key ? ' picked' : ''}" style="grid-column:${c + 2}" data-act="planday" data-day="${key}" aria-label="${fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })}"${small.length ? ` title="${esc(small.map((x) => x.title).join(', '))}"` : ''}><b>${i + 1}</b>${small.length ? `<span class="sm">${small.slice(0, 3).map((x) => markSvg(x.area)).join('')}</span>` : ''}</button>`;
    }).join('');
    const side = blankPaper ? '' : `${mo.some.map((x) => `<button type="button" class="sch${x.off ? ' off' : ''}" data-k="so-${esc(x.id)}" data-act="someopen" data-id="${esc(x.id)}" title="${esc(x.t)}">${markSvg(x.area)}<span>${esc(x.t)}</span></button>`).join('')}<button type="button" class="add t13-noprint" data-act="someadd" data-m="${mo.m}" data-k="some-${mo.m}" aria-label="Add something for sometime in ${long}">+ Sometime</button>`;
    return `<div class="lm${routine ? ' routine' : ''}" style="--lanes:${Math.max(1, mo.lanes)}"><h3 class="lmn">${name}</h3>${cells}${mo.segs.map((x) => linearSeg(x, mo.shift, mo.m)).join('')}<div class="some">${side}</div></div>`;
  }).join('');
  return `<section class="t13-lin" aria-label="The year ${year}">${markDefs()}<h2 class="lprint">${year}</h2><div class="lin-scroll"><div class="lin-grid${byName() ? ' byday' : ''}" style="--cols:${cols};--k:${Math.min(1, 172 / tall).toFixed(3)}"><div class="lm heads">${byName() ? Array.from({ length: cols }, (_, c) => `<span class="wd${c % 7 % 6 ? '' : ' we'}" style="grid-column:${c + 2}">${T.WEEKDAYS[c % 7]}</span>`).join('') : ''}<span class="sl">Sometime</span></div>${rows}</div></div></section>`;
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
  const year = +T.cycleYear(state) + yearN;
  const mode = (key, label) => `<button type="button" data-act="planmode" data-mode="${key}" data-k="pm-${key}" aria-pressed="${planMode === key}">${label}</button>`;
  const cat = (key, label) => `<button type="button" class="cat${areasOff.has(key) ? ' off' : ''}" data-act="areaoff" data-area="${key}" data-k="cat-${key}" aria-pressed="${!areasOff.has(key)}" title="${areasOff.has(key) ? 'Show' : 'Hide'} ${label}">${markSvg(key)}${label}</button>`;
  const head = `<header class="lhead t13-noprint"><span class="motif" aria-hidden="true">${markSvg('work')}<i></i>${markSvg('family')}</span><h1>Year plan</h1>
    <span class="yr"><button type="button" data-act="yearmove" data-n="-1" data-k="yprev" aria-label="Previous year">‹</button><b>${year}</b><button type="button" data-act="yearmove" data-n="1" data-k="ynext" aria-label="Next year">›</button></span>
    <span class="modes">${mode('dates', 'Dates')}${mode('year', 'Year')}${mode('energy', 'Energy')}${mode('table', 'Week table')}</span>
    <span class="tools"><button type="button" data-act="lineadd" data-k="lineadd">Add a date</button><button type="button" data-act="print" data-k="pprint">Print</button><button type="button" data-act="printblank" data-k="pblank">Print blank</button>${helpButton}</span></header>`;
  const cats = `<div class="lcats t13-noprint" role="group" aria-label="Show or hide an area"><span>Areas</span>${Object.entries(T.AREAS).map(([k, a]) => cat(k, a.name)).join('')}${cat('none', 'No area')}
    <span class="arr" role="group" aria-label="Arrange the days">${[['0', 'By date'], ['1', 'By day name']].map(([v, label]) => `<button type="button" data-act="arrange" data-v="${v}" data-k="arr-${v}" aria-pressed="${byName() === (v === '1')}">${label}</button>`).join('')}</span>
    <button type="button" class="cat rt" data-act="routine" data-k="routine" aria-pressed="${showRoutine()}">${showRoutine() ? 'Hide' : 'Show'} weekly repeats and preparation</button></div>`;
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
  const year = +T.cycleYear(state) + yearN, y = T.yearLoad(state, year, shown);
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
    <label>How often?<select name="repeat">${options(T.REPEATS, x.repeat)}</select></label>
    <fieldset class="days"><legend>On which days? None ticked means the same day as the date.</legend>${T.WEEKDAYS.map((n, i) => `<label><input type="checkbox" name="on" value="${i}"${x.on?.includes(i) ? ' checked' : ''}>${n}</label>`).join('')}</fieldset>
    <label class="until">Repeat until, optional<input type="date" name="until" value="${x.until}"></label>
    <label>Last day, only if it runs over several days<input type="date" name="end" value="${x.end}"></label>
    <h3>Energy cost</h3>
    <p class="t13-muted">How much of one day’s energy it takes. 100% is everything you have that day. Count getting ready, travel and recovery, not only the hours.</p>
    <div class="costs" role="group" aria-label="Energy cost">${costButtons(x.cost)}</div>
    <label>Or your own percentage<input type="number" name="cost" value="${x.cost || ''}" min="0" max="100" step="1" placeholder="None yet"></label>
    <label>Why that much?<input type="text" name="why" value="${esc(x.why)}" maxlength="140" autocomplete="off" placeholder="Two hours, the drive, and a late night"></label>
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
  return T.inCycle(state, today) ? T.weekStart(today) : state.settings.start;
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

// ── reset: the daily and the weekly on one page ──
function resetView() {
  const item = (title, when, act, { say, can, due }) => `<section class="t13-resetbox"><h2>${title}</h2><p class="t13-muted">${when}</p>
    ${can ? `<button type="button" class="t13-checkcard${due ? ' first' : ''}" data-act="${act}" data-k="${act}"><b>Open</b><span>${say}</span></button>` : `<p>${say}</p>`}</section>`;
  return `<div class="t13 t13-light t13-resetv"><div class="t13-between"><h1>Reset</h1>${helpButton}</div>
    ${item('Tonight’s check', 'Daily, Monday to Saturday', 'ckopen', check.status())}
    ${item('Sunday’s reset', 'Weekly, on Sunday. Missed it? Any day until Friday', 'wkopen', week.status())}
    <button type="button" class="t13-btn outline" data-act="cknumbers" data-k="cknumbers">What the numbers show</button><p class="t13-sync">${esc(syncNote)}</p></div>`;
}

// ── PC shell ──
function deskHome(p, today, sel) {
  if (tab === 'plan') return planView(today);
  const nav = `<nav class="t13-tabs" aria-label="13-week views">${[['line', 'Line'], ['dial', 'Dial'], ['squares', 'Squares'], ['setup', 'Goals']].map(([k, label]) =>
    `<button type="button" data-act="tab" data-tab="${k}" data-k="tab-${k}"${k === tab ? ' aria-current="page"' : ''}>${label}</button>`).join('')}${tab === 'squares' ? '<button type="button" data-act="print">Print</button>' : ''}${helpButton}</nav>`;
  if (tab === 'setup') return nav + setupView();

  const empty = p.goals.length ? '' : '<p class="t13-restart"><b>No goals yet.</b> <button type="button" class="t13-btn" data-act="tab" data-tab="setup">Add your goals</button></p>';
  const head = `<header class="t13-head"><h2>13 weeks to ${fmt(T.addDays(state.settings.start, T.DAYS - 1), { day: 'numeric', month: 'long' })}</h2>
    <p>${p.done} of ${p.target} steps done. ${T.paceText(p)}.</p>${nav}</header>`;
  const foot = `<p class="t13-sync">${esc(syncNote)}</p>`;
  if (tab === 'dial') {
    return `<div class="t13 t13-dark t13-dial">${head}${empty}${restartNote(today)}<div class="t13-cols">
      <div class="t13-dialbox">${dialMap(p, today, sel)}<p class="t13-muted">One ring per goal, outside in: ${p.goals.map((g) => `<span style="color:${g.color}">${esc(g.name)}</span>`).join(', ')}</p></div>
      <div class="t13-side">${checkCard(true)}${dayCard(sel)}${checkCard(false)}${weekRows(today, sel)}${parkedBlock()}</div></div>${foot}</div>`;
  }
  if (tab === 'squares') {
    return `<div class="t13 t13-dark t13-squares">${head}${empty}${restartNote(today)}${checkCard(true)}${checkCard(false)}${squares(p, today, sel)}<div class="t13-three">${dayCard(sel)}${weekRows(today, sel)}<div>${comingUp(today)}${parkedBlock()}</div></div>${foot}</div>`;
  }
  return `<div class="t13 t13-light t13-linev">${head}${empty}${restartNote(today)}${chain(p, today)}${checkCard(true)}${checkCard(false)}<div class="t13-map">${lineMap(p)}</div>${scoreboard(p, today)}
    <div class="t13-three">${dayCard(sel, true)}<div class="t13-col">${tacticsBlock(today, sel)}${weekRows(today, sel)}</div><div>${comingUp(today)}${parkedBlock()}</div></div>${foot}</div>`;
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

// Arrows walk the squares: left and right by day, page keys by week, up and down by row.
function squareKey(e) {
  const sq = e.target.closest('.t13-lane button.sq');
  if (!sq || e.altKey || e.ctrlKey || e.metaKey) return;
  const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7, Home: -T.DAYS, End: T.DAYS }[e.key];
  const row = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!step && !row) return;
  e.preventDefault();
  const i = Math.min(T.DAYS - 1, Math.max(0, T.dayIndex(state, sq.dataset.day) + (step || 0)));
  const last = root.querySelectorAll('.t13-lane').length - 1;
  const lane = Math.min(last, Math.max(0, +sq.dataset.lane + (row || 0)));
  selected = T.keyAt(state, i);
  render();
  root.querySelector(`[data-k="sq-${lane}-${selected}"]`)?.focus();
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
  if (shownToday && shownToday !== today) selected = null;
  shownToday = today;
  shownPhase = check.phase();
  const p = T.progress(state, today);
  const phone = () => (tab === 'setup' ? setupView() : tab === 'plan' ? planView(today) : phoneHome(p, today));
  // A redraw rebuilds the inner scrollers, so put them back where they were.
  const SCROLLERS = ['.t13-planmain', '.t13-side2'], was = SCROLLERS.map((q) => root.querySelector(q)?.scrollTop || 0), across = root.querySelector('.lin-scroll')?.scrollLeft || 0;
  const full = check.screen(tab) || week.screen(tab);
  if (!full && FULL.includes(tab)) tab = origin;      // its night is over
  root.innerHTML = (full || (tab === 'reset' ? resetView() : DESK.matches ? deskHome(p, today, selected || today) : phone())) + undoBar();
  for (const [k, v] of Object.entries(drafts)) { const el = root.querySelector(`form [data-k="${k}"]`); if (el) el.value = v; }
  fitText();
  if (toTop) { root.scrollTop = 0; toTop = false; }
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

const ACTIONS = {
  tab: (el) => { tab = el.dataset.tab; blankPaper = false; if (tab === 'setup') selected = null; toTop = true; },
  help: () => { openHelp(tab === 'plan' || tab === 'reset' ? tab : 't13'); return false; },
  goplan: () => { window.go('plan'); return false; },
  rhythm: () => { try { localStorage.setItem(RHYTHM_KEY, rhythmHidden() ? '0' : '1'); } catch { /* it just shows again next time */ } },
  today: () => { selected = null; },
  pick: (el) => { selected = el.dataset.day; },
  week: (el) => { selected = T.addDays(selected || todayKey(), +el.dataset.n); },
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
    if (c) { T.setItem(state, todayKey(), 0, { t: c.t, g: c.g, w: c.w, done: false }, Date.now()); save(); }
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
  dropgoal: (el) => {
    const g = state.goals[el.dataset.id];
    if (g && window.confirm(`Remove the goal "${g.title}"? Its steps stop counting.`)) { state.goals[g.id] = { ...g, gone: true, u: Date.now() }; save(); }
  },
  dropduty: (el) => { remove('duties', el.dataset.id); if (entry?.id === el.dataset.id) entry = null; },
  planday: (el) => { if (entry.id) entry = blankEntry(el.dataset.day); else entry.date = el.dataset.day; if (planMode === 'year') return openPanel(el); },
  lineadd: (el) => { if (entry.id || entry.some) entry = blankEntry(''); return openPanel(el); },
  panelclose: () => { panelOpen = false; some = null; if (entry.id || entry.some) entry = null; },
  areaoff: (el) => { const k = el.dataset.area; if (!areasOff.delete(k)) areasOff.add(k); },
  routine: () => { try { localStorage.setItem(ROUTINE_KEY, showRoutine() ? '0' : '1'); } catch { /* it just shows again next time */ } },
  arrange: (el) => { try { localStorage.setItem(BYDAY_KEY, el.dataset.v); } catch { /* back to day names next time */ } },
  someadd: (el) => { dropLink(); some = { id: '', m: el.dataset.m, t: '', area: '' }; return openPanel(el, true); },
  someopen: (el) => { const x = state.someday[el.dataset.id]; if (!x) return; dropLink(); some = { area: '', ...x, id: el.dataset.id }; return openPanel(el, true); },
  // The dated entry takes over when it is saved; until then the Sometime line stays.
  somedate: () => { entry = { ...blankEntry(''), title: some.t, area: some.area, some: some.id }; return openPanel(); },
  somedrop: (el) => { remove('someday', el.dataset.id); some = null; panelOpen = false; },
  planopen: (el) => { panelTop = true; const d = state.duties[el.dataset.id]; if (d) entry = { ...blankEntry(d.date), ...structuredClone(d), id: el.dataset.id, occ: el.dataset.day || '' };
    // On the phone the form sits under the year, so go to it.
    if (planMode === 'year') return openPanel(el);
    if (planMode === 'energy' && !DESK.matches) { render(); root.querySelector('.t13-planform').scrollIntoView(); return false; }
  },
  cost: (el) => { entry.cost = +el.dataset.n; },
  yearmove: (el) => { yearN = Math.min(5, Math.max(-5, yearN + +el.dataset.n)); },
  planclear: () => { entry = null; },
  traymove: (el) => { trayN = Math.min(8, Math.max(-8, trayN + +el.dataset.n)); },
  addprep: () => { entry.prep.push({ t: '', n: 7 }); render(); const line = root.querySelector(`[name=pt${entry.prep.length - 1}]`); line?.focus({ preventScroll: true }); line?.scrollIntoView({ block: 'nearest' }); return false; },
  unprep: (el) => { entry.prep.splice(+el.dataset.i, 1); },
};

Object.assign(ACTIONS, check.actions, week.actions);

const FORMS = {
  ...check.forms,
  park: (form, data) => {
    const t = data.t.trim();
    if (!t) return nudge('park', 'Write the idea first, then tap Park.', 'park');
    state.parked[newId()] = { t, u: Date.now() };
  },
  goal: (form, data) => {
    const name = data.name.trim(), title = data.title.trim(), total = Math.round(+data.total);
    if (!name || !title || !(total >= 1 && total <= 91)) return false;
    const goals = T.goalList(state), old = state.goals[form.dataset.id];
    if (!old && goals.length >= T.MAX_GOALS) return false;
    const color = old?.color || T.GOAL_COLORS.find((c) => !goals.some((g) => g.color === c)) || T.GOAL_COLORS[0];
    const id = old?.id || newId();
    const bad = (text) => { hint = { k: 'goal-' + (old ? id : 'new'), text }; opened.set(old ? id : 'new', true); render(); return false; };
    if (data.drive.trim() && !(+data.per >= 1)) return bad('Say how many times a week.');
    if (!data.from.trim() !== !data.to.trim()) return bad('Give the result now and at the end, or leave both empty.');
    if (data.from.trim() && +data.from === +data.to) return bad('The result now and at the end are the same.');
    const ends = data.from.trim() ? { from: +data.from, to: +data.to, unit: data.unit } : {};
    state.goals[id] = T.clean({ goals: { [id]: { name, title, total, color, order: old?.order ?? Date.now(), u: Date.now(), why: data.why, ifthen: data.ifthen, drive: data.drive, per: data.per, ...ends } } }).goals[id];
    opened.delete(old ? id : 'new');
    hint = { k: 'goal-' + (old ? id : 'new'), text: old ? 'Saved.' : `Added. "${name}" is above.` };
  },
  year: (form, data) => {
    state.years[T.cycleYear(state)] = { t: data.t.trim(), u: Date.now() };
    hint = { k: 'year', text: 'Saved.' };
  },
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
    if (!title || !data.date) return false;
    state.duties[newId()] = { title, date: data.date, u: Date.now() };
    hint = { k: 'duty', text: 'Added below.' };
  },
  plan: (form) => {
    readEntry(form);
    const { id, occ, moveto, ex, some: was, ...d } = entry;
    const say = (text) => { hint = { k: 'plan', text }; render(); return false; };
    if (!d.title.trim() || !d.date) return say('Give it a name and a date first.');
    if (d.end && d.end < d.date) return say('The last day is before the date.');
    if (d.repeat && d.until && d.until < d.date) return say('"Repeat until" is before the date.');
    if (id && state.duties[id]?.gone) return say('This was removed on another device. Press Cancel, then add it again.');
    if (was && (!state.someday[was] || state.someday[was].gone)) return say('This was already moved or removed on another device. Press Cancel.');
    const key = id || newId();
    // Skips and moves are changed by their own buttons, so the saved ones are kept.
    state.duties[key] = T.clean({ duties: { [key]: { ...d, ex: state.duties[id]?.ex, title: d.title.trim(), u: Date.now() } } }).duties[key];
    if (was) state.someday[was] = { ...state.someday[was], gone: true, u: Date.now() };
    hint = { k: 'plan', text: `Saved "${d.title.trim()}".` };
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

// The 13 weeks button in the menu always leads home, never back into Goals and dates.
export function home() {
  if (['setup', 'plan', 'check', 'start', 'numbers', 'week', 'reset'].includes(tab)) { tab = 'line'; toTop = true; }
  render();
}
// So does Reset.
export function openReset() {
  if (tab !== 'reset') { tab = 'reset'; toTop = true; }
  render();
}
// Plan has its own place in the menu but shares this view, its data and its redraws.
export function openPlan() {
  if (tab !== 'plan') { tab = 'plan'; blankPaper = false; toTop = true; closePanel(); }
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
    if (t && ACTIONS[t.dataset.act]?.(t) !== false) {
      render();
      // The pressed button may be gone or switched off now: keep the keyboard's place next to it.
      if (!root.contains(document.activeElement)) (t.dataset.act === 'drive' ? root.querySelector(`[data-k="dr-${t.dataset.id}"]`) : inTactics ? root.querySelector('.t13-tactics h2') : root.querySelector(/^(ck|wk)home$/.test(t.dataset.act) ? '.t13-checkcard' : '.t13c h1'))?.focus({ preventScroll: true });
    }
  });
  root.addEventListener('toggle', (e) => { if (e.target.dataset?.goal) opened.set(e.target.dataset.goal, e.target.open); }, true);
  // Typing saves as you go and never redraws, so a button pressed straight after still gets its click.
  root.addEventListener('input', (e) => {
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
    else squareKey(e);
  });
  // Refit when the view is first shown or its width changes.
  let width = 0;
  new ResizeObserver(() => { if (root.clientWidth !== width) { width = root.clientWidth; fitText(); } }).observe(root);
  root.addEventListener('change', (e) => {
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
    const again = { park: '[data-k="park"]', level: `[data-k="${form.querySelector('input').dataset.k}"]` }[form.dataset.form];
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
