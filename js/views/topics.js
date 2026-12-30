import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { topicCard } from '../components/topicCard.js';
import { openTopicEditor } from '../components/topicEditor.js';

export const topicsView = {
  label: 'Topics',
  icon: 'layers',

  mount(root) {
    const filters = { search: '', subject: '', importance: 0 };

    // The list is re-rendered on its own so the search box keeps focus while typing.
    const countEl = el('p', { class: 'page-sub' });
    const listWrap = el('div');

    const searchInput = el('input', {
      class: 'input', type: 'text', placeholder: 'Search topics...',
      oninput: e => { filters.search = e.target.value; renderList(); },
    });
    const subjectSelect = el('select', {
      class: 'input select',
      onchange: e => { filters.subject = e.target.value; renderList(); },
    });
    const importanceSelect = el('select', {
      class: 'input select',
      onchange: e => { filters.importance = Number(e.target.value); renderList(); },
    },
      el('option', { value: 0 }, 'All importance'),
      ...[[1, 'Low'], [2, 'Below avg'], [3, 'Average'], [4, 'High'], [5, 'Critical']]
        .map(([v, l]) => el('option', { value: v }, l)));

    function renderSubjects() {
      const subjects = [...new Set(store.get().topics.map(t => t.subject).filter(Boolean))].sort();
      if (!subjects.includes(filters.subject)) filters.subject = '';
      subjectSelect.replaceChildren(
        el('option', { value: '' }, 'All subjects'),
        ...subjects.map(s => el('option', { value: s }, s)));
      subjectSelect.value = filters.subject;
      subjectSelect.style.display = subjects.length ? '' : 'none';
    }

    function renderList() {
      const { topics } = store.get();
      const q = filters.search.toLowerCase();
      const planned = new Map();
      for (const [date, items] of store.schedule().byDate) items.forEach(t => planned.set(t.id, date));
      const list = topics
        .filter(t => !q || t.name.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q))
        .filter(t => !filters.subject || t.subject === filters.subject)
        .filter(t => filters.importance === 0 || t.importance === filters.importance)
        .sort((a, b) => (planned.get(a.id) ?? '9999').localeCompare(planned.get(b.id) ?? '9999'));

      countEl.textContent = `${topics.length} topic${topics.length !== 1 ? 's' : ''} in your SRS studio`;
      listWrap.replaceChildren(list.length
        ? el('div', { class: 'stack' },
          ...list.map(t => topicCard(t, { onEdit: () => openTopicEditor(t) })))
        : el('div', { class: 'card empty-card' },
          icon('book', 28),
          el('p', { class: 'muted' }, topics.length === 0
            ? 'No topics yet. Add your first one to get started.'
            : 'No topics match your filters.')));
    }

    root.replaceChildren(el('div', { class: 'page' },
      el('div', { class: 'page-header' },
        el('div', {},
          el('h1', { class: 'page-title' }, 'All Topics'),
          countEl),
        el('button', { class: 'btn btn-primary', onclick: () => openTopicEditor(null) }, icon('plus', 18), 'Add topic')),
      el('div', { class: 'toolbar' },
        el('div', { class: 'search-wrap' }, icon('search', 16), searchInput),
        subjectSelect,
        importanceSelect),
      listWrap));

    renderSubjects();
    renderList();
    const unsubscribe = store.subscribe(() => { renderSubjects(); renderList(); });
    return unsubscribe;
  },
};
