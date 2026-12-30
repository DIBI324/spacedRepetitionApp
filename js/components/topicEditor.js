import { el, field } from '../dom.js';
import { store } from '../store.js';
import { formatDisplay, todayStr } from '../dateUtils.js';
import { openModal } from '../modal.js';

const IMP_LABELS = ['', 'Low', 'Below average', 'Average', 'High', 'Critical'];

function memoryBox(topic) {
  const row = (label, value) =>
    el('div', { class: 'stat-row' }, el('span', {}, label), el('span', { class: 'stat-val' }, value));
  return el('div', { class: 'stat-box' },
    row('Reviews completed', String(topic.memory.reps)),
    row('Memory stability', `${topic.memory.stability.toFixed(1)} days`),
    row('Difficulty', `${topic.memory.difficulty.toFixed(1)} / 10`),
    row('Last reviewed', topic.memory.lastReview ? formatDisplay(topic.memory.lastReview) : '—'));
}

export function openTopicEditor(topic = null) {
  const editing = Boolean(topic);
  const state = {
    name: topic?.name ?? '',
    subject: topic?.subject ?? '',
    importance: topic?.importance ?? 3,
    notes: topic?.notes ?? '',
    scheduledDate: topic?.pinned ? topic.scheduledDate ?? '' : '',
    pinned: topic?.pinned ?? false,
  };
  const { content, close } = openModal({ title: editing ? 'Edit Topic' : 'Add New Topic', size: 'lg' });

  const submit = () => {
    const name = state.name.trim();
    if (!name) return;
    if (editing) {
      store.updateTopic(topic.id, {
        name,
        subject: state.subject.trim(),
        importance: state.importance,
        notes: state.notes.trim(),
        scheduledDate: state.scheduledDate || null,
        pinned: state.pinned,
      });
    } else {
      store.addTopic(name, state.subject.trim(), state.importance, state.notes.trim());
    }
    close();
  };

  const nameInput = el('input', {
    class: 'input', type: 'text', placeholder: 'e.g. Photosynthesis, Linear equations', value: state.name,
    oninput: e => { state.name = e.target.value; saveBtn.disabled = !state.name.trim(); },
    onkeydown: e => { if (e.key === 'Enter') submit(); },
  });

  const subjectInput = el('input', {
    class: 'input', type: 'text', placeholder: 'e.g. Biology, Mathematics', value: state.subject,
    oninput: e => { state.subject = e.target.value; },
  });

  const importanceGroup = el('div', { class: 'seg' });
  const importanceHint = el('p', { class: 'hint' });
  const drawImportance = () => {
    importanceGroup.replaceChildren(...[1, 2, 3, 4, 5].map(level =>
      el('button', {
        class: `seg-btn ${state.importance === level ? 'active' : ''}`,
        onclick: () => { state.importance = level; drawImportance(); },
      }, String(level))));
    importanceHint.textContent = IMP_LABELS[state.importance];
  };
  drawImportance();

  const scheduleWrap = el('div');
  const drawSchedule = () => {
    scheduleWrap.replaceChildren(
      el('label', { class: 'label' }, 'Scheduled date (leave empty for auto-planning)'),
      el('div', { class: 'row' },
        el('input', {
          class: 'input grow', type: 'date', min: todayStr(), value: state.scheduledDate,
          onchange: e => {
            state.scheduledDate = e.target.value;
            state.pinned = Boolean(e.target.value);
            drawSchedule();
          },
        }),
        state.scheduledDate
          ? el('button', {
            class: 'btn btn-ghost btn-xs',
            onclick: () => { state.scheduledDate = ''; state.pinned = false; drawSchedule(); },
          }, 'Auto-plan')
          : null),
      state.scheduledDate
        ? el('p', { class: 'hint warn' }, 'This date is pinned — the planner will not move it automatically.')
        : null);
  };

  const notesArea = el('textarea', {
    class: 'input textarea', rows: 3, placeholder: 'Key points, formulas, things to remember...', value: state.notes,
    oninput: e => { state.notes = e.target.value; },
  });

  const saveBtn = el('button', { class: 'btn btn-primary grow', disabled: !state.name.trim(), onclick: submit },
    editing ? 'Save Changes' : 'Add Topic');

  content.append(el('div', { class: 'form-stack' },
    field('Topic name', nameInput),
    field('Subject / category', subjectInput),
    field('Academic importance', importanceGroup, importanceHint),
    editing ? scheduleWrap : null,
    field('Notes (optional)', notesArea),
    editing && topic.memory.reps > 0 ? memoryBox(topic) : null,
    el('div', { class: 'row gap-top' }, saveBtn, el('button', { class: 'btn btn-secondary', onclick: close }, 'Cancel'))));

  if (editing) drawSchedule();
  nameInput.focus();
}
