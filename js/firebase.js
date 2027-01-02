/** One shared Firebase connection (app, auth, Firestore) for the flashcards. */
import { firebaseConfig } from './config.js';

let connecting = null;

/** Resolves to null when Firebase is not configured. A failure is retried next time. */
export function connect() {
  if (!firebaseConfig) return Promise.resolve(null);
  connecting ??= (async () => {
    const url = n => `https://www.gstatic.com/firebasejs/12.0.0/firebase-${n}.js`;
    const [app, auth, store] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(url(n))));
    const fb = app.getApps().length ? app.getApp() : app.initializeApp(firebaseConfig);
    return { auth, store, session: auth.getAuth(fb), db: store.getFirestore(fb) };
  })().catch(e => { connecting = null; throw e; });
  return connecting;
}
