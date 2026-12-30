import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { topicCard } from '../components/topicCard.js';
import { openTopicEditor } from '../components/topicEditor.js';
import { openReviewSession } from '../components/reviewSession.js';
import { countDueTopics } from '../planner.js';
import { todayStr, relativeLabel } from '../dateUtils.js';
import { go } from '../router.js';

function statCard(value, label) {
  return el('div', { class: 'card stat-card' },
    el('p', { class: 'stat-num' }, String(value)),
    el('p', { class: 'stat-label' }, label));
}

export const studioView = {
  label: 'Studio',
  icon: 'book',

  mount(root) {
    let recDismissed = false;

    const render = () => {
      const { topics, settings } = store.get();
      const schedule = store.schedule();
      const today = todayStr();
      const todayCount = schedule.todayTopics.length;
      const dueCount = countDueTopics(topics, today, settings.targetRetention);
      const target = settings.dailyTarget;
      const rec = recDismissed ? null : schedule.recommendation;
      const upcoming = schedule.upcoming.filter(d => d.count > 0 || d.isUnavailable).slice(0, 7);
      const dismiss = () => { recDismissed = true; render(); };
      const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

      root.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-header anim-up' },
          el('p', { class: 'eyebrow' }, dateLabel),
          el('button', { class: 'btn btn-ghost', onclick: () => openTopicEditor(null) }, icon('plus', 16), 'Add topic')),

        el('section', { class: 'card hero anim-up' },
          el('div', {},
            el('h1', { class: 'hero-count' },
              String(todayCount), ' ',
              el('span', { class: 'hero-unit' }, `topic${todayCount !== 1 ? 's' : ''}`)),
            el('p', { class: 'hero-sub' }, `Target: ${target} per day`,
              todayCount <= target
                ? el('span', { class: 'text-ok' }, ' · within target')
                : el('span', { class: 'text-over' }, ` · ${todayCount - target} over target`))),
          el('div', { class: 'hero-actions' },
            todayCount > 0
              ? el('button', { class: 'btn btn-primary btn-lg', onclick: () => openReviewSession(schedule.todayTopics.map(t => t.id)) },
                icon('play', 18), 'Start Revision')
              : el('p', { class: 'muted italic' }, 'Nothing scheduled for today.'),
            dueCount > todayCount
              ? el('p', { class: 'hint' }, `${dueCount} technically due · ${dueCount - todayCount} redistributed`)
              : null)),

        rec ? el('section', { class: 'card banner anim-up' },
          el('div', { class: 'banner-icon' }, icon('sparkles', 18)),
          el('div', { class: 'banner-body' },
            el('h3', {}, `Recommendation: ${rec.recommendedCount} topics today`),
            el('p', { class: 'banner-reason' }, rec.reason),
            el('p', { class: 'hint' }, `Your usual target is ${rec.normalTarget}.`),
            el('div', { class: 'banner-actions' },
              el('button', { class: 'btn btn-secondary btn-sm', onclick: dismiss }, 'Not today'),
              el('button', { class: 'btn btn-primary btn-sm', onclick: () => store.moveTopic(rec.topicId, today) }, `Accept ${rec.recommendedCount}`)))) : null,

        el('section', { class: 'anim-up', style: { animationDelay: '0.05s' } },
          el('h2', { class: 'section-title' }, "Today's topics"),
          todayCount > 0
            ? el('div', { class: 'stack' },
              ...schedule.todayTopics.map(t => topicCard(t, {
                showExplanation: true,
                explanation: schedule.explanations.get(t.id),
                onEdit: () => openTopicEditor(t),
              })))
            : el('div', { class: 'card empty-card' },
              el('p', { class: 'muted' }, 'No topics scheduled for today. Enjoy the breather, or add a new topic to begin.'))),

        el('section', { class: 'anim-up', style: { animationDelay: '0.1s' } },
          el('div', { class: 'section-head' },
            el('h2', { class: 'section-title' }, 'Upcoming'),
            el('button', { class: 'link-btn', onclick: () => go('calendar') }, icon('calendar', 15), 'Open calendar')),
          el('div', { class: 'tile-grid' },
            ...upcoming.map(day => el('button', {
              class: `card card-hover tile ${day.isOverloaded ? 'is-over' : ''}`,
              onclick: () => go('calendar'),
            },
              el('p', { class: 'tile-label' }, relativeLabel(day.date)),
              el('p', { class: 'tile-count' }, String(day.count)),
              el('p', { class: 'tile-sub' }, day.isUnavailable ? 'unavailable' : `${day.count} topic${day.count !== 1 ? 's' : ''}`),
              day.isOverloaded ? el('p', { class: 'tile-over' }, icon('alert', 11), ' over target') : null)))),

        topics.length > 0
          ? el('section', { class: 'stats-grid anim-up' },
            statCard(topics.length, 'total topics'),
            statCard(dueCount, 'technically due'),
            statCard(topics.filter(t => t.memory.reps > 0).length, 'reviewed'))
          : null,

        topics.length === 0
          ? el('section', { class: 'card empty-card big anim-up' },
            el('div', { class: 'empty-icon' }, icon('sparkles', 28)),
            el('h3', {}, 'Welcome to your studio'),
            el('p', { class: 'muted empty-copy' }, 'Add your first topic to begin. The planner will schedule it intelligently based on spaced repetition and your daily target.'),
            el('button', { class: 'btn btn-primary', onclick: () => openTopicEditor(null) }, icon('plus', 18), 'Add your first topic'))
          : null));
    };

    const unsubscribe = store.subscribe(render);
    render();
    return unsubscribe;
  },
};
