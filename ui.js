// Small pieces every new screen shares: safe text, dates, symbols, and a redraw that keeps your place.
import { addDays } from './journal-core.js';
export { addDays };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => keyOf(new Date());
export const fmt = (key, o) => new Date(key + 'T12:00:00').toLocaleDateString('en-GB', o);
export const short = (key) => { const t = today(); return key === t ? 'Today' : key === addDays(t, -1) ? 'Yesterday' : key === addDays(t, 1) ? 'Tomorrow' : fmt(key, { weekday: 'short', day: 'numeric', month: 'short', ...(key.slice(0, 4) !== t.slice(0, 4) ? { year: 'numeric' } : {}) }); };
export const long = (key) => fmt(key, { weekday: 'long', day: 'numeric', month: 'long', ...(key.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
let last = 0;
export const newId = () => (last = Math.max(Date.now(), last + 1)).toString(36) + Math.random().toString(36).slice(2, 6);

const P = { x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', down: 'M7 10l5 5 5-5', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5L20 20', filter: 'M4 7h16M7 12h10M10 17h4', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21', photo: 'M6 4.5h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3zM4 17.5l5-4 3 2.5 4.5-4.5 4 4M8.5 8.2v.1', mark: 'M7 3.5h10a1 1 0 0 1 1 1V21l-6-4.5L6 21V4.5a1 1 0 0 1 1-1z', pen: 'M4 20l1-4.5L16.5 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5', trash: 'M4 6.5h16M9 6V4h6v2M6 6.5l1 14h10l1-14M10 11v5.5M14 11v5.5', dots: 'M5.5 12h.01M12 12h.01M18.5 12h.01', cal: 'M6 5h12a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V7.5A2.5 2.5 0 0 1 6 5zM3.5 10h17M8 3v4M16 3v4', shield: 'M12 3c-2 1.5-5 2-8 1.5V12c0 5 4 7.5 8 9.5 4-2 8-4.5 8-9.5V4.5C17 5 14 4.5 12 3z', heart: 'M12 20C6 15.8 3 12.5 3 8.9A4.7 4.7 0 0 1 12 6.7a4.7 4.7 0 0 1 9 2.2c0 3.6-3 6.9-9 11.1z', flame: 'M12 3c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.5 1.3-4 2.5-5 .2 1.5.8 2.3 1.7 2.8C10.5 8.5 10.5 5.5 12 3z', all: 'M5 6.5h14M5 12h14M5 17.5h9', task: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM8.3 12.3l2.6 2.6 4.9-5.4', share: 'M12 15V3.5M8 7l4-4 4 4M6 11H5v9.5h14V11h-1' };
export const sym = (k, s = 22, w = 2) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k === 'dots' ? 3 : w}" stroke-linecap="round" stroke-linejoin="round"><path d="${P[k]}"/></svg>`;
export const KSYM = { all: 'all', journal: 'pen', memory: 'photo', gratitude: 'heart', prayer: 'flame', event: 'cal', task: 'task', habit: 'task', session: 'check' };

// Puts new HTML in a box, but only if it changed, and gives back the keyboard's place, the caret and the scroll.
// Things that hold their place carry data-f (focus) or data-s (scroll).
export function paint(el, html) {
  if (!el || el._html === html) return false;
  const a = el.contains(document.activeElement) ? document.activeElement : null, f = a?.dataset.f;
  const caret = a && 'selectionStart' in a ? (() => { try { return [a.selectionStart, a.selectionEnd]; } catch { return null; } })() : null;
  const tops = new Map([...el.querySelectorAll('[data-s]')].map((x) => [x.dataset.s, [x.scrollTop, x.scrollLeft]]));
  el.innerHTML = html; el._html = html;
  el.querySelectorAll('[data-s]').forEach((x) => { const t = tops.get(x.dataset.s); if (t) [x.scrollTop, x.scrollLeft] = t; });
  if (f) { const n = el.querySelector(`[data-f="${CSS.escape(f)}"]`); if (n) { n.focus({ preventScroll: true }); if (caret && caret[0] !== null) try { n.setSelectionRange(...caret); } catch { /* not a text field */ } } }
  return true;
}
// One small month. dots(day) gives colours; can(day) says whether it can be tapped.
export function month(ym, { sel, act, move, dots = () => [], can = () => true, count = () => 0 }) {
  const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate(), first = new Date(y, m - 1, 1).getDay(), t = today();
  const day = (d) => { const key = `${ym}-${String(d).padStart(2, '0')}`, off = !can(key), c = count(key); return `<button type="button" class="md${key === sel ? ' sel' : ''}${key === t ? ' tod' : ''}${off ? ' off' : ''}"${d === 1 ? ` style="grid-column-start:${first + 1}"` : ''} data-j="${act}" data-v="${key}" data-f="${act}-${key}" aria-label="${long(key)}${c ? `, ${c} ${c === 1 ? 'entry' : 'entries'}` : ''}"${key === sel ? ' aria-pressed="true"' : ''}${off ? ' disabled' : ''}><span class="o">${d}</span><span class="dts">${dots(key).slice(0, 3).map((x) => `<i style="background:${esc(x)}"></i>`).join('')}</span></button>`; };
  return `<div class="jmon"><div class="jmh"><span class="hl">${fmt(ym + '-01', { month: 'long', year: 'numeric' })}</span><span><button type="button" class="nv" data-j="${move}" data-v="-1" data-f="${move}-1" aria-label="Month before">${sym('left', 20, 2.4)}</button><button type="button" class="nv" data-j="${move}" data-v="1" data-f="${move}1" aria-label="Month after">${sym('right', 20, 2.4)}</button></span></div><div class="mc">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="wl1" aria-hidden="true">${d}</span>`).join('')}${Array.from({ length: n }, (_, i) => day(i + 1)).join('')}</div></div>`;
}
export const shiftMonth = (ym, by) => { const [y, m] = ym.split('-').map(Number); return keyOf(new Date(y, m - 1 + by, 1)).slice(0, 7); };

// One message at the bottom of the screen, with an Undo when there is one.
let toastT = null;
export function toast(text, undo, label = 'Undo') {
  let el = document.getElementById('jtoast');
  if (!el) { el = document.createElement('div'); el.id = 'jtoast'; el.setAttribute('role', 'status'); document.body.append(el); }
  clearTimeout(toastT); el.innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button">${esc(label)}</button>` : ''}`; el.className = 'ios jtoast on';
  if (undo) el.querySelector('button').onclick = () => { el.className = 'ios jtoast'; undo(); };
  toastT = setTimeout(() => { el.className = 'ios jtoast'; }, undo ? 7000 : 3500);
}
// Downloads a file the page made.
export function download(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
