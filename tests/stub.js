// Stand-in for the three Firebase modules: one signed-in user and an in-memory Firestore with records and collections.
// window.__db      every record by path          window.__writes   the paths written, in order
// window.__offline writes, reads and new listeners wait; __online() sends what they missed
// window.__deny    the 13-week record refuses     window.__denyCards   the new collections refuse
// window.__remote(path, data)  another device wrote this
export class Timestamp {
  constructor(ms) { this.ms = ms; }
  toMillis() { return this.ms; }
  static fromMillis(ms) { return new Timestamp(ms); }
  static now() { return new Timestamp(Date.now()); }
}
const NOW = { _now: true };
export const serverTimestamp = () => NOW;
let clock = 0;
const tick = () => new Timestamp(clock = Math.max(clock + 1, Date.now()));       // the server's clock, never twice the same
// Like Firestore: no undefined, no list inside a list, times stay times.
function copy(v, at, inList) {
  if (v === undefined) throw Object.assign(new Error('Unsupported field value: undefined' + (at ? ' at ' + at : '')), { code: 'invalid-argument' });
  if (v === NOW) return tick();
  if (v instanceof Timestamp || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) { if (inList) throw Object.assign(new Error('Nested arrays are not supported at ' + at), { code: 'invalid-argument' }); return v.map((x, i) => copy(x, at + '.' + i, true)); }
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x, at + '.' + k)]));
}
const db = window.__db = {
  'users/test': {
    habits: [{ id: 'h-journal', icon: 'J', name: 'Journal', locked: true }, { id: 'h-halt', icon: '📖', name: 'Bible Reading' }],
    logs: { '2027-01-20': { habits: { 'h-halt': 'full' }, jdi: 2 } }, journal: [], lastUpdated: 1,
  },
};
window.__writes = [];
window.confirm = () => true;   // headless: dialogs would stop the run
const CARDS = /^users\/[^/]+\/(journal|crests|goals|visions|decisions|tags|ratings|photos)\//;
const off = () => Object.assign(new Error('offline'), { code: 'unavailable' });
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
const snap = (p) => ({ id: p.split('/').pop(), exists: () => p in db, data: () => (p in db ? copy(db[p], p) : undefined), metadata: { fromCache: false } });
const listeners = new Set();     // { path, next } for a record, { col, wheres, seen, next } for a collection

export const initializeApp = () => ({});
export const getFirestore = () => ({});
export const doc = (at, ...parts) => ({ path: [at?.path, ...parts].filter(Boolean).join('/') });
export const collection = (at, ...parts) => ({ col: [at?.path, ...parts].filter(Boolean).join('/'), wheres: [] });
export const where = (field, op, value) => ({ field, op, value });
export const query = (c, ...wheres) => ({ col: c.col, wheres: [...c.wheres, ...wheres] });
const val = (v) => (v instanceof Timestamp ? v.ms : v);
const OPS = { '>': (a, b) => a > b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '==': (a, b) => a === b };
const inIt = (q, p) => p.startsWith(q.col + '/') && !p.slice(q.col.length + 1).includes('/')
  && q.wheres.every((w) => db[p][w.field] !== undefined && (db[p][w.field] instanceof Timestamp) === (w.value instanceof Timestamp) && OPS[w.op](val(db[p][w.field]), val(w.value)));
const rows = (q) => Object.keys(db).filter((p) => inIt(q, p));

function tell(l, first) {
  if (!listeners.has(l)) return;
  if (l.path) return l.next(snap(l.path));
  const now = new Map(rows(l).map((p) => [p, db[p]])), ch = [];
  for (const [p, r] of now) if (l.seen.get(p) !== r) ch.push({ type: l.seen.has(p) ? 'modified' : 'added', doc: snap(p) });
  for (const p of l.seen.keys()) if (!now.has(p)) ch.push({ type: 'removed', doc: snap(p) });
  l.seen = now;
  if (first || ch.length) l.next({ docs: [...now.keys()].map(snap), size: now.size, empty: !now.size, docChanges: () => ch, metadata: { fromCache: false } });
}
const told = (p) => [...listeners].filter((l) => l.path === p || (l.col && p.startsWith(l.col + '/')));

export const getDoc = async (ref) => { if (window.__offline) throw off(); return snap(ref.path); };
export const getDocs = async (q) => { if (window.__offline) throw off(); const d = rows(q).map(snap); return { docs: d, size: d.length, empty: !d.length }; };
export const setDoc = async (ref, data) => {
  if (window.__deny && ref.path.includes('/thirteen/')) throw denied();
  if (window.__denyCards && CARDS.test(ref.path)) throw denied();
  db[ref.path] = copy(data, ref.path);
  if (JSON.stringify(db[ref.path]).length > 1048576) throw Object.assign(new Error('too large'), { code: 'invalid-argument' });
  window.__writes.push(ref.path);
  told(ref.path).forEach((l) => setTimeout(() => tell(l)));
};
export const runTransaction = async (_db, fn) => {
  if (window.__offline) throw off();
  const writes = [];
  const out = await fn({ get: async (ref) => { if (writes.length) throw new Error('Firestore transactions require all reads before all writes.'); return snap(ref.path); }, set: (ref, data) => { writes.push([ref, data]); } });
  if (window.__offline) throw off();
  for (const [ref, data] of writes) await setDoc(ref, data);
  return out;
};
export const onSnapshot = (ref, a, b, c) => {
  const next = typeof a === 'function' ? a : b, fail = typeof a === 'function' ? b : c;
  const l = ref.path ? { path: ref.path, next } : { col: ref.col, wheres: ref.wheres, seen: new Map(), next };
  listeners.add(l);
  const start = () => {
    if (!listeners.has(l)) return;
    if (window.__denyCards && CARDS.test((ref.path || ref.col) + '/')) { listeners.delete(l); return fail?.(denied()); }
    if (window.__offline) {                       // what Firestore says with nothing cached: empty, and from the cache
      l.late = true;
      return next(ref.path ? { id: '', exists: () => false, data: () => undefined, metadata: { fromCache: true } } : { docs: [], size: 0, empty: true, docChanges: () => [], metadata: { fromCache: true } });
    }
    tell(l, true);
  };
  setTimeout(start);
  return () => { listeners.delete(l); };
};
window.addEventListener('online', () => { if (!window.__offline) listeners.forEach((l) => { if (l.late) { l.late = false; tell(l, true); } }); });
window.__online = () => { window.__offline = false; window.dispatchEvent(new Event('online')); };
window.__remote = (p, data) => {
  db[p] = CARDS.test(p) ? { ...data, id: p.split('/').pop(), u: data.u ?? Date.now(), at: tick() } : data;
  told(p).forEach((l) => tell(l));
};

export const getAuth = () => ({});
export class GoogleAuthProvider {}
export const signInWithPopup = async () => {};
export const signInWithRedirect = async () => {};
export const getRedirectResult = async () => null;
export const setPersistence = async () => {};
export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
let onUser = null;
export const onAuthStateChanged = (_a, f) => { onUser = f; const uid = window.__uid ?? 'test'; setTimeout(() => f(uid ? { uid, displayName: 'Test', email: 't@example.com' } : null)); };
export const signOut = async () => { onUser?.(null); };
window.__signIn = (uid) => onUser?.(uid ? { uid, displayName: 'Test ' + uid, email: uid + '@example.com' } : null);
