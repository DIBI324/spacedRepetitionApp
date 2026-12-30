import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { currentRetrievability } from '../fsrs.js';
import { todayStr } from '../dateUtils.js';

const IMPORTANCE = {
  1: 'Low', 2: 'Below avg', 3: 'Average', 4: 'High', 5: 'Critical',
};

export function topicCard(topic, { showExplanation = false, explanation, onEdit, compact = false } = {}) {
  const reps = topic.memory.reps;
  const recall = Math.round(currentRetrievability(topic.memory, todayStr()) * 100);
  const lapses = topic.memory.lapses;

  const actions = el('div', { class: 'topic-actions' },
    onEdit ? el('button', { class: 'icon-btn', title: 'Edit topic', onclick: onEdit }, icon('pencil', 15)) : null,
    topic.pinned
      ? el('button', { class: 'icon-btn pin-btn', title: 'Unpin date (let planner reschedule)', onclick: () => store.unpinTopic(topic.id) }, icon('pin', 15))
      : null,
    el('button', {
      class: 'icon-btn danger-hover', title: 'Delete topic',
      onclick: () => {
        if (confirm(`Delete "${topic.name}"? This removes it from the schedule.`)) store.deleteTopic(topic.id);
      },
    }, icon('trash', 15)));

  return el('article', { class: 'card topic-card' },
    el('div', { class: 'topic-head' },
      el('div', { class: 'topic-titles' },
        el('div', { class: 'topic-name-row' },
          el('h3', { class: 'topic-name' }, topic.name),
          topic.pinned ? icon('pin', 13) : null),
        topic.subject ? el('p', { class: 'topic-subject' }, icon('book', 12), topic.subject) : null),
      actions),
    compact ? null : el('div', { class: 'topic-meta' },
      el('span', { class: 'imp' },
        el('span', { class: `dot imp-${topic.importance}` }),
        el('span', { class: `imp-text imp-${topic.importance}` }, `${IMPORTANCE[topic.importance]} importance`)),
      reps > 0 ? el('span', { class: 'meta-item' }, icon('clock', 12), `${recall}% recall`) : null,
      reps > 0 ? el('span', { class: 'meta-muted' },
        `${reps} review${reps !== 1 ? 's' : ''}`,
        lapses > 0 ? ` · ${lapses} lapse${lapses !== 1 ? 's' : ''}` : '') : null,
      reps === 0 ? el('span', { class: 'new-badge' }, 'New') : null),
    reps > 0 && !compact ? el('div', { class: 'recall-bar', title: `${recall}% chance of recall` },
      el('span', { style: { width: `${recall}%` } })) : null,
    showExplanation && explanation ? el('p', { class: 'topic-explain' }, explanation) : null);
}
