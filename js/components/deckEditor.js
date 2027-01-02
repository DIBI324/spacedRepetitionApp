/** Dialogs for adding, editing, uploading and deleting questions. */
import { el, field } from '../dom.js';
import { openModal } from '../modal.js';
import { TYPES, parseFile, buildQuestion, deckId } from '../flashcards/format.js';
import { getDecks, createDeck, saveQuestions, deleteQuestion, deleteDeck, explain } from '../flashcards/decks.js';

const button = (label, onclick, cls = 'btn-secondary') =>
  el('button', { class: `btn ${cls}`, type: 'button', onclick }, label);
const input = value => el('input', { class: 'input', type: 'text', value: value ?? '' });
const area = (value, rows = 2) => el('textarea', { class: 'input', rows, value: value ?? '' });

/** Runs a save, showing progress and any failure inside the dialog. */
async function run(btn, message, work) {
  btn.disabled = true;
  message.textContent = 'Saving…';
  try {
    await work();
    return true;
  } catch (e) {
    message.textContent = explain(e);
    btn.disabled = false;
    return false;
  }
}

/** The add/edit form, shown inside the deck dialog. `done` returns to the question list. */
function questionForm(deck, question, done) {
  // Only an existing question can be moved, so the choice of deck is shown when editing.
  const place = el('select', { class: 'input' },
    ...getDecks().decks.map(d => el('option', { value: d.id }, `${d.subject} / ${d.topic}`)));
  place.value = deck.id;
  const type = el('select', { class: 'input', onchange: () => draw() },
    ...Object.entries(TYPES).map(([value, label]) => el('option', { value }, label)));
  type.value = question?.type ?? 'flip';
  const q = area(question?.q, 3);
  const answer = area(question && question.type !== 'choice' ? [question.a].flat().join('\n') : '');
  const explanation = area(question?.explain);
  const image = input(question?.image);
  const optionList = el('div', { class: 'stack-sm' });
  const answerBox = el('div');
  const message = el('p', { class: 'warn-text', role: 'status' });

  function addOption(value = '', correct = false) {
    const row = el('div', { class: 'option-row' },
      el('input', { type: 'radio', name: 'correct', checked: correct, ariaLabel: 'Correct option' }),
      el('input', { type: 'text', class: 'input', value, ariaLabel: 'Option text' }),
      button('Remove', () => row.remove(), 'btn-ghost btn-sm'));
    optionList.append(row);
  }
  if (question?.options) question.options.forEach(o => addOption(o, o === question.a));
  else for (let i = 0; i < 4; i++) addOption('', i === 0);

  function draw() {
    answerBox.replaceChildren(type.value === 'choice'
      ? field('Options (select the correct one)', optionList, button('Add option', () => addOption(), 'btn-ghost btn-sm'))
      : field(type.value === 'flip' ? 'Answer' : 'Answer (one per line if there are several)', answer));
    q.placeholder = type.value === 'blank' ? 'Use ___ for the gap' : '';
  }

  const save = button(question ? 'Save changes' : 'Save question', async () => {
    const into = getDecks().decks.find(d => d.id === place.value);
    if (!into) { message.textContent = 'That deck no longer exists.'; return; }
    const { subject: s, topic: t } = into;
    let a = answer.value.split('\n');
    let options;
    if (type.value === 'flip') a = answer.value;
    if (type.value === 'choice') {
      const rows = [...optionList.children].map(r => ({
        correct: r.children[0].checked, text: r.children[1].value.trim(),
      })).filter(r => r.text);
      options = rows.map(r => r.text);
      a = rows.filter(r => r.correct).map(r => r.text);
    }
    const built = buildQuestion({
      id: question?.id, type: type.value, q: q.value, a, options,
      explain: explanation.value, image: image.value, alt: question?.alt,
    }, s, t);
    if (built.error) { message.textContent = built.error; return; }
    const target = into.id;
    const exists = into.questions.some(x => x.id === built.question.id && x.id !== question?.id);
    if (exists) { message.textContent = 'This deck already has that question.'; return; }
    const ok = await run(save, message, async () => {
      await saveQuestions(s, t, [built.question]);
      // Moved to another topic: remove the original only after the copy is saved.
      if (question && target !== deck.id) await deleteQuestion(deck.id, question.id);
    });
    if (!ok) return;
    if (question) return done();
    // Stay open so several questions can be added in a row.
    for (const box of [q, answer, explanation, image]) box.value = '';
    optionList.replaceChildren();
    for (let i = 0; i < 4; i++) addOption('', i === 0);
    save.disabled = false;
    message.textContent = 'Saved. Add the next one, or go back to the deck.';
    q.focus();
  }, 'btn-primary');

  draw();
  return el('div', { class: 'form-stack' },
    button('← Back to deck', done, 'btn-ghost btn-sm'),
    question ? field('Deck', place) : null,
    field('Type', type), field('Question', q), answerBox,
    field('Explanation (optional)', explanation), field('Image link (optional, https://)', image),
    message, save);
}

