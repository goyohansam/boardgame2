// 연습 모드(?demo) 저장소. 이 브라우저 안에만 저장되고 Firebase에는 아무것도 보내지 않는다.
const KEY = 'bg_demo_store';
const clone = x => (x == null ? null : JSON.parse(JSON.stringify(x)));

export async function create() {
  let docs = {};
  try { docs = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { docs = {}; }
  const watchers = {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(docs)); } catch { /* 저장 공간이 없어도 계속 동작 */ } };
  const notify = path => (watchers[path] || []).forEach(cb => cb(clone(docs[path])));
  const inCol = col => Object.keys(docs).filter(p => p.startsWith(col + '/'));
  const row = p => ({ ...clone(docs[p]), id: p.split('/')[1] });

  return {
    watchDoc(path, cb) {
      (watchers[path] = watchers[path] || []).push(cb);
      queueMicrotask(() => cb(clone(docs[path])));
      return () => { watchers[path] = watchers[path].filter(x => x !== cb); };
    },
    async getDoc(path) { return clone(docs[path]); },
    async setDoc(path, data) { docs[path] = clone(data); save(); notify(path); },
    async runTx(fn) {
      const writes = [];
      const res = await fn({
        get: async path => clone(docs[path]),
        set: (path, data) => { writes.push([path, clone(data)]); }
      });
      writes.forEach(([p, d]) => { docs[p] = d; });
      save();
      writes.forEach(([p]) => notify(p));
      return res;
    },
    async queryEq(col, field, value) { return inCol(col).map(row).filter(r => r[field] === value); },
    async getAll(col) { return inCol(col).map(row); },
    async deleteAll(col) { inCol(col).forEach(p => { delete docs[p]; }); save(); }
  };
}
