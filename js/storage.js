/**
 * Cloud-first persistence (Firestore) with localStorage as backup/offline fallback.
 * Reads/writes the single document: kartojimo/state
 */
import { DEFAULT_SETTINGS } from './planner.js';
import { createInitialMemoryState } from './fsrs.js';
import { todayStr } from './dateUtils.js';
import { firebaseConfig } from './config.js';

const STORAGE_KEY = 'srs-studio-data';
const CURRENT_VERSION = 1;
const COLLECTION = 'kartojimo';
const DOC_ID = 'state';

let firestoreApi = null;
let firestoreRef = null;
let initPromise = null;
let unsubscribe = null;

export function defaultAppData() {
  return {
    version: CURRENT_VERSION,
    topics: [],
    holidayTopics: [],
    settings: { ...DEFAULT_SETTINGS, unavailableDays: [] },
  };
}

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && x.id && typeof x.name === 'string') : []);

function normalize(parsed) {
  if (!parsed || typeof parsed !== 'object') return defaultAppData();
  return {
    version: CURRENT_VERSION,
    topics: list(parsed.topics).map((t) => ({
      subject: '', notes: '', importance: 3, scheduledDate: null, pinned: false,
      ...t,
      memory: { ...createInitialMemoryState(), ...t.memory },
    })),
    holidayTopics: list(parsed.holidayTopics),
    settings: { ...DEFAULT_SETTINGS, unavailableDays: [], ...parsed.settings },
  };
}

async function ensureFirestore() {
  if (!firebaseConfig) return null;
  if (firestoreRef && firestoreApi) return { api: firestoreApi, ref: firestoreRef };
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const base = 'https://www.gstatic.com/firebasejs/12.0.0';
        const [appMod, fsMod] = await Promise.all([
          import(`${base}/firebase-app.js`),
          import(`${base}/firebase-firestore.js`),
        ]);
        const app = appMod.getApps().length
          ? appMod.getApp()
          : appMod.initializeApp(firebaseConfig);
        const db = fsMod.getFirestore(app);
        firestoreApi = fsMod;
        firestoreRef = fsMod.doc(db, COLLECTION, DOC_ID);
        return { api: firestoreApi, ref: firestoreRef };
      } catch (err) {
        console.warn('[storage] Firestore unavailable, using localStorage backup.', err);
        return null;
      }
    })();
  }
  return initPromise;
}

function loadLocal() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultAppData();
    return normalize(JSON.parse(raw));
  } catch {
    try { if (raw) localStorage.setItem(`${STORAGE_KEY}-corrupt`, raw); } catch {}
    return defaultAppData();
  }
}

function saveLocal(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable: fail silently.
  }
}

/** Synchronous initial load from localStorage so the UI renders immediately. */
export function loadData() {
  return loadLocal();
}

/**
 * Connect to Firestore, load kartojimo/state (falling back to localStorage),
 * and keep listening for changes from other devices.
 */
export async function initCloudSync(onRemoteData) {
  const fs = await ensureFirestore();
  if (!fs) return false;

  const { api, ref } = fs;
  try {
    const snap = await api.getDoc(ref);
    if (snap.exists() && snap.data().topics) {
      const remote = normalize(snap.data());
      saveLocal(remote);
      onRemoteData?.(remote);
    } else {
      // Seed Firestore on first run with whatever is currently in localStorage.
      const local = loadLocal();
      await api.setDoc(ref, { ...local, updatedAt: Date.now() }, { merge: true });
    }
  } catch (err) {
    console.warn('[storage] Could not fetch from Firestore, keeping localStorage data.', err);
    return false;
  }

  unsubscribe?.();
  unsubscribe = api.onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists() || !snap.data().topics) return;
      const remote = normalize(snap.data());
      saveLocal(remote);
      onRemoteData?.(remote);
    },
    (err) => console.warn('[storage] Firestore listener error:', err)
  );
  return true;
}

/** Save to localStorage immediately as backup, and mirror to Firestore. */
export function saveData(data) {
  saveLocal(data);
  if (!firebaseConfig) return;
  ensureFirestore().then((fs) => {
    if (!fs) return;
    fs.api.setDoc(fs.ref, { ...data, updatedAt: Date.now() }, { merge: true }).catch((err) => {
      console.warn('[storage] Firestore save failed; saved to localStorage backup.', err);
    });
  });
}

export function exportData(data) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `srs-studio-backup-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.topics) || !parsed.settings) {
          reject(new Error('Invalid backup file: missing required fields.'));
          return;
        }
        resolve(normalize(parsed));
      } catch {
        reject(new Error('Could not parse the file. Make sure it is a valid JSON backup.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsText(file);
  });
}