// The nightly check: five taps in the evening, one button in the morning, the numbers when asked for.
// thirteen.js owns the data and the screen; this file is given what it needs and draws three full screens of its own.
import * as T from './thirteen-core.js';
import * as C from './check-core.js';

export const TIMES = ['08:00', '13:30', '20:30'];
const SMALLER = ['Open it, nothing else', 'Do two minutes, then I can stop', 'Put what I need in front of me'];
const BARRIERS = ['Charge my phone in another room', 'Block YouTube until I have started', 'Close everything I do not need'];
const TWO_MINUTES = 120000;

// The pieces every full screen is built from. week.js uses them too.
export function parts(esc) {
  const opt = (label, on, act, data = '', cls = '', k = label) => `<button type="button" class="t13c-opt ${cls}" aria-pressed="${on}" data-act="${act}" ${data} data-k="${act}-${k}">${esc(label)}</button>`;
  const big = (label, act, cls = '') => `<button type="button" class="t13c-big ${cls}" data-act="${act}" data-k="${act}">${label}</button>`;
  const quiet = (label, act) => `<button type="button" class="t13c-quiet" data-act="${act}" data-k="${act}">${label}</button>`;
  const page = (cls, body) => `<div class="t13 t13-check ${cls}"><div class="t13c">${body}</div></div>`;
  return { opt, big, quiet, page };
}

