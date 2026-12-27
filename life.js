// My life: the crests you live for, your hobbies, and a page for each with everything that touched it.
// The rules are in life-core.js, the pictures in crests.js, the sheets in tags.js.
import * as T from './thirteen-core.js';
import { setTag, habitTag, habitCrests } from './row-core.js';
import { store, getPhoto } from './store.js';
import { chip, big, painted, hasPainting, retired, STATES, ICONS, COLOURS } from './crests.js';
import { KINDS } from './journal-core.js';
import { entries, remember, openEntry, compose } from './journal.js';
import { esc, sym, KSYM, today, short, newId, paint, toast } from './ui.js';
import { openTagger, openSheet, tagChips } from './tags.js';
import * as C from './life-core.js';

const HEAD = { crests: ['What I live for', 'A jewel lights up for each week you gave it something.'], tasks: ['Tasks', 'Every task can serve a part of your life.'], hobbies: ['Hobbies', 'Now, resting, or still to try.'] };
const GROUPS = { now: 'Getting your time this season.', resting: 'On the shelf on purpose. Nothing is lost.', want: 'The list. Add every one you want.' };
const fresh = () => ({ tab: 'crests', id: '', from: 'crests', kind: 'all', max: 9, hob: '' });
let root = null, S = fresh(), stale = false, tops = {}, day = today();
const app = () => store.app, visible = () => !!root?.classList.contains('active'), nameOf = (id) => store.crest(id)?.n || '';
const has = (h) => typeof app()[h] === 'function';
const state = () => { const s = app().thirteen?.(); return s?.settings ? s : T.emptyState(); }, habits = () => app().habits?.() || [], status = (id, d) => app().status?.(id, d);

// ── pieces ──
const load = () => C.story(state(), store.cards, { today: today(), habits: habits(), status, notes: [...entries(), ...C.sessions(store.cards, nameOf)] });
const jewels = (w, cls = '') => `<span class="lf-jw ${cls}" role="img" aria-label="${esc(C.weekSay(w))}">${w.w.map((on, i) => `<i class="${on ? 'on' : ''}${i === w.now ? ' now' : ''}"></i>`).join('')}</span>`;
// The name sits on the painted ribbon. Longer names get smaller letters, and two words may take two lines.
const ribbon = (c) => `<span class="lf-rb${c.n.length > 15 ? ' xs' : c.n.length > 10 ? ' sm' : ''}">${esc(c.n)}</span>`;
const onRibbon = (c) => painted(c) && !c.state && c.n.length <= 22;       // longer than that it could not be read there
const arms = (c, full = false) => `<span class="lf-arms${painted(c) && !c.state ? ' art' : ''}">${big(c, 'lf-big', full)}${onRibbon(c) ? ribbon(c) : ''}</span>`;
const title = (e) => (e.note ? e.title || e.text || 'Photo' : e.t);
const go = (tab) => `data-l="tab" data-v="${tab}"`;
const tabs = () => `<nav class="lf-tabs" aria-label="My life">${[['crests', 'Crests'], ['tasks', 'Tasks'], ['hobbies', 'Hobbies']].map(([k, n]) => { const on = S.tab === k || (S.tab === 'crest' && S.from === k); return `<button type="button" class="lf-tab${on ? ' cur' : ''}" ${go(k)} data-f="tab-${k}"${S.tab === k ? ' aria-current="page"' : ''}>${n}</button>`; }).join('')}</nav>`;
const head = () => `<div class="lf-hd"><h1>${HEAD[S.tab][0]}</h1><p>${HEAD[S.tab][1]}</p></div>`;

// ── the wall ──
function wall(D) {
  const t = today(), all = store.crests(), parts = all.filter((c) => !c.state), hobs = all.filter((c) => c.state);
  return `${head()}<div class="lf-wall">${parts.map((c) => { const k = C.crestDay(D, c.id, t), w = C.weeks(state(), D, c.id, t), next = k.ahead[0]; return `<button type="button" class="lf-cr" data-l="crest" data-v="${esc(c.id)}" data-f="cr-${esc(c.id)}" aria-label="Open ${esc(c.n)}. ${esc(C.weekSay(w))}">${arms(c)}${onRibbon(c) ? '' : `<span class="lf-nm">${esc(c.n)}</span>`}${jewels(w)}<span class="lf-ln">${k.last ? 'Last: ' + esc(title(k.last)) : 'Nothing yet'}</span><span class="lf-ln dimmer">${next ? 'Next: ' + esc(title(next)) : 'Nothing planned'}</span></button>`; }).join('')}</div>
    <button type="button" class="lf-new" data-l="new" data-v="" data-f="newpart">${sym('plus', 18, 2.4)}Add a crest</button>
    <section class="lf-love"><h2>What I love</h2><div class="lf-hw">${hobs.map((c) => `<button type="button" class="lf-mdl ${c.state}" data-l="crest" data-v="${esc(c.id)}" data-f="cr-${esc(c.id)}">${big(c, 'lf-coin')}<span>${esc(c.n)}</span>${c.state === 'now' ? '' : `<span class="lf-st">${STATES[c.state]}</span>`}</button>`).join('')}</div></section>`;
}

