// The journal's screens. Phone: a list, pages that slide in and sheets that slide up. PC: three panes.
// Every entry lives in the card box (store.js); the rules are in journal-core.js.
import { store, oldHere, shrink, putPhoto, getPhoto } from './store.js';
import { KINDS, addDays, dayHeard, kindHeard, crestsHeard, find, split, join } from './journal-core.js';
import { chip, defs } from './crests.js';
import { esc, sym, KSYM, today, fmt, short, long, newId, paint, month, shiftMonth, toast, download } from './ui.js';
import { listen, stop, listening, setLang, langSwitch } from './speech.js';

const DESK = window.matchMedia('(min-width: 1024px)');
const HINT = { journal: 'What happened?', memory: 'What do you never want to forget?', gratitude: 'What are you thankful for?', prayer: 'What are you praying for?' };
const PAGE = 60;
let root = null, S = null, timer = null, stale = false, shownDay = today();
const fresh = () => ({ k: 'all', crest: '', star: false, q: '', find: false, open: '', cal: false, day: today(), ym: today().slice(0, 7), menu: false, filt: false, max: PAGE, sel: null, comp: null, drafts: [] });
S = fresh();

// ── what there is to show ──
const nameOf = (id) => store.crest(id)?.n || '';
const usable = () => store.crests().filter((c) => c.state !== 'want');
let kept = { v: -1 };
// Written entries, old ones still on their way, and what you were grateful for in the nightly check and Sunday's reset.
export function entries() {
  const t = store.app.thirteen?.() || {}, now = today();
  if (kept.v === store.v && kept.c === t.checks && kept.r === t.resets && kept.now === now && kept.n === kept.count?.()) return kept.list;
  const list = [...store.cards.list('journal'), ...oldHere()].map((e) => (e.date && e.k ? e : { ...e, date: e.date || now, k: KINDS[e.k] ? e.k : 'journal' }));
  for (const [d, c] of Object.entries(t.checks || {})) if (c.gr) list.push({ id: 'ck-' + d, date: d, k: 'gratitude', title: '', text: c.gr, crests: [], t: 0, ro: 'check' });
  for (const [d, r] of Object.entries(t.resets || {})) if (r.glad) list.push({ id: 'wk-' + d, date: r.d || d, k: 'gratitude', title: '', text: r.glad, crests: [], t: 0, ro: 'reset' });
  const count = () => Object.keys(t.checks || {}).length + Object.values(t.checks || {}).reduce((a, c) => a + (c.u || 0) % 1e6, 0) + Object.values(t.resets || {}).reduce((a, c) => a + (c.u || 0) % 1e6, 0);
  kept = { v: store.v, c: t.checks, r: t.resets, now, list, count, n: count(), by: new Map() };
  for (const e of list) { const a = kept.by.get(e.date); if (a) a.push(e); else kept.by.set(e.date, [e]); }
  return list;
}
const on = (day) => { entries(); return (kept.by.get(day) || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0)); };
export const entriesOn = on;
const byId = (id) => entries().find((e) => e.id === id);
const shown = () => find(entries(), { q: S.q, kind: S.k, crest: S.crest, star: S.star }, nameOf);
const unsent = (e) => !e.ro && store.cards.isWaiting('journal', e.id) && (!navigator.onLine || !!store.note);
const time = (e) => { if (!e.t || e.ro === 'check' || e.ro === 'reset') return ''; const d = new Date(e.t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === e.date ? ` at ${d.toTimeString().slice(0, 5)}` : ''; };
const FROM = { check: 'From Tonight’s check', reset: 'From Sunday’s reset', old: '' };

// ── pieces ──
const names = (e) => { const n = (e.crests || []).map(nameOf).filter(Boolean); return n.slice(0, 2).join(', ') + (n.length > 2 ? ` +${n.length - 2}` : ''); };
export function row(e, { act = 'open', sel = S.sel, cur = S.open } = {}) {
  const foot = KINDS[e.k][0] + (e.ans ? ', answered' : ''), picked = sel?.has(e.id);
  return `<button type="button" class="en${cur === e.id && !sel ? ' sel' : ''}${picked ? ' pick' : ''}" data-j="${sel ? 'pick' : act}" data-v="${esc(e.id)}" data-f="en-${esc(e.id)}"${sel ? ` aria-pressed="${!!picked}"` : ''} aria-label="${sel ? '' : 'Open: '}${esc((e.title || e.text || 'photo').slice(0, 90))}">${sel ? `<span class="ck">${picked ? sym('check', 16, 3) : ''}</span>` : ''}
    ${e.photo ? `<span class="ph1" data-photo="${esc(e.photo)}"></span>` : ''}${e.title ? `<span class="hl">${esc(e.title)}</span>` : ''}${e.text ? `<span class="tx">${esc(e.text)}</span>` : ''}
    <span class="mt">${sym(KSYM[e.k], 16, 1.9)}<span>${foot}</span>${(e.crests || []).slice(0, 3).map((c) => chip(store.crest(c), 17)).join('')}<span class="nm">${esc(names(e) || FROM[e.ro] || '')}</span>${unsent(e) ? '<span class="wait">Not sent yet</span>' : ''}${e.star ? `<span class="st">${sym('mark', 15, 2.4)}</span>` : ''}</span></button>`;
}
// On a phone an entry can be pushed aside: right to bookmark, left to delete.
const swipe = (e) => (S.sel || e.ro || DESK.matches ? row(e) : `<div class="sw1" data-swipe="${esc(e.id)}"><span class="swl" aria-hidden="true">${sym('mark', 22)}</span><span class="swr1" aria-hidden="true">${sym('trash', 22)}</span>${row(e)}</div>`);
function listHtml() {
  const all = shown(), V = all.slice(0, S.max); let out = '', m = '', d = '';
  if (!all.length) return `<div class="jnone"><p class="hl">${S.q.trim() ? `No entries match “${esc(S.q.trim())}”.` : plain() ? 'Your first entry goes here.' : 'Nothing here yet.'}</p><button type="button" class="bt1" data-j="${plain() ? 'new' : 'clear'}">${plain() ? 'Write one line' : 'Show everything'}</button></div>`;
  for (const e of V) {
    const ym = e.date.slice(0, 7);
    if (ym !== m) { out += `${d ? '</div></div>' : ''}${m ? '</section>' : ''}<section><h2 class="mh">${fmt(e.date, { month: 'long', year: 'numeric' })}</h2>`; m = ym; d = ''; }
    if (e.date !== d) { out += `${d ? '</div></div>' : ''}<div class="dg" id="day-${e.date}"><div class="gut${e.date === today() ? ' tod' : ''}"><span>${fmt(e.date, { weekday: 'short' })}</span><b>${fmt(e.date, { day: 'numeric' })}</b></div><div class="cd1">`; d = e.date; }
    out += swipe(e);
  }
  out += '</div></div></section>';
  return out + (all.length > V.length ? `<button type="button" class="bt1 more" data-j="more" data-f="more">Show older entries (${all.length - V.length})</button>` : '');
}
const plain = () => S.k === 'all' && !S.crest && !S.star && !S.q.trim();
const kindChips = () => { const c = S.crest && store.crest(S.crest); return `<div class="jchips" data-s="chips" role="group" aria-label="Kind of entry">${c ? `<button type="button" class="jchip cur" data-j="crest" data-v="" data-f="chipc" aria-label="Stop showing only ${esc(c.n)}"><span class="in">${chip(c, 18)}${esc(c.n)} ${sym('x', 13, 2.8)}</span></button>` : ''}${S.star ? `<button type="button" class="jchip cur" data-j="star" data-f="chips" aria-label="Stop showing only bookmarks"><span class="in">Bookmarked ${sym('x', 13, 2.8)}</span></button>` : ''}${[['all', 'All'], ...Object.entries(KINDS).map(([k, v]) => [k, v[1]])].map(([k, n]) => `<button type="button" class="jchip${S.k === k ? ' cur' : ''}" data-j="kind" data-v="${k}" data-f="k-${k}" aria-pressed="${S.k === k}"><span class="in">${n}</span></button>`).join('')}</div>`; };
// One older memory, a different one each day. None is older than a week ago: that is not a memory yet.
export function remember(crest = '') {
  const old = entries().filter((e) => (e.k === 'memory' || e.k === 'gratitude' || e.star) && !e.ro && (e.title || e.text) && (e.text || e.title).length > 12 && e.date < addDays(today(), -7) && (!crest || (e.crests || []).includes(crest))).sort((a, b) => (a.id < b.id ? -1 : 1));
  return old.length ? old[Math.floor(new Date(today() + 'T12:00:00').getTime() / 864e5) % old.length] : null;
}
const memory = () => { const e = plain() && !S.sel && remember(); return e ? `<button type="button" class="mem" data-j="open" data-v="${esc(e.id)}" data-f="mem"><span class="sbt">Remember this? ${short(e.date)}</span><span class="bt">${esc((e.text || e.title).slice(0, 220))}</span>${(e.crests || []).length ? `<span class="sbt cr1">${e.crests.slice(0, 2).map((c) => chip(store.crest(c), 18)).join('')}${esc(names(e))}</span>` : ''}</button>` : ''; };
const draftRow = () => S.drafts.map((d) => `<button type="button" class="cd1 dr" data-j="draft" data-v="${esc(d.key)}" data-f="draft-${esc(d.key)}">${sym('pen', 18)}<span><b>Draft</b> ${esc(d.text.trim().slice(0, 80) || 'Photo')}</span></button>`).join('');
const banner = () => (store.moved || !oldHere().length ? '' : '<p class="fn note1">Your older entries are on their way to the new journal. Until they arrive you can read them here.</p>');
const syncNote = () => (store.note ? `<p class="fn note1 bad">${esc(store.note)}</p>` : '');
const search = () => `<label class="srch">${sym('search', 18, 2.2)}<span class="sr-only">Search the journal</span><input class="fld" type="search" data-i="q" data-f="q" placeholder="Search entries" autocomplete="off" value="${esc(S.q)}"></label>`;
const dots = (d) => [...new Set((kept.by?.get(d) || []).map((e) => store.crest(e.crests?.[0])?.c || '#8a8a8e'))];
const count = (d) => (kept.by?.get(d) || []).length;
const cal = (act) => { entries(); return month(S.ym, { sel: S.day, act, move: 'ym', dots, count, can: (d) => d <= today() || count(d) > 0 }); };
const exportBar = () => { const n = S.sel.size; return `<div class="xbar"><button type="button" class="tx1" data-j="selall" data-f="selall">${n && n === shown().filter((e) => !e.ro).length ? 'Choose none' : 'Choose all'}</button><span class="fn">${n} chosen</span><button type="button" class="dn1${n ? '' : ' dim'}" data-j="export" data-f="export"${n ? '' : ' disabled'}>Export</button></div>`; };

// Everything else that happened on a day: ticked tasks and dated entries, from the 13 weeks.
const also = (day) => (store.app.dayLog?.(day) || []);
const alsoHtml = (day, title) => { const L = also(day); return L.length ? `<section class="col8"><h3 class="hl">${title}</h3><div class="gb">${L.map((x) => { const c = store.crest(x.crests?.[0]); return `<div class="gr1"><span style="color:${c?.c || '#6b6b70'};display:grid">${sym(KSYM[x.k], 17)}</span><span class="g">${esc(x.t)}</span><span class="sub">${esc(c?.n || '')}</span></div>`; }).join('')}</div></section>` : ''; };
function reader(e) {
  const c0 = (e.crests || [])[0], more = c0 ? find(entries(), { crest: c0 }).filter((x) => x.id !== e.id).slice(0, 3) : [];
  return `<div class="rd"><div class="col8"><span class="sub kd">${sym(KSYM[e.k], 17, 1.9)}${KINDS[e.k][0]}${FROM[e.ro] ? `, ${FROM[e.ro].replace('From', 'from')}` : ''}</span>${e.title ? `<h2 class="rdt">${esc(e.title)}</h2>` : ''}<span class="sub">${long(e.date)}${time(e)}${unsent(e) ? ', not sent yet' : ''}</span></div>
    ${e.photo ? `<div class="pic" data-photo="${esc(e.photo)}" role="img" aria-label="Photo"></div>` : ''}${e.was?.prompt ? `<p class="sub">${esc(e.was.prompt)}</p>` : ''}${e.text ? `<p class="rdx">${esc(e.text)}</p>` : ''}
    <div class="of">${(e.crests || []).map((id) => store.crest(id)).filter(Boolean).map((c) => `<button type="button" class="ofc tagc" data-j="tocrest" data-v="${esc(c.id)}" aria-label="Open ${esc(c.n)}"><span class="in">${chip(c, 20)}${esc(c.n)}</span></button>`).join('')}${(e.was?.tags || []).map((t) => `<span class="ofc tagc"><span class="in">${esc(t.label)}</span></span>`).join('')}${e.k === 'prayer' && !e.ro ? `<button type="button" class="bt1" data-j="answer" data-f="answer" aria-pressed="${!!e.ans}">${sym('check', 18, 2.6)}${e.ans ? `Answered ${short(e.ans)}` : 'Mark as answered'}</button>` : ''}</div>
    ${e.ro === 'old' ? '<p class="fn">This one can be changed as soon as it has reached the new journal.</p>' : e.ro ? '<p class="fn">Written in your check, so it can only be read here.</p>' : ''}
    ${alsoHtml(e.date, 'Also that day')}
    ${more.length ? `<section class="col8"><h3 class="hl">More from ${esc(nameOf(c0))}</h3><div class="gb">${more.map((x) => `<button type="button" class="gr1" data-j="open" data-v="${esc(x.id)}"><span class="g el">${esc(x.title || x.text)}</span><span class="sub">${short(x.date)}</span></button>`).join('')}</div></section>` : ''}</div>`;
}

// ── writing ──
const full = (d) => !!(d && (d.text.trim() || d.photo));
// Opened to change and closed again as it was: nothing to keep.
const same = (d) => { const e = d.id && store.cards.get('journal', d.id); return !!e && join(e) === d.text && (e.photo || '') === d.photo && e.k === d.k && e.date === d.date && (e.crests || []).join() === d.crests.join(); };
const keep = (d) => { if (!full(d) || same(d)) return false; S.drafts = [{ key: d.key, id: d.id, k: d.k, date: d.date, text: d.text, crests: d.crests, photo: d.photo }, ...S.drafts.filter((x) => x.key !== d.key && !(d.id && x.id === d.id))].slice(0, 8); return true; };
const saveDraft = () => { try { const k = 'patch-draft-' + store.uid, was = S.drafts; if (S.comp) keep(S.comp); const all = S.drafts; S.drafts = was; if (all.length) localStorage.setItem(k, JSON.stringify(all)); else localStorage.removeItem(k); } catch { /* full: it is still on the screen */ } };
const loadDrafts = () => { try { const d = JSON.parse(localStorage.getItem('patch-draft-' + store.uid)); return (Array.isArray(d) ? d : [d]).filter((x) => x && typeof x.text === 'string' && KINDS[x.k]).map((x) => ({ crests: [], photo: '', id: '', date: today(), key: newId(), ...x })); } catch { return []; } };
// o: what to start with. { draft: key } goes on with a draft; an entry being changed goes on where you left it.
export function compose(o = {}) {
  const open = S.comp; if (open) { stop(); keep(open); }
  const d = o.draft ? S.drafts.find((x) => x.key === o.draft) : o.id ? S.drafts.find((x) => x.id === o.id) : !o.date && !o.fresh && !open && S.drafts.find((x) => !x.id);
  const c = d ? { ...d } : { key: newId(), id: '', k: S.k === 'all' ? 'journal' : S.k, date: today(), text: '', crests: S.crest ? [S.crest] : [], photo: '', ...o };
  if (d) S.drafts = S.drafts.filter((x) => x !== d);
  S.comp = { ...c, crests: [...c.crests], cal: false, grid: false, ym: c.date.slice(0, 7), mid: '' };
  S.menu = false; S.sel = null; draw(); saveDraft();
  // Focus within the tap itself: a later moment would not bring up the iPhone's keyboard.
  const t = root.querySelector('#jtext'); if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); }
}
function offers(c) {
  const t = c.text, out = [], d = dayHeard(t, today()), k = kindHeard(t);
  if (d && d !== c.date) out.push(['date', d, sym('cal', 18, 1.9), short(d) + (d === addDays(today(), -1) ? ', ' + fmt(d, { day: 'numeric', month: 'short' }) : '')]);
  if (k && k !== c.k) out.push(['ckind', k, sym(KSYM[k], 18, 1.9), KINDS[k][0]]);
  for (const id of crestsHeard(t, usable()).filter((x) => !c.crests.includes(x)).slice(0, 3)) out.push(['addc', id, chip(store.crest(id), 20), nameOf(id)]);
  return out;
}
const compTop = (c) => `<div class="cbar"><button type="button" class="gl" data-j="shut" data-f="shut" aria-label="Close and keep a draft">${sym('x')}</button><button type="button" class="dpill" data-j="flipcal" data-f="flipcal" aria-label="Change the date" aria-expanded="${c.cal}">${c.date === today() ? 'Today, ' + fmt(c.date, { day: 'numeric', month: 'short' }) : short(c.date)}${sym('down', 18, 2.4)}</button><button type="button" class="dn1${c.text.trim() || c.photo ? '' : ' dim'}" data-j="save" data-f="save">Done</button></div>${c.cal ? month(c.ym, { sel: c.date, act: 'date', move: 'cym', dots, count, can: (d) => d <= today() }) : ''}`;
function compLow(c) {
  const off = offers(c), live = listening();
  return `${c.photo ? `<div class="pic sm1" data-photo="${esc(c.photo)}"><button type="button" class="gl" data-j="nophoto" aria-label="Remove photo">${sym('x')}</button></div>` : ''}
    ${off.length ? `<div class="of">${off.map(([a, v, i, n]) => `<button type="button" class="ofc" data-j="${a}" data-v="${esc(v)}" aria-label="Add ${esc(n)}"><span class="in">${i}${esc(n)} ${sym('plus', 14, 2.8)}</span></button>`).join('')}</div>` : ''}
    <div class="of">${c.crests.map((id) => store.crest(id)).filter(Boolean).map((b) => `<button type="button" class="ofc tagc" data-j="addc" data-v="${esc(b.id)}" aria-label="Remove ${esc(b.n)}"><span class="in">${chip(b, 20)}${esc(b.n)} ${sym('x', 13, 2.8)}</span></button>`).join('')}<button type="button" class="ofc addc" data-j="flipgrid" data-f="flipgrid" aria-expanded="${c.grid}">${sym('shield', 18)}${c.grid ? 'Close' : c.crests.length ? 'Add another' : 'Add a crest'}</button></div>
    ${c.grid ? `<div class="gg" data-s="gg">${usable().map((b) => `<button type="button" class="gc${c.crests.includes(b.id) ? ' cur' : ''}" data-j="addc" data-v="${esc(b.id)}" data-f="gc-${esc(b.id)}" aria-pressed="${c.crests.includes(b.id)}">${chip(b, 42)}<span>${esc(b.n)}</span></button>`).join('')}</div>` : ''}
    <div class="cfoot"><div class="jseg" role="group" aria-label="Kind of entry">${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="sg${c.k === k ? ' cur' : ''}" data-j="ckind" data-v="${k}" data-f="ck-${k}" aria-pressed="${c.k === k}">${v[0]}</button>`).join('')}</div>
    <div class="ctools"><button type="button" class="gl${live ? ' live' : ''}" data-j="hear" data-f="hear" aria-pressed="${live}" aria-label="${live ? 'Stop listening' : 'Speak instead of typing'}">${sym('mic')}</button>${langSwitch('lang')}<label class="gl" aria-label="Add a photo">${sym('photo')}<input type="file" accept="image/*" data-i="photo" aria-label="Add a photo"></label><span class="fn">${esc(c.say || (live ? 'Listening. Tap the microphone to stop.' : 'First line becomes the title when you start a second.'))}</span></div></div>`;
}
// The writing box itself is never redrawn while it is open, so the keyboard and the caret stay put.
function drawComp(host) {
  const c = S.comp;
  if (!c) { if (host._comp) { host.innerHTML = ''; host._comp = false; host._html = undefined; } return; }
  if (!host._comp) { host.innerHTML = '<div class="cmp"><div class="ctop"></div><textarea id="jtext" class="ctext" aria-label="Your entry" autocapitalize="sentences"></textarea><div class="clow"></div></div>'; host._comp = true; host._html = undefined; }
  const t = host.querySelector('#jtext'), v = c.text + (c.mid ? (c.text && !/\s$/.test(c.text) ? ' ' : '') + c.mid : '');
  if (t.value !== v) { t.value = v; if (listening()) t.scrollTop = t.scrollHeight; }
  t.placeholder = HINT[c.k];
  paint(host.querySelector('.ctop'), compTop(c)); paint(host.querySelector('.clow'), compLow(c)); photos(host);
}
function closeComp() { stop(); S.comp = null; }
async function save() {
  const c = S.comp, { title, text } = split(c.text); stop();
  if (!text && !title && !c.photo) { closeComp(); saveDraft(); return draw(); }
  const id = c.id || 'j' + newId(), was = c.id && store.cards.get('journal', c.id), now = Date.now();
  const rec = { date: c.date, k: c.k, title, text, crests: c.crests, photo: c.photo || undefined, ...(was ? {} : { t: now }) };
  if (was && c.k !== 'prayer') rec.ans = undefined;
  closeComp(); S.open = id; S.day = c.date; S.ym = c.date.slice(0, 7);
  // Changed on another device to "deleted" while it was open here: your words are kept as an entry again.
  store.cards.put('journal', id, { ...rec, gone: undefined });
  store.app.tick?.(c.date); if (was && was.date !== c.date) untick(was.date);
  saveDraft(); if (!DESK.matches && !c.id) S.open = '';
  draw(); toast('Saved' + (c.crests.length ? ' to ' + c.crests.map(nameOf).filter(Boolean).join(' and ') : '')); settle();
}
const untick = (d) => { if (!store.cards.list('journal').some((e) => e.date === d) && !oldHere().some((e) => e.date === d)) store.app.untick?.(d); };
export function drop(id) {
  const e = store.cards.get('journal', id); if (!e) return;
  store.cards.put('journal', id, { gone: true }); untick(e.date);
  S.open = S.open === id ? '' : S.open; S.menu = false; draw();
  toast('Entry deleted', () => { store.cards.put('journal', id, { gone: undefined }); store.app.tick?.(e.date); if (DESK.matches) S.open = id; draw(); });
}
const flag = (id) => { const e = store.cards.get('journal', id); if (e) { store.cards.put('journal', id, { star: e.star ? undefined : true }); S.menu = false; draw(); } };
// "Not sent yet" has to appear by itself when the internet is away.
function settle() { clearTimeout(timer); timer = setTimeout(() => { if (store.cards.waiting() && visible()) { draw(true); settle(); } else if (visible()) draw(true); }, 9000); }

// ── export to Obsidian ──
const safeName = (s) => s.replace(/[\\/:*?"<>|#^[\]]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
export function markdown(e) {
  const tags = [KINDS[e.k][0], ...(e.crests || []).map(nameOf), ...(e.was?.tags || []).map((t) => t.label)].filter(Boolean), of = (k) => (e.was?.tags || []).filter((t) => t.category === k).map((t) => t.label).join(', ');
  const title = e.title || e.was?.title || (e.text || '').split(/\s+/).slice(0, 7).join(' ') || KINDS[e.k][0], q = (s) => `"${String(s).replace(/\s+/g, ' ').replace(/"/g, "'")}"`;
  return `---\ntitle: ${q(title)}\ndate: ${e.date}\ntags: [${tags.join(', ')}]${of('people') ? `\npeople: [${of('people')}]` : ''}${of('topics') ? `\ntopics: [${of('topics')}]` : ''}${e.was?.prompt ? `\nprompt: ${q(e.was.prompt)}` : ''}${e.ans ? `\nanswered: ${e.ans}` : ''}\nsource: Patch journal\n---\n\n${e.text || ''}\n`;
}
export function exportFiles(list) {
  const used = new Set();
  return list.map((e) => { const base = safeName(e.title || e.was?.title || (e.text || '').split(/\s+/).slice(0, 7).join(' ')) || 'Entry'; let n = base; for (let i = 1; used.has(n.toLowerCase()); i++) n = i === 1 ? `${base} ${e.date}` : `${base} ${e.date} ${i}`; used.add(n.toLowerCase()); return [n + '.md', markdown(e)]; });
}
async function exportPicked() {
  const list = [...S.sel].map(byId).filter((e) => e && !e.ro); if (!list.length) return;
  const files = exportFiles(list);
  if (window.JSZip) { const z = new window.JSZip(), f = z.folder('journal-export'); files.forEach(([n, t]) => f.file(n, t)); download(await z.generateAsync({ type: 'blob' }), `journal-export-${today()}.zip`); }
  else for (const [n, t] of files) { download(new Blob([t], { type: 'text/markdown' }), n); await new Promise((r) => setTimeout(r, 400)); }
  for (const e of list) if (!e.was?.exported) store.cards.put('journal', e.id, { was: { ...e.was, exported: true } });
  S.sel = null; draw(); toast(`Exported ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`);
}
export async function exportPhotos() {
  const list = store.cards.list('journal').filter((e) => e.photo); if (!list.length) return toast('No photos yet');
  if (!window.JSZip) return toast('Connect to the internet once, then try again');
  toast('Collecting your photos'); const z = new window.JSZip(); let n = 0, miss = 0;
  for (const e of list) { const d = await getPhoto(e.photo); if (d) { z.file(`${e.date} ${safeName(e.title || e.text || 'photo').slice(0, 50) || 'photo'} ${++n}.jpg`, d.slice(d.indexOf(',') + 1), { base64: true }); } else miss++; }
  if (!n) return toast('The photos are not on this device. Connect to the internet and try again');
  download(await z.generateAsync({ type: 'blob' }), `patch-photos-${today()}.zip`);
  toast(miss ? `${n} photos exported. ${miss} could not be fetched` : `${n} ${n === 1 ? 'photo' : 'photos'} exported`);
}