export function createCheck({ state, save, render, open, tab, root, nudge, newId, drafts, todayKey, esc, fmt }) {
  let a = null;                // tonight's answers while they are being tapped: { day, s, n, t, g, w, own, at, sure, f, fix, touched, step, small, asked, kept }
  let run = null;              // the two minutes: { end, n, day }
  let ticker = null;

  const must = (key) => T.dayItems(state(), key)[0];
  // Another device may change the record while this screen is open. Whatever was not tapped here follows the record.
  const PARTS = { s: ['s'], n: ['n'], job: ['t', 'g', 'w', 'own', 'f'], at: ['at'], sure: ['sure'], fix: ['fix'] };
  function refresh() {
    const c = state().checks[a.day] || {}, next = must(T.addDays(a.day, 1));
    const now = { s: C.started(state(), a.day), n: c.n ?? null, t: next.t.trim(), g: next.g, w: next.w, own: '', f: next.f, at: next.at, sure: c.sure ?? null, fix: c.fix || '' };
    for (const [part, keys] of Object.entries(PARTS)) if (!a.touched.has(part)) for (const k of keys) a[k] = now[k];
  }
  const set = (part, values) => { a.touched.add(part); Object.assign(a, values); };
  function begin() {
    const day = C.checkDay();
    // Answers in progress keep their night past 4 am. An untouched screen left open moves on by itself.
    if (a && a.day !== day && !a.touched.size && (a.step === 'ask' || (a.step === 'night' && evening()))) a = null;
    if (a) { refresh(); return; }
    if (T.dateOf(day).getDay() === 0) return;      // Sunday has its own reset (week.js)
    a = { day, touched: new Set(), step: state().checks[day]?.sure === undefined ? 'ask' : 'night', small: false, asked: false };
    refresh();
    a.auto = a.s !== null && a.n !== null && a.sure === null;
  }
  const hasMust = () => !!must(a.day).t.trim();
  const missing = () => [hasMust() && a.s === null && 'started', hasMust() && a.n === null && 'drifts', !a.t && 'must-do', !a.at && 'time', a.sure === null && 'how sure'].filter(Boolean);
  function store() {
    refresh();
    const now = Date.now();
    const mine = a.touched.has('job') && C.wrote(state(), a.day, a.t);
    a.kept = C.planNext(state(), a.day, { t: a.t, g: a.g, w: a.w, at: a.at, f: a.f }, now, newId()) || a.kept;
    C.setCheck(state(), a.day, { s: hasMust() && a.s !== null ? a.s : undefined, n: hasMust() && a.n !== null ? a.n : undefined, sure: a.sure, fix: a.fix || undefined, ...(mine ? { j: a.t } : {}) }, now);
    a.touched.clear();
    save();
  }

  // ── drawing ──
  const { opt, big, quiet, page } = parts(esc);
  const own = (k, value, label) => `<input type="text" data-check="${k}" data-k="own-${k}" value="${esc(value)}" placeholder="Or in your own words" aria-label="${label}" maxlength="${k === 'job' ? 200 : 120}" autocomplete="off">`;

  function questions() {
    const today = must(a.day), late = a.day !== todayKey(), list = C.choices(state(), a.day);
    if (a.t && !a.own && !list.some((x) => x.t === a.t)) list.unshift({ t: a.t, g: a.g, w: a.w });
    const left = missing();
    return page('', `<div class="t13-between"><h1 tabindex="-1">Tonight’s check</h1><button type="button" class="t13c-close" data-act="ckhome" data-k="ckhome">Close</button></div>
      ${hasMust() ? `<section><h2>Did you start ${late ? 'yesterday' : 'today'}’s must-do?</h2><p>${esc(today.t)}</p><div class="t13c-row two">${opt('Yes', a.s === true, 'ckstart', 'data-v="1"')}${opt('No', a.s === false, 'ckstart', 'data-v="0"')}</div></section>
      <section><h2>How many times did you drift?</h2><div class="t13c-row four">${['0', '1', '2', '3+'].map((l, n) => opt(l, a.n === n, 'ckdrift', `data-v="${n}"`)).join('')}</div>${a.auto ? '<p class="t13c-auto">Filled in from this morning. Tap to change it.</p>' : ''}</section>`
    : `<p>No must-do was set for ${late ? 'yesterday' : 'today'}, so there is nothing to look back on.</p>`}
      <section><h2>What’s ${late ? 'today' : 'tomorrow'}’s must-do?</h2><div class="t13c-row">${list.map((x, i) => opt(x.t, !a.own && a.t === x.t, 'ckjob', `data-g="${esc(x.g)}" data-w="${esc(x.w)}"`, 'left', i)).join('')}${own('job', a.own, 'Another must-do')}</div>
        <div class="t13c-row four">${TIMES.map((t) => opt(t, a.at === t, 'cktime')).join('')}<input type="time" data-check="at" data-k="own-at" value="${esc(a.at)}" aria-label="Another time"></div></section>
      <section><h2>How sure are you that you’ll start?</h2><div class="t13c-row six">${Array.from({ length: 11 }, (_, i) => opt(String(i), a.sure === i, 'cksure', `data-v="${i}"`)).join('')}</div></section>
      <div class="t13c-end">${left.length ? `<p role="status">Still to tap: ${left.join(', ')}</p>` : big('Done', 'ckdone')}</div>`);
  }
  function question() {
    const kind = a.small ? 'small' : C.signal(state(), a.day, a);
    const [why, q, list, act] = {
      stuck: ['Two days without starting', 'Is it too big, or are you avoiding it?', ['Too big: make it smaller', 'Avoiding it: just the first two minutes', 'The time was wrong: change it'], 'ckstuck'],
      small: ['Too big', 'What’s a smaller first move?', SMALLER, 'ckfirst'],
      unsure: [`You said ${a.sure} out of 10`, 'What’s a smaller first move?', SMALLER, 'ckfirst'],
      drift: ['You drifted 3 or more times', 'What can you move out of reach?', BARRIERS, 'ckfix'],
    }[kind] || ['', 'What’s a smaller first move?', SMALLER, 'ckfirst'];
    return page('blue', `<p>${why}</p><h1 tabindex="-1">${q}</h1><div class="t13c-row">${list.map((l, i) => opt(l, false, act, `data-v="${i}"`, 'left', i)).join('')}
      ${kind === 'stuck' ? '' : `<form data-form="ckown" data-kind="${act}"><input type="text" name="t" data-k="ckown" placeholder="Or in your own words" aria-label="Your own answer" maxlength="120" autocomplete="off"><button type="submit">Use it</button></form>`}</div>${quiet('Not tonight', 'ckskip')}`);
  }
  function night() {
    const key = T.addDays(a.day, 1), it = must(key), c = state().checks[a.day] || {}, now = key === todayKey();
    const boxes = Array.from({ length: 7 }, (_, i) => {
      const d = T.addDays(a.day, i - 6), s = C.started(state(), d), name = fmt(d, { weekday: 'short' });
      return `<div><i class="${s ? 'yes' : s === false ? 'no' : ''}" role="img" aria-label="${name}: ${s ? 'started' : s === false ? 'not started' : 'blank'}"></i>${name}</div>`;
    }).join('');
    return page('dark', `<p>That’s it. ${now ? 'Today' : 'Tomorrow'}:</p><div class="t13c-mid"><span class="t13c-huge">${esc(it.at)}</span><h1 tabindex="-1">${esc(it.t)}</h1>${it.f ? `<p>First move: ${esc(it.f)}</p>` : ''}${c.fix ? `<p>Tonight: ${esc(c.fix)}</p>` : ''}${c.sure === undefined ? '' : `<p class="t13c-soft">${c.sure} out of 10 sure</p>`}${a.kept ? `<p class="t13c-soft">${esc(a.kept)}</p>` : ''}</div>
      <div class="t13c-week">${boxes}</div><p class="t13c-soft">Filled means you started. A faint box is a night you skipped.</p>
      ${big('Good night', 'ckhome')}<div class="t13-between">${quiet('Change my answers', 'ckedit')}${quiet('What the numbers show', 'cknumbers')}</div>`);
  }
  const left = () => Math.max(0, Math.ceil((run.end - Date.now()) / 1000));
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const driftText = () => (run.n ? `Drifted ${run.n === 1 ? 'once' : run.n + ' times'}. You came back.` : '');
  function morning() {
    const it = must(run.day), s = left();
    return page('', `<p>${it.at ? esc(it.at) + ', your must-do' : 'Your must-do'}</p><div class="t13c-mid"><h1 class="t13c-job" tabindex="-1">${esc(it.t)}</h1>${it.f ? `<p>First move: ${esc(it.f)}</p>` : ''}</div>
      ${s ? `<span class="t13c-huge" role="timer" data-clock>${clock(s)}</span><div class="t13c-bar"><div style="width:${Math.round(100 - s / 1.2)}%"></div></div><p role="status">${driftText()}</p>${big('I drifted, back now', 'ckback', 'ink')}${quiet('Leave the timer', 'ckhome')}`
    : `<p class="t13c-say" role="status">You started. Keep going, or stop here. Tonight’s first two answers are already filled in.</p>${big('Back to today', 'ckhome')}`}`);
  }
  function numbers() {
    const r = C.numbers(state(), C.checkDay()), few = r.answered < 5;
    const bars = (title, rows) => (rows.length ? `<section><h2>${title}</h2>${rows.map((x) => `<div class="t13c-num"><span>${x.name}</span><div class="t13c-bar"><div style="width:${Math.round((x.n / x.of) * 100)}%"></div></div><b>${x.n} of ${x.of}</b></div>`).join('')}</section>` : '');
    const low = (w) => w.toLowerCase();
    return page('', `<div class="t13-between"><p>The last two weeks</p><button type="button" class="t13c-close" data-act="ckhome" data-k="ckhome">Close</button></div>
      <h1 tabindex="-1">${few ? 'Too early to say' : r.found ? `You start more in the ${low(r.found.best)} than in the ${low(r.found.worst)}` : `You started ${r.started} of ${r.answered} must-dos`}</h1>
      ${few ? `<p>${r.answered} of ${r.nights} days answered so far. Five is enough for a first look.</p>` : ''}
      ${bars('Started, by time', r.byTime)}${bars('Started, by how sure you were', r.bySure)}
      ${few ? '' : `<p>You drifted ${r.drifts === 1 ? 'once' : r.drifts + ' times'} in ${r.answered} days (3+ counts as 3).</p>`}
      ${r.found && !few ? `<div class="t13c-try"><h2>Try this week: every must-do in the ${low(r.found.best)}</h2></div>` : ''}`);
  }

  // ── what thirteen.js asks for ──
  function screen(name) {
    if (name !== 'check') a = null;
    if (name === 'check') { begin(); return !a ? '' : a.step === 'ask' ? questions() : a.step === 'why' ? question() : night(); }
    if (name === 'start' && run) return morning();
    if (name === 'numbers') return numbers();
    return '';
  }
  // The way in. From five in the afternoon it is the first thing on the page; before that it waits lower down.
  const evening = () => { const h = new Date().getHours(); return h >= 17 || h < 4; };
  function card(first) {
    const day = C.checkDay(), done = state().checks[day]?.sure !== undefined, next = must(T.addDays(day, 1));
    if (first !== (evening() && !done)) return '';
    return `<button type="button" class="t13-checkcard${first ? ' first' : ''}" data-act="ckopen" data-k="ckopen"><b>Tonight’s check</b><span>${done ? `Done. ${esc([next.at, next.t].filter(Boolean).join(' '))}` : 'Five taps, about 30 seconds'}</span></button>`;
  }
  // On the Reset page. On Sundays the weekly one takes its place.
  function status() {
    const day = C.checkDay(), done = state().checks[day]?.sure !== undefined, next = must(T.addDays(day, 1));
    if (T.dateOf(day).getDay() === 0) return { say: 'On Sundays the weekly reset takes its place', can: false, due: false };
    return { say: done ? `Done. ${esc([next.at, next.t].filter(Boolean).join(' '))}` : evening() ? 'Five taps, about 30 seconds' : 'Best in the evening. Five taps', can: true, due: evening() && !done };
  }
  function startRow(key, it) {
    if (key !== todayKey() || it.done) return '';
    const on = run?.day === key && left() > 0, s = C.started(state(), key);
    return `${it.f ? `<p class="t13-first">First move: ${esc(it.f)}</p>` : ''}<button type="button" class="t13-start" data-act="ckgo" data-k="ckgo">${on ? 'Back to the timer' : s ? 'Started ✓ Another two minutes' : 'Start two minutes'}</button>`;
  }
  function tick() {
    clearInterval(ticker);
    ticker = setInterval(() => {
      if (!run) { clearInterval(ticker); return; }
      const s = left(), el = root().querySelector('[data-clock]');
      if (!s) { clearInterval(ticker); render(true); return; }
      if (el) { el.textContent = clock(s); root().querySelector('.t13c-bar div').style.width = `${Math.round(100 - s / 1.2)}%`; }
    }, 1000);
  }
  const after = () => { delete drafts.ckown; a.step = 'night'; store(); };

  const actions = {
    ckopen: () => { a = null; open('check'); },
    ckhome: () => { a = null; open('line'); },
    cknumbers: () => { a = null; open('numbers'); },
    ckedit: () => { a.step = 'ask'; a.small = false; a.asked = false; },
    ckstart: (el) => { set('s', { s: el.dataset.v === '1' }); a.auto = false; },
    ckdrift: (el) => { set('n', { n: +el.dataset.v }); a.auto = false; },
    ckjob: (el) => { set('job', { f: a.t === el.textContent ? a.f : '', t: el.textContent, g: el.dataset.g, w: el.dataset.w, own: '' }); },
    cktime: (el) => { set('at', { at: el.textContent }); },
    cksure: (el) => { set('sure', { sure: +el.dataset.v }); },
    ckdone: () => { if (missing().length) return; delete drafts.ckown; a.kept = ''; if (a.n !== 3 && a.fix) set('fix', { fix: '' }); a.step = C.signal(state(), a.day, a) && !a.asked ? 'why' : 'night'; a.asked = true; store(); },
    ckstuck: (el) => {
      delete drafts.ckown;
      if (el.dataset.v === '0') { a.small = true; return; }
      if (el.dataset.v === '1') { set('job', { f: SMALLER[1] }); after(); return; }
      set('at', { at: '' }); a.step = 'ask';
    },
    ckfirst: (el) => { set('job', { f: SMALLER[+el.dataset.v] }); after(); },
    ckfix: (el) => { set('fix', { fix: BARRIERS[+el.dataset.v] }); after(); },
    ckskip: () => { delete drafts.ckown; a.step = 'night'; },
    // Pressing Start is starting. It can still be changed to No in the evening.
    ckgo: () => {
      const day = todayKey();
      if (!must(day).t.trim()) return nudge('done-0', 'Write the must-do first, then press Start.', 'text-0');
      if (!(run?.day === day && left() > 0)) {
        run = { end: Date.now() + TWO_MINUTES, n: 0, day };
        if (C.started(state(), day) !== true || state().checks[day]?.n === undefined) { C.setCheck(state(), day, { s: true, n: state().checks[day]?.n ?? 0 }, Date.now()); save(); }
        tick();
      }
      open('start');
    },
    ckback: () => { run.n++; C.setCheck(state(), run.day, { n: Math.min(3, (state().checks[run.day]?.n || 0) + 1) }, Date.now()); save(); },
  };
  const forms = {
    ckown: (form, data) => {
      const t = data.t.trim();
      if (!t || !a) return false;
      if (form.dataset.kind === 'ckfix') set('fix', { fix: t }); else set('job', { f: t });
      after();
    },
  };
  // Typing never redraws; only the line under it that says what is still missing changes.
  function input(el) {
    if (!a) return;
    if (el.dataset.check === 'at') set('at', { at: el.value });
    else { set('job', { own: el.value, t: el.value.trim(), g: '', w: '', f: '' }); root().querySelectorAll('[data-act="ckjob"]').forEach((b) => b.setAttribute('aria-pressed', 'false')); }
    const more = missing();
    root().querySelector('.t13c-end').innerHTML = more.length ? `<p role="status">Still to tap: ${more.join(', ')}</p>` : big('Done', 'ckdone');
  }
  const forget = () => { a = null; run = null; clearInterval(ticker); };
  // Changes when the card should move or start a new night, so an app left open redraws.
  const phase = () => C.checkDay() + evening();
  return { screen, phase, evening, card, status, startRow, actions, forms, input, forget };
}
