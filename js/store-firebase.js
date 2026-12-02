// Firestore 저장소 어댑터. data.js가 쓰는 7가지 기본 동작만 제공한다.
import { firebaseConfig, FIREBASE_VERSION as V } from './config.js';

export async function create() {
  const base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, fs, { getAuth, signInAnonymously }] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-firestore.js'),
    import(base + 'firebase-auth.js')
  ]);
  const app = initializeApp(firebaseConfig);
  await signInAnonymously(getAuth(app));
  const db = fs.getFirestore(app);
  const ref = path => fs.doc(db, path);
  const rows = snap => snap.docs.map(d => ({ ...d.data(), id: d.id }));

  return {
    watchDoc(path, cb, onErr) {
      return fs.onSnapshot(ref(path), s => cb(s.exists() ? s.data() : null), onErr);
    },
    async getDoc(path) {
      const s = await fs.getDoc(ref(path));
      return s.exists() ? s.data() : null;
    },
    setDoc(path, data) { return fs.setDoc(ref(path), data); },
    // fn은 읽기를 모두 끝낸 뒤에 쓰기를 해야 한다(Firestore 트랜잭션 규칙).
    runTx(fn) {
      return fs.runTransaction(db, t => fn({
        get: async path => { const s = await t.get(ref(path)); return s.exists() ? s.data() : null; },
        set: (path, data) => { t.set(ref(path), data); }
      }));
    },
    async queryEq(col, field, value) {
      return rows(await fs.getDocs(fs.query(fs.collection(db, col), fs.where(field, '==', value))));
    },
    async getAll(col) { return rows(await fs.getDocs(fs.collection(db, col))); },
    async deleteAll(col) {
      const snap = await fs.getDocs(fs.collection(db, col));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = fs.writeBatch(db);
        snap.docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
    }
  };
}
