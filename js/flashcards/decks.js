/**
 * Question decks in Firestore, in the `decks` field of kartojimo/state: the same
 * document the planner syncs, so no sign-in or extra security rules are needed.
 * A localStorage copy keeps them readable offline. Saving needs a connection.
 */
import { connect } from '../firebase.js';
import { deckId } from './format.js';

const KEY = 'flashcards-decks';
const MAX_BYTES = 900_000; // Firestore's limit per document is 1 MiB

let cached = [];
try { cached = JSON.parse(localStorage.getItem(KEY))?.decks ?? []; } catch {}

let state = { decks: cached, loading: true, error: '' };
const listeners = new Set();
let started = false;

function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach(fn => fn());
}

export const getDecks = () => state;
export function onDecks(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function receive(map = {}) {
  const decks = Object.entries(map).map(([id, d]) => ({ ...d, id }));
  try { localStorage.setItem(KEY, JSON.stringify({ decks })); } catch {}
  set({ decks, loading: false, error: '' });
}

async function open() {
  const fb = await connect();
  if (!fb) throw new Error('Add your Firebase config in js/config.js to store questions.');
  return { ...fb, ref: fb.store.doc(fb.db, 'kartojimo', 'state') };
}

export async function startDecks() {
  if (started) return;
  started = true;
  const failed = err => {
    started = false; // retried the next time the page is opened
    set({ loading: false, error: explain(err) });
  };
  try {
    const { store, ref } = await open();
    store.onSnapshot(ref, { includeMetadataChanges: true }, snap => {
      // A missing document from memory only means the server has not replied yet.
      if (!snap.exists() && snap.metadata.fromCache) return;
      receive(snap.data()?.decks);
    }, failed);
  } catch (err) {
    failed(err);
  }
}

export function explain(err) {
  if (err?.code === 'permission-denied') return 'Firestore refused access. Check your database rules (see README).';
  if (err?.code === 'unavailable') return 'No connection to Firestore. Try again when online.';
  return err?.message || 'Something went wrong.';
}

/** Read-modify-write in a transaction, so edits from another device are not lost. */
async function change(id, edit) {
  const { store, db, ref } = await open();
  let decks;
  await store.runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const data = snap.exists() ? snap.data() : {};
    decks = { ...data.decks };
    const next = edit(decks[id] ?? null);
    if (next) decks[id] = next; // an empty deck is kept; null deletes it
    else delete decks[id];
    if (new Blob([JSON.stringify({ ...data, decks })]).size > MAX_BYTES) {
      throw new Error('The database document is full. Delete some questions first.');
    }
    // Replaces only the decks field; planner data is untouched.
    tx.set(ref, { decks }, { mergeFields: ['decks'] });
  });
  receive(decks);
}

/** Creates an empty deck, or leaves an existing one as it is. Returns its id. */
export async function createDeck(subject, topic) {
  const id = deckId(subject, topic);
  await change(id, old => old ?? { subject, topic, questions: [] });
  return id;
}

/** Adds questions; ones with an id already in the topic are replaced. */
export function saveQuestions(subject, topic, questions) {
  return change(deckId(subject, topic), old => {
    const byId = new Map((old?.questions ?? []).map(q => [q.id, q]));
    for (const q of questions) byId.set(q.id, q);
    return { subject: old?.subject ?? subject, topic: old?.topic ?? topic, questions: [...byId.values()] };
  });
}

export function deleteQuestion(id, questionId) {
  return change(id, old => old && { ...old, questions: old.questions.filter(q => q.id !== questionId) });
}

export function deleteDeck(id) {
  return change(id, () => null);
}
