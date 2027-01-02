/** Flashcard progress: localStorage plus optional Firebase sync. */
import { connect } from '../firebase.js';

const KEY = 'flashcards-progress';
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

const persist = () => {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
};

let push = () => {};

export const isWrong = id => data[id]?.ok === false;

export function record(id, ok) {
  data[id] = { ok, t: Date.now() };
  persist();
  push({ [id]: data[id] });
}

export async function startSync(status, changed) {
  try {
    const fb = await connect();
    if (!fb) return status('Progress is saved on this device');
    const { auth, store, session, db } = fb;
    const failed = () => status('Sync failed. Reload to retry.');
    let stop;

    auth.onAuthStateChanged(session, user => {
      stop?.();
      push = () => {};
      if (!user) {
        return status('', 'Sign in to sync progress', () =>
          auth.signInWithPopup(session, new auth.GoogleAuthProvider()).catch(failed));
      }
      const ref = store.doc(db, 'users', user.uid);
      push = p => store.setDoc(ref, { p }, { merge: true }).catch(failed);
      stop = store.onSnapshot(ref, snap => {
        const remote = snap.data()?.p || {};
        for (const [id, r] of Object.entries(remote)) {
          if (!data[id] || r.t > data[id].t) data[id] = r;
        }
        persist();
        const newer = Object.entries(data).filter(([id, l]) => !remote[id] || l.t > remote[id].t);
        if (newer.length) push(Object.fromEntries(newer));
        status('Sync on');
        changed();
      }, failed);
    });
  } catch {
    status('Offline: saving on this device');
  }
}
