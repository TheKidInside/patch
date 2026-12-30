// The Long Row: every level of the plan, from three years down to today. Two places in the menu draw it: Today (today and the resets)
// and Plan (all goals, 3 years, the year, 13 weeks, 4 weeks, week). thirteen.js owns the 13-week record, its saving and its redraws;
// this file draws the tabs and changes the cards (goals, vision, decisions, wheel). The Week tab itself is weekpage.js.
import * as T from './thirteen-core.js';
import * as R from './row-core.js';
import { store } from './store.js';
import { chip, defs } from './crests.js';
import { sym, KSYM, toast } from './ui.js';
import { KINDS } from './journal-core.js';
import { entriesOn } from './journal.js';
import { createWeekPage } from './weekpage.js';
import { canHear, langSwitch, setLang, listen, stop, listening, splitGoals } from './speech.js';

const PLAN = { goals: ['All goals', 'Goals'], three: ['3 years'], year: [], cycle: ['13 weeks', '13 wks'], block: ['4 weeks', '4 wks'], week: ['Week'] };
const RESETS = {
  day: ['Day', '3 minutes', 'The doer', 'Close the day so it stops running in your head.'],
  week: ['Week', '15 minutes', 'The mechanic', 'Look at the machine, not at yourself.'],
  block: ['4 weeks', 'A light week, 45 minutes of review', 'The editor', 'Week 4 has room in it on purpose. Cut before you add.'],
  cycle: ['13 weeks', 'Half a day in week 13, away from the desk', 'The judge', 'Close every goal cleanly, then open the full list again.'],
  year: ['Year', 'One day', 'The pilgrim', 'Go back to the 3-year vision before you plan anything.'],
};
const GREY = '#565f86', TEN = 600000;
// How the year is lined up, kept on this device: 'day' puts Sundays under Sundays, 'date' puts the 1st under the 1st.
const BYKEY = 'patch-year-by';
let yearBy = 'day'; try { if (localStorage.getItem(BYKEY) === 'date') yearBy = 'date'; } catch { /* weekdays then */ }

