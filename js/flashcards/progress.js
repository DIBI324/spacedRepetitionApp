/** Flashcard progress: localStorage, synced to the `progress` field of kartojimo/state. No sign-in. */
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
  const failed = () => status('Sync failed. Progress is saved on this device.');
  try {
    const fb = await connect();
    if (!fb) return status('Progress is saved on this device');
    const { store, db } = fb;
    const ref = store.doc(db, 'kartojimo', 'state');
    push = progress => store.setDoc(ref, { progress }, { merge: true }).catch(failed);
    store.onSnapshot(ref, snap => {
      const remote = snap.data()?.progress || {};
      for (const [id, r] of Object.entries(remote)) {
        if (!data[id] || r.t > data[id].t) data[id] = r;
      }
      persist();
      // Send up anything recorded here that the database does not have yet.
      const newer = Object.entries(data).filter(([id, l]) => !remote[id] || l.t > remote[id].t);
      if (newer.length) push(Object.fromEntries(newer));
      status('Sync on');
      changed();
    }, failed);
  } catch {
    status('Offline: saving on this device');
  }
}
