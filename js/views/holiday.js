import { el, field } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { openModal } from '../modal.js';

function openEditor(topic = null) {
  const editing = Boolean(topic);
  let name = topic?.name ?? '';
  let subject = topic?.subject ?? '';
  const { content, close } = openModal({ title: editing ? 'Edit Holiday Topic' : 'Add Holiday Topic', size: 'md' });

  const submit = () => {
    if (!name.trim()) return;
    if (editing) store.updateHolidayTopic(topic.id, { name: name.trim(), subject: subject.trim() });
    else store.addHolidayTopic(name.trim(), subject.trim());
    close();
  };

  const nameInput = el('input', {
    class: 'input', type: 'text', placeholder: 'e.g. Ancient Rome, Organic chemistry', value: name,
    oninput: e => { name = e.target.value; saveBtn.disabled = !name.trim(); },
    onkeydown: e => { if (e.key === 'Enter') submit(); },
  });
  const subjectInput = el('input', {
    class: 'input', type: 'text', placeholder: 'e.g. History, Chemistry', value: subject,
    oninput: e => { subject = e.target.value; },
  });
  const saveBtn = el('button', { class: 'btn btn-primary grow', disabled: !name.trim(), onclick: submit },
    editing ? 'Save' : 'Add');

  content.append(el('div', { class: 'form-stack' },
    field('Topic name', nameInput),
    field('Subject (optional)', subjectInput),
    el('div', { class: 'row gap-top' }, saveBtn, el('button', { class: 'btn btn-secondary', onclick: close }, 'Cancel'))));
  nameInput.focus();
}

export const holidayView = {
  label: 'Holiday',
  icon: 'sun',

  mount(root) {
    const render = () => {
      const { holidayTopics } = store.get();
      const sorted = [...holidayTopics].sort((a, b) => a.order - b.order);
      const completed = sorted.filter(h => h.completed).length;
      const pending = sorted.length - completed;

      root.replaceChildren(el('div', { class: 'page page-narrow' },
        el('div', { class: 'page-header' },
          el('div', {},
            el('div', { class: 'title-row' },
              el('span', { class: 'clay-icon' }, icon('sun', 22)),
              el('h1', { class: 'page-title' }, 'Holiday Topics')),
            el('p', { class: 'page-sub' }, 'A separate list for things to study during breaks. Not part of SRS.')),
          el('button', { class: 'btn btn-primary', onclick: () => openEditor(null) }, icon('plus', 18), 'Add')),

        sorted.length > 0
          ? el('div', { class: 'row' },
            el('span', { class: 'badge badge-moss' }, `${pending} pending`),
            el('span', { class: 'badge badge-ink' }, `${completed} completed`))
          : null,

        sorted.length > 0
          ? el('div', { class: 'stack-sm' },
            ...sorted.map((h, idx) => el('div', { class: `card holiday-item ${h.completed ? 'done' : ''}` },
              el('button', {
                class: `check ${h.completed ? 'checked' : ''}`,
                ariaLabel: 'Toggle completed',
                onclick: () => store.toggleHolidayCompleted(h.id),
              }, h.completed ? icon('check', 14) : null),
              el('div', { class: 'holiday-main' },
                el('h3', { class: `holiday-name ${h.completed ? 'strike' : ''}` }, h.name),
                h.subject ? el('p', { class: 'topic-subject' }, icon('book', 11), h.subject) : null),
              el('div', { class: 'item-actions' },
                el('button', {
                  class: 'icon-btn', ariaLabel: 'Move up', disabled: idx === 0,
                  onclick: () => store.reorderHolidayTopics(h.id, 'up'),
                }, icon('arrowUp', 15)),
                el('button', {
                  class: 'icon-btn', ariaLabel: 'Move down', disabled: idx === sorted.length - 1,
                  onclick: () => store.reorderHolidayTopics(h.id, 'down'),
                }, icon('arrowDown', 15)),
                el('button', { class: 'icon-btn', ariaLabel: 'Edit', onclick: () => openEditor(h) }, icon('pencil', 15)),
                el('button', {
                  class: 'icon-btn danger-hover', ariaLabel: 'Delete',
                  onclick: () => { if (confirm(`Delete "${h.name}"?`)) store.deleteHolidayTopic(h.id); },
                }, icon('trash', 15))))))
          : el('div', { class: 'card empty-card' },
            el('span', { class: 'clay-icon' }, icon('sun', 28)),
            el('p', { class: 'muted' }, 'No holiday topics yet.'),
            el('p', { class: 'hint' }, "Add subjects you want to study during breaks — they won't appear in your daily schedule.")))); 
    };

    const unsubscribe = store.subscribe(render);
    render();
    return unsubscribe;
  },
};
