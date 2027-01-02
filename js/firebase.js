/** One shared Firebase connection (app and Firestore) for the flashcards. */
import { firebaseConfig } from './config.js';

let connecting = null;

/** Resolves to null when Firebase is not configured. A failure is retried next time. */
export function connect() {
  if (!firebaseConfig) return Promise.resolve(null);
  connecting ??= (async () => {
    const url = n => `https://www.gstatic.com/firebasejs/12.0.0/firebase-${n}.js`;
    const [app, store] = await Promise.all(['app', 'firestore'].map(n => import(url(n))));
    const fb = app.getApps().length ? app.getApp() : app.initializeApp(firebaseConfig);
    return { store, db: store.getFirestore(fb) };
  })().catch(e => { connecting = null; throw e; });
  return connecting;
}