// ── drawing ──
const visible = () => !!root?.classList.contains('active');
function photos(el) { el?.querySelectorAll('[data-photo]').forEach(async (x) => { const id = x.dataset.photo; if (x._ph === id) return; x._ph = id; const d = await getPhoto(id); if (x._ph === id) { x.style.backgroundImage = d ? `url("${d}")` : ''; x.classList.toggle('nop', !d); } }); }
const btns = (e, phone) => (e.ro ? '' : `<button type="button" class="gl${e.star ? ' lit' : ''}" data-j="flag" data-v="${esc(e.id)}" data-f="flag" aria-label="${e.star ? 'Remove bookmark' : 'Bookmark'}" aria-pressed="${!!e.star}">${sym('mark')}</button>${phone ? `<button type="button" class="gl" data-j="menu" data-f="menu" aria-label="More" aria-expanded="${S.menu}">${sym('dots')}</button>` : `<button type="button" class="gl" data-j="edit" data-v="${esc(e.id)}" data-f="edit" aria-label="Edit">${sym('pen')}</button><button type="button" class="gl" data-j="drop" data-v="${esc(e.id)}" data-f="drop" aria-label="Delete">${sym('trash')}</button>`}`);
function skeleton() {
  const d = DESK.matches; if (root._kind === d) return; root._kind = d;
  root.innerHTML = defs + (d ? '<section class="ios jn" aria-label="Journal"><aside class="sd" data-s="sd"></aside><div class="lsw"></div><article class="rp"><div class="jcomp"></div><div class="jread"></div></article></section>'
    : '<div class="ios jph"><main class="scr"></main><button type="button" class="add" data-j="new" aria-label="New entry">' + sym('plus', 28, 2.4) + '</button><article class="psh" hidden></article><div class="dim1" hidden data-j="dim"></div><section class="sheet lg" aria-label="Entry" role="dialog" aria-modal="true" hidden></section><section class="sheet flt" aria-label="Filter" role="dialog" aria-modal="true" hidden></section></div>');
}
const layer = (el, on, html) => { if (!on) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; el._html = undefined; } return; } const was = el.hidden; el.hidden = false; if (html !== undefined) paint(el, html); if (was) { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); el.scrollTop = 0; } };
// fromSync: something arrived. Nothing is redrawn under a search box someone is typing in, except the list itself.
export function draw(fromSync) {
  if (!root) return; if (!visible()) { stale = true; return; }
  stale = false; skeleton(); entries();
  if (S.open && !byId(S.open)) S.open = '';
  (DESK.matches ? drawDesk : drawPhone)(); photos(root);
}
function drawPhone() {
  const e = S.open && byId(S.open), main = root.querySelector('.scr'), head = (S.k !== 'all' || S.crest || S.star);
  const top = S.sel ? `<div class="top"><button type="button" class="tx1" data-j="selend" data-f="selend">Cancel</button><span class="mini on">Choose entries</span><span style="width:60px"></span></div>`
    : S.find ? `<div class="top">${search()}<button type="button" class="gl" data-j="findend" aria-label="Close search">${sym('x')}</button></div>`
    : `<div class="top"><span class="mini">${S.cal ? 'Calendar' : 'Journal'}</span>${S.cal ? `<button type="button" class="bt1 wh" data-j="calnow">Today</button><button type="button" class="gl" data-j="cal" data-f="cal" aria-label="Back to the list">${sym('x')}</button>` : `<button type="button" class="gl" data-j="find" data-f="find" aria-label="Search">${sym('search')}</button><button type="button" class="gl" data-j="cal" data-f="cal" aria-label="Calendar">${sym('cal')}</button><button type="button" class="gl${S.crest || S.star ? ' lit2' : ''}" data-j="filt" data-f="filt" aria-label="Filter and export">${sym('filter', 22, 2.2)}</button>`}</div>`;
  const day = on(S.day), body = S.cal ? `<div class="big1"><h1 class="lt">Calendar</h1></div><div class="cd1 calc">${cal('day')}</div><h2 class="t2 dayh">${S.day === today() ? 'Today' : long(S.day)}</h2>${day.length ? `<div class="cd1">${day.map((x) => row(x)).join('')}</div>` : ''}${S.day <= today() ? `<button type="button" class="bt1 wh wide" data-j="writeday">${sym('pen', 18)}Write about ${S.day === today() ? 'today' : 'this day'}</button>` : ''}${alsoHtml(S.day, 'From your plan')}`
    : `${S.find || S.sel ? '' : `<div class="big1"><p class="sub">${long(today())}</p><h1 class="lt">Journal</h1></div>`}${kindChips()}${S.sel ? exportBar() : ''}${syncNote()}${banner()}${S.sel ? '' : draftRow()}${memory()}${listHtml()}`;
  paint(main, top + body); main.classList.toggle('head', head);
  root.querySelector('.add').hidden = !!S.sel;
  layer(root.querySelector('.psh'), !!e, e ? `<div class="top"><button type="button" class="gl" data-j="back" data-f="back" aria-label="Back">${sym('left', 24, 2.4)}</button><span style="flex:1"></span>${btns(e, true)}${S.menu ? `<div class="menu"><button type="button" data-j="edit" data-v="${esc(e.id)}">${sym('pen', 20)}Edit</button><button type="button" data-j="flag" data-v="${esc(e.id)}">${sym('mark', 20)}${e.star ? 'Remove bookmark' : 'Bookmark'}</button><button type="button" class="red" data-j="drop" data-v="${esc(e.id)}">${sym('trash', 20)}Delete</button></div>` : ''}</div>${reader(e)}` : '');
  layer(root.querySelector('.dim1'), !!(S.comp || S.filt));
  const sh = root.querySelector('.sheet.lg'); layer(sh, !!S.comp); if (S.comp || sh._comp) drawComp(sh);
  layer(root.querySelector('.flt'), S.filt, S.filt ? `<div class="cbar"><span class="t2">Show only</span><button type="button" class="gl" data-j="filtend" data-f="filtend" aria-label="Close">${sym('x')}</button></div><div class="gg tall" data-s="fg">${usable().map((b) => `<button type="button" class="gc${S.crest === b.id ? ' cur' : ''}" data-j="crest" data-v="${esc(b.id)}" data-f="fc-${esc(b.id)}" aria-pressed="${S.crest === b.id}">${chip(b, 42)}<span>${esc(b.n)}</span></button>`).join('')}</div><button type="button" class="swr" data-j="star" data-f="star" aria-pressed="${S.star}"><span>Bookmarked</span><i class="jsw${S.star ? ' on' : ''}"></i></button><button type="button" class="swr" data-j="select" data-f="select"><span>Choose entries to export</span>${sym('share', 20)}</button><button type="button" class="dn1 wide" data-j="filtend">Show ${shown().length} ${shown().length === 1 ? 'entry' : 'entries'}</button>` : '');
}
function drawDesk() {
  const L = entries(), V = shown(), sel = S.crest && store.crest(S.crest), cur = (S.open && byId(S.open)) || V[0] || null;
  const line = (cls, act, v, ic, n, k, f) => `<button type="button" class="srow${cls ? ' cur' : ''}" data-j="${act}" data-v="${esc(v)}" data-f="${f}" aria-pressed="${!!cls}">${ic}<span class="g">${esc(n)}</span><span class="n">${k}</span></button>`;
  paint(root.querySelector('.sd'), `${cal('day')}<div>${[['all', 'All'], ...Object.entries(KINDS).map(([k, v]) => [k, v[1]])].map(([k, n]) => line(S.k === k && !S.star && !S.crest, 'only', k, sym(KSYM[k], 19, 1.9), n, k === 'all' ? L.length : L.filter((e) => e.k === k).length, 's-' + k)).join('')}${line(S.star, 'star', '', sym('mark', 19, 1.9), 'Bookmarked', L.filter((e) => e.star).length, 's-star')}</div><div><h3 class="fn sh">Crests</h3>${usable().map((b) => line(S.crest === b.id, 'crest', b.id, chip(b, 20), b.n, L.filter((e) => (e.crests || []).includes(b.id)).length, 's-c-' + b.id)).join('')}</div>`);
  const lsw = root.querySelector('.lsw'), at = lsw.scrollTop;
  paint(lsw, `<div class="lh"><div style="flex:1"><h1 class="t2">${S.sel ? 'Choose entries' : S.star ? 'Bookmarked' : sel ? esc(sel.n) : S.k !== 'all' ? KINDS[S.k][1] : 'All entries'}</h1><p class="fn">${V.length} ${V.length === 1 ? 'entry' : 'entries'}</p></div>${S.sel ? '<button type="button" class="tx1" data-j="selend" data-f="selend">Cancel</button>' : `<button type="button" class="gl" data-j="select" data-f="select" aria-label="Choose entries to export" title="Export">${sym('share', 20)}</button><button type="button" class="gl pl1" data-j="new" data-f="new" aria-label="New entry" title="New entry (N)">${sym('plus', 24, 2.4)}</button>`}</div>${search()}<div class="nar">${kindChips()}</div>${S.sel ? exportBar() : ''}${syncNote()}${banner()}${S.sel ? '' : draftRow()}${listHtml()}`);
  lsw.scrollTop = at;
  root.querySelector('.jn').classList.toggle('wr', !!S.comp);
  drawComp(root.querySelector('.jcomp'));
  paint(root.querySelector('.jread'), S.comp || !cur ? '' : `<div class="rbar">${btns(cur)}</div>${reader(cur)}`);
}

