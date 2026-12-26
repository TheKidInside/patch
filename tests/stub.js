// Stand-in for the three Firebase modules: one signed-in user and an in-memory Firestore.
const db = window.__db = {
  'users/test': {
    habits: [{ id: 'h-journal', icon: 'J', name: 'Journal', locked: true }, { id: 'h-halt', icon: '📖', name: 'Bible Reading' }],
    logs: { '2027-01-20': { habits: { 'h-halt': 'full' }, jdi: 2 } }, journal: [], lastUpdated: 1,
  },
};
window.__writes = [];
window.confirm = () => true;   // headless: dialogs would stop the run
const listeners = {};
const copy = (v) => JSON.parse(JSON.stringify(v));
const snap = (p) => ({ exists: () => p in db, data: () => copy(db[p]), metadata: { fromCache: false } });
export const initializeApp = () => ({});
export const getFirestore = () => ({});
export const doc = (_db, ...parts) => ({ path: parts.join('/') });
export const getDoc = async (ref) => snap(ref.path);
export const setDoc = async (ref, data) => {
  if (window.__deny && ref.path.includes('/thirteen/')) throw Object.assign(new Error('denied'), { code: 'permission-denied' });
  db[ref.path] = copy(data);
  window.__writes.push(ref.path);
  (listeners[ref.path] || []).forEach((f) => setTimeout(() => f(snap(ref.path))));
};
export const runTransaction = async (_db, fn) => {
  if (window.__offline) throw Object.assign(new Error('offline'), { code: 'unavailable' });
  const writes = [];
  await fn({ get: async (ref) => snap(ref.path), set: (ref, data) => writes.push([ref, data]) });
  for (const [ref, data] of writes) await setDoc(ref, data);
};
export const onSnapshot = (ref, a, b) => {
  const next = typeof a === 'function' ? a : b;
  (listeners[ref.path] ||= []).push(next);
  setTimeout(() => next(snap(ref.path)));
  return () => { listeners[ref.path] = listeners[ref.path].filter((f) => f !== next); };
};
window.__remote = (p, data) => { db[p] = data; (listeners[p] || []).forEach((f) => f(snap(p))); };
export const getAuth = () => ({});
export class GoogleAuthProvider {}
export const signInWithPopup = async () => {};
export const signInWithRedirect = async () => {};
export const getRedirectResult = async () => null;
export const setPersistence = async () => {};
export const indexedDBLocalPersistence = {};
export const browserLocalPersistence = {};
export const onAuthStateChanged = (_a, f) => { setTimeout(() => f({ uid: 'test', displayName: 'Test', email: 't@example.com' })); };
export const signOut = async () => {};
