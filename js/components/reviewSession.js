import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { Rating, currentRetrievability } from '../fsrs.js';
import { todayStr, relativeLabel } from '../dateUtils.js';
import { openModal } from '../modal.js';

const GRADES = [
  { grade: Rating.Again, label: 'Again', icon: 'rotate', cls: 'again', hint: "Didn't recall" },
  { grade: Rating.Hard, label: 'Hard', icon: 'minus', cls: 'hard', hint: 'Struggled' },
  { grade: Rating.Good, label: 'Good', icon: 'check', cls: 'good', hint: 'Recalled' },
  { grade: Rating.Easy, label: 'Easy', icon: 'sparkles', cls: 'easy', hint: 'Instant' },
];

/**
 * Revision modal. The queue is fixed when the session starts, so reviewing
 * a topic (which reschedules it) doesn't shift the list under the user.
 */
export function openReviewSession(queue) {
  const total = queue.length;
  const { content, close, setTitle } = openModal({ title: 'Revision', size: 'xl' });
  let index = 0;
  let completed = 0;
  let showNotes = false;

  function finish() {
    setTitle('Revision Complete');
    content.replaceChildren(el('div', { class: 'done' },
      el('div', { class: 'done-icon' }, icon('check', 32)),
      el('h3', {}, completed === total ? 'All caught up' : 'Session over'),
      el('p', { class: 'muted' }, `You reviewed ${completed} of ${total} topic${total !== 1 ? 's' : ''}.`),
      el('button', { class: 'btn btn-primary btn-block', onclick: close }, 'Back to Studio')));
  }

  function next() {
    index++;
    showNotes = false;
    draw();
  }

  function grade(id, g) {
    store.reviewTopic(id, g);
    completed++;
    next();
  }

  function draw() {
    // Skip topics deleted mid-session.
    while (index < total && !store.get().topics.some(t => t.id === queue[index])) index++;
    if (index >= total) return finish();

    const topic = store.get().topics.find(t => t.id === queue[index]);
    setTitle(`Revision · ${index + 1} of ${total}`);

    const today = todayStr();
    const rPct = topic.memory.reps > 0 ? Math.round(currentRetrievability(topic.memory, today) * 100) : 100;

    content.replaceChildren(
      el('div', { class: 'progress' },
        el('div', { class: 'progress-track' },
          el('div', { class: 'progress-fill', style: { width: `${(index / total) * 100}%` } })),
        el('span', { class: 'progress-text' }, `${index}/${total}`)),

      el('div', { class: 'card review-card' },
        el('div', { class: 'review-subject' }, icon('book', 14), topic.subject || 'General'),
        el('h3', { class: 'review-name' }, topic.name),
        topic.memory.reps > 0 ? el('div', { class: 'review-stats' },
          el('span', {}, 'Recall probability: ', el('strong', {}, `${rPct}%`)),
          el('span', {}, 'Stability: ', el('strong', {}, `${topic.memory.stability.toFixed(1)}d`)),
          el('span', {}, 'Last: ', el('strong', {}, topic.memory.lastReview ? relativeLabel(topic.memory.lastReview) : '—'))) : null,
        topic.notes && showNotes
          ? el('div', { class: 'review-notes anim-fade' }, el('p', { class: 'pre-wrap' }, topic.notes))
          : null,
        topic.notes && !showNotes
          ? el('button', { class: 'link-btn', onclick: () => { showNotes = true; draw(); } }, 'Show notes', icon('chevronRight', 14))
          : null),

      el('div', { class: 'rating-grid' },
        ...GRADES.map(g => el('button', {
          class: `rating-btn ${g.cls}`,
          onclick: () => grade(topic.id, g.grade),
        },
          icon(g.icon, 20),
          el('span', { class: 'rating-label' }, g.label),
          el('span', { class: 'rating-hint' }, g.hint)))),

      el('div', { class: 'review-foot' },
        el('button', { class: 'link-btn muted-btn', onclick: next }, 'Skip for now'),
        el('span', { class: 'hint' }, 'Your rating updates the memory model and reschedules this topic.')));
  }

  draw();
}