// ── what the buttons do ──
const upd = (o) => { S.comp = { ...S.comp, ...o }; saveDraft(); draw(); };
const DO = {
  open: (v) => { if (S.comp) { keep(S.comp); closeComp(); saveDraft(); } S.open = v; S.menu = false; const e = byId(v); if (e) S.day = e.date; },
  back: () => { S.open = ''; S.menu = false; }, menu: () => { S.menu = !S.menu; },
  flag: (v) => flag(v), drop: (v) => drop(v),
  edit: (v) => { const e = store.cards.get('journal', v); if (e) compose({ id: e.id, k: e.k, date: e.date, text: join(e), crests: e.crests || [], photo: e.photo || '' }); },
  answer: () => { const e = byId(S.open) || shown()[0]; if (e && !e.ro) store.cards.put('journal', e.id, { ans: e.ans ? undefined : today() }); },
  tocrest: (v) => { S.open = DESK.matches ? S.open : ''; store.app.toCrest?.(v); },
  kind: (v) => { S.k = v; S.max = PAGE; if (DESK.matches) S.open = ''; }, only: (v) => { S.k = v; S.crest = ''; S.star = false; S.open = ''; S.max = PAGE; },
  crest: (v) => { S.crest = S.crest === v ? '' : v; S.max = PAGE; if (DESK.matches) { S.k = 'all'; S.star = false; S.open = ''; } },
  star: () => { S.star = !S.star; S.max = PAGE; if (DESK.matches) { S.k = 'all'; S.crest = ''; S.open = ''; } },
  clear: () => { Object.assign(S, { k: 'all', crest: '', star: false, q: '', find: false, max: PAGE }); },
  more: () => { S.max += PAGE * 2; },
  find: () => { S.find = true; draw(); root.querySelector('[data-i="q"]')?.focus(); }, findend: () => { S.find = false; S.q = ''; },
  cal: () => { S.cal = !S.cal; root.querySelector('.scr').scrollTop = 0; }, calnow: () => { S.day = today(); S.ym = today().slice(0, 7); },
  ym: (v) => { S.ym = shiftMonth(S.ym, +v); },
  day: (v) => {
    S.day = v; if (!DESK.matches) return;
    const e = shown().find((x) => x.date === v); if (!e) { if (v <= today()) compose({ date: v }); return; }
    DO.open(e.id); while (S.max < shown().findIndex((x) => x.id === e.id) + 1) S.max += PAGE;
    draw(); const n = document.getElementById('day-' + v); if (n) { const w = root.querySelector('.lsw'); w.scrollTop += n.getBoundingClientRect().top - w.getBoundingClientRect().top - 44; }
  },
  writeday: () => compose({ date: S.day }), new: () => compose(), draft: (v) => compose({ draft: v }),
  filt: () => { S.filt = true; }, filtend: () => { S.filt = false; }, dim: () => { if (S.filt) S.filt = false; },
  select: () => { S.sel = new Set(); S.filt = false; S.cal = false; S.open = ''; }, selend: () => { S.sel = null; },
  pick: (v) => { const e = byId(v); if (e?.ro) return toast('This one can only be read here'); if (!S.sel.delete(v)) S.sel.add(v); },
  selall: () => { const all = shown().filter((e) => !e.ro); S.sel = S.sel.size === all.length ? new Set() : new Set(all.map((e) => e.id)); },
  export: () => { exportPicked(); },
  // writing
  shut: () => { const c = S.comp; stop(); if (c.mid) c.text += ' ' + c.mid; closeComp(); if (keep(c)) toast('Kept as a draft'); saveDraft(); },
  save: () => { save(); }, flipcal: () => upd({ cal: !S.comp.cal, grid: false }), cym: (v) => upd({ ym: shiftMonth(S.comp.ym, +v) }), date: (v) => upd({ date: v, ym: v.slice(0, 7), cal: false }),
  ckind: (v) => upd({ k: v }), flipgrid: () => upd({ grid: !S.comp.grid, cal: false }), addc: (v) => upd({ crests: S.comp.crests.includes(v) ? S.comp.crests.filter((x) => x !== v) : [...S.comp.crests, v] }),
  nophoto: () => upd({ photo: '' }),
  lang: (v) => { setLang(v); if (listening()) { stop(); hear(); } },
  hear: () => { if (listening()) stop(); else hear(); },
};
function hear() {
  S.comp.say = '';
  listen({
    heard: (fin, mid) => { const c = S.comp; if (!c) return stop(); if (fin) { const f = fin.replace(/\n/g, ' '); c.text = c.text + (c.text && !/\s$/.test(c.text) ? ' ' : '') + (c.text.trim() ? f : f[0].toUpperCase() + f.slice(1)); } c.mid = mid; saveDraft(); draw(); },
    ended: (why) => { const c = S.comp; if (!c) return; if (c.mid) { c.text += (c.text && !/\s$/.test(c.text) ? ' ' : '') + c.mid; c.mid = ''; } c.say = why; saveDraft(); draw(); },
  });
}
const INSIDE = new Set(['edit', 'new', 'draft', 'writeday', 'find', 'day', 'save', 'export', 'flipcal', 'cym', 'date', 'ckind', 'flipgrid', 'addc', 'nophoto', 'drop', 'flag']);   // these draw by themselves