export function createRow({ state, save, render, root, page, open, todayKey, newId, esc, fmt, hint, parts, removed, dates, checkStatus, weekStatus }) {
  const fresh = () => ({ view: 'week', at: '', day: '', more: false, else: false, only: '', lift: false, next: false, rt: '', ed: null, heard: null, mid: '', say: '', wheel: null, redo: {}, end: 0, edit: -1, bar: 'goals', words: null });
  let S = fresh(), ticker = null;
  const cards = () => store.cards, app = () => store.app, today = todayKey;
  // Plan looks at one day (S.at), Today at another (S.day): leafing through one never moves the other. Before the 13 weeks start, Plan begins at their first week.
  const plan = () => page() === 'plan', view = () => S.view, at = () => (plan() ? S.at || (today() < start() ? start() : today()) : S.day || today());
  const setAt = (k) => { S.at = k === today() ? '' : k; };
  const start = () => state().settings.start, dm = (k) => fmt(k, { day: 'numeric', month: 'long' }), last = () => T.keyAt(state(), T.DAYS - 1);
  const range = (a, b) => `${a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) : dm(a)} to ${dm(b)}${b.slice(0, 4) !== T.yearNow(state(), today()) ? ' ' + b.slice(0, 4) : ''}`;
  const habits = () => app().habits?.() || [], status = (id, key) => app().status?.(id, key) || null;
  const week = (key) => Math.floor(T.dayIndex(state(), key) / 7), late = () => T.dayIndex(state(), today()) >= 84;
  const target = () => (S.next ? R.nextStart(state(), today()) : start());

  // ── what a goal looks like ──
  const tint = (ids, pillar) => (ids || []).map((id) => store.crest(id)?.c).find(Boolean) || R.PILLARS[pillar] || GREY;
  function goals() {
    const by = R.goalIndex(cards());
    return T.goalList(state()).map((g) => { const card = by.get(g.id); return { ...g, card, crest: store.crest(card?.crests?.[0]), col: tint(card?.crests, card?.pillar) }; });
  }
  const floors = () => R.floorsFor(cards(), R.barePillars(cards(), start())).map((f) => ({ ...f, name: habits().find((h) => h.id === f.habit)?.name || '', col: tint(f.habit ? R.habitCrests(cards(), f.habit) : [], f.pillar) })).filter((f) => !f.habit || f.name);
  const crestsOf = (ids) => (ids || []).map((id) => store.crest(id)).filter(Boolean);
  const wear = (ids, size = 26) => crestsOf(ids).slice(0, 3).map((c) => `<span class="l-wear" title="${esc(c.n)}">${chip(c, size)}</span>`).join('');
  const dot = (c) => `<i class="l-dot" style="background:${esc(c)}"></i>`;
  const btn = (act, label, { v = '', cls = 'l-ghost', k = act + v, more = '' } = {}) => `<button type="button" class="${cls}" data-act="${act}"${v === '' ? '' : ` data-v="${esc(v)}"`} data-k="${esc(k)}" ${more}>${label}</button>`;
  const area = (row, k, value, label, ph, cls = 'l-vis', max = 400, more = '') => `<textarea rows="1" class="t13-text ${cls}" data-row="${row}" data-v="${esc(k)}" data-k="${row}-${esc(k)}" aria-label="${esc(label)}" placeholder="${esc(ph)}" maxlength="${max}" ${more}>${esc(value)}</textarea>`;
  const words = (p) => cards().get('visions', p)?.t || '';

  // ── the frame every tab shares ──
  const from3 = () => +cards().get('visions', 'three')?.from || 2026;
  const yearN = () => +T.yearNow(state(), today()) - from3() + 1;
  function heading(v) {
    const s = state(), t = today(), i = T.dayIndex(s, t), Y = T.yearNow(s, t), b = R.block(s, at()), w = week(at()), before = i < 0 ? `Starts in ${-i} ${i === -1 ? 'day' : 'days'}. ` : i >= T.DAYS ? 'These 13 weeks are finished. Open Reset to choose what comes next. ' : '';
    const sunday = T.weekStart(at()), n = R.chosenFor(cards(), target()).length;
    return {
      goals: ['Say every goal. Choose three.', `${n > R.PICKS ? n : `${n} of ${R.PICKS}`} chosen for ${S.next ? 'the next 13 weeks' : 'these 13 weeks'}. The rest wait here until week 13.`],
      three: [`${from3()} to ${from3() + 2}`, yearN() < 1 ? 'Year 1 is still ahead.' : yearN() > 3 ? 'These three years are behind you.' : `You are in year ${yearN()}.`],
      year: [`${Y}${yearN() >= 1 && yearN() <= 3 ? `, year ${yearN()} of 3` : ''}`, 'Four cycles of 13 weeks.'],
      cycle: [`Cycle ${R.cycleNo(start())}, ${range(start(), last())}`, before || 'Three blocks of 4 weeks, then week 13 to reset.'],
      block: [range(b.from, b.to), `${before}Block ${b.n + 1} of 3. ${b.weeks.length === 5 ? 'Three working weeks, a reset week, then the big reset.' : 'Three working weeks, one reset week.'}`],
      week: [`${w >= 0 && w < 13 ? `Week ${w + 1}, ` : ''}${range(sunday, T.addDays(sunday, 6))}`, `${w === 12 ? 'The big reset. ' : w >= 0 && w < 12 && R.isReset(w) ? 'Reset week, lighter on purpose. ' : ''}${v === 'week' ? weekPage.status() : ''}`],
      day: [fmt(at(), { weekday: 'long', day: 'numeric', month: 'long' }), at() < t ? 'Already behind you. Nothing to catch up.' : at() > t ? 'Still to come.' : before || `Week ${w + 1} of 13.`],
      reset: ['Five resets, five different jobs', 'Missed one? Skip it. The next one covers it.'],
    }[v];
  }
  function frame(v, body) {
    const tab = (id, long, short) => `<button type="button" class="l-tab" data-act="lrtab" data-v="${id}" data-k="lrtab-${id}"${v === id ? ' aria-current="page"' : ''}${short ? ` aria-label="${long}"><span class="l-tl">${long}</span><span class="l-ts">${short}</span>` : `>${long}`}</button>`;
    const here = v === 'day' || v === 'reset', [h, sub] = heading(v), step = { block: 28, week: 7 }[v];
    const move = step ? `<span class="l-move t13-noprint">${btn('lrmove', sym('left', 20, 2.4), { v: -step, cls: 'l-nv', more: `aria-label="${v === 'week' ? 'Week' : 'Four weeks'} before"${v === 'block' && !R.block(state(), at()).n ? ' disabled' : ''}` })}${btn('lrmove', sym('right', 20, 2.4), { v: step, cls: 'l-nv', more: `aria-label="${v === 'week' ? 'Week' : 'Four weeks'} after"${v === 'block' && R.block(state(), at()).n === 2 ? ' disabled' : ''}` })}</span>` : '';
    const spine = !here && v !== 'goals' && v !== 'week' ? `<div class="l-spine" role="img" aria-label="Three years in 39 blocks of four weeks. You are in year ${yearN()}.">${R.spine(state(), today(), from3()).map((c, i) => `<i class="${c === 'b' && Math.floor(i / 13) < yearN() - 1 ? 'y' : c}"></i>`).join('')}</div>` : '';
    const tabs = here ? tab('day', 'Today') + tab('reset', 'Reset') : Object.entries(PLAN).map(([id, [long, short]]) => tab(id, long || T.yearNow(state(), today()), short)).join('');
    const tool = here ? btn('lrlift', 'I need a lift', { cls: 'l-big', more: `aria-expanded="${S.lift}"` }) : v === 'goals' ? '' : btn('print', 'Print', { cls: 'l-ghost l-print' });
    return `<div class="t13 t13-light lr lr-${v} ${here ? 'l-now2' : 'l-plan2'}">${defs}<header class="l-head"><div class="l-top t13-noprint"><nav class="l-tabs" aria-label="${here ? 'Today' : 'Your plan, from all goals to this week'}">${tabs}</nav>${tool}</div>
      <div class="l-title"><div><h1 tabindex="-1">${esc(h)}</h1><p class="l-mut">${esc(sub)}</p></div>${move}${v === 'year' ? yearTools() : ''}${parts.help}</div></header>${here && S.lift ? liftBox() : ''}${spine}${body}${parts.sync()}</div>`;
  }
  function strip() {
    const list = store.crests().filter((c) => !c.state || c.state === 'now' || c.id === S.only);
    return `<div class="l-strip t13-noprint" role="group" aria-label="Show one part of life" data-scroll="strip">${btn('lronly', 'Everything', { v: 'all', cls: 'l-sc', more: `aria-pressed="${!S.only}"` })}${list.map((c) => btn('lronly', chip(c, 24) + esc(c.n), { v: c.id, cls: 'l-sc', more: `aria-pressed="${S.only === c.id}"` })).join('')}</div>`;
  }

  // ── left side: vision, goals, decisions ──
  const NAMES = () => ({ three: 'the 3 years', year: T.yearNow(state(), today()), cycle: 'these 13 weeks', block: 'these 4 weeks', week: 'this week', day: 'today' });
  const VISION = { three: 'Who are you in three years?', year: 'What kind of year is this?', cycle: 'What is settled for 13 weeks?', block: 'One line for these 4 weeks', week: 'One line for this week', day: 'One line for today' };
  const per = (v) => ({ three: 'three', year: T.yearNow(state(), today()), cycle: start(), block: 'b' + R.block(state(), at()).from, week: 'w' + T.weekStart(at()), day: 'd' + at() }[v]);
  const visionBox = (v) => area('vision', per(v), words(per(v)), 'Vision for ' + NAMES()[v], VISION[v]);
  function decisions(v) {
    const p = per(v), list = cards().list('decisions').filter((d) => d.period === p).sort((a, b) => (a.id < b.id ? -1 : 1));
    return `<div><h3>Decisions, already settled</h3>${list.map((d) => `<div class="l-dec"><span>${esc(d.t)}</span>${btn('lrdrop', sym('x', 18, 1.6), { v: d.id, cls: 'l-x t13-noprint', more: `aria-label="Remove decision: ${esc(d.t)}"` })}</div>`).join('')}
      <form data-form="decide" data-v="${esc(p)}" class="l-add t13-noprint"><input type="text" name="t" data-k="dec-${esc(p)}" placeholder="I have decided…" aria-label="Add a decision" maxlength="200" autocomplete="off"><button type="submit" class="l-ghost">Add</button></form></div>`;
  }
  const span = (v) => ({ cycle: [start(), last()], block: [R.block(state(), at()).from, R.block(state(), at()).to], week: [T.weekStart(at()), T.addDays(T.weekStart(at()), 6)] }[v]);
  const goalWords = (g, v) => (v === 'three' ? g.card?.t || g.title : v === 'year' ? g.card?.aims?.[T.yearNow(state(), today())] || g.title : v === 'cycle' || !g.drive ? g.title : g.drive);
  function goalLine(g, v) {
    const s = span(v), c = s && R.count(state(), g, s[0], s[1], today()), t = goalWords(g, v), up = v === 'three' ? [g.card?.pillar, T.AREAS[g.card?.area]?.name].filter(Boolean).join(', ') : [g.crest?.n, g.card && g.card.t !== t ? 'for: ' + g.card.t : ''].filter(Boolean).join(', ');
    return `<button type="button" class="l-goal" data-act="lredit" data-v="${esc(g.card?.id || '')}" data-k="gl-${g.id}"><span class="l-gt">${dot(g.col)}<b>${esc(t)}</b>${c ? `<span>${c.n} of ${c.of}</span>` : ''}</span>${up ? `<span class="l-mut l-sm">${esc(up)}</span>` : ''}${c ? `<span class="l-bar"><i style="width:${Math.min(100, Math.round((c.n / Math.max(1, c.of)) * 100))}%;background:${g.col}"></i></span>` : ''}</button>`;
  }
  function rail(v) {
    const gs = goals();
    return `<aside class="l-rail"><div class="l-col4"><h3>Vision</h3>${visionBox(v)}</div>
      <div><h3 class="l-under">Goals</h3>${gs.length ? gs.map((g) => goalLine(g, v)).join('') : `<p class="l-mut l-pad">None chosen yet.</p>${btn('lrtab', 'Open All goals', { v: 'goals', k: 'rail-goals' })}`}</div>${decisions(v)}
      ${v === 'three' ? `<form data-form="began" class="l-add t13-noprint"><label>The year your three years began<input type="number" name="y" min="2000" max="2100" value="${from3()}" data-k="began"></label><button type="submit" class="l-ghost">Save</button></form>` : ''}
      ${v === 'cycle' ? btn('tab', 'Dates, vacation and duties', { cls: 'l-link t13-noprint', k: 'todates', more: 'data-tab="setup"' }) : ''}</aside>`;
  }
  const split = (v, main) => `<div class="l-split">${rail(v)}<section class="l-main">${main}</section></div>`;

  // ── days as boxes ──
  const big = (d) => (d.kind === 'commitment' || d.repeat ? 1 : 0);
  function cellData(from, to) {
    const by = new Map(), s = state();
    for (const d of T.duties(s, from, to)) if (d.kind !== 'prep') { const a = by.get(d.date); if (a) a.push(d); else by.set(d.date, [d]); }
    const gs = goals(), fl = floors();
    return (key) => {
      const o = S.only, ev = (by.get(key) || []).map((d) => ({ ...d, crests: R.dutyCrests(cards(), d) })).filter((d) => !o || d.crests.includes(o)).sort((a, b) => big(a) - big(b));
      const m = R.marks(s, gs, fl, status, key, today()), own = (x) => !o || (x.floor ? R.habitCrests(cards(), x.habit) : x.card?.crests || []).includes(o);
      return { key, ev, did: m.did.filter(own), todo: m.todo.filter(own), notes: entriesOn(key).filter((e) => !o || (e.crests || []).includes(o)), away: T.isAway(s, key) };
    };
  }
  const marks = (d) => (d.did.length + d.todo.length ? `<span class="l-mk">${d.did.map((x) => `<span class="l-did" style="--c:${x.col}">${esc(x.name)}</span>`).join('')}${d.todo.map((x) => `<span class="l-todo" style="--c:${x.col}">${esc(x.name)}</span>`).join('')}</span>` : '');
  const events = (d, max) => d.ev.slice(0, max).map((e) => `<span class="l-ev">${e.crests.length ? chip(store.crest(e.crests[0]), 15) : dot(T.AREAS[e.area]?.color || GREY)}<span>${esc(e.title)}</span></span>`).join('') + (d.ev.length > max && max > 1 ? `<span class="l-more">+${d.ev.length - max} more</span>` : '');
  const notes = (d) => (d.notes.length ? `<span class="l-nk">${sym(KSYM[d.notes[0].k] || 'pen', 14, 1.9)}<span>${d.notes.length > 1 ? d.notes.length + ' entries' : KINDS[d.notes[0].k]?.[0] || 'Journal'}</span></span>` : '');
  function box(d, small) {
    const t = today(), say = [fmt(d.key, { weekday: 'long', day: 'numeric', month: 'long' }), ...d.ev.map((e) => e.title), ...d.did.map((x) => x.name + ', done'), ...d.todo.map((x) => x.name + ', planned')].join('. ');
    const dim = S.only && !d.ev.length && !d.did.length && !d.todo.length && !d.notes.length;
    return `<button type="button" class="l-box${d.key === t ? ' now' : d.key > t ? ' fu' : ''}${dim ? ' dim' : ''}${d.away ? ' away' : ''}" tabindex="${d.key === (inView(t) ? t : first) ? 0 : -1}" data-act="lrday" data-v="${d.key}" data-k="lb-${d.key}" aria-label="${esc(say)}"><span class="l-num">${+d.key.slice(8)}</span>${events(d, small ? 1 : 2)}${marks(d)}${small ? '' : notes(d)}</button>`;
  }
  let first = '', end = '';
  const inView = (k) => k >= first && k <= end;
  const WD = `<div class="l-wk l-wd" aria-hidden="true"><span></span><div class="l-g7">${T.WEEKDAYS.map((d) => `<span>${d}</span>`).join('')}</div></div>`;
  function calendar(weeks, small) {
    first = T.keyAt(state(), weeks[0] * 7); end = T.keyAt(state(), weeks.at(-1) * 7 + 6);
    const data = cellData(first, end), now = week(today());
    return `${WD}<div class="l-cal${small ? ' sml' : ''}">${weeks.map((n) => `<div class="l-wk${n === 12 ? ' z' : R.isReset(n) ? ' rs' : ''}"><button type="button" class="l-wl" data-act="lrweek" data-v="${T.keyAt(state(), n * 7)}" data-k="lw-${n}" aria-label="Open week ${n + 1}, ${R.weekName(n)}${n === now ? ', this week' : ''}"><b>${n + 1}</b><span>${R.weekName(n)}</span></button><div class="l-g7">${Array.from({ length: 7 }, (_, k) => box(data(T.keyAt(state(), n * 7 + k)), small)).join('')}</div></div>`).join('')}</div>`;
  }

  // ── the tabs ──
  const three = () => split('three', [0, 1, 2].map((i) => {
    const y = String(from3() + i), cur = T.yearNow(state(), today()), all = R.goalCards(cards());
    const res = all.flatMap((g) => Object.entries(g.cycles || {}).filter(([k, c]) => k.slice(0, 4) === y && ['done', 'carried', 'dropped'].includes(c.r)).sort().slice(-1).map(([, c]) => ({ g, r: c.r })));
    const col = (k, c, t) => `<p style="--c:${c}"><b>${k}</b><br>${esc(t)}</p>`, list = (r) => res.filter((x) => x.r === r).map((x) => x.g.t).join(', ');
    const past = [['done', 'Done', '#1d3fd8'], ['carried', 'Carried on', '#ffb400'], ['dropped', 'Dropped, on purpose', '#c5cce6']].filter(([r]) => list(r)).map(([r, k, c]) => col(k, c, list(r))).join('');
    const ahead = goals().filter((g) => g.card).map((g) => col(g.card.pillar || g.name, g.col, g.card.aims?.[y] || (y === cur ? g.title : g.card.t))).join('');
    return `<div class="l-y3"><b>${y}</b><div class="l-col">${area('vision', y, words(y), 'Vision for ' + y, y < cur ? 'What kind of year was it?' : 'What kind of year will it be?', 'l-yv')}<div class="l-q">${y < cur ? past : y === cur ? ahead + past : ahead}</div></div></div>`;
  }).join(''));

  const yearTools = () => `<span class="l-ytools t13-noprint"><span class="l-seg" role="group" aria-label="Line the months up by">${[['date', 'Dates'], ['day', 'Weekdays']].map(([v, t]) => btn('lryby', t, { v, k: 'yby-' + v, more: `aria-pressed="${yearBy === v}"` })).join('')}</span>${btn('dateadd', sym('plus', 18, 2.4) + 'Add a date', { cls: 'l-ghost l-ic', k: 'dateadd' })}</span>`;
  function year() {
    const byDay = yearBy === 'day', cols = T.yearCols(byDay);
    const Y = +T.yearNow(state(), today()), s = state(), gs = goals(), fl = floors(), t = today();
    const lit = (key) => key <= t && key >= start() && R.marks(s, gs, fl, status, key, t).did.length > 0;
    const months = T.linearYear(s, Y, [], byDay);
    if (start().startsWith(Y + '-')) { const mo = months[+start().slice(5, 7) - 1], a = +start().slice(8); mo.cy = { a, t: `Cycle ${R.cycleNo(start())} starts` }; }
    const rows = months.map((mo) => {
      const days = Array.from({ length: mo.days }, (_, i) => {
        const key = `${mo.m}-${String(i + 1).padStart(2, '0')}`, w = ((Math.floor(T.dayIndex(s, key) / 7) % 13) + 13) % 13, c = key === t ? ' now' : lit(key) ? ' lit' : key < start() ? '' : w === 12 ? ' z' : R.isReset(w) ? ' rs' : '', su = !byDay && T.dateOf(key).getDay() === 0 ? ' su' : '';
        return `<button type="button" class="l-yd${c}${su}" style="grid-column:${mo.shift + i + 1}" tabindex="${key === (t.startsWith(Y + '-') ? t : Y + '-01-01') ? 0 : -1}" data-act="lrday" data-v="${key}" data-k="lb-${key}" aria-label="${fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })}${lit(key) ? ', something moved' : ''}">${byDay ? i + 1 : T.WEEKDAYS[T.dateOf(key).getDay()][0]}</button>`;
      }).join('');
      const cy = mo.cy ? mo.cy.a + mo.shift : 0, late = cy + 6 > cols;      // too near the end of the line: its name goes to the left
      const off = S.only, bars = mo.segs.filter((x) => !off || R.dutyCrests(cards(), x).includes(off)).map((x) => {
        const run = x.b > x.a, inside = x.name === 'in', lo = Math.max(1, x.name === 'left' ? x.lo + mo.shift : x.a + mo.shift), hi = Math.min(cols + 1, x.name === 'right' ? x.hi + mo.shift + 1 : x.b + mo.shift + 1);
        return `<button type="button" class="l-yb${inside ? '' : ' o'}${x.name === 'left' ? ' l' : ''}" data-act="dateopen" data-id="${esc(x.id)}" data-occ="${x.orig}" data-k="yb-${esc(x.id)}-${x.day}-${mo.m}" style="grid-column:${lo}/${Math.max(lo + 1, hi)};grid-row:${x.lane + 2}" title="${esc(x.title)}, ${dm(x.day)}${run ? ' to ' + dm(x.end) : ''}"><span>${esc(x.title)}</span></button>`;
      }).join('') + (mo.cy ? `<span class="l-yb o${late ? ' l' : ''}" style="grid-column:${late ? `${cy - 6}/${cy + 1}` : `${cy}/${cy + 7}`};grid-row:${mo.lanes + 2}">${mo.cy.t}</span>` : '')
        + (mo.some.length && !off ? `<span class="l-ysome" style="grid-row:${mo.lanes + 3}">No day yet: ${mo.some.map((x) => `<button type="button" data-act="dateopen" data-some="${esc(x.id)}" data-k="ys-${esc(x.id)}">${esc(x.t)}</button>`).join('')}</span>` : '');
      return `<div class="l-ym"><b>${fmt(mo.m + '-01', { month: 'short' })}</b><div class="l-yg">${days}${bars}</div></div>`;
    }).join('');
    // --n: how many lines the year needs (a row of days counts for 1.2), so row.css can fit all twelve months on the screen.
    const lines = months.reduce((n, mo) => n + 1.2 + mo.lanes + (mo.cy ? 1 : 0) + (mo.some.length && !S.only ? 1 : 0), 0);
    const names = Array.from({ length: cols }, (_, i) => `<span${byDay && i % 7 === 0 ? ' class="su"' : ''}>${byDay ? T.WEEKDAYS[i % 7].slice(0, 2) : i + 1}</span>`).join('');
    return split('year', `<div class="l-year${byDay ? ' wd' : ''}" data-scroll="year" tabindex="0" aria-label="The year, day by day" style="--n:${lines.toFixed(1)};--cols:${cols}"><div class="l-yh" aria-hidden="true"><b></b><div class="l-yg">${names}</div></div>${rows}</div><p class="l-key"><i style="background:#1d3fd8"></i>A day you moved something <i style="background:#fff3cf"></i>Reset week <i style="background:#dfe4f7"></i>Week 13</p>`);
  }
  const cycle = () => strip() + split('cycle', calendar(Array.from({ length: 13 }, (_, i) => i), true) + `<div class="l-below">${parts.scoreboard()}${btn('cknumbers', 'What the numbers show', { cls: 'l-ghost t13-noprint' })}</div>`);
  const block = () => strip() + split('block', calendar(R.block(state(), at()).weeks, false));
  const weekPage = createWeekPage({ state, save, render, root, at, setAt, goals, wear, tint: (ids) => crestsOf(ids)[0]?.c || '', btn, esc, fmt, newId, todayKey, removed, dates, below: () => `<div class="l-col4"><h3>Vision</h3>${visionBox('week')}</div>${decisions('week')}` });

  // ── one day ──
  // A circle to tap. The row's classes say what it shows: done (filled), dash (optional), empty (a plus).
  const RING = '<svg class="l-ring" aria-hidden="true" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10"/><path class="tk" d="M9 14.5l3.5 3.5L19 11"/><path class="pl" d="M14 10v8M10 14h8"/></svg>';
  const tickRow = (o) => { const cls = `l-tick${o.on ? ' done' : ''}${o.add ? ' dash vacant' : ''}`, more = `style="--c:${o.col}"`, end = o.end ? `<small>${esc(o.end)}</small>` : '';
    return o.act ? btn(o.act, `${RING}<span class="l-tn">${o.html}</span>${end}`, { v: o.v, k: o.k, cls, more: `${more} ${o.add ? '' : `aria-pressed="${!!o.on}" `}aria-label="${o.add ? 'Add this small habit: ' : 'Done: '}${esc(o.t)}"` }) : `<div class="${cls}" ${more}>${RING}<span class="l-tn">${o.html}</span><em>${o.on ? 'Done' : o.quiet || ''}</em></div>`; };
  function why(must) {
    const g = goals().find((x) => x.id === must.g) || goals()[0]; if (!g) return '';
    const b = R.block(state(), at()), c = R.count(state(), g, b.from, b.to, today()), w = R.count(state(), g, T.weekStart(at()), T.addDays(T.weekStart(at()), 6), today()), what = g.drive || 'steps', Y = T.yearNow(state(), today());
    const rows = [['Today', must.t], ['This week', `${what}: ${w.n} of ${w.of}`], ['4 weeks', `${what}: ${c.n} of ${c.of}`], ['13 weeks', g.title], [Y, g.card?.aims?.[Y]], ['3 years', g.card?.t], ['Vision', words('three')]].filter(([, t]) => t);
    return `<div><h2>Why it matters</h2><dl class="l-why">${rows.map(([k, t]) => `<dt>${k}</dt><dd>${esc(t)}</dd>`).join('')}</dl></div>`;
  }
  // ── writing the day: the bar under a line is folded away until that line is being written ──
  // Opening and closing only changes classes. A redraw would take the page away from under a press.
  const TIMES = [['07:00', '7 AM'], ['08:00', '8 AM'], ['13:00', '1 PM']];
  const clock = (v) => { if (!v) return 'Add a time'; const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  const ringSay = (i, t) => (t.trim() ? 'Done: ' + esc(t.trim()) : i ? 'Add an optional task' : 'Write the must-do');
  // An optional line shows once it is written in, and one empty one waits after it.
  const folded = (texts, i) => i > 0 && !texts[i].trim() && S.edit !== i && texts.findIndex((t, k) => k > 0 && !t.trim()) !== i;
  const lines = () => [...(root()?.querySelectorAll('.l-item[data-i]') || [])], box3 = (i) => root()?.querySelector(`.l-item[data-i="${i}"]`);
  function fold() {
    const els = lines(), texts = els.map((el) => el.querySelector('textarea').value);
    els.forEach((el, i) => { const open2 = S.edit === i; el.classList.toggle('open', open2); el.dataset.bar = open2 ? S.bar : 'goals'; el.classList.toggle('vacant', !texts[i].trim()); el.classList.toggle('gone', folded(texts, i)); const b = el.querySelector('.l-rb[data-act="done"]'); if (b) b.setAttribute('aria-label', (texts[i].trim() ? 'Done: ' + texts[i].trim() : ringSay(i, ''))); });
  }
  function unfold(i, bar = 'goals') { S.edit = i; S.bar = bar; fold(); const on = box3(i)?.querySelector(`.b-${bar} .l-slide [aria-pressed="true"]`), slide = on?.parentElement; if (slide && on.offsetLeft + on.offsetWidth > slide.offsetLeft + slide.clientWidth + slide.scrollLeft) slide.scrollLeft = on.offsetLeft - slide.offsetLeft - 40; }
  // A crest is kept under the words of its task, so words that change take it along while it is still the same job.
  function keepTag() {
    const w = S.words; if (!w) return; const now = T.dayItems(state(), w.day)[w.i].t.trim(), own = w.t && cards().get('tags', R.taskTag(w.day, w.t));
    if (!now || now === w.t) return;
    if (own && T.sameJob(now, w.t) && !cards().has('tags', R.taskTag(w.day, now))) R.setTag(cards(), R.taskTag(w.day, now), own.crests || []);
    w.t = now;
  }
  // Everything the week still holds, for a day with room or a head without a plan. Shut until it is asked for.
  function elseBox() {
    const t = today(), s = state(), here = new Set(T.dayItems(s, t).map((it) => it.w).filter(Boolean)), by = R.goalIndex(cards()), gs = goals();
    const all = T.tacticsFor(s, T.weekStart(t)), L = all.filter((l) => !l.done || l.x === t || here.has(l.id)), rooms = L.filter((l) => !l.done && !here.has(l.id)).map((l) => T.hasRoom(s, l.id, t));
    const row = (l) => {
      const ids = R.lineCrests(s, cards(), by, l.id), col = crestsOf(ids)[0]?.c || gs.find((g) => g.id === l.g)?.col || GREY;
      const end = l.done ? '' : here.has(l.id) ? '<small>On today</small>' : T.hasRoom(s, l.id, t) ? btn('lrpull', `${sym('plus', 16, 2.4)}Today`, { v: l.id, cls: 'l-txb', more: `aria-label="Put on today’s list: ${esc(l.t)}"` }) : '';
      return `<div class="l-wline${l.done ? ' done' : ''}" style="--c:${col}"><div class="l-ln">${btn('pwring', RING, { v: l.id, cls: 'l-rb', k: 'el-' + l.id, more: `aria-pressed="${l.done}" aria-label="Done: ${esc(l.t)}"` })}<span class="l-wt">${esc(l.t)}${l.day && l.day !== t && !l.done ? ` <small>${fmt(l.day, { weekday: 'short' })}</small>` : ''}</span><span class="l-wtag">${wear(ids, 20)}${end}</span></div></div>`;
    };
    const tiers = T.LEVELS.map((name, i) => { const M = L.filter((l) => l.l === i + 1); return M.length ? `<section class="l-tier t${i + 1}"><header><h2>${name}</h2></header>${M.map(row).join('')}</section>` : ''; }).join('');
    const say = !all.length ? 'Nothing is written for this week yet.' : !L.some((l) => !l.done) ? 'Everything of this week is done.' : rooms.length && !rooms.some(Boolean) ? 'Today’s list is full. You can still do these and tick them here.' : '';
    return `<div class="l-else">${btn('lrelse', `What else can I do?${sym('down', 18, 2.4)}`, { cls: `l-more2${S.else ? ' on' : ''}`, more: `aria-expanded="${S.else}"` })}${S.else ? `${say ? `<p class="l-mut">${say}</p>` : ''}${tiers}${btn('lrtab', 'Plan the week', { v: 'week', cls: 'l-txb', k: 'else-week' })}` : ''}</div>`;
  }
  let pressing = false, pressN = 0;
  const lineEvents = {
    focusin: (e) => { const el = e.target; if (el.matches('.l-wline textarea')) { weekPage.start(el); return; } if (!el.matches('.l-item textarea')) return; const i = +el.dataset.i; if (S.words?.i !== i || S.words.day !== el.dataset.day) S.words = { i, day: el.dataset.day, t: T.dayItems(state(), el.dataset.day)[i].t.trim() }; if (S.edit !== i) unfold(i); },
    focusout: (e) => { if (e.target.matches('.l-item textarea')) keepTag(); setTimeout(() => { if (pressing) return; if (S.edit >= 0 && !box3(S.edit)?.contains(document.activeElement)) unfold(-1); weekPage.settle(); }); },
    // The bar's buttons leave the cursor, and the phone's keyboard, where they are.
    mousedown: (e) => { if (e.target.closest('.l-bar2, .l-wbar') && e.target.tagName !== 'INPUT') e.preventDefault(); },
    pointerdown: () => { pressing = true; pressN++; },
    // Folding moves the page, so it waits until the press has landed.
    pointerup: (e) => { const away = S.edit >= 0 && !e.target.closest?.('.l-item.open'), n = pressN; setTimeout(() => { if (n !== pressN) return; pressing = false; if (away && S.edit >= 0 && !box3(S.edit)?.contains(document.activeElement)) unfold(-1); weekPage.settle(); }, 350); },
  };
  lineEvents.pointercancel = lineEvents.pointerup;
  function enter(el) { if (el.dataset.row === 'wl') { weekPage.enter(el); return; } const i = +el.dataset.i, next = el.value.trim() && i < 2 && box3(i + 1)?.querySelector('textarea'); if (next) next.focus(); else el.blur(); }
  function day() {
    const key = at(), t = today(), live = key === t, s = state(), items = T.dayItems(s, key), gs = goals(), by = R.goalIndex(cards()), duty = T.duties(s, key, key);
    const driven = gs.filter((g) => g.drive), acts = driven.map((g) => { const n = T.drivesOn(s, g.id, key), w = T.weekStart(key), k = R.count(s, g, w, T.addDays(w, 6), t); return key > t || (!live && !n) ? '' : tickRow({ col: g.col, on: n > 0, act: live ? 'lrdrive' : '', v: g.id, k: 'gd-' + g.id, t: g.drive, html: `${esc(g.drive)} <small>${k.n} of ${k.of} this week</small>` }); }).join('');
    const mine = [...new Map([...floors().map((f) => [f.habit || f.id, { id: f.habit, t: f.name || R.FLOOR[f.pillar], pillar: f.pillar, col: f.col }]), ...gs.flatMap((g) => (g.card?.habits || []).map((id) => [id, { id, t: habits().find((h) => h.id === id)?.name, pillar: g.card.pillar, col: g.col }]))]).values()].filter((h) => h.t);
    const small = mine.map((h) => { const on = h.id && /^(full|never-zero)$/.test(status(h.id, key) || ''); return h.id ? (key > t ? '' : tickRow({ col: h.col, on, act: live ? 'lrhabit' : '', v: h.id, k: 'hb-' + h.id, t: h.t, html: esc(h.t), end: h.pillar })) : live ? tickRow({ col: R.PILLARS[h.pillar], add: true, act: 'lrfloor', v: h.pillar, k: 'lrfloor' + h.pillar, t: h.t, html: esc(h.t), end: h.pillar }) : ''; }).join('');
    const tagBtn = (tag, title, ids) => btn('lrtag', ids.length ? wear(ids, 24) : sym('shield', 20, 1.8), { v: tag, k: 'tag-' + tag, cls: 'l-tagb', more: `data-t="${esc(title)}" data-c="${esc(ids.join())}" aria-label="${ids.length ? 'Change the crest' : 'Add a crest'}: ${esc(title)}" title="${ids.length ? crestsOf(ids).map((c) => esc(c.n)).join(', ') : 'Add a crest'}"` });
    const counting = live && T.inCycle(s, key), texts = items.map((it) => it.t), wearable = store.crests().filter((c) => c.state !== 'want');
    const line = (it, i) => {
      const name = i ? `Optional task ${i}` : 'Must-do', g = gs.find((x) => x.id === it.g), ids = it.t.trim() ? R.taskCrests(cards(), by, key, it, s.tactics) : [];
      if (key < t) return it.t ? `<div class="${i ? '' : 'l-first'}">${i ? '' : `<p class="l-big2">${esc(it.t)}</p>`}${tickRow({ col: g?.col || GREY, on: it.done, quiet: 'Not done', t: it.t, html: i ? esc(it.t) : g ? 'Moves: ' + esc(g.card?.t || g.title) : 'No goal' })}</div>` : '';
      const full = !!it.t.trim(), goal = g ? `<span>${esc(g.name)}</span>` : '', worn = ids.length ? wear(ids, 20) : '', who = [g?.name, ...crestsOf(ids).map((c) => c.n)].filter(Boolean).join(', ');
      const tagged = full && who ? btn('lrbar', goal + worn, { v: i + '~goals', cls: 'l-tagged', k: 'tagged-' + i, more: `aria-label="Change goal and crests: ${esc(who)}"` }) : '';
      const mine = [...wearable, ...crestsOf(ids).filter((c) => !wearable.some((x) => x.id === c.id))], at3 = `data-i="${i}" data-day="${key}"`, backTo = btn('lrbar', sym('left', 20, 2.4), { v: i + '~goals', cls: 'l-back', k: 'back-' + i, more: 'aria-label="Back to goals"' });
      const bar = `<div class="l-bar2" role="group" aria-label="Goal and crests for ${name}">
        <div class="b-goals"><div class="l-slide" data-scroll="goals-${i}">${gs.map((x) => btn('lrgoal', dot(x.col) + esc(x.name), { v: x.id, cls: 'l-chip', k: `goal-${i}-${x.id}`, more: `${at3} style="--c:${x.col}" aria-pressed="${x.id === it.g}"` })).join('') || '<span class="l-mut l-sm">No goals chosen yet</span>'}</div>${btn('lrbar', worn || sym('shield', 22, 1.8), { v: i + '~crests', cls: 'l-shield', k: 'shield-' + i, more: `aria-label="Crests${ids.length ? ': ' + esc(crestsOf(ids).map((c) => c.n).join(', ')) : ''}"` })}</div>
        <div class="b-crests">${backTo}<div class="l-slide" data-scroll="crests-${i}">${mine.map((c) => btn('lrwear', chip(c, 24), { v: c.id, cls: 'l-pin', k: `wear-${i}-${c.id}`, more: `${at3} aria-pressed="${ids.includes(c.id)}" aria-label="${esc(c.n)}" title="${esc(c.n)}"` })).join('')}</div></div>
        ${i ? '' : `<div class="b-time">${backTo.replace('back-0', 'back-t')}${TIMES.map(([v, t2]) => btn('lrtime', t2, { v, cls: 'l-chip', more: `${at3} aria-pressed="${it.at === v}"` })).join('')}<input type="time" value="${esc(it.at)}" data-k="at-0" data-change="at" ${at3} aria-label="What time will you do the must-do?"></div>`}</div>`;
      const box2 = live ? `<button type="button" class="l-rb" data-k="done-${i}" data-act="done" ${at3} aria-pressed="${it.done}" aria-label="${ringSay(i, it.t)}">${RING}</button>` : `<button type="button" class="l-rb" data-k="write-${i}" data-act="lrwriteline" ${at3} aria-label="Write ${i ? 'an optional task' : 'the must-do'}">${RING}</button>`;
      const meta = i ? '' : `<div class="l-meta">${btn('lrbar', clock(it.at), { v: '0~time', cls: `l-time${it.at ? '' : ' none'}`, k: 'tm-0' })}${tagged}<span class="g"></span>${parts.startRow(key, it)}</div>`;
      return `<div class="l-item${i ? ' dash' : ' must'}${it.done ? ' done' : ''}${full ? '' : ' vacant'}${S.edit === i ? ' open' : ''}${folded(texts, i) ? ' gone' : ''}" data-i="${i}" data-bar="${S.edit === i ? S.bar : 'goals'}" style="--c:${g?.col || GREY}"><div class="l-ln">${box2}<div class="l-tx"><textarea rows="1" class="t13-text" data-k="text-${i}" data-input="text" ${at3} placeholder="${i ? '' : live ? 'What counts today?' : 'What counts that day?'}" aria-label="${name}" maxlength="200" enterkeyhint="${i < 2 ? 'next' : 'done'}">${esc(it.t)}</textarea>${meta}</div>${i ? tagged : ''}</div>
        ${!i && live && it.f && !it.done ? `<p class="t13-first">First move: ${esc(it.f)}</p>` : ''}${bar}${hint('done-' + i)}${counting && gs.length && it.done && !g ? '<p class="t13-warn">Not counted: pick a goal</p>' : ''}</div>`;
    };
    const fixed = duty.filter((d) => d.kind !== 'prep'), prep = duty.filter((d) => d.kind === 'prep'), wrote = entriesOn(key), carry = live ? T.carryOver(s, t) : null;
    const main = `${live ? parts.restart() + parts.check(true) : ''}<div class="l-col">${carry ? `<button type="button" class="t13-carry" data-act="carry">Carry over: ${esc(carry.t)}</button>` : ''}${(key < t ? items.map(line).join('') : `<div class="l-plan">${items.map(line).join('')}</div>`) || '<p>Nothing was written.</p>'}
        ${live && !gs.length ? `<p class="l-mut">Choose your goals so finished items count.</p>${btn('lrtab', 'Add your goals', { v: 'goals', cls: 'l-big', k: 'day-goals' })}` : ''}${live ? elseBox() : ''}</div>
      ${acts ? `<div><h3>What moves your goals</h3>${acts}</div>` : ''}${small ? `<div><h3>Small habits</h3>${small}</div>` : ''}
      ${fixed.length + prep.length ? `<div><h3 class="l-under">On the calendar</h3>${[...fixed, ...prep].map((d) => `<div class="l-li">${((words2) => (d.id ? `<button type="button" class="l-lib" data-act="dateopen" data-id="${esc(d.id)}" data-occ="${d.orig}" data-k="li-${esc(d.id)}-${d.orig}${d.kind === 'prep' ? esc(d.title) : ''}">${words2}</button>` : `<span>${words2}</span>`))(`${d.time ? `<b>${d.time}</b> ` : ''}${esc(d.title)}${d.of ? ` <small>for ${esc(d.of)}</small>` : ''}`)}${d.kind === 'prep' ? '' : tagBtn(R.dutyTag(d), d.title, R.dutyCrests(cards(), d))}</div>`).join('')}</div>` : ''}
      ${live ? parts.check(false) : `<div>${btn('lrtab', 'Back to today', { v: 'day', k: 'back-today' })}</div>`}`;
    // Everything that is not for doing now waits here, so the page opens light.
    const side = () => `<div class="l-row l-days">${btn('lrmove', 'Day before', { v: -1 })}${btn('lrmove', 'Day after', { v: 1 })}</div>
      <section class="l-jr"><h2>Journal</h2>${wrote.map((e) => `<button type="button" class="l-en" data-act="lrentry" data-v="${esc(e.id)}" data-k="en-${esc(e.id)}">${sym(KSYM[e.k] || 'pen', 18, 1.9)}<span><b>${esc((e.title || e.text || 'Photo').slice(0, 120))}</b><small>${KINDS[e.k]?.[0] || 'Journal'}</small></span></button>`).join('')}${key <= t ? btn('lrwrite', sym('pen', 18, 1.9) + (live ? 'Write about today' : 'Write about this day'), { v: key, cls: 'l-wr' }) : ''}</section>
      <div class="l-col4"><h3>Vision</h3>${visionBox('day')}</div>${decisions('day')}${why(items[0])}${live ? parts.coming() + parts.parked() : ''}`;
    return `<div class="l-dayv"><section class="l-main">${main}</section>${btn('lrmore', `More${sym('down', 18, 2.4)}`, { cls: `l-more2${S.more ? ' on' : ''}`, more: `aria-expanded="${S.more}"` })}${S.more ? `<section class="l-side2">${side()}</section>` : ''}</div>`;
  }

  // ── all goals ──
  function goalCard(g) {
    const Y = T.yearNow(state(), today()), c = g.cycles?.[target()], on = c?.g && !c.r, col = R.PILLARS[g.pillar] || GREY, b = store.crest(g.crests?.[0]), past = Object.entries(g.cycles || {}).filter(([, x]) => ['done', 'carried', 'dropped', 'open'].includes(x.r)).sort().at(-1);
    return `<article class="l-cand${on ? ' on' : ''}"><button type="button" class="l-ct" data-act="lredit" data-v="${esc(g.id)}" data-k="ed-${esc(g.id)}"><h3>${esc(g.t)}</h3><span class="l-mut l-sm">${g.aims?.[Y] ? `${Y}: ${esc(g.aims[Y])}` : 'Open to add its aim and details'}</span>${past ? `<span class="l-mut l-sm">Cycle ${R.cycleNo(past[0])}: ${{ done: 'done', carried: 'carried on', dropped: 'dropped', open: 'left open' }[past[1].r]}, ${past[1].n} of ${past[1].of}</span>` : ''}</button>
      <div class="l-row l-sp"><label class="l-pt">${dot(col)}<select data-row="pillar" data-v="${esc(g.id)}" data-k="pl-${esc(g.id)}" aria-label="Pillar of ${esc(g.t)}">${g.pillar ? '' : '<option value="">Which pillar?</option>'}${Object.keys(R.PILLARS).map((p) => `<option${p === g.pillar ? ' selected' : ''}>${p}</option>`).join('')}</select></label>${btn('lrpick', on ? 'Chosen' : 'Choose', { v: g.id, cls: 'l-pk', k: 'pk-' + g.id, more: `aria-pressed="${!!on}" aria-label="${on ? 'Chosen' : 'Choose'}: ${esc(g.t)}"` })}</div>
      ${btn('lrgcrest', b ? chip(b, 24) + `<span>${esc(b.n)}${g.crests.length > 1 ? ` +${g.crests.length - 1}` : ''}</span>` : sym('shield', 22, 1.7) + '<span>Add a crest</span>', { v: g.id, cls: 'l-crb', k: 'gc-' + g.id })}</article>`;
  }
  function floorPick(p) {
    const cur = cards().get('goals', 'floor' + p)?.habit || '', all = habits().filter((h) => h.id !== 'h-journal');
    return `<div class="l-floor"><p class="l-mut l-sm">No goal chosen, so it keeps a small habit:</p><select data-row="floor" data-v="${p}" data-k="fl-${p}" aria-label="Small habit for ${p}"><option value="">Choose one</option>${all.map((h) => `<option value="${esc(h.id)}"${h.id === cur ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}<option value="+">Add “${R.FLOOR[p]}”</option></select></div>`;
  }
  function goalsView() {
    if (S.ed) return editor();
    const all = R.goalCards(cards()), bare = new Set(R.barePillars(cards(), target())), rec = listening(), next = R.nextStart(state(), today()), loose = all.filter((g) => !R.PILLARS[g.pillar]);
    const which = late() || S.next ? `<div class="l-row" role="group" aria-label="Choosing for">${[[0, `These 13 weeks, to ${dm(last())}`], [1, `The next 13 weeks, from ${dm(next)}`]].map(([v, t]) => btn('lrnext', t, { v, cls: 'l-opt', more: `aria-pressed="${!!v === S.next}"` })).join('')}</div>` : '';
    const heard = S.heard ? `<section class="l-heard" aria-label="Goals I heard"><h2>${S.heard.length ? `${S.heard.length} ${S.heard.length === 1 ? 'goal' : 'goals'} heard` : 'Say your goals'}</h2><p class="l-mut">${S.mid ? `“${esc(S.mid)}”` : rec ? 'Listening. Pause, or say “next”, to start another one.' : 'Fix the words, then add them.'}</p>
      ${S.heard.map((t, i) => `<div class="l-hr"><input type="text" value="${esc(t)}" data-row="heard" data-v="${i}" data-k="hd-${i}" maxlength="200" aria-label="Goal ${i + 1}">${i ? btn('lrjoin', 'Join up', { v: i, more: `aria-label="Join goal ${i + 1} to the one above"` }) : ''}${btn('lrunhear', sym('x', 18, 1.6), { v: i, cls: 'l-x', more: `aria-label="Remove goal ${i + 1}"` })}</div>`).join('')}
      <div class="l-row">${S.heard.length ? btn('lrkeep', `Add ${S.heard.length === 1 ? 'it' : `all ${S.heard.length}`}`, { cls: 'l-big' }) : ''}${btn('lrtoss', 'Cancel')}</div></section>` : '';
    const sec = (title, col, list, extra = '') => `<section class="l-ps" style="--c:${col}"><div class="l-pn"><h2>${title}</h2>${extra}</div><div class="l-cards">${list.map(goalCard).join('') || '<p class="l-mut">Nothing here yet.</p>'}</div></section>`;
    return `<section class="l-goals">${which}<div class="l-say"><button type="button" class="l-mic${rec ? ' live' : ''}" data-act="lrspeak" data-k="lrspeak"${canHear() ? '' : ' disabled'}>${sym('mic', 24, 2.2)}${rec ? 'Stop listening' : canHear() ? 'Speak your goals' : 'No dictation in this browser'}</button>${canHear() ? langSwitch('lrlang').replaceAll('data-j=', 'data-act=') : ''}
      <form data-form="newgoal" class="l-add"><input type="text" name="t" data-k="newgoal" placeholder="Or type one: I want to…" aria-label="Type a goal" maxlength="200" autocomplete="off"><button type="submit" class="l-ghost">Add</button></form></div>
      ${S.say ? `<p role="status" class="l-status">${esc(S.say)}</p>` : ''}${heard}${loose.length ? sec('Which pillar?', GREY, loose, '<p class="l-mut l-sm">New goals wait here until you give them one.</p>') : ''}
      ${Object.entries(R.PILLARS).map(([p, c]) => sec(p, c, all.filter((g) => g.pillar === p), bare.has(p) ? floorPick(p) : '')).join('')}
      <div class="l-row">${btn('tab', 'Dates, vacation and duties', { k: 'todates', more: 'data-tab="setup"' })}</div>${parts.parked()}</section>`;
  }
  // ── one goal ──
  function openEdit(id) {
    const g = cards().get('goals', id); if (!g) return;
    const c = g.cycles?.[target()], on = !!(c?.g && !c.r), d = on ? R.detail(state(), g, target()) : R.plainDetail(g), Y = T.yearNow(state(), today());
    S.ed = { id, on, t: g.t, s: g.s || '', pillar: g.pillar || '', area: g.area || '', crests: [...(g.crests || [])], aim: g.aims?.[Y] || '', habits: [...(g.habits || [])], title: d.title, total: String(d.total || 13), how: d.drive ? 'drive' : 'steps', drive: d.drive || '', per: String(d.per || ''), from: String(d.from ?? ''), to: String(d.to ?? ''), unit: d.unit || '', why: d.why || '', ifthen: d.ifthen || '', bad: '' };
    S.view = 'goals'; S.at = '';
  }
  // A goal that is not on the list yet: nothing is kept until Save or Choose.
  function openNew(o = {}) {
    S.ed = { id: newId(), fresh: true, on: false, t: '', s: '', pillar: '', area: '', crests: [...(o.crests || [])], aim: '', habits: [], title: '', total: '13', how: 'steps', drive: '', per: '', from: '', to: '', unit: '', why: '', ifthen: '', bad: '' }; S.view = 'goals';
  }
  const put = (e) => cards().put('goals', e.id, { t: e.t.trim(), s: e.s.trim(), pillar: e.pillar, area: e.area, crests: e.crests, habits: e.habits, aims: { ...cards().get('goals', e.id)?.aims, [T.yearNow(state(), today())]: e.aim.trim() }, ...(e.fresh ? { cycles: {}, order: Date.now() } : {}) });
  const field = (k, label, more = '', type = 'text') => `<label class="l-f">${label}<input type="${type}" name="${k}" value="${esc(S.ed[k])}" data-row="ed" data-k="ed-${k}" autocomplete="off" ${more}></label>`;
  function editor() {
    const e = S.ed, Y = T.yearNow(state(), today()), pick = (k, list, none) => `<select name="${k}" data-row="ed" data-k="ed-${k}">${none ? `<option value="">${none}</option>` : ''}${list.map(([v, t]) => `<option value="${v}"${v === e[k] ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const chips = store.crests().filter((c) => c.state !== 'want').map((c) => btn('lredc', chip(c, 24) + esc(c.n), { v: c.id, cls: 'l-opt', more: `aria-pressed="${e.crests.includes(c.id)}"` })).join('');
    const how = [['steps', 'Finished tasks'], ['drive', 'A weekly action']].map(([v, t]) => btn('lredhow', t, { v, cls: 'l-opt', more: `aria-pressed="${e.how === v}"` })).join('');
    return `<form data-form="goalcard" class="l-ed" novalidate><div class="l-row l-sp">${btn('lredclose', sym('left', 18, 2.4) + 'All goals', { cls: 'l-ghost l-ic' })}<div class="l-row">${e.fresh ? '' : btn('lreddrop', 'Delete')}<button type="submit" class="l-big" data-k="edsave">Save</button></div></div>${e.bad ? `<p role="alert" class="l-bad">${esc(e.bad)}</p>` : ''}
      <div class="l-split"><section class="l-main"><label class="l-f">The goal, in your words<textarea rows="1" class="t13-text l-edt" name="t" data-row="ed" data-k="ed-t" maxlength="200">${esc(e.t)}</textarea></label>${field('aim', `What it looks like by the end of ${Y}`, 'maxlength="140" placeholder="160 workouts"')}
        <div class="l-two"><label class="l-f">Pillar, the reason behind it${pick('pillar', Object.keys(R.PILLARS).map((p) => [p, p]), 'Not chosen')}</label><label class="l-f">Area${pick('area', Object.entries(T.AREAS).map(([k, a]) => [k, a.name]), 'No area')}</label></div>
        <div><p class="l-fl">Part of life</p><div class="l-row l-tight">${chips}</div></div>
        <div><p class="l-fl">Habits that feed it</p><div class="l-row l-tight">${habits().filter((h) => h.id !== 'h-journal').map((h) => btn('lredh', esc(h.name), { v: h.id, cls: 'l-opt', more: `aria-pressed="${e.habits.includes(h.id)}"` })).join('') || '<span class="l-mut">No habits yet.</span>'}</div></div></section>
      <section class="l-main l-now"><h2>${S.next ? `The 13 weeks from ${dm(target())}` : 'These 13 weeks'}</h2>${e.on ? `${field('title', 'What will be finished by then?', 'maxlength="100"')}${field('s', 'Short name, for the boxes', 'maxlength="20" placeholder="Workout"')}
        <div><p class="l-fl">What counts?</p><div class="l-row l-tight">${how}</div></div>${e.how === 'drive' ? `<div class="l-two l-act">${field('drive', 'The weekly action', 'maxlength="60" placeholder="Full workout"')}${field('per', 'Times a week', 'min="1" max="21" inputmode="numeric"', 'number')}</div>` : ''}${field('total', 'Finished tasks it needs', 'min="1" max="91" inputmode="numeric"', 'number')}
        <div class="l-three">${field('from', 'Number now', 'step="any" placeholder="98"', 'number')}${field('to', 'Number at the end', 'step="any" placeholder="94"', 'number')}${field('unit', 'Unit', 'maxlength="12" placeholder="kg"')}</div>${field('why', 'Why it matters', 'maxlength="140"')}${field('ifthen', 'When it gets hard', 'maxlength="160" placeholder="No time? One set at lunch"')}` : `<p class="l-mut">Not one of the three. Choose it to set what will be finished by then.</p>${btn('lredpick', 'Choose it')}`}</section></div></form>`;
  }
  function saveEdit() {
    const e = S.ed, bad = (t) => { e.bad = t; render(); root().querySelector('.l-bad')?.scrollIntoView({ block: 'nearest' }); return false; };
    if (!e.t.trim()) return bad('Write the goal first.');
    const g = e.fresh ? {} : cards().get('goals', e.id); if (!g) return bad('This goal was deleted on another device.');
    let d = null;
    if (e.on) {
      const total = Math.round(+e.total), per = Math.round(+e.per);
      if (!e.title.trim()) return bad('Say what will be finished in the 13 weeks.');
      if (!(total >= 1 && total <= 91)) return bad('Finished tasks must be between 1 and 91.');
      if (e.how === 'drive' && (!e.drive.trim() || !(per >= 1 && per <= 21))) return bad('Give the weekly action and how many times a week, 1 to 21.');
      if (!e.from.trim() !== !e.to.trim()) return bad('Give the number now and at the end, or leave both empty.');
      if (e.from.trim() && +e.from === +e.to) return bad('The number now and at the end are the same.');
      d = { ...R.plainDetail({ ...g, t: e.t.trim(), s: e.s.trim() }), title: e.title.trim(), total, why: e.why.trim(), ifthen: e.ifthen.trim(), ...(e.how === 'drive' ? { drive: e.drive.trim(), per } : {}), ...(e.from.trim() ? { from: +e.from, to: +e.to, unit: e.unit.trim() } : {}) };
    }
    const st = target(), c = g.cycles?.[st]; put(e);
    if (d && c && S.next) cards().put('goals', e.id, { cycles: { ...g.cycles, [st]: { ...c, d } } });
    if (d && c && !S.next) { R.writeGoal(state(), c.g, d, Date.now()); save(); }
    S.ed = null; S.say = 'Saved.';
  }
  function addGoals(list) {
    let n = 0; const now = Date.now();
    for (const t of list.map((x) => x.trim()).filter(Boolean)) { const id = newId(); cards().put('goals', id, { t: t.slice(0, 200), s: '', pillar: '', area: '', crests: [], aims: {}, habits: [], cycles: {}, order: now + n++ }); }
    return n;
  }
  function pick(id) {
    const g = cards().get('goals', id), c = g?.cycles?.[target()]; if (!g) return;
    if (c?.g && !c.r) { R.unchoose(state(), cards(), id, target(), Date.now()); save(); S.say = 'Back on the list. It is safe there, with its details.'; return; }
    const r = R.choose(state(), cards(), id, target(), Date.now());
    S.say = r === 'full' ? 'Three are chosen already. Take one off first: a swap, not an extra.' : r === 'ok' ? 'Chosen. Open it to say what will be finished in the 13 weeks.' : '';
    if (r === 'ok') save();
  }

  // ── a lift ──
  function nextMove() {
    const it = T.dayItems(state(), today()).find((x) => x.t.trim() && !x.done), gs = goals(); if (it) return { t: it.t, g: gs.find((g) => g.id === it.g) };
    const tac = T.tacticsFor(state(), T.weekStart(today())).find((x) => !x.done); if (tac) return { t: tac.t, g: gs.find((g) => g.id === tac.g) };
    const g = gs.find((x) => x.drive && !T.drivesOn(state(), x.id, today())) || gs[0]; return g ? { t: g.drive || 'Ten minutes on ' + g.name, g } : { t: 'Write one must-do', g: null };
  }
  const redo = (g) => { const cur = S.redo[g.id]?.how || 'Keep'; return `<div class="l-redo"><span>${esc(g.drive ? `${g.drive}, ${g.per} a week` : `${g.title}, ${g.total} steps`)}</span><div class="l-row l-tight">${['Keep', 'Shrink', 'Swap', 'Park'].map((o) => btn('lrredo', o, { v: g.id + '~' + o, cls: 'l-opt', more: `aria-pressed="${cur === o}" aria-label="${o}: ${esc(g.name)}"` })).join('')}</div></div>`; };
  const left = () => { const n = Math.max(0, S.end - Date.now()); return `${Math.floor(n / 60000)}:${String(Math.floor(n / 1000) % 60).padStart(2, '0')}`; };
  function liftBox() {
    const gs = goals(), l = R.lift(state(), gs, today()), mv = nextMove(), gap = l.away >= 3, p = 'letter-' + start();
    return `<section class="l-lift t13-noprint" aria-label="A lift"><div class="l-col">${gap ? '<h2>Welcome back. Nothing to catch up.</h2><p class="l-n">1</p><p>move today. The empty days stay empty.</p>' : `<h2>Forget week 13.</h2><p class="l-n">${l.left}</p><p>${l.left === 1 ? 'box' : 'boxes'} left in these 4 weeks. That is the whole job.</p><div class="l-bx" aria-hidden="true">${'<i></i>'.repeat(Math.min(40, l.left))}</div>`}</div>
      <div class="l-col"><h2>You already did this</h2>${l.total ? `<p><b>${l.total} goal ${l.total === 1 ? 'box' : 'boxes'}</b> filled, on <b>${l.days} different ${l.days === 1 ? 'day' : 'days'}</b> since ${dm(start())}.</p><p>On ${fmt(l.last, { weekday: 'long' })}: ${esc(l.lastWhat.map((g) => g.name + (g.card?.pillar ? ', which fed ' + g.card.pillar : '')).join('; '))}. That still counts.</p>` : '<p>You came back to look. That is the first move.</p>'}<h3>From you, for the dull middle</h3>${area('vision', p, words(p), 'A line to yourself for the dull middle', 'Write yourself one line now, for when this gets dull.', 'l-letter')}</div>
      <div class="l-col"><h2>One next move</h2><p class="l-big2">${esc(mv.t)}</p>${mv.g ? `<p>It carries: ${esc(mv.g.card?.t || mv.g.title)}</p>` : ''}${btn('lrten', S.end > Date.now() ? `<span data-ten>${left()}</span> left. Just this one thing.` : S.end ? 'Ten minutes done. Again?' : 'Start 10 minutes', { cls: 'l-big l-dark' })}</div>
      ${gs.length ? `<div class="l-col"><h2>Bored? Change it on purpose</h2>${gs.map(redo).join('')}</div>` : ''}</section>`;
  }
  function change(id, how) {
    const g = state().goals[id], card = R.goalIndex(cards()).get(id), was = S.redo[id]; if (!g) return;
    const back = () => { const o = S.redo[id]?.was; if (!o) return; state().goals[id] = { ...o, u: Math.max(Date.now(), (state().goals[id]?.u || 0) + 1) }; delete S.redo[id]; save(); render(); };
    if (how === 'Keep') { back(); return; }
    if (how === 'Shrink') { if (was?.how === 'Shrink') return; const p = R.shrunk(state(), g, today()); S.redo[id] = { how, was: g }; R.writeGoal(state(), id, { ...g, ...p }, Date.now()); save(); toast(`${g.name} is now ${g.drive ? p.per + ' a week' : p.total + ' steps'}`, back); return; }
    if (!card) return;
    R.unchoose(state(), cards(), card.id, start(), Date.now()); save();
    if (how === 'Swap') { show('goals'); S.say = 'Choose what takes its place.'; return 'top'; }
    toast(`${g.name} is parked in All goals`, () => { R.choose(state(), cards(), card.id, start(), Date.now()); save(); render(); });
  }

  // ── resets ──
  function due() { const d = R.dueReset(state(), today()), sun = T.dateOf(today()).getDay() === 0; return S.rt || (d.year ? 'year' : d.cycle ? 'cycle' : sun ? 'week' : d.block ? 'block' : 'day'); }
  const recId = (rt) => 'r-' + (rt === 'block' ? 'b' + R.block(state(), today()).from : rt === 'year' ? 'y' + R.closingYear(today()) : 'c' + start());
  const rec = (rt) => cards().get('visions', recId(rt)) || {};
  function step(rt, i, title, body = '') {
    const on = !!rec(rt).ticks?.[i];
    return `<div class="l-step${on ? ' done' : ''}">${btn('lrstep', `<i aria-hidden="true">${on ? '✓' : ''}</i><span>${title}</span>`, { v: rt + '~' + i, cls: 'l-sb', more: `aria-pressed="${on}"` })}${body ? `<div class="l-sbody">${body}</div>` : ''}</div>`;
  }
  const bigCard = (title, act, st) => `<button type="button" class="l-open${st.due ? ' due' : ''}" data-act="${act}" data-k="${act}"${st.can ? '' : ' disabled'}><b>${title}</b><span>${st.say}</span>${st.can ? sym('right', 20, 2.2) : ''}</button>`;
  function pillarRows() {
    const b = R.block(state(), today()), gs = goals(), fl = floors(), n = Object.fromEntries(Object.keys(R.PILLARS).map((p) => [p, 0])), days = Math.max(1, Math.min(28, T.diffDays(b.from, today()) + 1));
    for (let k = b.from; k <= b.to && k <= today(); k = T.addDays(k, 1)) for (const p of new Set(R.marks(state(), gs, fl, status, k, today()).did.map((x) => (x.floor ? x.pillar : x.card?.pillar)))) if (p in n) n[p]++;
    const cur = rec('block').hungry;
    return `<div class="l-pil">${Object.entries(R.PILLARS).map(([p, c]) => btn('lrhungry', `<b>${p}</b><span class="l-bar"><i style="width:${Math.min(100, Math.round((n[p] / days) * 100))}%;background:${c}"></i></span><small>${n[p]} ${n[p] === 1 ? 'day' : 'days'}</small>`, { v: p, cls: 'l-pb', more: `aria-pressed="${cur === p}"` })).join('')}</div>`;
  }
  function wheel() {
    const sl = R.slices(store.crests()), past = R.wheels(cards()), t = today(), mineNow = past.find((r) => r.id === t), old = past.find((r) => r.id < t), v = S.wheel || mineNow?.v || {}, n = sl.filter((s) => v[s.id]).length;
    const RAD = 100, pts = (x) => R.ring(sl, x, RAD).map((p) => p.map((c) => c.toFixed(1)).join()).join(' '), at2 = (i, r) => { const a = (i / sl.length) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
    return `<div class="l-wheel"><svg viewBox="-165 -128 330 256" role="img" aria-label="${n ? sl.filter((s) => v[s.id]).map((s) => `${esc(s.n)} ${v[s.id]}`).join(', ') : 'Nothing rated yet'}">${[2, 4, 6, 8, 10].map((r) => `<circle r="${r * 10}" fill="none" stroke="#c5cce6"/>`).join('')}${sl.map((_, i) => { const [x, y] = at2(i, RAD); return `<line x2="${x}" y2="${y}" stroke="#e6eafa"/>`; }).join('')}
      ${old ? `<polygon points="${pts(old.v)}" fill="none" stroke="#565f86" stroke-width="1.6" stroke-dasharray="5 4"/>` : ''}<polygon data-now points="${pts(v)}" fill="rgba(29,63,216,.18)" stroke="#1d3fd8" stroke-width="2.4" stroke-linejoin="round"/>${sl.map((s, i) => { const [x, y] = at2(i, RAD + 12); return `<text x="${x}" y="${y + 4}" text-anchor="${Math.abs(x) < 12 ? 'middle' : x < 0 ? 'end' : 'start'}">${esc(s.n.length > 12 ? s.n.slice(0, 11) + '…' : s.n)}</text>`; }).join('')}</svg>
      <div class="l-rates">${sl.map((s) => `<label class="l-rate">${dot(s.c)}<span>${esc(s.n)}</span><input type="range" min="1" max="10" step="1" value="${v[s.id] || 5}" data-row="rate" data-v="${esc(s.id)}" data-k="rt-${esc(s.id)}" class="${v[s.id] ? '' : 'un'}"><b>${v[s.id] || '–'}</b></label>`).join('')}<div class="l-row">${btn('lrrate', mineNow && !S.wheel ? 'Saved' : 'Save the wheel', { cls: 'l-big', more: !S.wheel ? 'disabled' : '' })}<span class="l-mut l-sm">${old ? `Dashed: ${dm(old.id)}` : 'The next one will show this one behind it.'}</span></div></div></div>`;
  }
  function resetView() {
    const rt = due(), dueNow = R.dueReset(state(), today()), [, time, who, say] = RESETS[rt], gs = goals(), next = R.nextStart(state(), today());
    const tabs = `<div class="l-row l-rtabs" role="group" aria-label="Which reset">${Object.keys(RESETS).map((k) => btn('lrrt', RESETS[k][0] + (dueNow[k] ? '<i class="l-due" title="Due now"></i>' : ''), { v: k, cls: 'l-opt', more: `aria-pressed="${k === rt}"` })).join('')}</div>`;
    let body = '';
    if (rt === 'day') body = `${bigCard('Tonight’s check', 'ckopen', checkStatus())}${btn('lrwrite', 'Write one small thing you noticed', { v: today(), cls: 'l-big l-self', k: 'lrwrite-r' })}${btn('cknumbers', 'What the numbers show', { cls: 'l-ghost l-self' })}<p class="l-mut l-sm">On Sundays the week reset takes its place.</p>`;
    if (rt === 'week') body = `${bigCard('Sunday’s reset', 'wkopen', weekStatus())}${btn('lrtab', 'Look at the week', { v: 'week', cls: 'l-ghost l-self', k: 'reset-week' })}<p class="l-mut l-sm">Missed it? Any day until Friday.</p>`;
    if (rt === 'block') {
      const b = R.block(state(), today()), nb = b.n === 2 ? next : T.addDays(b.from, 28), r = rec('block');
      body = step(rt, 0, 'Each goal: keep, shrink, swap or park', gs.map(redo).join('') || '<p class="l-mut">No goals chosen.</p>') + step(rt, 1, 'Look at all five pillars. Which one is hungry?', pillarRows()) + step(rt, 2, 'Do one thing just for joy', area('rjoy', recId('block'), r.joy || '', 'One thing just for joy', 'What will it be?', 'l-line')) + step(rt, 3, `Write one line for the 4 weeks from ${dm(nb)}`, area('vision', 'b' + nb, words('b' + nb), 'One line for the next 4 weeks', 'Keep it small and keep it moving.', 'l-line'));
    }
    if (rt === 'cycle') {
      const openNow = late(), chosen = R.chosenFor(cards(), next), held = cards().list('decisions').filter((d) => d.period === start()), all = R.goalCards(cards()).filter((g) => { const c = g.cycles?.[start()]; return c?.g && c.r !== 'off'; });
      const close = all.map((g) => { const c = g.cycles[start()], tg = state().goals[c.g], n = c.r ? c : tg ? R.count(state(), tg, start(), last(), today()) : { n: 0, of: 0 }; return `<div class="l-redo"><span><b>${esc(tg?.title || g.t)}</b> ${n.n} of ${n.of}</span><div class="l-row l-tight">${[['done', 'Done'], ['carried', 'Carry on'], ['dropped', 'Drop']].map(([k, t]) => btn('lrclose', t, { v: g.id + '~' + k, cls: 'l-opt', more: `aria-pressed="${c.r === k}"${openNow ? '' : ' disabled'}` })).join('')}</div></div>`; }).join('');
      body = `<p class="l-roll"><b>What happens on ${dm(next)}:</b> the next 13 weeks start by themselves. ${chosen.length ? `You begin with ${chosen.map((g) => esc(R.detail(state(), g, next).name)).join(', ')}.` : 'Nothing is chosen for them yet. Until something is, these goals stay on screen.'} ${chosen.length ? 'The others leave the screen and stay' : 'After that they leave the screen and stay'} in All goals with their result.</p>${openNow ? '' : `<p class="l-mut">Closing goals opens in week 13, from ${dm(T.keyAt(state(), 84))}. The wheel is open any time.</p>`}`
        + step(rt, 0, 'Each goal: done, carried or dropped', close || '<p class="l-mut">No goals chosen.</p>') + step(rt, 1, 'Which decisions held? Keep those', held.map((d) => `<div class="l-dec"><span>${esc(d.t)}</span>${btn('lrhold', cards().has('decisions', 'k' + d.id) && cards().get('decisions', 'k' + d.id) ? 'Kept' : 'Keep', { v: d.id, cls: 'l-opt', more: `aria-pressed="${!!cards().get('decisions', 'k' + d.id)}"` })}</div>`).join('') || '<p class="l-mut">None were written for these 13 weeks.</p>')
        + step(rt, 2, 'Rate each part of life, 1 to 10', wheel()) + step(rt, 3, 'Say new goals out loud, without judging them', btn('lrplan', 'Open All goals', { k: 'plan1' })) + step(rt, 4, 'Choose three for the next 13 weeks', `<p>${chosen.length} of ${R.PICKS} chosen${chosen.length ? ': ' + chosen.map((g) => esc(g.t)).join(', ') : ''}.</p>${btn('lrplan', 'Choose them', { k: 'plan2' })}`);
    }
    if (rt === 'year') {
      const y = R.closingYear(today()), n = String(+y + 1), r = rec('year');
      body = step(rt, 0, 'Read the vision aloud and pray over it', `<p class="l-big2">${esc(words('three')) || 'No 3-year vision written yet. Write it below.'}</p>`) + step(rt, 1, `Write what ${y} taught you`, area('rtaught', recId('year'), r.taught || '', `What ${y} taught you`, 'This year taught me…', 'l-line', 2000)) + step(rt, 2, 'Rewrite the vision where it has changed', area('vision', 'three', words('three'), 'Vision for the 3 years', VISION.three, 'l-line')) + step(rt, 3, `Break it into ${n}`, area('vision', n, words(n), 'Vision for ' + n, `What kind of year is ${n}?`, 'l-line') + btn('lrtab', 'Give each goal its aim', { v: 'goals', k: 'year-goals' }));
    }
    const steps = { block: 4, cycle: 5, year: 4 }[rt], all = steps && Array.from({ length: steps }, (_, i) => rec(rt).ticks?.[i]).every(Boolean);
    return `<section class="l-reset">${tabs}<div class="l-split"><div class="l-who"><p class="l-big2">${who}</p><p class="l-why2">${say}</p><p><b>${time}</b></p></div><div class="l-main">${body}${all ? '<p role="status" class="l-big2">Reset. The next one opens on its own.</p>' : ''}</div></div></section>`;
  }

  // ── what the screen can do ──
  // Opens a tab, and the place in the menu it belongs to.
  function set(v, more) { stop(); weekPage.leave(); Object.assign(S, { lift: false, say: '', ed: null, heard: null, mid: '', ...(v in PLAN ? { view: v, at: '' } : { day: '' }), ...more }); if (v !== 'goals') S.next = false; }
  function to(p) { if (app().go) app().go(p); else open(p); }
  function show(v, more) { set(v, more); to(v === 'reset' ? 'reset' : v in PLAN ? 'plan' : 't13'); }
  const actions = {
    ...weekPage.actions,
    lrtab: (el) => {
      const v = el.dataset.v; if (v === 'reset') S.rt = ''; show(v);
      root().querySelector(`[data-k="lrtab-${v}"]`)?.focus({ preventScroll: true });
    },
    // A day anywhere in the plan opens its week, with that day chosen. From there it opens on its own page.
    lryby: (el) => { yearBy = el.dataset.v === 'date' ? 'date' : 'day'; try { localStorage.setItem(BYKEY, yearBy); } catch { /* until the app is closed */ } },
    lrday: (el) => { show('week'); setAt(el.dataset.v); return 'top'; },
    lrweek: (el) => { const k = el.dataset.v; show('week'); S.at = T.weekStart(today()) === k ? '' : k; return 'top'; },
    lropen: (el) => { const k = el.dataset.v; show('day', { day: k === today() ? '' : k }); return 'top'; },
    lrmove: (el) => {
      const n = +el.dataset.v, k = Math.abs(n) === 28 ? T.addDays(R.block(state(), at()).from, n) : T.addDays(at(), n); weekPage.leave();
      if (!plan()) S.day = k === today() ? '' : k; else if (Math.abs(n) === 7 && T.weekStart(k) === T.weekStart(today())) S.at = ''; else setAt(k);
    },
    lrmore: () => { S.more = !S.more; }, lrelse: () => { S.else = !S.else; },
    lrpull: (el) => { if (!T.giveDay(state(), el.dataset.v, today(), today(), Date.now())) toast('Today’s list is full.'); save(); },
    lrwriteline: (el) => { box3(el.dataset.i)?.querySelector('textarea').focus(); return false; },
    lronly: (el) => { const v = el.dataset.v; S.only = v === 'all' || S.only === v ? '' : v; },
    lrlift: () => { S.lift = !S.lift; if (S.lift) setTimeout(() => root().querySelector('.l-lift')?.scrollIntoView({ block: 'nearest' })); },
    lredit: (el) => { if (!el.dataset.v) return; openEdit(el.dataset.v); to('plan'); return 'top'; },
    lredclose: () => { S.ed = null; return 'top'; },
    lredc: (el) => { flip(S.ed.crests, el.dataset.v); }, lredh: (el) => { flip(S.ed.habits, el.dataset.v); }, lredhow: (el) => { S.ed.how = el.dataset.v; },
    lredpick: () => { const e = S.ed; if (!e.t.trim()) { e.bad = 'Write the goal first.'; return; } if (e.fresh) { put(e); e.fresh = false; } const r = R.choose(state(), cards(), e.id, target(), Date.now()); if (r !== 'ok') { e.bad = 'Three are chosen already. Take one off first: a swap, not an extra.'; return; } save(); const keep = { t: e.t, pillar: e.pillar, area: e.area, crests: e.crests, habits: e.habits, aim: e.aim }; openEdit(e.id); Object.assign(S.ed, keep); },
    lreddrop: () => {
      const id = S.ed.id, g = cards().get('goals', id), st = start(), was = g?.cycles?.[st]?.g && !g.cycles[st].r; if (!g) { S.ed = null; return; }
      if (was) { R.unchoose(state(), cards(), id, st, Date.now()); save(); } cards().put('goals', id, { gone: true }); S.ed = null;
      toast('Goal deleted', () => { cards().put('goals', id, { gone: undefined }); if (was) { R.choose(state(), cards(), id, st, Date.now()); save(); } render(); }); return 'top';
    },
    lrpick: (el) => { pick(el.dataset.v); }, lrnext: (el) => { S.next = el.dataset.v === '1'; S.say = ''; },
    lrplan: () => { show('goals', { next: true }); return 'top'; },
    lrspeak: () => {
      if (listening()) { stop(); return; }
      S.heard ||= []; S.mid = ''; S.say = '';
      listen({ heard: (fin, mid) => { if (!S.heard) return; S.heard.push(...splitGoals(fin)); S.mid = mid; render(); }, ended: (why2) => { S.mid = ''; if (why2) S.say = why2; if (!S.heard?.length) S.heard = null; render(); } });
    },
    lrlang: (el) => { setLang(el.dataset.v); if (listening()) { stop(); actions.lrspeak(); } },
    lrjoin: (el) => { const i = +el.dataset.v; S.heard.splice(i - 1, 2, S.heard[i - 1] + ' ' + S.heard[i].replace(/^./, (c) => c.toLowerCase())); },
    lrunhear: (el) => { S.heard.splice(+el.dataset.v, 1); if (!S.heard.length && !listening()) S.heard = null; },
    lrkeep: () => { const list = S.heard; stop(); const n = addGoals(list); S.heard = null; S.say = `${n} ${n === 1 ? 'goal' : 'goals'} added. Give each one a pillar.`; }, lrtoss: () => { S.heard = null; stop(); },
    lrdrop: (el) => { const id = el.dataset.v; cards().put('decisions', id, { gone: true }); toast('Decision removed', () => { cards().put('decisions', id, { gone: undefined }); render(); }); },
    lrhold: (el) => { const id = 'k' + el.dataset.v, d = cards().get('decisions', el.dataset.v), kept = cards().get('decisions', id); if (kept) cards().put('decisions', id, { gone: true }); else if (d) cards().put('decisions', id, { t: d.t, date: today(), period: R.nextStart(state(), today()), gone: undefined }); },
    lrdrive: (el) => { const id = el.dataset.v, n = T.drivesOn(state(), id, today()); T.addDrive(state(), id, today(), n ? -n : 1, Date.now()); save(); },
    lrhabit: (el) => { const id = el.dataset.v, on = /^(full|never-zero)$/.test(status(id, today()) || ''); app().setHabit?.(id, today(), on ? '' : 'full'); },
    lrbar: (el) => { const [i, bar] = el.dataset.v.split('~'), it = box3(i); unfold(+i, bar); if (document.activeElement !== it.querySelector('textarea')) it.querySelector(`.b-${bar} button`)?.focus({ preventScroll: true }); return false; },
    // A line that comes from the week says it there too, so both pages agree.
    lrgoal: (el) => { const { day: d, i, v } = el.dataset, it = T.dayItems(state(), d)[i], g = it.g === v ? '' : v; keepTag(); T.setItem(state(), d, +i, { g }, Date.now()); if (it.w) T.setLine(state(), it.w, { g }, Date.now()); save(); },
    lrwear: (el) => {
      const { day: d, i, v } = el.dataset, it = T.dayItems(state(), d)[i]; if (!it.t.trim()) { toast('Write the task first, then give it a crest.'); return false; }
      keepTag(); const l = [...R.taskCrests(cards(), R.goalIndex(cards()), d, it, state().tactics)]; flip(l, v); R.setTag(cards(), R.taskTag(d, it.t), l);
      if (it.w) { T.setLine(state(), it.w, { c: l }, Date.now()); save(); }
    },
    lrtime: (el) => { const { day: d, v } = el.dataset; T.setItem(state(), d, 0, { at: T.dayItems(state(), d)[0].at === v ? '' : v }, Date.now()); save(); S.bar = 'goals'; if (!box3(0)?.querySelector('textarea').matches(':focus')) S.edit = -1; },
    lrfloor: (el) => { setFloor(el.dataset.v, '+'); },
    lrtag: (el) => { const key = el.dataset.v; tagger({ key, title: el.dataset.t, tags: el.dataset.c.split(',').filter(Boolean), done: (l) => R.setTag(cards(), key, l) }); return false; },
    lrgcrest: (el) => { const id = el.dataset.v, g = cards().get('goals', id); tagger({ key: 'g-' + id, title: g.t, tags: g.crests || [], done: (l) => cards().put('goals', id, { crests: l }) }); return false; },
    lrwrite: (el) => { app().newEntry?.({ date: el.dataset.v }); return false; },
    lrentry: (el) => { app().entry?.(el.dataset.v); return false; },
    lrten: () => { S.end = Date.now() + TEN; clearInterval(ticker); ticker = setInterval(() => { const c = root()?.querySelector('[data-ten]'); if (S.end <= Date.now()) { clearInterval(ticker); render(); } else if (c) c.textContent = left(); }, 1000); },
    lrredo: (el) => { const [id, how] = el.dataset.v.split('~'); return change(id, how); },
    lrrt: (el) => { S.rt = el.dataset.v; },
    lrstep: (el) => { const [rt, i] = el.dataset.v.split('~'), t = rec(rt).ticks || {}; cards().put('visions', recId(rt), { ticks: { ...t, [i]: t[i] ? 0 : 1 } }); },
    lrhungry: (el) => { cards().put('visions', recId('block'), { hungry: rec('block').hungry === el.dataset.v ? '' : el.dataset.v }); },
    lrclose: (el) => { const [id, r] = el.dataset.v.split('~'), was = cards().get('goals', id)?.cycles?.[start()]?.r; if (was === r) return; if (R.close(state(), cards(), id, r, today(), Date.now()) === 'full') toast('Three are planned for the next 13 weeks already. Take one off in All goals first.'); },
    lrrate: () => { if (S.wheel) { cards().put('ratings', today(), { v: { ...S.wheel } }); S.wheel = null; toast('Wheel saved'); } },
  };
  const flip = (list, v) => { const i = list.indexOf(v); if (i < 0) list.push(v); else list.splice(i, 1); };
  async function tagger(o) {
    try { const { openTagger } = await import('./tags.js'); openTagger({ ...o, done: (l) => { o.done(l); render(); } }); }
    catch (e) { console.error('Crest picker:', e); toast('The crest picker could not open. Try again.'); }
  }
  function setFloor(p, v) { let id = v; if (v === '+') id = habits().find((h) => h.name === R.FLOOR[p])?.id || app().addHabit?.(R.FLOOR[p]) || ''; cards().put('goals', 'floor' + p, { habit: id }); }
  const forms = {
    decide: (form, data) => { const t = data.t.trim(); if (!t) return false; cards().put('decisions', newId(), { t, period: form.dataset.v, date: today() }); },
    newgoal: (form, data) => { if (!data.t.trim()) return false; addGoals([data.t]); S.say = 'Added. Give it a pillar, and choose it if it is one of the three.'; },
    began: (form, data) => { const y = Math.round(+data.y); if (!(y >= 2000 && y <= 2100)) return false; cards().put('visions', 'three', { from: y }); },
    goalcard: () => saveEdit(),
  };
  // Typing: saved as it goes, never redrawn under the fingers.
  function input(el) {
    if (el.dataset.row === 'wl') { weekPage.input(el); return; }
    const v = el.dataset.v, clean = () => { if (/[\r\n]/.test(el.value) && el.tagName === 'TEXTAREA') el.value = el.value.replace(/[\r\n]+/g, ' '); return el.value; };
    if (el.dataset.row === 'vision') cards().put('visions', v, { t: clean() });
    if (el.dataset.row === 'rjoy') cards().put('visions', v, { joy: clean() });
    if (el.dataset.row === 'rtaught') cards().put('visions', v, { taught: clean() });
    if (el.dataset.row === 'heard' && S.heard) S.heard[+v] = el.value;
    if (el.dataset.row === 'ed' && S.ed) S.ed[el.name] = clean();
    if (el.dataset.row === 'rate') {
      S.wheel ||= { ...(cards().get('ratings', today())?.v || {}) }; S.wheel[v] = +el.value; el.classList.remove('un'); el.nextElementSibling.textContent = el.value;
      root().querySelector('[data-now]').setAttribute('points', R.ring(R.slices(store.crests()), S.wheel, 100).map((p) => p.join()).join(' '));
      const b = root().querySelector('[data-act="lrrate"]'); b.disabled = false; b.textContent = 'Save the wheel';
    }
  }
  function changed(el) {
    if (el.dataset.row === 'pillar') { cards().put('goals', el.dataset.v, { pillar: el.value }); render(); }
    if (el.dataset.row === 'floor') { setFloor(el.dataset.v, el.value); render(); }
  }
  // Arrows walk the boxes: a day sideways, a week or a month up and down.
  function keys(e) {
    if (e.key === 'Escape' && S.edit >= 0 && e.target.closest?.('.l-item')) { e.target.blur(); unfold(-1); return true; }
    if (e.key === 'Escape' && e.target.closest?.('.l-wline')) { e.target.blur(); return true; }
    const el = e.target.closest?.('.l-box, .l-yd'), by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!el || !by || e.altKey || e.ctrlKey || e.metaKey) return false;
    let key = T.addDays(el.dataset.v, by);
    if (el.matches('.l-yd') && Math.abs(by) === 7) { const [y, m, d] = el.dataset.v.split('-').map(Number), mo = m - 1 + Math.sign(by); key = T.keyOf(new Date(y, mo, Math.min(d, new Date(y, mo + 1, 0).getDate()))); }
    e.preventDefault(); root().querySelector(`[data-k="lb-${key}"]`)?.focus(); return true;
  }
  // What was typed into Patch before the full list existed joins it, and the day the next 13 weeks begin the goals turn over.
  // Only once this account's own copies have arrived: a device that is behind must not decide for the others.
  function sync(ready) {
    if (!ready || !cards().heard('goals') || !cards().heard('visions')) return false;
    R.adopt(state(), cards());
    for (const [y, r] of Object.entries(state().years)) if (r.t.trim() && !cards().has('visions', y)) cards().create('visions', y, { t: r.t.trim(), u: 1 });
    if (R.roll(state(), cards(), today(), Date.now())) { S.next = false; S.redo = {}; save(); return true; }
    return false;
  }
  const VIEWS = { goals: goalsView, three, year, cycle, block, week: weekPage.draw };
  return {
    draw: (reset) => (reset ? frame('reset', resetView()) : plan() ? frame(view(), VIEWS[view()]()) : frame('day', day())),
    actions, forms, input, changed, keys, sync, lineEvents, enter, typed: fold,
    timed: (v) => { const b = root().querySelector('[data-k="tm-0"]'); if (b) { b.textContent = clock(v); b.classList.toggle('none', !v); } root().querySelectorAll('[data-act="lrtime"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === v))); },
    // Where the menu, the other pages and a new day lead.
    show: set, today: () => set('day', { more: false }), edit: (id) => { set('goals'); openEdit(id); }, add: (o) => { set('goals'); openNew(o); }, month: (id) => set('block', { only: id || '' }), newDay: () => { S.at = S.day = ''; }, due: () => { S.rt = ''; S.lift = false; },
    // A task that moves to another day takes its crest along.
    carry: (from, to, words2) => { const own = cards().get('tags', R.taskTag(from, words2)); if (own && !cards().has('tags', R.taskTag(to, words2))) R.setTag(cards(), R.taskTag(to, words2), own.crests || []); },
    forget: () => { stop(); clearInterval(ticker); weekPage.forget(); S = fresh(); },
  };
}
