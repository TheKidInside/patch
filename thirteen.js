// Thirteen: the 13-week views. Phone opens on Today; PC opens on The line, with Dial and Squares.
// Saved apart from Patch's own record: localStorage 'thirteen-<uid>' and users/{uid}/thirteen/state.
import * as T from './thirteen-core.js';

const DESK = window.matchMedia('(min-width: 1024px)');
let root = null;
let state = T.emptyState();
let cloud = null;            // { ref, db, runTransaction, unsub }
let storeKey = 'thirteen';
let syncNote = 'Saved on this device only until you are signed in.';
let tab = 'line';            // PC: line | dial | squares | setup. Phone: line shows Today.
let selected = null;         // day key; null follows today
let shownToday = '';
let saveTimer = null;
let stale = false;           // another device changed something while a field had focus

const todayKey = () => T.keyOf(new Date());
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (key, o) => T.dateOf(key).toLocaleDateString('en-GB', o);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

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
const goalOptions = (goals, cur) => `<option value="">No goal</option>${goals.map((g) => `<option value="${esc(g.id)}"${g.id === cur ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}`;

function dayCard(key, big) {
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
        <select data-k="goal-${i}" data-change="goal" data-i="${i}" data-day="${key}" aria-label="Goal for ${name}">${goalOptions(goals, it.g)}</select>
        ${isToday ? `<button type="button" class="t13-done" data-k="done-${i}" data-act="done" data-i="${i}" data-day="${key}" aria-pressed="${it.done}">${it.done ? 'Done ✓' : 'Done'}</button>` : ''}
      </div>${counting && goals.length && it.done && !goals.some((g) => g.id === it.g) ? '<p class="t13-warn">Not counted: pick a goal</p>' : ''}</div>`;
  };
  const body = items.map(row).join('');
  return `<section class="t13-day${big ? ' big' : ''}">
    <p class="t13-muted">${label}</p>
    ${carry ? `<button type="button" class="t13-carry" data-act="carry">Carry over: ${esc(carry.t)}</button>` : ''}
    ${note ? `<p class="t13-muted">${note}</p>` : ''}
    ${body || '<p>Nothing was written.</p>'}
    ${isToday && !goals.length ? '<p class="t13-muted">Add your goals so finished items count.</p>' : ''}
    ${isToday ? '' : '<button type="button" class="t13-btn" data-act="today">Back to today</button>'}
  </section>`;
}