// ── tasks ──
const tick = (e) => { const off = !has('tickTask') || !e.tag || e.date > today(); return `<button type="button" class="lf-tk${e.done ? ' on' : ''}" data-l="tick" data-v="${esc(e.id)}" data-f="tk-${esc(e.id)}" aria-pressed="${!!e.done}" aria-label="${esc(e.t)}: ${e.done ? 'done' : 'not done'}"${off ? ' disabled' : ''}><i>${e.done ? sym('check', 16, 3) : ''}</i></button>`; };
const task = (e) => `<div class="lf-li">${tick(e)}<span class="g">${esc(e.t)}<span class="lf-dt">${short(e.date)}${e.time ? ` at ${e.time}` : ''}</span></span>${e.tag ? '' : tagChips(e.crests, 24)}${e.tag ? `<button type="button" class="lf-gh${e.crests.length ? ' chg' : ''}" data-l="tag" data-v="${esc(e.id)}" data-f="tg-${esc(e.id)}" aria-label="${e.crests.length ? 'Change the crests of' : 'Add a crest to'} ${esc(e.t)}">${e.crests.length ? `${tagChips(e.crests, 24)}<span class="lf-wd">Change</span>` : 'Add a crest'}</button>` : ''}</div>`;
function tasksPage(D) {
  const L = C.tasks(D, today());
  return `${head()}<div class="lf-two"><div>${L.loose.length ? `<section><h2>No crest yet</h2><div class="lf-box">${L.loose.map(task).join('')}</div></section>` : ''}<section><h2>This week</h2>${L.linked.length ? `<div class="lf-box">${L.linked.map(task).join('')}</div>` : `<p class="lf-none">${L.loose.length ? 'Give a task a crest and it moves here.' : 'No open tasks this week. The ones you plan for a day show up here.'}</p>`}</section></div>
    <section><h2>Done lately</h2>${L.done.length ? `<div class="lf-box">${L.done.map(task).join('')}</div>` : '<p class="lf-none">Your first finished task will show here.</p>'}</section></div>`;
}

// ── hobbies ──
function hobbiesPage(D) {
  const t = today(), all = store.crests().filter((c) => c.state), gone = retired(store.cards);
  const one = (c) => { const { last } = C.crestDay(D, c.id, t), did = C.didSession(store.cards, c.id, t); return `<article class="lf-hob"><button type="button" class="lf-hb" data-l="crest" data-v="${esc(c.id)}" data-f="cr-${esc(c.id)}">${big(c, 'lf-coin s')}<span class="g"><b>${esc(c.n)}</b><span class="lf-dt">${last ? `Last: ${last.k === 'session' ? '' : esc(title(last)) + ', '}${short(last.date)}` : c.state === 'want' ? 'On the list' : 'Waiting for you'}</span></span></button>
    ${c.state === 'now' ? `<button type="button" class="lf-did${did ? ' on' : ''}" data-l="did" data-v="${esc(c.id)}" data-f="did-${esc(c.id)}" aria-pressed="${did}">${sym('check', 17, 2.6)}${did ? 'Did it today' : 'I did it today'}</button>` : ''}
    <div class="lf-mv" role="group" aria-label="Where ${esc(c.n)} stands">${Object.entries(STATES).map(([k, n]) => `<button type="button" data-l="move" data-v="${k}:${esc(c.id)}" data-f="mv-${k}-${esc(c.id)}" aria-pressed="${c.state === k}">${n}</button>`).join('')}</div></article>`; };
  return `${head()}<form class="lf-add" data-form="hob"><input class="lf-in" data-i="hob" data-f="hob" aria-label="Add a hobby" placeholder="Name a hobby" maxlength="30" autocomplete="off" value="${esc(S.hob)}"><button type="submit" class="lf-gh">Add</button></form>
    <div class="lf-three">${Object.keys(STATES).map((k) => { const L = all.filter((c) => c.state === k); return `<section><h2>${STATES[k]}</h2><p class="lf-sub">${GROUPS[k]}</p><div class="lf-box">${L.map(one).join('') || '<p class="lf-none">Nothing here.</p>'}</div></section>`; }).join('')}</div>
    ${gone.length ? `<section><h2>Retired</h2><p class="lf-sub">Off the wall. Everything they were on is kept.</p><div class="lf-box">${gone.map((c) => `<div class="lf-li">${chip(c, 28)}<span class="g">${esc(c.n)}</span><button type="button" class="lf-gh" data-l="back" data-v="${esc(c.id)}" data-f="bk-${esc(c.id)}">Bring back</button></div>`).join('')}</div></section>` : ''}`;
}

