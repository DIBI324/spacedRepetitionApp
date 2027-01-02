# SRS Studio
Run from a local server (ES modules do not load from a double-clicked file):

    python3 -m http.server 8000   # then open http://localhost:8000

Sync: put your Firebase config in `js/config.js`.

## Flashcard questions
On the Flashcards page use **Add question** or **Upload file**. File syntax:
[QUESTIONS_FORMAT.md](QUESTIONS_FORMAT.md).

Questions are stored in Firestore, in the `decks` field of `kartojimo/state`, and
sync without sign-in. Anyone who has your Firebase config can read and change
them. Signing in with Google only syncs which cards you got wrong.

If saving is refused, your Firestore rules must allow read and write on
`kartojimo/state`.
