import { el } from '../dom.js';
import { loadBank } from '../flashcards/bank.js';
import { isWrong, record, startSync } from '../flashcards/progress.js';

let bank = null;            // loaded topic groups
const off = new Set();      // unticked topic keys
let mode = 'all';           // 'all' | 'wrong'
let appEl = null;
let atHome = false;
let statusFn = () => {};
let lastStatus = ['']; // survives leaving and re-opening the view
let syncStarted = false;

const shuffle = arr => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function tick(label, checked, onChange, cls = '') {
  return el('label', { class: cls },
    el('input', { type: 'checkbox', checked, onchange: e => { onChange(e.target.checked); home(); } }),
    label);
}

function home() {
  atHome = true;
  const card = el('div', { class: 'card flash-card' });
  const subjects = [...new Set(bank.map(t => t.subject))].sort();

  for (const subject of subjects) {
    const mine = bank.filter(t => t.subject === subject);
    card.append(tick(el('strong', {}, subject), mine.every(t => !off.has(t.key)),
      on => mine.forEach(t => (on ? off.delete(t.key) : off.add(t.key)))));
    for (const t of mine) {
      const wrong = t.questions.filter(q => isWrong(q.id)).length;
      card.append(tick(`${t.topic} (${t.questions.length} cards, ${wrong} wrong)`,
        !off.has(t.key), on => (on ? off.delete(t.key) : off.add(t.key)), 'topic'));
    }
  }

  for (const [value, text] of [['all', 'Shuffle everything'], ['wrong', 'Only ones I got wrong']]) {
    card.append(el('label', {},
      el('input', { type: 'radio', name: 'mode', checked: mode === value, onchange: () => { mode = value; home(); } }),
      text));
  }

  const chosen = () => bank
    .filter(t => !off.has(t.key))
    .flatMap(t => t.questions)
    .filter(q => mode === 'all' || isWrong(q.id));
  const n = chosen().length;

  card.append(el('button', {
    class: 'btn btn-primary btn-block', disabled: !n,
    onclick: () => study(shuffle(chosen())),
  }, n ? `Start ${n} cards` : 'No cards to study. Change your choice.'));

  appEl.replaceChildren(card);
}

function study(cards, i = 0, score = { right: 0 }) {
  atHome = false;
  const q = cards[i];
  if (!q) {
    return appEl.replaceChildren(el('div', { class: 'card flash-card center' },
      el('p', {}, `You got ${score.right} of ${cards.length} right.`),
      el('button', { class: 'btn btn-primary', onclick: home }, 'Back to topics')));
  }

  const card = el('div', { class: 'card flash-card' }, el('p', { class: 'question' }, q.q));
  if (q.image) card.append(el('img', { class: 'flash-img', src: q.image, alt: q.alt || '' }));

  const api = {
    record: ok => { record(q.id, ok); if (ok) score.right++; },
    next: () => study(cards, i + 1, score),
  };
  (types[q.type] || types.flip)(q, card, api);

  appEl.replaceChildren(
    el('p', { class: 'progress-text' }, `Card ${i + 1} of ${cards.length}`),
    card,
    el('button', { class: 'btn btn-ghost', onclick: home }, 'End session'));
}

// ---------- question types ----------

function selfGrade(q, box, api) {
  const grade = ok => { api.record(ok); api.next(); };
  box.append(el('p', { class: 'answer' }, [q.a].flat().join(', ')));
  if (q.explain) box.append(el('p', { class: 'explain' }, q.explain));
  box.append(el('div', { class: 'row' },
    el('button', { class: 'btn right', onclick: () => grade(true) }, 'I was right'),
    el('button', { class: 'btn wrong', onclick: () => grade(false) }, 'I was wrong')));
}

function typed(q, box, api) {
  const input = el('textarea', { rows: 2, 'aria-label': 'Your answer', class: 'input' });
  const check = el('button', {
    class: 'btn btn-secondary',
    onclick: () => {
      input.readOnly = true;
      check.remove();
      selfGrade(q, box, api);
    },
  }, 'Check answer');
  box.append(input, check);
}

function flip(q, box, api) {
  const show = el('button', {
    class: 'btn btn-primary',
    onclick: () => { show.remove(); selfGrade(q, box, api); },
  }, 'Show answer');
  box.append(show);
}

function choice(q, box, api) {
  const buttons = shuffle(q.options).map(text => el('button', {
    class: 'option', 'data-value': text,
    onclick: e => {
      const ok = String(text) === String(q.a);
      api.record(ok);
      for (const b of buttons) {
        b.disabled = true;
        if (b.dataset.value === String(q.a)) { b.classList.add('right'); b.append(' ✓'); }
      }
      if (!ok) { e.currentTarget.classList.add('wrong'); e.currentTarget.append(' ✗'); }
      if (q.explain) box.append(el('p', { class: 'explain' }, q.explain));
      box.append(el('button', { class: 'btn btn-primary', onclick: api.next }, 'Next question'));
    },
  }, text));
  box.append(...buttons);
}

const types = { flip, choice, type: typed, blank: typed };

// ---------- view ----------

export const flashcardsView = {
  label: 'Flashcards',
  icon: 'cards',

  mount(root) {
    const status = el('p', { class: 'sync-status' });
    appEl = el('div', { class: 'flash-app' });

    root.replaceChildren(el('div', { class: 'page page-narrow' },
      el('div', { class: 'page-header' }, el('h1', { class: 'page-title' }, 'Flashcards')),
      status,
      appEl));

    statusFn = (text, label, action) => status.replaceChildren(text,
      ...(label ? [el('button', { class: 'btn btn-secondary btn-sm', onclick: action }, label)] : []));

    if (!syncStarted) {
      syncStarted = true;
      startSync((...args) => { lastStatus = args; statusFn(...args); }, () => { if (atHome) home(); });
    }

    statusFn(...lastStatus);
    const mine = appEl;

    if (bank) {
      home();
    } else {
      appEl.append(el('p', { class: 'muted' }, 'Loading cards…'));
      loadBank()
        .then(b => { bank = b; if (appEl === mine && mine.isConnected) home(); })
        .catch(e => {
          appEl.replaceChildren(`${e.message}. Open the app from its web address, not by double-clicking.`);
        });
    }

    return () => { atHome = false; };
  },
};