// ── one crest ──
const KN = { event: 'Calendar', task: 'Done', session: 'Done' };
const kindOf = (e) => (e.k === 'session' ? 'task' : e.k);
const line = (e) => (e.note && e.k !== 'session'
  ? `<button type="button" class="x" data-l="entry" data-v="${esc(e.id)}" data-f="en-${esc(e.id)}">${e.title ? `<b>${esc(e.title)}</b>` : ''}${e.text ? `<span class="nt">${esc(e.text)}</span>` : ''}<span class="lf-dt">${sym(KSYM[e.k], 15, 1.9)}${KINDS[e.k][0]}${e.photo ? ', with a photo' : ''}</span></button>`
  : `<div class="x"><b>${esc(title(e))}</b><span class="lf-dt">${sym(KSYM[kindOf(e)], 15, 1.9)}${KN[e.k]}</span></div>`);
function crestPage(D) {
  const c = store.crest(S.id); if (!c) { S.tab = S.from; return page(D); }
  const t = today(), st = state(), k = C.crestDay(D, c.id, t), w = C.weeks(st, D, c.id, t), goals = C.goalsOf(st, store.cards, c.id, t), habs = C.habitsOf(store.cards, c.id, habits(), status, t), back = remember(c.id);
  const kinds = [['all', 'Everything'], ['event', 'Calendar'], ['task', 'Done'], ...Object.entries(KINDS).map(([i, v]) => [i, v[1]])].map(([i, n]) => [i, n, k.past.filter((e) => i === 'all' || kindOf(e) === i).length]).filter(([i, , n]) => n || i === S.kind);
  const L = k.past.filter((e) => S.kind === 'all' || kindOf(e) === S.kind), pics = k.past.filter((e) => e.photo), did = C.didSession(store.cards, c.id, t);
  const fact = (x, l, v, n) => `<${n ? `button type="button" data-l="${n}" data-v="${esc(v)}" data-f="${n}-${esc(v)}"` : 'div'} class="lf-fc"><span class="lf-k">${l}</span><span class="g"><b>${esc(x.t)}</b>${x.x ? `<span class="lf-dt">${esc(x.x)}</span>` : ''}</span>${n ? sym('right', 16, 2.4) : ''}</${n ? 'button' : 'div'}>`;
  return `<div class="lf-pg"><aside class="lf-hero"><div class="lf-bar"><button type="button" class="lf-rd" ${go(S.from)} data-f="back" aria-label="Back to ${HEAD[S.from][0]}">${sym('left', 24, 2.4)}</button><button type="button" class="lf-rd" data-l="edit" data-v="${esc(c.id)}" data-f="edit" aria-label="Edit ${esc(c.n)}">${sym('pen', 21)}</button></div>
      ${c.state ? big(c, 'lf-coin l') : arms(c, true)}<h1 tabindex="-1" class="${onRibbon(c) ? 'sr-only' : ''}">${esc(c.n)}</h1>${c.why ? `<p class="lf-why">${esc(c.why)}</p>` : ''}${c.state && c.state !== 'now' ? `<p class="lf-say">${STATES[c.state]}</p>` : `${jewels(w, 'l')}<p class="lf-say">${C.weekSay(w)}</p>`}
      <div class="lf-acts">${c.state === 'now' ? `<button type="button" class="lf-bg" data-l="did" data-v="${esc(c.id)}" data-f="did" aria-pressed="${did}">${sym('check', 18, 2.6)}${did ? 'Did it today' : 'I did it today'}</button>` : ''}<button type="button" class="lf-bg${c.state === 'now' ? ' alt' : ''}" data-l="write" data-f="write">${sym('pen', 18)}Write about it</button>${has('toMonth') ? `<button type="button" class="lf-bg alt" data-l="month" data-f="month">See it in the month</button>` : ''}</div></aside>
    <div class="lf-main">
      ${back ? `<button type="button" class="mem" data-l="entry" data-v="${esc(back.id)}" data-f="mem"><span class="sbt">Remember this? ${short(back.date)}</span><span class="bt">${esc((back.text || back.title).slice(0, 220))}</span></button>` : ''}
      <section><h2>Goals and habits</h2><div class="lf-box">${goals.map((g) => fact(g, 'Goal', g.id, has('editGoal') ? 'goal' : '')).join('')}${habs.map((h) => fact(h, 'Habit', h.id)).join('')}${!goals.length && c.aim ? fact({ t: c.aim }, 'Aim', '') : ''}${!goals.length && !habs.length && !c.aim ? '<p class="lf-none">No goal or habit serves it yet.</p>' : ''}</div>${has('addGoal') || habits().length ? `<div class="lf-row">${has('addGoal') ? '<button type="button" class="lf-gh" data-l="addgoal" data-f="addgoal">Add a goal</button>' : ''}${habits().length ? '<button type="button" class="lf-gh" data-l="habits" data-f="habits">Choose habits</button>' : ''}</div>` : ''}</section>
      <section><h2>Coming up</h2>${k.ahead.length ? `<div class="lf-box">${k.ahead.slice(0, 5).map((e) => `<div class="lf-li">${e.k === 'task' ? tick(e) : `<span class="lf-ev">${sym('cal', 20, 1.9)}</span>`}<span class="g">${esc(e.t)}</span><span class="lf-when">${short(e.date)}</span></div>`).join('')}</div>` : '<p class="lf-none">Nothing planned. One small thing is enough.</p>'}</section>
      ${pics.length ? `<section><h2>Photos</h2><div class="lf-pics" data-s="pics">${pics.slice(0, 30).map((e) => `<button type="button" data-l="entry" data-v="${esc(e.id)}" data-photo="${esc(e.photo)}" aria-label="Open: ${esc((e.title || e.text || 'photo').slice(0, 80))}"></button>`).join('')}</div></section>` : ''}
      <section><h2>The story so far</h2>${k.past.length ? `<div class="lf-fls" data-s="fls" role="group" aria-label="Kind">${kinds.map(([i, n, x]) => `<button type="button" data-l="kind" data-v="${i}" data-f="kd-${i}" aria-pressed="${S.kind === i}">${n} <span>${x}</span></button>`).join('')}</div><div class="lf-story">${L.slice(0, S.max).map((e) => `<div class="lf-s"><span class="w">${short(e.date)}</span>${line(e)}</div>`).join('')}</div>${L.length > S.max ? `<button type="button" class="lf-gh" data-l="more" data-f="more">Show ${Math.min(30, L.length - S.max)} more</button>` : ''}` : '<p class="lf-none">Its first line is still yours to write.</p>'}</section>
    </div></div>`;
}
const page = (D) => (S.tab === 'crest' ? crestPage(D) : S.tab === 'tasks' ? tasksPage(D) : S.tab === 'hobbies' ? hobbiesPage(D) : wall(D));

