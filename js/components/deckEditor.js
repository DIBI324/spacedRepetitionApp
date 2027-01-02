/** Dialogs for adding, editing, uploading and deleting questions. */
import { el, field } from '../dom.js';
import { openModal } from '../modal.js';
import { TYPES, parseFile, buildQuestion, deckId } from '../flashcards/format.js';
import { getDecks, saveQuestions, deleteQuestion, deleteDeck, explain } from '../flashcards/decks.js';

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

export function openQuestionEditor(deck = null, question = null) {
  const { content, close } = openModal({ title: question ? 'Edit question' : 'Add question' });
  const subject = input(deck?.subject);
  const topic = input(deck?.topic);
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
    const s = subject.value.trim();
    const t = topic.value.trim();
    if (!s || !t) { message.textContent = 'Fill in the subject and topic.'; return; }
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
    const target = deckId(s, t);
    const exists = getDecks().decks.find(d => d.id === target)?.questions.some(x => x.id === built.question.id);
    if (exists && !(question && target === deck.id)) {
      message.textContent = 'This topic already has that question.';
      return;
    }
    const ok = await run(save, message, async () => {
      await saveQuestions(s, t, [built.question]);
      // Moved to another topic: remove the original only after the copy is saved.
      if (question && target !== deck.id) await deleteQuestion(deck.id, question.id);
    });
    if (!ok) return;
    if (question) return close();
    // Stay open so several questions can be added in a row.
    for (const box of [q, answer, explanation, image]) box.value = '';
    optionList.replaceChildren();
    for (let i = 0; i < 4; i++) addOption('', i === 0);
    save.disabled = false;
    message.textContent = 'Saved. Add another or close this window.';
    q.focus();
  }, 'btn-primary');

  draw();
  content.append(el('div', { class: 'form-stack' },
    field('Subject', subject), field('Topic', topic), field('Type', type), field('Question', q), answerBox,
    field('Explanation (optional)', explanation), field('Image link (optional, https://)', image),
    message, save));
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

export function openDeck(id) {
  const first = getDecks().decks.find(d => d.id === id);
  if (!first) return;
  const { content, close } = openModal({ title: `${first.subject} / ${first.topic}` });
  const message = el('p', { class: 'warn-text', role: 'status' });

  const remove = (btn, prompt, work, after) => async () => {
    if (!confirm(prompt)) return;
    if (await run(btn(), message, work)) after();
  };

  function draw() {
    const deck = getDecks().decks.find(d => d.id === id);
    if (!deck) return close();
    message.textContent = '';
    content.replaceChildren(el('div', { class: 'form-stack' },
      ...deck.questions.map(q => {
        const del = button('Delete', null, 'btn-ghost btn-sm');
        del.onclick = remove(() => del, 'Delete this question?', () => deleteQuestion(id, q.id), draw);
        return el('div', { class: 'q-row' },
          el('div', { class: 'grow' }, el('div', {}, q.q), el('div', { class: 'hint' }, TYPES[q.type] ?? q.type)),
          button('Edit', () => { close(); openQuestionEditor(deck, q); }, 'btn-sm'),
          del);
      }),
      message, deleteAll));
  }

  const deleteAll = button('Delete whole topic', null, 'btn-danger');
  deleteAll.onclick = remove(() => deleteAll, `Delete "${first.topic}" and all its questions?`, () => deleteDeck(id), close);
  draw();
}
