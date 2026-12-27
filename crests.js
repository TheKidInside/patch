// The important parts of life, and hobbies. Starters are only shown, never saved: a new device cannot rename what you wrote.
// Saved: crests/{id} { n, c: colour, icon, why, aim, area, words, state: '' part | now | resting | want, order,
//   flat: show the simple crest on the big pages too, off: retired (kept, so it can come back) }
export const PARTS = [
  ['church', 'Church', '#5b3fc4', 'church', 'faith', 'sermon preach preaching choir service worship simbahan'], ['marriage', 'Marriage', '#c02a52', 'rings', 'family', 'wife husband anniversary asawa', 'date night'], ['kids', 'Kids', '#c2410c', 'kite', 'family', 'son sons daughter kid boys girls bedtime anak'],
  ['work', 'Work', '#1f5fbf', 'case', 'work', 'office report reports budget client meeting trabaho'], ['group', 'Life group', '#8a6200', 'halo', 'faith', 'dgroup discipleship', 'small group'], ['school', 'Homeschool', '#0b7a55', 'book', 'family', 'lesson lessons maths math phonics'], ['chores', 'Chores', '#3f6273', 'house', 'family', 'kitchen laundry groceries dishes cleaning'],
], HOBBIES = [
  ['drums', 'Drums', '#a1356f', 'drum', '', 'drum groove drumming', '', 'now'], ['chess', 'Chess', '#2f3a4a', 'pawn', '', '', '', 'now'], ['apps', 'Building apps', '#0a6f86', 'code', 'build', 'app code coding', '', 'now'], ['lifting', 'Lifting', '#a8372a', 'bell', 'health', 'workout gym lifted', '', 'now'], ['cards', 'Card games', '#6a4a1f', 'cards', '', '', '', 'resting'], ['games', 'Games', '#4a54b0', 'pad', '', '', '', 'resting'],
];
const PAINTED = new Set([...PARTS, ...HOBBIES].map((x) => x[0]));
const STARTERS = [...PARTS, ...HOBBIES].map(([id, n, c, icon, area, words, more, state], i) => ({ id, n, c, icon, area, words: [...words.split(' ').filter(Boolean), ...(more ? [more] : [])], state: state || '', why: '', aim: '', order: i }));
export const STATES = { now: 'Now', resting: 'Resting', want: 'Want to try' };
export const retired = (cards) => everyCrest(cards).filter((c) => c.off);
const plainC = (c) => (/^#[0-9a-f]{3,8}$/i.test(c.c) ? c : { ...c, c: '#475569' });        // a colour goes into the page as it is, so it must be one
export const crestList = (cards) => everyCrest(cards).filter((c) => !c.off);
function everyCrest(cards) {
  const saved = new Map(); for (const s of STARTERS) { const r = cards?.raw('crests', s.id); if (r?.gone) saved.set(s.id, null); else saved.set(s.id, r ? { ...s, ...r } : s); }
  for (const r of cards?.list('crests') || []) if (!saved.has(r.id)) saved.set(r.id, { n: 'New', c: '#475569', icon: 'star', area: '', words: [], state: 'want', why: '', aim: '', order: 1000, ...r });
  return [...saved.values()].filter(Boolean).map(plainC).sort((a, b) => !!a.state - !!b.state || a.order - b.order);
}
const ICON = {
  church: '<path d="M12 2v5M9.8 4.2h4.4M12 7l6 5v9H6v-9zM10 21v-4a2 2 0 0 1 4 0v4"/>', rings: '<circle cx="8.8" cy="14" r="5.6"/><circle cx="15.2" cy="14" r="5.6"/><path d="M6.6 5.2L8.8 3l2.2 2.2-2.2 2.6z"/>', kite: '<path d="M12 2l6 7-6 8-6-8zM12 2v15M6 9h12M12 17c0 2.2-3 1.6-3 3.4s1.6 1.6 2.6 1.6"/>', case: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V5h6v3M3 13.5h18M12 12.5v2.2"/>',
  halo: '<ellipse cx="12" cy="4" rx="5" ry="1.8"/><circle cx="12" cy="11" r="3.5"/><path d="M5 21c0-3.8 3-5.6 7-5.6s7 1.8 7 5.6"/>', book: '<path d="M12 6C10 4.4 7 4 3 4v14c4 0 7 .4 9 2 2-1.6 5-2 9-2V4c-4 0-7 .4-9 2zM12 6v14"/>', house: '<path d="M3 11l9-8 9 8M5.5 9.5V20h13V9.5M9 14.3l2.2 2.2 4.2-4.4"/>', drum: '<ellipse cx="12" cy="10" rx="8" ry="3"/><path d="M4 10v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7M9 8L4 2.5M15 8l5-5.5"/>',
  pawn: '<circle cx="12" cy="6.3" r="3.2"/><path d="M8.8 10.5h6.4M10.3 10.5c0 4-1.3 5.5-2.8 7h9c-1.5-1.5-2.8-3-2.8-7M6 21h12"/>', code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4.5l-3 15"/>', bell: '<path d="M7 12h10M4.5 8v8M7 6v12M17 6v12M19.5 8v8M2.3 10.5v3M21.7 10.5v3"/>', cards: '<rect x="8" y="3" width="11" height="15" rx="1.5"/><path d="M5 7v12.5A1.5 1.5 0 0 0 6.5 21H15M13.5 7l2.5 3.5-2.5 3.5-2.5-3.5z"/>',
  pad: '<path d="M7 7h10a5 5 0 0 1 5 5.5c0 3-.8 5.5-3 5.5-1.8 0-2.3-2.5-4-2.5H9c-1.7 0-2.2 2.5-4 2.5-2.2 0-3-2.5-3-5.5A5 5 0 0 1 7 7zM7.5 9.5v4M5.5 11.5h4M16 10.5v.1M18 12.8v.1"/>', cam: '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 10.5l6-3v9l-6-3"/>', leaf: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>', star: '<path d="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z"/>',
};
export const ICONS = Object.keys(ICON);
export const COLOURS = ['#5b3fc4', '#c02a52', '#c2410c', '#1f5fbf', '#8a6200', '#0b7a55', '#3f6273', '#a1356f', '#2f3a4a', '#0a6f86', '#a8372a', '#4a54b0'];
const icon = (k, x, y, s, c, w) => `<g transform="translate(${x} ${y}) scale(${s / 24})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ICON.star}</g>`;
const mix = (h, t, a) => '#' + [1, 3, 5].map((k) => Math.round(parseInt(h.slice(k, k + 2), 16) * (1 - a) + t * a).toString(16).padStart(2, '0')).join('');
const SHIELD = 'M60 9C49 17 33 19 14 16V68C14 101 36 120 60 131C84 120 106 101 106 68V16C87 19 71 17 60 9Z', ROUND = 'M60 14A46 46 0 1 1 59.9 14Z';
const DIV = ['M60 0V140H120V0Z', 'M0 84L60 44L120 84V140H0Z', 'M0 0H120L0 120Z', 'M0 0H120V38H0Z', 'M34 0H86V140H34Z', 'M0 72H120V140H0Z', 'M0 0L60 62L120 0Z'];
// The simple crest, for tags and lists. A shield is a part of life, a round one a hobby, a dashed one still to try.
export function chip(b, size = 22) {
  if (!b) return ''; const P = b.state ? ROUND : SHIELD, c = /^#[0-9a-f]{6}$/i.test(b.c) ? b.c : '#475569';
  const body = b.state === 'want' ? `<path d="${P}" fill="none" stroke="#7a84ad" stroke-width="7" stroke-dasharray="8 12" stroke-linecap="round"/>${icon(b.icon, 36, 36, 48, '#565f86', 2.4)}`
    : `<path d="${P}" fill="${c}" stroke="#101b4d" stroke-width="8" stroke-linejoin="round"/>${b.state ? '' : `<path d="${DIV[(b.order || 0) % 7]}" fill="${mix(c, 0, .28)}" opacity=".8" clip-path="url(#pxsh)"/><path d="${P}" fill="none" stroke="#101b4d" stroke-width="8" stroke-linejoin="round"/>`}${icon(b.icon, b.state ? 33 : 30, b.state ? 33 : 38, b.state ? 54 : 60, '#fff8e3', 2.4)}`;
  return `<svg class="j-chip" aria-hidden="true" width="${size}" height="${Math.round(size * (b.state ? 1 : 1.16))}" viewBox="0 0 120 ${b.state ? 120 : 140}">${body}</svg>`;
}
export const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><clipPath id="pxsh"><path d="${SHIELD}"/></clipPath></svg>`;
// The shield's cut-out has to sit in a part of the page that is never hidden, or chips lose their second colour.
if (typeof document !== 'undefined' && document.body) document.body.insertAdjacentHTML('afterbegin', defs);
export const hasPainting = (id) => PAINTED.has(id);
export const painted = (b) => PAINTED.has(b.id) && b.state !== 'want' && !b.flat;
// The painted crest for the big pages; a crest you made yourself has no painting and shows the simple one.
export function big(b, cls = '', full = false) {
  if (painted(b)) return `<img class="j-big ${cls}${b.state === 'resting' ? ' rest' : ''}" alt="" loading="lazy" src="crests/${b.id}${b.state || full ? '' : '-s'}.webp">`;
  return `<span class="j-big ${cls}">${chip(b, 120)}</span>`;
}
