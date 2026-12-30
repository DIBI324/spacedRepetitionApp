/** Local-first persistence: one JSON blob in localStorage, plus JSON export/import. */
import { DEFAULT_SETTINGS } from './planner.js';
import { createInitialMemoryState } from './fsrs.js';
import { todayStr } from './dateUtils.js';

const STORAGE_KEY = 'srs-studio-data';
const CURRENT_VERSION = 1;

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

export function loadData() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultAppData();
    return normalize(JSON.parse(raw));
  } catch {
    // Keep a copy of unreadable data before the next save overwrites it.
    try { if (raw) localStorage.setItem(`${STORAGE_KEY}-corrupt`, raw); } catch {}
    return defaultAppData();
  }
}

export function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or unavailable: fail silently, as before.
  }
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