// ── adding and changing a crest ──
function editor(id, hobby = false) {
  const old = id ? store.crest(id) : null; if (id && !old) return;
  const c = old ? { ...old, words: [...(old.words || [])] } : { id: '', n: '', c: COLOURS.find((x) => !store.crests().some((k) => k.c === x)) || COLOURS[0], icon: 'star', why: '', aim: '', area: '', words: [], state: hobby ? 'want' : '' };
  const field = (k, l, v, max, ph = '') => `<label class="lfd-f"><span>${l}</span><input class="lf-in" name="${k}" maxlength="${max}" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const pick = (k, list, on, inner, name) => list.map((v, i) => `<button type="button" data-l="set" data-k="${k}" data-v="${esc(v)}" aria-pressed="${v === on}" aria-label="${esc(name(v, i))}">${inner(v)}</button>`).join('');
  const seen = () => `${chip(c, 64)}`;
  const { el } = openSheet({
    key: 'crest', title: old ? 'Edit crest' : c.state ? 'New hobby' : 'New crest', cls: 'lfd-e', html: `<div class="lfd-see">${seen()}</div>${field('n', 'Name', c.n, 30)}${field('why', 'Why it matters', c.why, 140, 'One line, in your words')}${field('aim', 'What enough looks like', c.aim, 100)}
      ${c.state ? `<div class="lfd-f"><span>Where it stands</span><div class="lf-mv">${pick('state', Object.keys(STATES), c.state, (v) => STATES[v], (v) => STATES[v])}</div></div>` : ''}
      <div class="lfd-f"><span>Symbol</span><div class="lfd-ic">${pick('icon', ICONS, c.icon, (v) => chip({ ...c, icon: v, id: '', state: 'now', c: '#101b4d' }, 34), (v, i) => `Symbol ${i + 1}, ${v}`)}</div></div>
      <div class="lfd-f"><span>Colour</span><div class="lfd-co">${pick('c', [...new Set([...COLOURS, c.c])], c.c, (v) => `<i style="background:${esc(v)}"></i>`, (v, i) => `Colour ${i + 1}`)}</div></div>
      ${old && hasPainting(id) ? `<div class="lfd-f"><button type="button" class="swr" data-l="flat" aria-pressed="${!c.flat}"><span>Show the painting on big pages</span><i class="jsw${c.flat ? '' : ' on'}"></i></button><small>Symbol and colour change the small crest only. Turn this off to see them on the big pages too.</small></div>` : ''}
      <label class="lfd-f"><span>Area</span><select class="lf-in" name="area"><option value="">None</option>${Object.entries(T.AREAS).map(([k, a]) => `<option value="${k}"${c.area === k ? ' selected' : ''}>${a.name}</option>`).join('')}</select></label>
      <label class="lfd-f"><span>Words that suggest it</span><input class="lf-in" name="words" maxlength="300" value="${esc(c.words.join(', '))}" autocomplete="off"><small>When you write one of these in the journal, Patch offers this crest. Put a comma between them.</small></label>
      <p class="lfd-er" role="alert"></p>${old ? '<button type="button" class="lfd-rm" data-l="retire">Retire this crest</button>' : ''}`,
    act: (a, v, b, shut) => {
      if (a === 'set') { c[b.dataset.k] = v; for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); el.querySelector('.lfd-see').innerHTML = seen(); }
      if (a === 'flat') { c.flat = !c.flat; b.setAttribute('aria-pressed', !c.flat); b.querySelector('.jsw').classList.toggle('on', !c.flat); }
      if (a === 'retire') { shut(); store.cards.put('crests', id, { off: true }); if (S.id === id) S.tab = S.from; draw(); toast(`${old.n} is retired`, () => { store.cards.put('crests', id, { off: undefined }); draw(); }); }
    },
    done: () => {
      const val = (k) => el.querySelector(`[name="${k}"]`).value.trim(), n = val('n');
      if (!n) { el.querySelector('.lfd-er').textContent = 'It needs a name.'; el.querySelector('[name="n"]').focus(); return false; }
      const next = { n, why: val('why'), aim: val('aim'), area: val('area'), words: [...new Set(val('words').split(',').map((x) => x.trim()).filter(Boolean))], icon: c.icon, c: c.c, state: c.state, flat: c.flat || undefined };
      if (!old) { add(next); return; }
      // Only what you changed is saved, so another device's change to the rest stays.
      const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v ?? '') !== JSON.stringify(old[k] ?? '')));
      if (Object.keys(patch).length) store.cards.put('crests', id, patch); draw();
    },
  });
}
function add(c) { const id = 'x' + newId(), order = Math.max(0, ...store.crests().map((k) => k.order || 0)) + 1; store.cards.put('crests', id, { icon: 'star', c: '#475569', words: [], why: '', aim: '', area: '', ...c, order }); draw(); toast(`${c.n} is on ${c.state ? 'your list' : 'the wall'}`); return id; }
function habitPicker(id) {
  const L = habits().map((h) => ({ ...h, on: habitCrests(store.cards, h.id).includes(id) })), want = new Map(L.map((h) => [h.id, h.on]));
  openSheet({ key: 'habits', title: `Habits for ${nameOf(id)}`, cls: 'lfd-t', html: `<div class="lfd-g one">${L.map((h) => `<button type="button" class="lfd-c" data-l="pick" data-v="${esc(h.id)}" aria-pressed="${h.on}"><span>${esc(h.name)}</span>${sym('check', 17, 3)}</button>`).join('')}</div>`,
    act: (a, v, b) => { want.set(v, !want.get(v)); b.setAttribute('aria-pressed', want.get(v)); },
    done: () => { for (const h of L) if (want.get(h.id) !== h.on) { const cur = habitCrests(store.cards, h.id); setTag(store.cards, habitTag(h.id), h.on ? cur.filter((x) => x !== id) : [...cur, id]); } draw(); } });
}

// ── what the buttons do ──
let D = null;
const item = (id) => D?.all.find((e) => e.id === id && !e.note);
const leave = () => { tops[S.tab] = root.querySelector('.lf')?.scrollTop || 0; };
const place = (n = 0) => { const el = root.querySelector('.lf'); if (el) el.scrollTop = n; };
const DO = {
  tab: (v) => { const back = S.tab === 'crest' && v === S.from, id = S.id; leave(); Object.assign(S, { tab: v, id: '' }); draw(); place(back ? tops[v] : 0); if (back) root.querySelector(`[data-f="cr-${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); },
  crest: (v) => openCrest(v), new: () => editor('', false), edit: (v) => editor(v),
  kind: (v) => { S.kind = v; S.max = 9; draw(); }, more: () => { S.max += 30; draw(); },
  tick: (v) => { const e = item(v); if (e) { app().tickTask(e.date, e.i, !e.done); draw(); } },
  tag: (v) => { const e = item(v); if (e) openTagger({ key: e.tag, title: e.t, tags: e.crests, done: (l) => { setTag(store.cards, e.tag, l); draw(); } }); },
  did: (v) => { const t = today(), on = !C.didSession(store.cards, v, t); C.setSession(store.cards, v, t, on); draw(); toast(on ? `${nameOf(v)}: counted for today` : `${nameOf(v)}: taken off today`); },
  move: (v) => { const at = v.indexOf(':'), id = v.slice(at + 1), to = v.slice(0, at); if (store.crest(id)?.state !== to) { store.cards.put('crests', id, { state: to }); draw(); } },
  back: (v) => { store.cards.put('crests', v, { off: undefined }); draw(); },
  goal: (v) => app().editGoal(v), addgoal: () => app().addGoal({ crests: [S.id] }), habits: () => habitPicker(S.id), month: () => app().toMonth(S.id),
  entry: (v) => (has('entry') ? app().entry(v) : openEntry(v)),
  write: () => { const id = S.id; const e = { k: 'journal', date: today(), crests: [id] }; if (has('newEntry')) app().newEntry(e); else compose({ fresh: true, ...e }); },
};
export function openCrest(id) { if (!store.crest(id)) return; if (S.tab !== 'crest') { leave(); S.from = S.tab; } Object.assign(S, { tab: 'crest', id, kind: 'all', max: 9 }); if (!visible()) { stale = true; return; } draw(); place(); root.querySelector('.lf-hero h1')?.focus({ preventScroll: true }); }

// ── drawing ──
export function draw() {
  if (!root) return; if (!visible()) { stale = true; return; }
  stale = false; if (!root.firstElementChild) root.innerHTML = '<div class="ios lf" data-s="lf"><div class="lf-in1"></div></div>';
  D = load(); const html = page(D), box = root.querySelector('.lf-in1');
  root.firstElementChild.className = `ios lf at-${S.tab}`; paint(box, (S.tab === 'crest' ? '' : tabs()) + html);
  box.querySelectorAll('[data-photo]').forEach(async (x) => { if (x._ph) return; x._ph = 1; const d = await getPhoto(x.dataset.photo); if (d) x.style.backgroundImage = `url("${d}")`; });
}
export function show() { draw(); }
export function reset() { document.querySelector('dialog.lfd')?.close(); S = fresh(); tops = {}; if (root) root.innerHTML = ''; draw(); }
export function mount(el) {
  root = el; let wait = 0;
  // Many records can arrive at once: one redraw for all of them.
  store.on(() => { if (!visible()) { stale = true; return; } if (!wait) wait = requestAnimationFrame(() => { wait = 0; draw(); }); });
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (b && !b.disabled) DO[b.dataset.l]?.(b.dataset.v ?? ''); });
  root.addEventListener('input', (e) => { if (e.target.dataset.i === 'hob') S.hob = e.target.value; });
  root.addEventListener('submit', (e) => { e.preventDefault(); const n = S.hob.trim(); if (!n) return; S.hob = ''; e.target.querySelector('input').value = ''; add({ n, state: 'want' }); });
  setInterval(() => { if (today() !== day) { day = today(); draw(); } }, 30000);
}
