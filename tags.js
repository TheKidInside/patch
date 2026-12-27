// Putting crests on anything: one sheet on the phone, one dialog on the PC. The browser's own dialog keeps the keyboard inside it
// and gives it back afterwards. It only hands over the list you chose; saving it is up to the screen that asked.
import { store } from './store.js';
import { chip } from './crests.js';
import { esc, sym } from './ui.js';

const known = (ids) => (ids || []).map((id) => store.crest(id)).filter(Boolean);
export const tagNames = (ids) => known(ids).map((c) => c.n).join(', ');
// Small crests for a row. `max` more than that shows as +2.
export const tagChips = (ids, size = 22, max = 3) => { const L = known(ids); return L.length ? `<span class="lfd-chips" role="img" aria-label="${esc(L.map((c) => c.n).join(', '))}">${L.slice(0, max).map((c) => chip(c, size)).join('')}${L.length > max ? `<span>+${L.length - max}</span>` : ''}</span>` : ''; };

// Any sheet: act(name, value, el) answers the buttons, done() runs on Done and returns false to stay open.
export function openSheet({ key = '', title = '', html, act, input, done, say = 'Done', cls = '' }) {
  document.querySelector('dialog.lfd')?.close();
  const back = document.activeElement, f = back?.dataset?.f, d = document.createElement('dialog');
  d.className = 'ios lfd ' + cls; d.setAttribute('aria-label', title); d.dataset.key = key;
  d.innerHTML = `<div class="lfd-in"><header class="lfd-top"><button type="button" class="tx1" data-l="cancel">Cancel</button><h2 class="hl">${esc(title)}</h2><button type="button" class="dn1" data-l="done">${say}</button></header><div class="lfd-body" tabindex="-1">${html}</div></div>`;
  const shut = () => { d.classList.add('out'); d.close(); };
  d.addEventListener('close', () => { d.remove(); if (!back?.isConnected && f) document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true }); });
  // Escape closes only this, not the page behind it.
  d.addEventListener('keydown', (e) => { e.stopPropagation(); if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (done?.() !== false) shut(); } });
  let down = null; d.addEventListener('pointerdown', (e) => { down = e.target; });
  d.addEventListener('click', (e) => {
    if (e.target === d && down === d) return shut();
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return;
    if (b.dataset.l === 'cancel') shut(); else if (b.dataset.l === 'done') { if (done?.() !== false) shut(); } else act?.(b.dataset.l, b.dataset.v ?? '', b, shut);
  });
  if (input) d.addEventListener('input', input);
  document.body.append(d); d.showModal(); d.querySelector('.lfd-body').focus({ preventScroll: true });
  return { el: d, shut };
}

export function openTagger({ key = '', title = '', tags = [], done }) {
  let list = [...new Set(tags)].filter((id) => store.crest(id)); const lost = tags.filter((id) => !store.crest(id));   // a retired crest keeps its tag
  const all = store.crests().filter((c) => c.state !== 'want' || list.includes(c.id));
  const row = (name, L) => (L.length ? `<h3 class="lfd-h">${name}</h3><div class="lfd-g">${L.map((c) => `<button type="button" class="lfd-c" data-l="pick" data-v="${esc(c.id)}" aria-pressed="${list.includes(c.id)}">${chip(c, 26)}<span>${esc(c.n)}</span>${sym('check', 17, 3)}</button>`).join('')}</div>` : '');
  return openSheet({
    key, title: 'Which part of life?', cls: 'lfd-t', html: `${title ? `<p class="lfd-w">${esc(title)}</p>` : ''}${row('What I live for', all.filter((c) => !c.state))}${row('What I love', all.filter((c) => c.state))}`,
    act: (a, id, b) => { if (a !== 'pick') return; const on = !list.includes(id); list = on ? [...list, id] : list.filter((x) => x !== id); b.setAttribute('aria-pressed', on); },
    done: () => { done?.([...list, ...lost], key); },
  });
}