// ── wiring ──
export function openEntry(id) { S.cal = false; S.sel = null; Object.assign(S, { k: 'all', crest: '', star: false, q: '', find: false }); DO.open(id); const i = shown().findIndex((e) => e.id === id); while (S.max <= i) S.max += PAGE; draw(); }
export const busy = () => !!S.comp;
export const hush = () => { if (listening()) stop(); };            // another page opened: the microphone does not go on
export function show() { draw(); }
// Another account, or signed out: nothing of the first one stays on the screen.
export function reset() { stop(); S = fresh(); if (store.uid) S.drafts = loadDrafts(); draw(); }
export function mount(el) {
  root = el;
  store.on((col) => { if (col === 'journal' || col === 'crests' || col === 'tags' || col === 'note' || col === '') draw(true); });
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-j]'); if (!b || b.disabled || (b.dataset.j !== 'menu' && moved)) return; if (S.menu && !b.closest('.menu') && b.dataset.j !== 'menu') S.menu = false; DO[b.dataset.j]?.(b.dataset.v ?? ''); if (!INSIDE.has(b.dataset.j)) draw(); });
  // Buttons around the writing box do not take the keyboard away from it.
  root.addEventListener('pointerdown', (e) => { if (S.comp && e.target.closest('.cmp button') && document.activeElement?.id === 'jtext') e.preventDefault(); });
  root.addEventListener('mousedown', (e) => { if (S.comp && e.target.closest('.cmp button') && document.activeElement?.id === 'jtext') e.preventDefault(); });
  root.addEventListener('input', (e) => {
    if (e.target.id === 'jtext') { S.comp.text = e.target.value; S.comp.mid = ''; if (listening()) stop(); saveDraft(); drawComp(DESK.matches ? root.querySelector('.jcomp') : root.querySelector('.sheet.lg')); return; }
    if (e.target.dataset.i === 'q') { S.q = e.target.value; S.max = PAGE; if (DESK.matches) S.open = ''; draw(); }
  });
  root.addEventListener('change', async (e) => {
    if (e.target.dataset.i !== 'photo' || !e.target.files?.[0]) return;
    const f = e.target.files[0], c = S.comp; e.target.value = '';
    try { const id = 'p' + newId(), d = await shrink(f); await putPhoto(id, d); if (S.comp && S.comp.key === c.key) upd({ photo: id }); } catch { toast('That file could not be read as a photo'); }
  });
  document.addEventListener('keydown', (e) => {
    if (!visible() || e.altKey) return; const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === 'Escape') { if (S.comp) { DO.shut(); draw(); } else if (S.menu || S.filt || S.sel) { S.menu = S.filt = false; S.sel = null; draw(); } else if (S.open && !DESK.matches) { S.open = ''; draw(); } return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && S.comp) { e.preventDefault(); save(); return; }
    if (typing || S.comp || e.ctrlKey || e.metaKey || !DESK.matches) return;
    const V = shown(), at = Math.max(0, V.findIndex((x) => x.id === S.open)), step = { j: 1, k: -1 }[e.key];
    if (e.key === 'n') { e.preventDefault(); compose(); } else if (e.key === '/') { e.preventDefault(); root.querySelector('[data-i="q"]')?.focus(); }
    else if (step && V[at + step]) { DO.open(V[at + step].id); while (S.max <= at + step) S.max += PAGE; draw(); root.querySelector(`[data-f="en-${CSS.escape(S.open)}"]`)?.scrollIntoView({ block: 'nearest' }); }
  });
  DESK.addEventListener('change', () => { if (!window.matchMedia('print').matches && visible()) { root._kind = undefined; draw(); } });
  window.addEventListener('online', () => draw(true)); window.addEventListener('offline', () => draw(true));
  setInterval(() => { if (today() !== shownDay) { if (S.day === shownDay) { S.day = today(); S.ym = S.day.slice(0, 7); } shownDay = today(); draw(true); } }, 30000);
  touch();
}