function parkedBlock() {
  return `<section class="t13-park">
    <h2>Parked until the next gate</h2>
    <form data-form="park"><input type="text" name="t" data-k="park" placeholder="Brain dump here" aria-label="Brain dump" maxlength="200" autocomplete="off"><button type="submit">Park</button></form>
    <ul>${T.parkedList(state).map((p) => `<li><span>${esc(p.t)}</span><button type="button" data-act="unpark" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.t)}">Remove</button></li>`).join('')}</ul>
  </section>`;
}

function restartNote(today) {
  const q = T.quietDays(state, today);
  if (q < 2) return '';
  return `<p class="t13-restart"><b>Start again here.</b> One must-do is enough. Nothing to catch up${q >= 7 ? '; make this week’s steps smaller' : ''}.</p>`;
}

const squareColor = (n, key, today) => n > 1 ? 'two' : n ? 'one' : T.isAway(state, key) ? 'away' : key < today ? 'miss' : 'later';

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
    <header class="t13-phone-head"><b>${fmt(today, { weekday: 'long', day: 'numeric' })}</b><span>${p.index < 0 ? 'Starts ' + fmt(state.settings.start, { day: 'numeric', month: 'short' }) : p.index >= T.DAYS ? 'Cycle finished' : `Week ${week} of 13`}</span></header>
    ${restartNote(today)}
    ${dayCard(today, true)}
    ${p.goals.length ? `<section class="t13-progress"><div class="t13-between"><b>${p.done} of ${p.target} steps</b><span>${T.paceText(p)}</span></div>${rows}<p class="t13-muted">The last 14 days</p></section>` : ''}
    ${comingUp(today, true)}
    <button type="button" class="t13-btn outline" data-act="tab" data-tab="setup">${p.goals.length ? 'Goals and dates' : 'Add your goals'}</button>
    ${parkedBlock()}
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
    const sunday = i ? T.addDays(state.settings.start, i * 7 - 1) : state.settings.start;
    const away = i && Array.from({ length: 7 }, (_, k) => T.isAway(state, T.addDays(sunday, -k))).some(Boolean);
    const sub = gate || !i ? fmt(sunday, { day: 'numeric', month: 'short' }) : away ? 'Vacation' : '';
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
  const monday = T.mondayOf(sel), duty = T.duties(state);
  const rows = Array.from({ length: 7 }, (_, k) => {
    const key = T.addDays(monday, k), n = T.stepsOn(state, key), must = T.dayItems(state, key)[0].t;
    const note = duty.filter((d) => d.date === key).map((d) => d.title).join(', ') || (n ? `${n} ${n === 1 ? 'step' : 'steps'}` : key === today ? 'Today' : '');
    return `<button type="button" class="t13-row${key === sel ? ' open' : n ? ' done' : T.isAway(state, key) ? ' away' : ''}" data-act="pick" data-day="${key}" data-k="row-${key}" aria-pressed="${key === sel}">
      <b>${fmt(key, { weekday: 'short', day: 'numeric' })}</b><span>${esc(must || (T.isAway(state, key) ? 'Vacation' : ''))}</span><em>${esc(note)}</em></button>`;
  }).join('');
  const i = T.dayIndex(state, monday);
  return `<section class="t13-week"><div class="t13-between">
    <h2>${i >= 0 && i < T.DAYS ? `Week ${Math.floor(i / 7) + 1}, ` : ''}${fmt(monday, { day: 'numeric', month: 'long' })} to ${fmt(T.addDays(monday, 6), { day: 'numeric', month: 'long' })}</h2>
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
  const duty = T.duties(state), byDate = new Set(duty.map((d) => d.date));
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
  const next = T.duties(state).filter((d) => d.date >= today).slice(0, 3);
  return `<section class="t13-coming"><h2>Coming up</h2>${next.map((d) => {
    const n = T.diffDays(today, d.date);
    const row = `<span>${esc(d.title)}</span><em>${n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`}</em>`;
    return plain ? `<div>${row}</div>` : `<button type="button" class="t13-row" data-act="pick" data-day="${d.date}">${row}</button>`;
  }).join('') || '<p class="t13-muted">Nothing plotted.</p>'}</section>`;
}

// ── goals and dates ──
function setupView() {
  const goals = T.goalList(state), s = state.settings;
  const goalForm = (g, i) => `<form data-form="goal" data-id="${g ? esc(g.id) : ''}" class="t13-goalform">
    <label>Area<input type="text" name="name" value="${esc(g?.name)}" data-k="gn-${i}" placeholder="Work" maxlength="20" required></label>
    <label class="wide">True on the last day<input type="text" name="title" value="${esc(g?.title)}" data-k="gt-${i}" placeholder="What will be true?" maxlength="100" required></label>
    <label>Steps<input type="number" name="total" value="${g ? g.total : 13}" data-k="gs-${i}" min="1" max="91" required></label>
    <button type="submit">${g ? 'Save' : 'Add goal'}</button>
    ${g ? `<button type="button" class="outline" data-act="dropgoal" data-id="${esc(g.id)}">Remove</button>` : ''}
  </form>`;
  const mine = Object.entries(state.duties).filter(([, d]) => !d.gone).sort((a, b) => (a[1].date < b[1].date ? -1 : 1));
  return `<div class="t13 t13-light t13-setup">
    <div class="t13-between"><h2>Goals and dates</h2><button type="button" class="t13-btn" data-act="tab" data-tab="line">Back</button></div>
    <p class="t13-muted">Up to ${T.MAX_GOALS} goals for 13 weeks. A step is one finished item. Ticked items add up toward each goal.</p>
    ${goals.map(goalForm).join('')}${goals.length < T.MAX_GOALS ? goalForm(null, goals.length) : ''}
    <h2>Cycle and vacation</h2>
    <form data-form="dates" class="t13-goalform">
      <label>Cycle starts (a Monday)<input type="date" name="start" value="${s.start}" data-k="start" required></label>
      <label>Vacation from<input type="date" name="awayFrom" value="${s.awayFrom}" data-k="from"></label>
      <label>Vacation to<input type="date" name="awayTo" value="${s.awayTo}" data-k="to"></label>
      <button type="submit">Save dates</button>
    </form>
    <h2>Duties</h2>
    <p class="t13-muted">Draft report (5th working day) and final report (9th) are added for you. Public holidays after 1 January are not allowed for.</p>
    <form data-form="duty" class="t13-goalform">
      <label class="wide">Duty<input type="text" name="title" data-k="dt" placeholder="Preaching" maxlength="60" required></label>
      <label>Date<input type="date" name="date" data-k="dd" required></label>
      <button type="submit">Add duty</button>
    </form>
    <ul class="t13-duties">${mine.map(([id, d]) => `<li><span>${esc(d.title)}, ${fmt(d.date, { day: 'numeric', month: 'long', year: 'numeric' })}</span><button type="button" data-act="dropduty" data-id="${esc(id)}">Remove</button></li>`).join('')}</ul>
    <p class="t13-sync">${esc(syncNote)}</p>
  </div>`;
}

// ── PC shell ──
function deskHome(p, today, sel) {
  const nav = `<nav class="t13-tabs" aria-label="13-week views">${[['line', 'Line'], ['dial', 'Dial'], ['squares', 'Squares'], ['setup', 'Goals']].map(([k, label]) =>
    `<button type="button" data-act="tab" data-tab="${k}" data-k="tab-${k}"${k === tab ? ' aria-current="page"' : ''}>${label}</button>`).join('')}${tab === 'squares' ? '<button type="button" data-act="print">Print</button>' : ''}</nav>`;
  if (tab === 'setup') return nav + setupView();
  const empty = p.goals.length ? '' : '<p class="t13-restart"><b>No goals yet.</b> <button type="button" class="t13-btn" data-act="tab" data-tab="setup">Add your goals</button></p>';
  const head = `<header class="t13-head"><h2>13 weeks to ${fmt(T.addDays(state.settings.start, T.DAYS - 1), { day: 'numeric', month: 'long' })}</h2>
    <p>${p.done} of ${p.target} steps done. ${T.paceText(p)}.</p>${nav}</header>`;
  const foot = `<p class="t13-sync">${esc(syncNote)}</p>`;
  if (tab === 'dial') {
    return `<div class="t13 t13-dark t13-dial">${head}${empty}${restartNote(today)}<div class="t13-cols">
      <div class="t13-dialbox">${dialMap(p, today, sel)}<p class="t13-muted">One ring per goal, outside in: ${p.goals.map((g) => `<span style="color:${g.color}">${esc(g.name)}</span>`).join(', ')}</p></div>
      <div class="t13-side">${dayCard(sel)}${weekRows(today, sel)}${parkedBlock()}</div></div>${foot}</div>`;
  }
  if (tab === 'squares') {
    return `<div class="t13 t13-dark t13-squares">${head}${empty}${restartNote(today)}${squares(p, today, sel)}<div class="t13-three">${dayCard(sel)}${weekRows(today, sel)}<div>${comingUp(today)}${parkedBlock()}</div></div>${foot}</div>`;
  }
  return `<div class="t13 t13-light t13-linev">${head}${empty}${restartNote(today)}<div class="t13-map">${lineMap(p)}</div>
    <div class="t13-three">${dayCard(sel, true)}${weekRows(today, sel)}<div>${comingUp(today)}${parkedBlock()}</div></div>${foot}</div>`;
}

// Text lines grow with what is in them, so a long must-do stays readable.
function fitText() {
  root.querySelectorAll('textarea.t13-text').forEach((el) => {
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  });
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
  const focus = active?.dataset?.k;
  const today = todayKey();
  if (shownToday && shownToday !== today) selected = null;
  shownToday = today;
  const p = T.progress(state, today);
  root.innerHTML = DESK.matches ? deskHome(p, today, selected || today) : tab === 'setup' ? setupView() : phoneHome(p, today);
  fitText();
  if (focus) root.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
}

const ACTIONS = {
  tab: (el) => { tab = el.dataset.tab; if (tab === 'setup') selected = null; },
  today: () => { selected = null; },
  pick: (el) => { selected = el.dataset.day; },
  week: (el) => { selected = T.addDays(selected || todayKey(), +el.dataset.n); },
  print: () => { window.print(); return false; },
  done: (el) => {
    const day = el.dataset.day;
    if (day !== todayKey()) return;                 // only today can be ticked: no backfilling
    const i = +el.dataset.i, it = T.dayItems(state, day)[i];
    if (!it.t.trim() && !it.done) return false;
    T.setItem(state, day, i, { done: !it.done }, Date.now());
    save();
  },
  carry: () => {
    const c = T.carryOver(state, todayKey());
    if (c) { T.setItem(state, todayKey(), 0, { t: c.t, g: c.g, done: false }, Date.now()); save(); }
  },
  unpark: (el) => { const p = state.parked[el.dataset.id]; if (p) { state.parked[el.dataset.id] = { ...p, gone: true, u: Date.now() }; save(); } },
  dropgoal: (el) => {
    const g = state.goals[el.dataset.id];
    if (g && window.confirm(`Remove the goal "${g.title}"? Its steps stop counting.`)) { state.goals[g.id] = { ...g, gone: true, u: Date.now() }; save(); }
  },
  dropduty: (el) => { const d = state.duties[el.dataset.id]; if (d) { state.duties[el.dataset.id] = { ...d, gone: true, u: Date.now() }; save(); } },
};

const FORMS = {
  park: (form, data) => {
    const t = data.t.trim();
    if (t) state.parked[newId()] = { t, u: Date.now() };
  },
  goal: (form, data) => {
    const name = data.name.trim(), title = data.title.trim(), total = Math.round(+data.total);
    if (!name || !title || !(total >= 1 && total <= 91)) return false;
    const goals = T.goalList(state), old = state.goals[form.dataset.id];
    if (!old && goals.length >= T.MAX_GOALS) return false;
    const color = old?.color || T.GOAL_COLORS.find((c) => !goals.some((g) => g.color === c)) || T.GOAL_COLORS[0];
    const id = old?.id || newId();
    state.goals[id] = { id, name, title, total, color, order: old?.order ?? Date.now(), u: Date.now() };
  },
  dates: (form, data) => {
    if (!data.start) return false;
    let { awayFrom, awayTo } = data;
    if (awayFrom && awayTo && awayTo < awayFrom) [awayFrom, awayTo] = [awayTo, awayFrom];
    state.settings = { start: T.mondayOf(data.start), awayFrom: awayFrom || awayTo || '', awayTo: awayTo || awayFrom || '', u: Date.now() };
  },
  duty: (form, data) => {
    const title = data.title.trim();
    if (!title || !data.date) return false;
    state.duties[newId()] = { title, date: data.date, u: Date.now() };
  },
};

export function mount(el) {
  root = el;
  const last = localStorage.getItem('thirteen-uid');
  if (last) storeKey = 'thirteen-' + last;   // show your own data before sign-in has answered
  state = loadLocal();
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-act]');
    if (t && ACTIONS[t.dataset.act]?.(t) !== false) render();
  });
  // Typing saves as you go and never redraws, so a button pressed straight after still gets its click.
  root.addEventListener('input', (e) => {
    const t = e.target.closest('[data-input="text"]');
    if (!t) return;
    if (/[\r\n]/.test(t.value)) t.value = t.value.replace(/[\r\n]+/g, ' ');
    fitText();
    T.setItem(state, t.dataset.day, +t.dataset.i, { t: t.value }, Date.now());
    save();
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('textarea.t13-text')) e.preventDefault();
    else squareKey(e);
  });
  // Refit when the view is first shown or its width changes.
  let width = 0;
  new ResizeObserver(() => { if (root.clientWidth !== width) { width = root.clientWidth; fitText(); } }).observe(root);
  root.addEventListener('change', (e) => {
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
    if (!handler || handler(form, Object.fromEntries(new FormData(form))) === false) return;
    save();
    form.reset();
    document.activeElement?.blur();
    render();
    if (form.dataset.form === 'park') root.querySelector('[data-k="park"]')?.focus({ preventScroll: true });
  });
  // Catch up once the field is left. The pause lets the press that took the focus land first.
  root.addEventListener('focusout', () => setTimeout(() => { if (stale) render(true); }, 250));
  DESK.addEventListener('change', () => render());
  window.addEventListener('online', () => { if (cloud) push(); });
  // Left open overnight, the screen moves to the new day by itself.
  const rollover = () => { if (shownToday && todayKey() !== shownToday) { document.activeElement?.blur(); render(); } };
  setInterval(rollover, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rollover(); else if (saveTimer) push(); });
  render();
}
