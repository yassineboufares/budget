// ABRIDINO storage layer.
// One IndexedDB object store ("records"); every record has {id, type, createdAt, updatedAt}.
// New modules add new `type`s without schema changes, and updatedAt makes later cloud sync possible.
// If IndexedDB is unavailable, falls back to localStorage so the app still works.
const Store = (() => {
  const DB_NAME = 'abridino', VER = 1, FALLBACK = 'abridino-fallback';
  let db = null, mem = null;

  function open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open(DB_NAME, VER);
        r.onupgradeneeded = () => {
          const d = r.result;
          if (!d.objectStoreNames.contains('records')) {
            const s = d.createObjectStore('records', { keyPath: 'id' });
            s.createIndex('type', 'type');
          }
        };
        r.onsuccess = () => { db = r.result; res(true); };
        r.onerror = () => res(false);
        r.onblocked = () => res(false);
      } catch (e) { res(false); }
    });
  }
  const memLoad = () => { try { mem = JSON.parse(localStorage.getItem(FALLBACK) || '{}'); } catch (e) { mem = {}; } };
  const memSave = () => { try { localStorage.setItem(FALLBACK, JSON.stringify(mem)); } catch (e) {} };
  const tx = (mode, fn) => new Promise((res, rej) => {
    const t = db.transaction('records', mode), s = t.objectStore('records');
    const out = fn(s);
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });

  return {
    backend: 'none',
    async init() {
      if (await open()) this.backend = 'indexeddb';
      else { memLoad(); this.backend = 'localstorage'; }
      try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
    },
    async all() {
      if (db) return tx('readonly', s => s.getAll());
      return Object.values(mem);
    },
    async put(rec) {
      const now = Date.now();
      rec.createdAt = rec.createdAt || now;
      rec.updatedAt = now;
      if (db) await tx('readwrite', s => { s.put(rec); });
      else { mem[rec.id] = rec; memSave(); }
      return rec;
    },
    async putMany(recs) {
      if (db) await tx('readwrite', s => { recs.forEach(r => s.put(r)); });
      else { recs.forEach(r => mem[r.id] = r); memSave(); }
    },
    async del(id) {
      if (db) await tx('readwrite', s => { s.delete(id); });
      else { delete mem[id]; memSave(); }
    },
    uid(p) { return (p || 'r') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  };
})();