export function openImport() {
  const { content } = openModal({ title: 'Upload questions' });
  const preview = el('div', { class: 'form-stack' });

  const picker = el('input', {
    type: 'file', class: 'input', accept: '.txt,.md,.json', ariaLabel: 'Question file',
    onchange: async () => {
      const file = picker.files[0];
      if (!file) return;
      const { decks, errors } = parseFile(await file.text());
      picker.value = ''; // lets the same file be picked again after fixing it
      if (errors.length) {
        return preview.replaceChildren(
          el('p', { class: 'warn-text' }, `Nothing was saved. Fix these in ${file.name}:`),
          el('ul', { class: 'error-list' }, errors.slice(0, 20).map(e => el('li', {}, e))),
          errors.length > 20 ? el('p', { class: 'muted' }, `…and ${errors.length - 20} more`) : null);
      }
      const total = decks.reduce((n, d) => n + d.questions.length, 0);
      const message = el('p', { class: 'warn-text', role: 'status' });
      const save = button(`Save ${total} questions`, async () => {
        const ok = await run(save, message, async () => {
          for (const d of decks) await saveQuestions(d.subject, d.topic, d.questions);
        });
        if (ok) { save.remove(); message.textContent = `Saved ${total} questions.`; }
        else message.textContent += ' Uploading the same file again is safe.';
      }, 'btn-primary');
      preview.replaceChildren(
        el('ul', { class: 'error-list' }, decks.map(d =>
          el('li', {}, `${d.subject} / ${d.topic}: ${d.questions.length}`))),
        save, message);
    },
  });

  content.append(el('div', { class: 'form-stack' },
    el('p', { class: 'muted' }, 'A .txt, .md or .json file written as described in QUESTIONS_FORMAT.md. Uploading a question again updates it.'),
    picker, preview));
}

export function openNewDeck() {
  const { content, close } = openModal({ title: 'New deck' });
  const topic = input();
  topic.setAttribute('list', 'topic-names');
  const name = input();
  const message = el('p', { class: 'warn-text', role: 'status' });
  const create = button('Create deck', async () => {
    const t = topic.value.trim();
    const d = name.value.trim();
    if (!t || !d) { message.textContent = 'Fill in the topic and the deck name.'; return; }
    let id;
    if (!await run(create, message, async () => { id = await createDeck(t, d); })) return;
    close();
    openDeck(id);
  }, 'btn-primary');
  const existing = [...new Set(getDecks().decks.map(d => d.subject))];
  content.append(el('div', { class: 'form-stack' },
    field('Topic (pick an existing one or type a new one)', topic),
    el('datalist', { id: 'topic-names' }, existing.map(v => el('option', { value: v }))),
    field('Deck name', name), message, create));
}

export function openDeck(id) {
  const first = getDecks().decks.find(d => d.id === id);
  if (!first) return;
  const { content, close } = openModal({ title: `${first.subject} / ${first.topic}` });

  function list() {
    const deck = getDecks().decks.find(d => d.id === id);
    if (!deck) return close();
    const message = el('p', { class: 'warn-text', role: 'status' });
    const show = question => content.replaceChildren(questionForm(deck, question, list));

    const confirmThen = (btn, prompt, work, after) => {
      btn.onclick = async () => {
        if (confirm(prompt) && await run(btn, message, work)) after();
      };
      return btn;
    };

    content.replaceChildren(el('div', { class: 'form-stack' },
      button('Add question', () => show(null), 'btn-primary'),
      deck.questions.length ? null : el('p', { class: 'muted' }, 'This deck is empty.'),
      ...deck.questions.map(q => el('div', { class: 'q-row' },
        el('div', { class: 'grow' }, el('div', {}, q.q), el('div', { class: 'hint' }, TYPES[q.type] ?? q.type)),
        button('Edit', () => show(q), 'btn-sm'),
        confirmThen(button('Delete', null, 'btn-ghost btn-sm'),
          'Delete this question?', () => deleteQuestion(id, q.id), list))),
      message,
      confirmThen(button('Delete whole deck', null, 'btn-danger'),
        `Delete the deck "${deck.topic}" and all its questions?`, () => deleteDeck(id), close)));
  }

  list();
}
