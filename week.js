// Sunday's reset: last week, the week ahead, one question if unsure. On Sundays it takes the place of the nightly check.
// thirteen.js owns the data and the screen, as it does for check.js, and the look comes from there too.
import * as T from './thirteen-core.js';
import * as C from './check-core.js';
import * as W from './week-core.js';
import { TIMES, parts } from './check.js';

const FIXES = ['Do only the first step this week', 'Drop one other thing', 'Ask someone to help'];
const EXTRAS = ['Clear the desk', 'Workout clothes', 'Homeschool things', 'Phone out of reach'];

export function createWeek({ state, save, open, root, newId, todayKey, evening, esc, fmt }) {
  const { opt, big, quiet, page } = parts(esc);
  let a = null;                // answers being tapped: { day: the week's Sunday, on: the night it is done, step, touched, glad, v, her, t, g, w, own, at, sure, fix, ex, miss, addT, addD, asked, quick, kept }

  // The day the must-do is for: Monday, or tomorrow when the reset is done later in the week.
  const target = () => T.addDays(a.on, 1);
  const monday = () => T.dayItems(state(), target())[0];
  const late = () => a.on !== a.day;
  const word = () => (target() === todayKey() ? 'today' : late() ? 'tomorrow' : 'Monday');
  const rec = () => state().resets[a.day];
  // Whatever was not tapped here follows the record, so another device's edit is never undone.
  function refresh() {
    const r = rec() || {}, m = monday(), has = (k) => a.touched.has(k);
    if (!has('glad')) a.glad = r.glad || '';
    if (!has('her')) a.her = r.her ?? null;
    if (!has('sure')) a.sure = r.sure ?? null;
    if (!has('fix')) a.fix = r.fix || '';
    if (!has('job')) Object.assign(a, { t: m.t.trim(), g: m.g, w: m.w, own: '' });
    if (!has('at')) a.at = m.at;
    a.v = { ...r.v, ...(a.quick ? {} : a.tapped) };           // the two-tap version decides nothing about leftovers
    // A leftover may have been renamed or dropped since it was picked.
    const list = W.jobs(state(), a.day, a.v, a.on);
    if (!a.own && a.t) { const now = (list.find((x) => a.w && x.w === a.w) || list.find((x) => x.t === a.t)); Object.assign(a, now || { t: '', g: '', w: '' }); }
    return list;
  }
  const set = (part, values) => { a.touched.add(part); Object.assign(a, values); };
  // Any day once it is done, to read it again. Not done: until Friday, because on Saturday the next one is tomorrow.
  const canOpen = () => { const on = C.checkDay(); return !!state().resets[T.weekStart(on)] || T.dateOf(on).getDay() < 6; };
  function begin() {
    const on = C.checkDay(), day = T.weekStart(on);
    if (a && a.on !== on && !a.touched.size) a = null;       // left open untouched: it moves on by itself
    if (!a && canOpen()) {
      const r = state().resets[day];
      a = { day, on, step: r ? 'done' : 'back', touched: new Set(), tapped: {}, quick: !!r?.q, miss: r && !r.q ? 'all' : '', addT: '', addD: '', asked: false, kept: '' };
    }
    if (a) refresh();
  }

  const goodDate = (v) => /^20\d\d-\d\d-\d\d$/.test(v);
  const left = () => W.leftovers(state(), a.day);
  function missing() {
    const job = !a.t && 'what matters';
    if (a.step === 'tired') return [job, !a.at && (late() ? 'time' : 'Monday’s time')].filter(Boolean);
    if (a.step === 'back') {
      const over = W.tooMany(state(), a.day, a.v);
      return [!a.glad && W.gladChoices(state(), a.day).length && 'glad about', left().some((l) => !a.v[l.id]) && 'what’s left', over && `drop ${over} more (${T.MAX_TACTICS} tactics at most)`].filter(Boolean);
    }
    return [!a.miss && 'next two weeks', a.miss === 'add' && !(a.addT.trim() && goodDate(a.addD)) && 'what is missing, and its date', a.her === null && 'her week', job, !a.at && 'time', a.sure === null && 'how sure'].filter(Boolean);
  }
  function store() {
    refresh();
    const now = Date.now(), s = state(), full = !a.quick, d = late() ? a.on : undefined;
    if (full) {
      W.decide(s, a.day, a.v, now, a.on);
      if (a.miss === 'add') {
        const key = newId();
        s.duties[key] = T.clean({ duties: { [key]: { title: a.addT.trim(), date: a.addD, u: now } } }).duties[key];
        Object.assign(a, { miss: 'all', addT: '', addD: '' });
      }
      W.setReset(s, a.day, { glad: a.glad || undefined, v: Object.keys(a.v).length ? { ...a.v } : undefined, her: a.her, sure: a.sure, fix: a.fix || undefined, q: undefined, d }, now);
    } else if (!rec() || rec().q) {
      // The one thing comes along to this week. The other leftovers are asked about at the next full reset.
      const v = { ...a.v, ...(left().some((l) => l.id === a.w) ? { [a.w]: a.v[a.w] || 'a' } : {}) };
      W.decide(s, a.day, v, now, a.on);
      W.setReset(s, a.day, { q: true, v: Object.keys(v).length ? v : undefined, d }, now);
    }
    const mine = a.touched.has('job') && C.wrote(s, a.on, a.t);
    a.kept = C.planNext(s, a.on, { t: a.t, g: a.g, w: a.w, at: a.at, f: a.t === monday().t.trim() ? monday().f : '' }, now, newId(), !late()) || a.kept;
    // Only on Sunday is this the night's check too. Later in the week the nightly check still comes.
    if (!late()) C.setCheck(s, a.day, { ...(full ? { sure: a.sure } : {}), ...(mine ? { j: a.t } : {}) }, now);
    a.touched.clear(); a.tapped = {};
    save();
  }

  // ── drawing ──
  const endHtml = () => {
    const more = missing(), [label, act] = a.step === 'back' ? ['Next: the week ahead', 'wknext'] : ['Done', 'wkdone'];
    return more.length ? `<p role="status">Still to tap: ${more.join(', ')}</p>` : big(label, act);
  };
  const end = (extra = '') => `<div class="t13c-end">${endHtml()}</div>${extra}`;
  const head = (title) => `<div class="t13-between"><h1 tabindex="-1">${title}</h1><button type="button" class="t13c-close" data-act="wkhome" data-k="wkhome">Close</button></div>`;
  const field = (k, label, more) => `<input data-week="${k}" data-k="wk-${k}" aria-label="${label}" autocomplete="off" ${more}>`;
  const row = (cls, body) => `<div class="t13c-row ${cls}">${body}</div>`;

  function back() {
    const r = W.lookBack(state(), a.day), glad = W.gladChoices(state(), a.day), list = left();
    if (a.glad && glad.length && !glad.includes(a.glad)) glad.unshift(a.glad);
    const boxes = r.days.map((d) => { const name = fmt(d.key, { weekday: 'short' }); return `<div><i class="${d.s ? 'yes' : d.s === false ? 'no' : ''}" role="img" aria-label="${name}: ${d.s ? 'started' : d.s === false ? 'not started' : 'blank'}"></i>${name}</div>`; }).join('');
    return page('', `${head('Sunday’s reset')}
      <section><div class="t13c-week">${boxes}</div><p class="t13c-fact">${r.of ? `You started ${r.n} of ${r.of} must-do${r.of === 1 ? '' : 's'}${r.when ? `, mostly ${r.when}` : ''}. Filled in from your nightly checks.` : 'No nightly checks last week, so there is nothing to count.'}</p></section>
      <section><h2>${glad.length ? 'Which one are you glad about?' : 'What are you glad about?'}</h2>${row('', glad.length ? glad.map((t, i) => opt(t, a.glad === t, 'wkglad', '', 'left', i)).join('') : field('glad', 'What are you glad about?', `type="text" maxlength="200" placeholder="Optional, in your own words" value="${esc(a.glad)}"`))}</section>
      ${list.length ? `<section><h2>What happens to what’s left?</h2>${list.map((l) => `<p>${esc(l.t)}</p>${row('left3', [['a', 'Keep'], ['b', 'Only first step'], ['c', 'Drop']].map(([k, label]) => opt(label, a.v[l.id] === k, 'wkleft', `data-id="${esc(l.id)}" data-v="${k}"`, '', l.id + k)).join(''))}`).join('')}</section>` : ''}
      ${end(quiet('Tired? Just pick one thing', 'wktired'))}`);
  }
  function pick(list) {
    return `<section><h2>What matters most this week?</h2>${row('', list.map((x, i) => opt(x.t, !a.own && a.t === x.t, 'wkjob', `data-g="${esc(x.g)}" data-w="${esc(x.w)}"`, 'left', i)).join('') + field('job', 'Something else', `type="text" maxlength="200" placeholder="Or in your own words" value="${esc(a.own)}"`))}</section>
      <section><h2>When does it start ${word() === 'Monday' ? 'on Monday' : word()}?</h2>${row('four', TIMES.map((t) => opt(t, a.at === t, 'wktime')).join('') + field('at', 'Another time', `type="time" value="${esc(a.at)}"`))}</section>`;
  }
  function ahead(list) {
    const info = T.weekInfo(state(), a.day), dates = W.comingUp(state(), a.day, a.on), more = dates.length - 6;
    return page('', `${head(info ? `${info.name} week: ${info.aim} tactic${info.aim === 1 ? '' : 's'}` : 'The week ahead')}
      <section><h2>Is anything missing from the next two weeks?</h2>
        ${dates.length ? `<ul class="t13c-dates">${dates.slice(0, 6).map((d) => `<li><b>${fmt(d.date, { weekday: 'short', day: 'numeric' })}</b><span>${esc(d.t)}${d.prep ? '. Start preparing this week' : ''}</span></li>`).join('')}</ul>${more > 0 ? `<p class="t13c-soft">And ${more} more in Plan.</p>` : ''}` : '<p>Nothing dated yet.</p>'}
        ${a.miss === 'add' ? row('add', field('addT', 'What is missing?', `type="text" maxlength="60" placeholder="What?" value="${esc(a.addT)}"`) + field('addD', 'When is it?', `type="date" min="${todayKey()}" value="${esc(a.addD)}"`)) : ''}
        ${row('two', opt('All there', a.miss === 'all', 'wkmiss', 'data-v="all"') + opt('Add one', a.miss === 'add', 'wkmiss', 'data-v="add"'))}</section>
      <section><h2>Did you ask your wife about her week?</h2>${row('two', opt('Yes', a.her === true, 'wkher', 'data-v="1"') + opt('Not yet', a.her === false, 'wkher', 'data-v="0"'))}</section>
      ${pick(list)}
      <section><h2>How sure are you that you’ll do it?</h2>${row('six', Array.from({ length: 11 }, (_, i) => opt(String(i), a.sure === i, 'wksure', `data-v="${i}"`)).join(''))}</section>
      ${end(quiet('Back to last week', 'wkback'))}`);
  }
  const tired = (list) => page('', `${head('Just one thing')}<p>Two taps. That counts as your reset.</p>${pick(list)}${end(quiet('Do the full reset', 'wkback'))}`);
  const ask = () => page('blue', `<p>You said ${a.sure} out of 10</p><h1 tabindex="-1">What would make it a 7?</h1>${row('', FIXES.map((l, i) => opt(l, false, 'wkfix', `data-v="${i}"`, 'left', i)).join(''))}${quiet('Not tonight', 'wkskip')}`);
  function done() {
    const r = rec() || {}, day = T.addDays(r.d || a.day, 1), m = T.dayItems(state(), day)[0], ex = r.ex || [];
    const over = (r.d || a.day) !== a.on;       // its night has passed: something to read, not to change
    return page('dark', `<p>That’s it. This week:</p><div class="t13c-mid"><h1 class="t13c-job" tabindex="-1">${esc(m.t)}</h1><p><b>${over ? `Set for ${fmt(day, { weekday: 'long' })}` : `Starts ${word()}`}${m.at ? ', ' + esc(m.at) : ''}</b></p>
        ${r.fix ? `<p>To make it surer: ${esc(r.fix[0].toLowerCase() + r.fix.slice(1))}</p>` : ''}${r.her === false && !over ? '<p>Before bed: ask your wife about her week</p>' : ''}${r.glad ? `<p class="t13c-soft">Glad about: ${esc(r.glad)}</p>` : ''}${a.kept ? `<p class="t13c-soft">${esc(a.kept)}</p>` : ''}</div>
      ${over ? big('Close', 'wkhome') : `<section><h2>Only if there’s energy</h2>${row('two', EXTRAS.map((l, i) => opt(l, ex.includes(i), 'wkextra', `data-v="${i}"`)).join(''))}</section>
      <p class="t13c-soft">${late() ? 'Tonight’s check still comes this evening.' : 'This is tonight’s check too. Monday’s must-do is set.'}</p>
      ${big(late() ? 'Close' : 'Good night', 'wkhome')}<div class="t13-between">${quiet('Change my answers', 'wkedit')}${quiet('What the numbers show', 'cknumbers')}</div>`}`);
  }

  // ── what thirteen.js asks for ──
  function screen(name) {
    if (name !== 'week') return '';
    begin();
    if (!a) return '';
    if (a.step === 'back') return back();
    if (a.step === 'ask') return ask();
    if (a.step === 'done') return done();
    const list = refresh();
    return a.step === 'tired' ? tired(list) : ahead(list);
  }
  const on = () => W.isSunday(C.checkDay());
  function card(first) {
    const day = C.checkDay(), finished = !!state().resets[day], m = T.dayItems(state(), T.addDays(day, 1))[0];
    if (first !== (evening() && !finished)) return '';
    const say = finished ? `Done. ${esc(['Monday', m.at, m.t].filter(Boolean).join(' '))}` : a?.day === day && a.touched.size ? 'Carry on where you stopped' : 'Two screens. Tired? Two taps';
    return `<button type="button" class="t13-checkcard${first ? ' first' : ''}" data-act="wkopen" data-k="wkopen"><b>Sunday’s reset</b><span>${say}</span></button>`;
  }
  // On the Reset page: any day, with what can be done about it.
  function status() {
    const on = C.checkDay(), day = T.weekStart(on), r = state().resets[day], from = r?.d || day, m = T.dayItems(state(), T.addDays(from, 1))[0], going = a?.day === day && a.touched.size;
    const say = r ? `Done. ${esc([fmt(T.addDays(from, 1), { weekday: 'long' }), m.at, m.t].filter(Boolean).join(' '))}` : !canOpen() ? 'The next one is tomorrow' : going ? 'Carry on where you stopped' : on === day ? 'Two screens. Tired? Two taps' : 'Not done this week. You still can';
    return { say, can: canOpen(), due: !r && on === day };
  }
  const go = (step, more) => { Object.assign(a, { step, ...more }); };
  const actions = {
    // Closing half way keeps the answers until the night is over.
    wkopen: () => {
      const on = C.checkDay(), r = state().resets[T.weekStart(on)];
      // Another week, or finished on an earlier night: start from the record, which can then only be read.
      if (a && (a.day !== T.weekStart(on) || (r && (r.d || a.day) !== on))) a = null;
      if (a) a.on = on;                       // stopped half way on Sunday, picked up later in the week
      open('week');
    },
    wkhome: () => { if (a && (a.step === 'done' || !a.touched.size)) a = null; open('line'); },
    wkglad: (el) => set('glad', { glad: el.textContent }),
    wkleft: (el) => { a.touched.add('v'); a.tapped[el.dataset.id] = el.dataset.v; },
    wknext: () => { if (missing().length) return false; go('ahead', { quick: false }); open('week'); },
    wktired: () => { go('tired', { quick: true }); open('week'); },
    wkback: () => { go('back', { quick: false }); open('week'); },
    wkmiss: (el) => { a.touched.add('miss'); a.miss = el.dataset.v; },
    wkher: (el) => set('her', { her: el.dataset.v === '1' }),
    wkjob: (el) => set('job', { t: el.textContent, g: el.dataset.g, w: el.dataset.w, own: '' }),
    wktime: (el) => set('at', { at: el.textContent }),
    wksure: (el) => set('sure', { sure: +el.dataset.v }),
    wkdone: () => {
      if (missing().length) return false;
      a.kept = '';
      if (!a.quick && a.sure >= 7) set('fix', { fix: '' });
      const unsure = !a.quick && a.sure < 7 && !a.asked;
      store();
      go(unsure ? 'ask' : 'done', { asked: true });
      open('week');
    },
    wkfix: (el) => { set('fix', { fix: FIXES[+el.dataset.v] }); store(); go('done'); open('week'); },
    wkskip: () => { go('done'); open('week'); },
    wkedit: () => { go(a.quick ? 'tired' : 'back', { asked: false, miss: a.quick ? '' : 'all' }); open('week'); },
    wkextra: (el) => {
      const i = +el.dataset.v, ex = rec()?.ex || [];
      W.setReset(state(), a.day, { ex: ex.includes(i) ? ex.filter((x) => x !== i) : [...ex, i].sort() }, Date.now());
      save();
    },
  };
  // Typing never redraws; only what is still missing changes.
  function input(el) {
    if (!a) return;
    const k = el.dataset.week;
    if (k === 'job') { set('job', { own: el.value, t: el.value.trim(), g: '', w: '' }); root().querySelectorAll('[data-act="wkjob"]').forEach((b) => b.setAttribute('aria-pressed', 'false')); }
    else if (k === 'at') { set('at', { at: el.value }); root().querySelectorAll('[data-act="wktime"]').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === el.value))); }
    else set(k, { [k]: k === 'glad' ? el.value.trim() : el.value });
    root().querySelector('.t13c-end').innerHTML = endHtml();
  }
  return { screen, card, status, on, actions, input, forget: () => { a = null; } };
}
