// The journal's rules, no screens and no storage. An entry:
// { id, date, k: kind, title, text, crests: [ids], star, ans: date answered, photo, t: when written, was: { prompt, tags: [{label, category}], exported } }
import { text } from './cards.js';
export const KINDS = { journal: ['Journal', 'Journal'], memory: ['Memory', 'Memories'], gratitude: ['Gratitude', 'Gratitude'], prayer: ['Prayer', 'Prayers'] };
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v), str = (v) => (typeof v === 'string' ? v : '');

// An entry from the old journal. Its stamp is the time it was written, so any later change to the copy wins.
export function fromOld(e) {
  const t = Number(e.timestamp) || Number(/^j(\d{12,})/.exec(e.id || '')?.[1]) || 1, tags = [];
  const base = e.tag || str(e.tagLabel).replace(/^\[|\]$/g, ''); if (base) tags.push({ label: String(base), category: 'tags' });
  for (const x of Array.isArray(e.customTags) ? e.customTags : []) if (x && x.label) tags.push({ label: String(x.label), category: String(x.category || 'tags') });
  const day = new Date(t), date = isDate(e.date) ? e.date : `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  const was = { ...(str(e.prompt) ? { prompt: e.prompt } : {}), ...(tags.length ? { tags } : {}), ...(e.exported ? { exported: true } : {}) };
  // The old journal made a title from the first words when none was typed. Shown twice it is only noise.
  const content = str(e.content), title = str(e.title), auto = title.replace(/\.\.\.$/, '');
  const made = !!content && (title === 'Untitled entry' || content.trim().split(/\s+/).join(' ').startsWith(auto.split(/\s+/).join(' ')));
  return { id: String(e.id), date, k: 'journal', title: made ? '' : title, text: content, crests: [], t, u: t, ...(made && title ? { was: { ...was, title } } : Object.keys(was).length ? { was } : {}) };
}
// What this device wrote to the old list and never sent: its list now, against the last one it and the account agreed on.
export function oldUnsent(base, mine) {
  const was = new Map((base || []).map((e) => [e.id, e])), now = new Map((mine || []).map((e) => [e.id, e]));
  return {
    added: (mine || []).filter((e) => !was.has(e.id)),
    edited: base ? (mine || []).filter((e) => was.has(e.id) && text(was.get(e.id)) !== text(e)) : [],
    deleted: base ? [...was.keys()].filter((id) => !now.has(id)) : [],
  };
}
// Copies the old list, which is never changed. Then this device's unsent changes go on top, once.
// old = the list in the account; left = what oldUnsent() found on this device, or null when that is done.
export async function moveOld(cards, old, left, now = Date.now) {
  for (const e of old || []) if (e?.id && !cards.has('journal', String(e.id))) await cards.create('journal', String(e.id), fromOld(e));
  if (!left) return;
  for (const e of left.added || []) if (e?.id) await cards.create('journal', String(e.id), fromOld(e));
  for (const e of left.edited || []) { const cur = cards.raw('journal', e.id); if (cur?.gone) continue; const { u, crests, k, ...o } = fromOld(e); await cards.put('journal', e.id, o, { stamp: Math.max(now(), (cur?.u || 0) + 1) }); }
  for (const id of left.deleted || []) if (cards.has('journal', id)) await cards.put('journal', id, { gone: true });
}
// Before the copy counts as done: every old entry has its record. An old window may still change its own copy; the one here has moved on.
export function allThere(cards, old) {
  return (old || []).filter((e) => e?.id).every((e) => cards.has('journal', String(e.id)));
}

// ── offers: never decisions ──
export const addDays = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'linggo', 'lunes', 'martes', 'miyerkules', 'huwebes', 'biyernes', 'sabado'];
export function dayHeard(t, today) {
  if (/\b(yesterday|kahapon)\b/i.test(t)) return addDays(today, -1);
  const m = new RegExp(`\\b(?:last|on|noong(?: nakaraang)?) (${DAYS.join('|')})\\b`, 'i').exec(t); if (!m) return '';
  const w = new Date(today + 'T12:00:00').getDay(); return addDays(today, -((w - (DAYS.indexOf(m[1].toLowerCase()) % 7) + 7) % 7 || 7));
}
export function kindHeard(t) {
  return /\b(thank(s|ful|\s+you)?|grateful|salamat)\b/i.test(t) ? 'gratitude' : /\b(lord|pray(ing|er)?|panginoon|dalangin)\b/i.test(t) ? 'prayer' : /\b(remember|never forget|first time|naalala)\b/i.test(t) ? 'memory' : '';
}
const safe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function crestsHeard(t, crests) {
  return crests.filter((c) => { const w = [c.n, ...(c.words || [])].map((x) => str(x).trim()).filter(Boolean); return w.length && new RegExp(`(?<![\\p{L}\\p{N}])(${w.map(safe).join('|')})(?![\\p{L}\\p{N}])`, 'iu').test(t); }).map((c) => c.id);
}
// ── finding ──
export function find(entries, { q = '', kind = 'all', crest = '', star = false } = {}, nameOf = () => '') {
  const words = q.trim().toLowerCase();
  return entries.filter((e) => (kind === 'all' || e.k === kind) && (!crest || (e.crests || []).includes(crest)) && (!star || e.star) && (!words || haystack(e, nameOf).includes(words)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)));
}
const hay = new WeakMap();                                             // an entry's own words, made once: a changed entry is a new object
const words1 = (e) => { let w = hay.get(e); if (!w) hay.set(e, w = [e.title, e.text, ...(KINDS[e.k] || []), ...(e.was?.tags || []).map((x) => x.label), e.was?.prompt, new Date(e.date + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' ').toLowerCase()); return w; };
const haystack = (e, nameOf) => words1(e) + ' ' + (e.crests || []).map(nameOf).join(' ').toLowerCase();
// First line becomes the title once there is a second.
export function split(raw) { const s = raw.trim(), i = s.indexOf('\n'); return i > 0 ? { title: s.slice(0, i).trim(), text: s.slice(i).trim() } : { title: '', text: s }; }
export const join = (e) => (e.title ? e.title + '\n' : '') + (e.text || '');
