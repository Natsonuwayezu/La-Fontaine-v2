// Three places, each with one job:
//   sessionStorage  the session key (gone when the tab closes)
//   localStorage    small preferences only (theme)
//   IndexedDB       the school data loaded after sign-in (cleared at sign-out)
(function(){
  const S = ELF.store = {};
  const mem = new Map();

  S.token = {
    get(){ try { return sessionStorage.getItem('elf.token') || ''; } catch { return mem.get('token') || ''; } },
    set(v){ try { sessionStorage.setItem('elf.token', v); } catch { mem.set('token', v); } },
    clear(){ try { sessionStorage.removeItem('elf.token'); } catch {} mem.delete('token'); }
  };
  S.pref = {
    get(k, d){ try { const v = localStorage.getItem('elf.pref.' + k); return v == null ? d : v; } catch { return d; } },
    set(k, v){ try { localStorage.setItem('elf.pref.' + k, v); } catch {} }
  };

  let dbp = null;
  function open(){
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no idb'));
      const r = indexedDB.open('elf-v3', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }).catch(() => null);
    return dbp;
  }
  async function tx(mode, fn){
    const db = await open();
    if (!db) return fn(null);
    return new Promise((res, rej) => {
      const t = db.transaction('kv', mode); const st = t.objectStore('kv');
      const out = fn(st);
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = () => rej(t.error);
    });
  }
  S.db = {
    async get(k){ const db = await open(); if (!db) return mem.get('db:' + k); return new Promise(r => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(undefined); }); },
    async set(k, v){ const db = await open(); if (!db) { mem.set('db:' + k, v); return; } return tx('readwrite', st => { st.put(v, k); }); },
    async clear(){ for (const k of [...mem.keys()]) if (k.startsWith('db:')) mem.delete(k); const db = await open(); if (db) await tx('readwrite', st => { st.clear(); }); }
  };
})();
