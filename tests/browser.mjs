// Just enough of a browser for store.js in node: storage, an IndexedDB, and channels between tabs. One "device" at a time.
const later = (f) => setTimeout(f);
export function makeDevice() {
  const ls = new Map(), dbs = new Map();
  const d = { room: Infinity, idb: true, ls, dbs,
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => { if (String(v).length > d.room) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); ls.set(k, String(v)); }, removeItem: (k) => { ls.delete(k); } },
    indexedDB: { open: (name) => {
      const q = {};
      later(() => {
        if (!d.idb) { q.error = new Error('no database'); return q.onerror?.(); }
        const fresh = !dbs.has(name); if (fresh) dbs.set(name, {}); const stores = dbs.get(name); let shut = false;
        q.result = { createObjectStore: (s) => { stores[s] = new Map(); }, close: () => { shut = true; },
          transaction: (_n, mode) => {
            if (shut) throw Object.assign(new Error('closing'), { name: 'InvalidStateError' });
            const tx = {}; let open = 0, ended = false;
            const end = () => later(() => { if (!open && !ended) { ended = true; tx.oncomplete?.(); } });
            const ask = (f) => { const r = {}; open++; later(() => { try { r.result = f(); r.onsuccess?.(); } catch (e) { tx.error = r.error = e; r.onerror?.(); tx.onerror?.(); } open--; end(); }); return r; };
            tx.objectStore = (s) => { const m = stores[s], keys = () => [...m.keys()].sort();
              return { get: (k) => ask(() => structuredClone(m.get(k))), getAll: () => ask(() => keys().map((k) => structuredClone(m.get(k)))), getAllKeys: () => ask(keys),
                put: (v, k) => { if (mode !== 'readwrite') throw new Error('read only'); const c = structuredClone(v); return ask(() => { m.set(k, c); return k; }); } }; };
            return tx;
          } };
        if (fresh) q.onupgradeneeded?.(); q.onsuccess?.();
      });
      return q;
    } } };
  return d;
}
let lines = [];
class Channel { constructor(n) { this.n = n; lines.push(this); } postMessage(m) { const c = structuredClone(m); lines.filter((l) => l !== this && l.n === this.n).forEach((l) => later(() => lines.includes(l) && l.onmessage?.({ data: c }))); } close() { lines = lines.filter((l) => l !== this); } }
export function use(d) { for (const k of ['localStorage', 'indexedDB']) Object.defineProperty(globalThis, k, { value: d[k], configurable: true, writable: true }); }
const heard = {};
globalThis.window = globalThis; globalThis.BroadcastChannel = Channel;
globalThis.addEventListener ||= (t, f) => { (heard[t] ||= []).push(f); }; globalThis.dispatchEvent ||= (e) => { (heard[e.type] || []).forEach((f) => f(e)); return true; };
use(makeDevice());
