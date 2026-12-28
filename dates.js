// Everything with a date: one small sheet to add it, change it, skip or move one round of it, or take it away.
// A date is a record in state.duties. Something that has a month but no day yet is one in state.someday.
import * as T from './thirteen-core.js';
import { dutyTag, dutyCrests, setTag } from './row-core.js';
import { openSheet } from './tags.js';
import { store } from './store.js';
import { chip, defs } from './crests.js';
import { esc, fmt, long, short, sym, toast } from './ui.js';

const AHEAD = [[1, '1 day before'], [3, '3 days before'], [7, '1 week before'], [14, '2 weeks before']];
const REPEAT = { '': 'Never', weekdays: 'Every weekday', week: 'Every week', week2: 'Every 2 weeks', week4: 'Every 4 weeks', month: 'Every month', monthday: 'Every month, same weekday', year: 'Every year' };
// A year typed halfway (0027) is a date to the browser, not to a calendar.
const isDay = (v) => /^20\d\d-\d\d-\d\d$/.test(v);
const blank = (date) => ({ title: '', date, m: '', time: '', repeat: '', on: [], until: '', end: '', kind: 'event', area: '', cr: [], prep: [], moveto: '', more: false });
const options = (list, cur) => list.map(([v, t]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${t}</option>`).join('');
const line = (label, body) => `<label class="gr1"><span class="g">${label}</span>${body}</label>`;

export function createDates({ state, save, render, removed, newId, todayKey }) {
  // What was saved, or put right: the bar at the bottom of the page can take a removal, a skip or a move back.
  const shut = (undo) => { if (undo) removed(undo); save(); render(); };

  // o: { date } a new one that day, { month } a new one with only a month, { id, occ } a saved one and which round of it, { some } one that has only a month.
  function open(o = {}) {
    const saved = o.id && state().duties[o.id], later = o.some && state().someday[o.some];
    if ((o.id && (!saved || saved.gone)) || (o.some && (!later || later.gone))) return;
    const had = saved ? dutyCrests(store.cards, { ...saved, id: o.id }) : [];
    const x = { ...blank(o.date || (o.month ? '' : todayKey())), ...(saved ? structuredClone(saved) : {}), ...(later ? { title: later.t, area: later.area || '', m: later.m, date: '' } : {}), ...(o.month ? { m: o.month } : {}), cr: [...had] };
    x.more = !!(x.m || x.end || x.kind !== 'event');
    let bad = '', sheet = null;

    function body() {
      const day = !x.m, rows = x.prep.map((p, i) => `<div class="gr1 dt-p"><input type="text" name="pt${i}" value="${esc(p.t)}" maxlength="60" placeholder="Get ready" aria-label="What has to be ready"><select name="pn${i}" aria-label="How long before"><option value="">No</option>${options(AHEAD.some(([n]) => n === p.n) ? AHEAD : [...AHEAD, [p.n, `${p.n} days before`]].sort((a, b) => a[0] - b[0]), p.n)}<option value="other">Other…</option></select>${p.own ? `<input type="number" name="po${i}" value="${p.n}" min="0" max="${T.MAX_LEAD}" aria-label="Days before">` : ''}</div>`).join('');
      const wears = store.crests().filter((c) => c.state !== 'want' || x.cr.includes(c.id));
      const months = Array.from({ length: 18 }, (_, i) => T.keyOf(new Date(+todayKey().slice(0, 4), +todayKey().slice(5, 7) - 1 + i, 1)).slice(0, 7)); if (x.m && !months.includes(x.m)) months.unshift(x.m);
      return `${defs}<p class="lfd-er" role="alert">${esc(bad)}</p>
        <div class="gb"><input type="text" class="dt-t" name="title" value="${esc(x.title)}" maxlength="60" placeholder="What is it?" aria-label="What is it?" autocomplete="off" enterkeyhint="done"></div>
        <div class="gb">${day ? line('Day', `<input type="date" name="date" value="${x.date}">`) + line('Time', `<input type="time" name="time" value="${x.time}">`)
          + line('Repeat', `<select name="repeat">${options(Object.entries(REPEAT), x.repeat)}</select>`)
          + (x.repeat === 'week' || x.repeat === 'week2' ? `<div class="gr1 dt-w" role="group" aria-label="On which days">${T.WEEKDAYS.map((n, i) => `<button type="button" data-l="on" data-v="${i}" data-n="on${i}" aria-pressed="${x.on.includes(i)}" aria-label="${T.WEEKDAYS_LONG[i]}">${n.slice(0, 2)}</button>`).join('')}</div>` : '')
          + (x.repeat ? line('Until', `<input type="date" name="until" value="${x.until}">`) : '')
          + rows + (x.prep.length < 12 ? line(x.prep.length ? 'And also' : 'Get ready', `<select name="ready"><option value="">No</option>${options(AHEAD, '')}</select>`) : '')
          : line('Month', `<select name="m">${options(months.map((m) => [m, fmt(m + '-01', { month: 'long', year: 'numeric' })]), x.m)}</select>`)}</div>
        ${x.more ? `<div class="gb">${saved ? '' : `<button type="button" class="gr1" data-l="noday" data-n="noday" aria-pressed="${!!x.m}"><span class="g">No day yet, just a month</span>${x.m ? sym('check', 18, 3) : ''}</button>`}
          ${day ? line('Last day, if it runs longer', `<input type="date" name="end" value="${x.end}">`) + line('Type', `<select name="kind">${options(Object.entries(T.KINDS), x.kind)}</select>`) : ''}</div>
          ${day ? `<h3 class="lfd-h">Part of life</h3><div class="dt-c">${wears.map((c) => `<button type="button" data-l="wear" data-v="${esc(c.id)}" data-n="w-${esc(c.id)}" aria-pressed="${x.cr.includes(c.id)}" aria-label="${esc(c.n)}" title="${esc(c.n)}">${chip(c, 26)}</button>`).join('')}</div>` : ''}` : `<button type="button" class="tx1 dt-more" data-l="more" data-n="more">More${x.cr.length ? `<span class="lfd-chips">${x.cr.map((c) => chip(store.crest(c), 20)).join('')}</span>` : ''}</button>`}
        ${saved?.repeat ? round(state().duties[o.id] || saved) : ''}${saved || later ? '<button type="button" class="lfd-rm" data-l="remove" data-n="remove">Remove</button>' : ''}`;
    }
    // One round of something that repeats, apart from all the others.
    function round(d) {
      const changed = Object.entries(d.ex || {}), now = Object.hasOwn(d.ex || {}, o.occ);
      return `${o.occ && !now ? `<h3 class="lfd-h">Only the one of ${esc(short(o.occ))}</h3><div class="gb"><button type="button" class="gr1 tx1" data-l="skip" data-n="skip">Skip it</button><div class="gr1"><input type="date" name="moveto" value="${x.moveto}" aria-label="Move it to"><button type="button" class="tx1" data-l="move" data-n="move">Move it</button></div></div>` : ''}
        ${changed.length ? `<h3 class="lfd-h">Changed</h3><div class="gb">${changed.map(([k, to]) => `<div class="gr1"><span class="g">${esc(short(k))}: ${to ? 'moved to ' + esc(short(to)) : 'skipped'}</span><button type="button" class="tx1" data-l="back" data-v="${k}" data-n="back${k}">Put back</button></div>`).join('')}</div>` : ''}`;
    }
    function draw(focus = document.activeElement?.name || document.activeElement?.dataset?.n) {
      const el = sheet.el.querySelector('.lfd-body'), top = el.scrollTop; el.innerHTML = body(); el.scrollTop = top;
      if (focus) el.querySelector(`[name="${focus}"], [data-n="${focus}"]`)?.focus({ preventScroll: true });
    }
    const say = (t, focus) => { bad = t; draw(focus); sheet.el.querySelector('.lfd-body').scrollTop = 0; return false; };

    function input(e) {
      const { name, value } = e.target, n = /^p[tno](\d+)$/.exec(name || '');
      if (n) {
        const p = x.prep[+n[1]]; if (!p) return;
        if (name[1] === 't') { p.t = value; return; }
        if (name[1] === 'o') { p.n = Math.min(T.MAX_LEAD, Math.max(0, Math.round(+value) || 0)); return; }
        if (!value) x.prep.splice(+n[1], 1); else if (value === 'other') p.own = true; else { p.n = +value; delete p.own; }
        draw(); return;
      }
      if (name === 'ready') { if (value) { x.prep.push({ t: '', n: +value }); draw('pt' + (x.prep.length - 1)); } return; }
      if (name in x) x[name] = value;
      if (name === 'repeat') draw();
    }
    function act(a, v) {
      const now = Date.now(), one = (to, word) => { const prev = T.setOccurrence(state(), o.id, o.occ, to, now); sheet.shut(); if (prev) shut({ map: 'duties', id: o.id, prev, text: `${word} “${prev.title}” of ${short(o.occ)}${to ? ' to ' + short(to) : ''}.` }); };
      if (a === 'more') { x.more = true; draw(saved ? undefined : 'noday'); }
      if (a === 'noday') { if (x.m) { x.m = ''; x.date ||= todayKey(); } else x.m = (x.date || todayKey()).slice(0, 7); draw('noday'); }
      if (a === 'on') { const i = +v; x.on = x.on.includes(i) ? x.on.filter((k) => k !== i) : [...x.on, i].sort(); draw(); }
      if (a === 'wear') { x.cr = x.cr.includes(v) ? x.cr.filter((k) => k !== v) : [...x.cr, v]; draw(); }
      if (a === 'skip') one('', 'Skipped');
      if (a === 'move') { if (!isDay(x.moveto)) say('Pick the new day first, then press Move it.', 'moveto'); else one(x.moveto, 'Moved'); }
      if (a === 'back') { T.setOccurrence(state(), o.id, v, null, now); shut(); draw(); }
      if (a === 'remove') {
        const map = saved ? 'duties' : 'someday', id = o.id || o.some, prev = T.removeRecord(state(), map, id, now); sheet.shut();
        if (prev) shut({ map, id, prev, text: `Removed “${prev.title || prev.t}”.` });
      }
    }
    function done() {
      const title = x.title.trim(), now = Date.now(), s = state();
      if (!title) return say('Give it a name first.', 'title');
      if (o.id && s.duties[o.id]?.gone || o.some && s.someday[o.some]?.gone) return say('This was removed on another device. Press Cancel, then add it again.');
      const gone = () => { if (o.some) T.removeRecord(s, 'someday', o.some, now); };
      if (x.m) {
        const key = o.some || newId(); s.someday[key] = T.clean({ someday: { [key]: { m: x.m, t: title, area: x.area, u: Math.max(now, (s.someday[key]?.u || 0) + 1) } } }).someday[key];
        toast(`Saved for ${fmt(x.m + '-01', { month: 'long' })}`); shut(); return true;
      }
      if (!x.date) return say('Give it a day first.', 'date');
      for (const k of ['date', 'end', 'until']) if (x[k] && !isDay(x[k])) return say('Check the year of that day.', k);
      if (x.end && x.end < x.date) return say('The last day is before the first.', 'end');
      if (x.end && T.diffDays(x.date, x.end) >= T.DAYS) return say(`One entry can run for up to ${T.DAYS} days. For something longer, add a second one.`, 'end');
      if (x.repeat && x.until && x.until < x.date) return say('“Until” is before the day.', 'until');
      const key = o.id || newId(), area = x.area || x.cr.map((c) => store.crest(c)?.area).find(Boolean) || '', { m, cr, more, moveto, ...d } = x;
      // Skipped and moved rounds are changed by their own buttons, so the saved ones are kept.
      s.duties[key] = T.clean({ duties: { [key]: { ...d, title, area, prep: x.prep.map((p) => ({ t: p.t.trim() || 'Get ready', n: p.n })), ex: s.duties[o.id]?.ex, u: Math.max(now, (s.duties[o.id]?.u || 0) + 1) } } }).duties[key];
      if (x.cr.join() !== had.join()) setTag(store.cards, dutyTag({ id: key }), x.cr);
      gone(); toast(`Saved: ${long(x.date)}`); shut(); return true;
    }
    sheet = openSheet({ key: 'date', title: saved || later ? 'Change it' : 'New date', cls: 'dt', html: body(), act, done, say: saved || later ? 'Save' : 'Add' });
    // One listener is enough: a field that changes what is on the sheet redraws it once its new value is in.
    sheet.el.addEventListener('input', input);
    sheet.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'title') { e.preventDefault(); e.target.blur(); } });
    if (!saved && !later && window.matchMedia('(min-width: 1024px)').matches) sheet.el.querySelector('[name="title"]').focus({ preventScroll: true });
  }
  return { open };
}
