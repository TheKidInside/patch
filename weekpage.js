// Plan's Week: the seven days, what is on the chosen one, and the week's lines in three levels (bare minimum, we have time, best case).
// A line is a record in state.tactics; the rules for its day and its tick are in thirteen-core.js. The bar under a line shows while you write it.
import * as T from './thirteen-core.js';
import * as R from './row-core.js';
import { store } from './store.js';
import { chip } from './crests.js';
import { sym, toast } from './ui.js';

const GREY = '#565f86', WHO = ['', 'me', 'her', 'both'], PULLED = 3;
export function createWeekPage({ state, save, render, root, at, setAt, goals, wear, tint, btn, esc, fmt, newId, todayKey, removed, dates, below }) {
  let edit = '', bar = 'main', was = null, fresh = '';        // the line being written, what its bar shows, how it was before, and the one that is new
  const cards = () => store.cards, sunday = () => T.weekStart(at()), days = () => Array.from({ length: 7 }, (_, i) => T.addDays(sunday(), i));
  const long = (k) => fmt(k, { weekday: 'long' }), wd = (k) => fmt(k, { weekday: 'short' }), who = (o) => (o ? T.OWNERS[o] : '');
  const over = () => T.addDays(sunday(), 6) < todayKey(), begun = () => sunday() <= todayKey();
  const list = () => T.tacticsFor(state(), sunday());
  const box = (id) => root()?.querySelector(`.l-wline[data-id="${id}"]`);
  const by = () => R.goalIndex(cards());

  // ── the seven days ──
  const mark = (c, done, square) => `<i class="${square ? 'q' : ''}${done ? ' on' : ''}" style="--c:${c}"></i>`;
  function onDays() {
    const s = state(), ds = days(), gs = goals(), idx = by(), lines = list(), out = new Map(ds.map((k) => [k, []]));
    for (const d of T.duties(s, ds[0], ds[6])) { const c = R.dutyCrests(cards(), d); out.get(d.date)?.push({ kind: 'date', d, t: d.title, time: d.time || '', c: tint(c) || T.AREAS[d.area]?.color || GREY, prep: d.kind === 'prep', done: true }); }
    for (const k of ds) T.dayItems(s, k).forEach((it, i) => { if (it.t.trim() && !(it.w && lines.some((l) => l.id === it.w))) out.get(k).push({ kind: 'own', t: it.t.trim(), c: tint(R.taskCrests(cards(), idx, k, it, s.tactics)) || gs.find((g) => g.id === it.g)?.col || GREY, done: it.done, must: !i }); });
    for (const l of lines) out.get(l.day)?.push({ kind: 'line', t: l.t, c: colour(l, gs), done: l.done, must: l.l === 1 });
    // The dates first, then what has to happen, then the rest.
    const rank = (x) => (x.kind === 'date' ? 0 : x.must ? 1 : 2);
    for (const L of out.values()) L.sort((a, b) => rank(a) - rank(b));
    return out;
  }
  const colour = (l, gs) => tint(R.lineCrests(state(), cards(), by(), l.id)) || gs.find((g) => g.id === l.g)?.col || GREY;
  const strip = (all) => `<div class="l-wdays" role="group" aria-label="Choose a day">${days().map((k) => {
    const L = all.get(k), on = k === at();
    return `<button type="button" class="l-wday${k === todayKey() ? ' now' : ''}${T.isAway(state(), k) ? ' away' : ''}" data-act="pwpick" data-v="${k}" data-k="pd-${k}" aria-pressed="${on}" aria-label="${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}, ${L.length ? esc(L.map((x) => x.t).join(', ')) : 'nothing planned'}"><span>${wd(k)}</span><b>${+k.slice(8)}</b><span class="l-wdots">${L.slice(0, 4).map((x) => mark(x.c, x.done, x.kind === 'date')).join('')}</span><span class="l-wall">${L.map((x) => `<span${x.must ? ' class="m"' : ''}>${mark(x.c, x.done, x.kind === 'date')}<span>${esc(x.t)}</span></span>`).join('')}</span></button>`;
  }).join('')}</div>`;
  function agenda(all) {
    const k = at(), name = k === todayKey() ? 'today' : long(k);
    const rows = all.get(k).filter((x) => x.kind !== 'line').map((x) => {
      const inner = `${mark(x.c, x.done, x.kind === 'date')}<span>${esc(x.t)}${x.prep ? ` <small>for ${esc(x.d.of)}</small>` : ''}</span><small>${esc(x.time ? clock(x.time) : '')}</small>`;
      return x.d?.id ? `<button type="button" class="l-wag" data-act="dateopen" data-id="${esc(x.d.id)}" data-occ="${x.d.orig}" data-k="ag-${esc(x.d.id)}-${x.d.orig}${x.prep ? esc(x.t) : ''}">${inner}</button>` : `<div class="l-wag">${inner}</div>`;
    }).join('');
    return `<div class="l-wagenda">${rows}<div class="l-wend">${btn('dateadd', sym('plus', 18, 2.4) + `Add a date ${k === todayKey() ? 'today' : 'on ' + name}`, { v: k, cls: 'l-txb', k: 'dateadd' })}${btn('lropen', `${k < todayKey() ? 'See' : 'Open'} ${name}`, { v: k, cls: 'l-txb', k: 'lropen' })}</div></div>`;
  }
  const clock = (v) => { const [h, m] = v.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };

  // ── the three levels ──
  const RING = '<svg class="l-ring" aria-hidden="true" width="28" height="28" viewBox="0 0 28 28"><circle cx="14" cy="14" r="10"/><path class="tk" d="M9 14.5l3.5 3.5L19 11"/><path class="pl" d="M14 10v8M10 14h8"/></svg>';
  function barHtml(id) {
    const l = list().find((x) => x.id === id); if (!l) return '';
    const gs = goals(), on = R.lineCrests(state(), cards(), by(), id), t = todayKey();
    if (bar === 'days') return `<div class="l-wpick">${days().map((k) => btn('pwday', wd(k), { v: k, cls: 'l-wd1', k: 'wd-' + k, more: `aria-pressed="${l.day === k}" aria-label="${long(k)}"${k < t && l.day !== k ? ' disabled' : ''}` })).join('')}</div>`;
    const wears = store.crests().filter((c) => c.state !== 'want' || on.includes(c.id));
    return `${btn('pwbar', l.day ? wd(l.day) : 'Day', { cls: 'l-wbtn', more: `aria-label="Which day? ${l.day ? 'Now ' + long(l.day) : 'None yet'}"${l.done ? ' disabled' : ''}` })}${btn('pwwho', who(l.o) || 'Who', { cls: 'l-wbtn', more: `aria-label="Who does it? ${who(l.o) || 'Nobody chosen'}"` })}
      <div class="l-slide" data-scroll="wl-${id}">${wears.map((c) => btn('pwwear', chip(c, 24), { v: c.id, cls: 'l-pin', k: 'ww-' + c.id, more: `aria-pressed="${on.includes(c.id)}" aria-label="${esc(c.n)}" title="${esc(c.n)}"` })).join('')}${gs.map((g) => btn('pwgoal', `<i class="l-dot" style="background:${g.col}"></i>${esc(g.name)}`, { v: g.id, cls: 'l-chip', k: 'wg-' + g.id, more: `style="--c:${g.col}" aria-pressed="${g.id === l.g}"` })).join('')}</div>`;
  }
  const area = (id, t, level) => `<textarea rows="1" class="t13-text" data-row="wl" data-v="${id}" data-l="${level}" data-k="wt-${id}" aria-label="${t ? T.LEVELS[level - 1] : 'Add to ' + T.LEVELS[level - 1]}" maxlength="200" enterkeyhint="next">${esc(t)}</textarea>`;
  const ringSay = (t) => 'Done: ' + esc(t);
  const plus = (level) => `<div class="l-wline vacant" data-id="new${level}"><div class="l-ln"><button type="button" class="l-rb" data-act="pwadd" data-v="${level}" data-k="wr-new${level}" aria-label="Add to ${T.LEVELS[level - 1]}">${RING}</button>${area('new' + level, '', level)}</div><div class="l-wbar" role="group" aria-label="Day, person and crests"></div></div>`;
  function row(l, gs) {
    const ids = R.lineCrests(state(), cards(), by(), l.id), g = gs.find((x) => x.id === l.g), names = ids.map((id) => store.crest(id)?.n).filter(Boolean);
    const ends = [who(l.o), l.day ? wd(l.day) : '', !names.length && g ? g.name : ''].filter(Boolean), say = [...ends, ...names];
    const col = `style="--c:${tint(ids) || g?.col || GREY}"`, meta = `${ends.map((x) => `<span>${esc(x)}</span>`).join('')}${wear(ids, 20)}`;
    if (over()) return `<div class="l-wline${l.done ? ' done' : ''}" ${col}><div class="l-ln"><span class="l-rb">${RING}</span><span class="l-wt">${esc(l.t)}<span class="vh">${l.done ? ', done' : ', not done'}</span></span><span class="l-wtag">${meta}</span></div></div>`;
    return `<div class="l-wline${l.done ? ' done' : ''}${edit === l.id ? ' open' : ''}" data-id="${l.id}" ${col}><div class="l-ln"><button type="button" class="l-rb" data-act="pwring" data-v="${l.id}" data-k="wr-${l.id}" aria-pressed="${l.done}" aria-label="${ringSay(l.t)}">${RING}</button>${area(l.id, l.t, l.l)}${say.length ? btn('pwedit', meta, { v: l.id, cls: 'l-wtag', more: `aria-label="Change day, person and crests: ${esc(say.join(', '))}"` }) : ''}</div><div class="l-wbar" role="group" aria-label="Day, person and crests">${edit === l.id ? barHtml(l.id) : ''}</div></div>`;
  }
  function levels() {
    const all = list(), gs = goals();
    return `<div class="l-tiers">${T.LEVELS.map((name, i) => {
      const L = all.filter((l) => l.l === i + 1), n = L.filter((l) => l.done).length;
      return `<section class="l-tier t${i + 1}"><header><h2>${name}</h2>${L.length ? `<span>${n} of ${L.length}</span>` : ''}</header>${L.map((l) => row(l, gs)).join('')}${over() ? (L.length ? '' : '<p class="l-mut l-pad">Nothing was written.</p>') : plus(i + 1)}${!i && n && n === L.length ? '<p class="l-enough" role="status">That is enough. Rest, or move up.</p>' : ''}</section>`;
    }).join('')}</div>`;
  }
  // An empty week can start from the last one. Once something is written, only what was left of last week's bare minimum is offered.
  function from() {
    if (over()) return '';
    const before = T.tacticsFor(state(), T.addDays(sunday(), -7));
    if (!before.length) return '';
    if (!list().length) return `<div>${btn('pwcopy', `Start with last week’s ${before.length === 1 ? 'line' : `${before.length} lines`}`, { cls: 'l-ghost' })}</div>`;
    const left = before.filter((l) => l.l === 1 && !l.done && !days().some((k) => T.dayItems(state(), k).some((it) => it.w === l.id))).slice(0, PULLED);
    return begun() && left.length ? `<div class="l-row l-tight">${left.map((l) => btn('pwbring', `Left from last week: ${esc(l.t)}. Bring it here`, { v: l.id, cls: 'l-ghost l-wleft' })).join('')}</div>` : '';
  }
  function count() {
    const gs = goals(); if (!gs.length) return '';
    return `<section class="l-wgoals"><h3>Your goals this week</h3>${gs.map((g) => { const c = R.count(state(), g, sunday(), T.addDays(sunday(), 6), todayKey()); return `<div><span>${esc(g.name)}</span><span class="l-bar"><i style="width:${Math.min(100, Math.round((c.n / Math.max(1, c.of)) * 100))}%;background:${g.col}"></i></span><small>${c.n} of ${c.of}</small></div>`; }).join('')}</section>`;
  }
  function draw() { const all = onDays(); return `${strip(all)}${agenda(all)}${from()}${levels()}<div class="l-wbelow">${count()}${below()}</div>`; }
  function status() {
    const base = list().filter((l) => l.l === 1), n = base.filter((l) => l.done).length;
    return !base.length ? (over() ? 'No bare minimum was written.' : 'Write the bare minimum first.') : n === base.length ? 'Bare minimum is done.' : `Bare minimum: ${n} of ${base.length} done`;
  }

  // ── writing: classes and small pieces change, never the page, until the line is left ──
  function start(el) {
    const id = el.dataset.v; if (edit === id) return;
    leave(); edit = id; bar = 'main';
    const l = state().tactics[id]; was = l ? { id, l: structuredClone(l) } : null;
    // Its own words on the day may wear something of their own: from now on the week's line says it.
    const at2 = l && T.placeOf(state(), id), tag = at2 && cards().get('tags', R.taskTag(at2.key, T.dayItems(state(), at2.key)[at2.i].t));
    if (tag && tag.crests?.join() !== l.c?.join()) { T.setLine(state(), id, { c: [...(tag.crests || [])] }, Date.now()); save(); }
    const b = box(id); if (b) { b.classList.add('open'); b.querySelector('.l-wbar').innerHTML = barHtml(id); }
  }
  // A line that was emptied goes when it is left, not while it is being retyped. Undo brings back what it said.
  function leave() {
    if (!edit) return;
    const b = box(edit), id = edit, ta = b?.querySelector('textarea'); edit = ''; b?.classList.remove('open');
    if (ta && !ta.value.trim() && state().tactics[id]) {
      const prev = T.dropLine(state(), id, todayKey(), Date.now()); save(); b.remove();
      if (prev && fresh !== id) removed({ map: 'tactics', id, prev: { ...prev, t: was?.id === id ? was.l.t : prev.t }, text: `Removed “${was?.id === id ? was.l.t : prev.t}”.` });
    }
    was = null; fresh = '';
  }
  function input(el) {
    if (/[\r\n]/.test(el.value)) el.value = el.value.replace(/[\r\n]+/g, ' ');
    const t = el.value, id = el.dataset.v, now = Date.now(); if (!t.trim()) return;
    if (!id.startsWith('new')) { T.renameLine(state(), id, t, todayKey(), now); save(); return; }
    // The first letter makes it a line. It keeps the cursor, and a new empty one waits under it.
    const level = +el.dataset.l, made = newId(), b = el.closest('.l-wline'), ring = b.querySelector('.l-rb');
    state().tactics[made] = { w: sunday(), t, g: '', ...(level > 1 ? { l: level } : {}), u: now }; save();
    b.dataset.id = made; b.classList.remove('vacant'); Object.assign(el.dataset, { v: made, k: 'wt-' + made }); el.setAttribute('aria-label', T.LEVELS[level - 1]);
    Object.assign(ring.dataset, { act: 'pwring', v: made, k: 'wr-' + made }); ring.setAttribute('aria-pressed', 'false'); ring.setAttribute('aria-label', 'Done: ' + t);
    b.insertAdjacentHTML('afterend', plus(level)); edit = fresh = made; was = null; b.classList.add('open'); b.querySelector('.l-wbar').innerHTML = barHtml(made);
  }
  function enter(el) { const next = el.value.trim() && box('new' + el.dataset.l)?.querySelector('textarea'); if (next) next.focus(); else el.blur(); }
  // After the press that took the cursor away has landed: close the line and draw the week as it is now.
  function settle() { if (edit && !box(edit)?.contains(document.activeElement)) { leave(); render(); } }

  const line = (f) => () => { if (!edit || !state().tactics[edit]) return false; f(edit, state().tactics[edit], Date.now()); save(); };
  const actions = {
    pwpick: (el) => { leave(); setAt(el.dataset.v); },
    pwadd: (el) => { box('new' + el.dataset.v)?.querySelector('textarea').focus(); return false; },
    pwedit: (el) => { box(el.dataset.v)?.querySelector('textarea').focus(); return false; },
    pwring: (el) => {
      const id = el.dataset.v; if (!state().tactics[id]) return;
      if (!begun()) { toast('This week has not started yet. You can tick it from Sunday.'); return false; }
      T.tickLine(state(), id, !T.tacticDone(state(), id), todayKey(), Date.now()); save();
    },
    pwbar: () => { bar = 'days'; },
    pwday: (el) => line((id, l, now) => {
      const k = el.dataset.v, same = T.lineDay(state(), id) === k; bar = 'main';
      if (!T.giveDay(state(), id, same ? '' : k, todayKey(), now)) toast(`${long(k)}’s list is full, so it only shows here.`);
    })(),
    pwwho: line((id, l, now) => { T.setLine(state(), id, { o: WHO[(WHO.indexOf(l.o || '') + 1) % 4] }, now); }),
    pwwear: (el) => line((id, l, now) => {
      const v = el.dataset.v, had = R.lineCrests(state(), cards(), by(), id), on = had.includes(v), c = on ? had.filter((x) => x !== v) : [...had, v];
      // A crest says which goal it is for, when one of the goals wears it.
      const g = goals().find((x) => x.card?.crests?.includes(v)), goal = !on && !l.g && g ? { g: g.id } : on && g && l.g === g.id ? { g: '' } : {};
      T.setLine(state(), id, { c, ...goal }, now);
      const at2 = T.placeOf(state(), id), tag = at2 && R.taskTag(at2.key, T.dayItems(state(), at2.key)[at2.i].t);
      if (tag && cards().has('tags', tag)) R.setTag(cards(), tag, c);
    })(),
    pwgoal: (el) => line((id, l, now) => { T.setLine(state(), id, { g: l.g === el.dataset.v ? '' : el.dataset.v }, now); })(),
    pwcopy: () => { T.copyWeek(state(), T.addDays(sunday(), -7), sunday(), newId, Date.now()); save(); },
    pwbring: (el) => { T.setLine(state(), el.dataset.v, { w: sunday(), d: '' }, Date.now()); save(); },
    dateadd: (el) => { dates.open({ date: el.dataset.v || '' }); return false; },
    dateopen: (el) => { dates.open(el.dataset.some ? { some: el.dataset.some } : { id: el.dataset.id, occ: el.dataset.occ }); return false; },
  };
  return { draw, status, actions, start, input, enter, settle, leave, editing: () => !!edit, forget: () => { edit = ''; bar = 'main'; was = null; fresh = ''; } };
}