// ── fingers: push an entry aside, or slide the open page back ──
let moved = false;
function touch() {
  let g = null;
  root.addEventListener('touchstart', (e) => {
    moved = false; g = null; if (e.touches.length !== 1) return; const t = e.touches[0], sw = e.target.closest('.sw1'), page = e.target.closest('.psh');
    if (page && t.clientX < 32) g = { kind: 'page', el: page, x: t.clientX, y: t.clientY, dx: 0 }; else if (sw) g = { kind: 'row', el: sw.querySelector('.en'), id: sw.dataset.swipe, sw, x: t.clientX, y: t.clientY, dx: 0 };
  }, { passive: true });
  root.addEventListener('touchmove', (e) => {
    if (!g) return; const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.on) { if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } if (Math.abs(dx) < 12) return; g.on = moved = true; g.el.style.transition = 'none'; }
    if (e.cancelable) e.preventDefault(); g.dx = g.kind === 'page' ? Math.max(0, dx) : Math.max(-130, Math.min(130, dx)); g.el.style.transform = `translateX(${g.dx}px)`; if (g.sw) { g.sw.classList.toggle('l', g.dx > 0); g.sw.classList.toggle('r', g.dx < 0); }
  }, { passive: false });
  const end = () => {
    if (!g?.on) { g = null; return; } const q = g; g = null; q.el.style.transition = ''; q.el.style.transform = '';
    if (q.kind === 'page') { if (q.dx > 90) { S.open = ''; S.menu = false; draw(); } } else if (q.dx > 80) { const e = byId(q.id); flag(q.id); toast(e?.star ? 'Bookmark removed' : 'Bookmarked'); } else if (q.dx < -80) drop(q.id);
    q.sw?.classList.remove('l', 'r'); setTimeout(() => { moved = false; }, 60);
  };
  root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
}
