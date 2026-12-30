import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { topicCard } from '../components/topicCard.js';
import { openTopicEditor } from '../components/topicEditor.js';
import {
  monthGrid, WEEKDAY_LABELS, MONTH_NAMES, todayStr, formatShort, formatDate,
  parseDate, firstOfMonth, addDays, relativeLabel,
} from '../dateUtils.js';

export const calendarView = {
  label: 'Calendar',
  icon: 'calendar',

  mount(root) {
    let monthDate = firstOfMonth(todayStr());
    let selectedDate = null;
    let dragId = null;

    const render = () => {
      const { settings } = store.get();
      const schedule = store.schedule();
      const today = todayStr();
      const md = parseDate(monthDate);
      const monthIdx = md.getMonth();
      const year = md.getFullYear();

      const getDayTopics = date => schedule.byDate.get(date) ?? [];

      const cells = monthGrid(monthDate).map(date => {
        const d = parseDate(date);
        const dayTopics = getDayTopics(date);
        const count = dayTopics.length;
        const over = count > settings.dailyTarget;
        const unavailable = settings.unavailableDays.includes(d.getDay());
        const past = date < today;

        const cls = [
          'cal-cell',
          d.getMonth() !== monthIdx && 'muted-month',
          date === today && 'is-today',
          date === selectedDate && 'is-selected',
          unavailable && 'unavailable',
          past && 'past',
        ].filter(Boolean).join(' ');

        const cell = el('div', {
          class: cls,
          onclick: () => { selectedDate = date; render(); },
          ondragover: e => { e.preventDefault(); cell.classList.add('drop-target'); },
          ondragleave: () => cell.classList.remove('drop-target'),
          ondrop: e => {
            e.preventDefault();
            cell.classList.remove('drop-target');
            if (dragId && !past) store.moveTopic(dragId, date);
            dragId = null;
          },
        },
          el('div', { class: 'cal-top' },
            el('span', { class: `cal-num ${date === today ? 'today-num' : ''} ${past ? 'past-num' : ''}` }, String(d.getDate())),
            count > 0 ? el('span', { class: `cal-count ${over ? 'is-over' : ''}` }, String(count)) : null),
          count > 0 ? el('div', { class: 'cal-dots' },
            ...dayTopics.slice(0, 4).map(t => {
              const lvl = t.importance >= 4 ? 'lvl-hi' : t.importance >= 3 ? 'lvl-mid' : 'lvl-lo';
              return el('span', {
                class: `dot ${lvl} draggable`,
                draggable: 'true',
                title: t.name,
                ondragstart: e => { dragId = t.id; e.dataTransfer.setData('text/plain', t.id); },
                ondragend: () => { dragId = null; },
              });
            }),
            count > 4 ? el('span', { class: 'more' }, `+${count - 4}`) : null) : null,
          over ? el('span', { class: 'cal-alert' }, icon('alert', 11)) : null);
        return cell;
      });

      let side;
      if (selectedDate) {
        const sel = getDayTopics(selectedDate);
        const overloaded = sel.length > settings.dailyTarget;
        side = el('div', { class: 'stack' },
          el('div', { class: 'card side-card' },
            el('div', { class: 'side-head' },
              el('h3', {}, relativeLabel(selectedDate)),
              el('button', { class: 'icon-btn', ariaLabel: 'Close', onclick: () => { selectedDate = null; render(); } }, icon('x', 16))),
            el('p', { class: 'eyebrow' }, formatShort(selectedDate)),
            el('div', { class: 'side-meta' },
              el('span', { class: `pill ${overloaded ? 'pill-over' : 'pill-ok'}` }, `${sel.length} topic${sel.length !== 1 ? 's' : ''}`),
              el('span', { class: 'hint' }, `Target: ${settings.dailyTarget}`),
              overloaded ? el('span', { class: 'over-text' }, icon('alert', 12), ` Over by ${sel.length - settings.dailyTarget}`) : null),
            el('div', { class: 'side-list' },
              sel.length
                ? sel.map(t => topicCard(t, { compact: true, onEdit: () => openTopicEditor(t) }))
                : el('p', { class: 'empty-text' }, 'Nothing scheduled for this day.'))),
          sel.length > 0 ? el('div', { class: 'card side-note' },
            el('p', { class: 'hint' }, icon('pin', 12), ' Quick reschedule'),
            el('p', { class: 'hint' }, "Drag topic dots from the calendar onto any day to move them. Moved topics are pinned and won't be auto-rescheduled.")) : null);
      } else {
        side = el('div', { class: 'card empty-card' },
          icon('calendar', 28),
          el('p', { class: 'muted' }, 'Select a day to see its topics.'));
      }

      root.replaceChildren(el('div', { class: 'page' },
        el('div', { class: 'page-header' },
          el('h1', { class: 'page-title' }, 'Calendar'),
          el('button', {
            class: 'btn btn-ghost',
            onclick: () => { monthDate = firstOfMonth(today); selectedDate = today; render(); },
          }, 'Today')),
        el('div', { class: 'cal-layout' },
          el('div', { class: 'card cal-card' },
            el('div', { class: 'cal-nav' },
              el('button', {
                class: 'icon-btn', ariaLabel: 'Previous month',
                onclick: () => { monthDate = firstOfMonth(addDays(monthDate, -1)); render(); },
              }, icon('chevronLeft', 20)),
              el('h2', { class: 'cal-title' }, `${MONTH_NAMES[monthIdx]} ${year}`),
              el('button', {
                class: 'icon-btn', ariaLabel: 'Next month',
                onclick: () => {
                  const d = parseDate(monthDate);
                  monthDate = formatDate(new Date(d.getFullYear(), d.getMonth() + 1, 1));
                  render();
                },
              }, icon('chevronRight', 20))),
            el('div', { class: 'cal-weekdays' }, ...WEEKDAY_LABELS.map(d => el('div', {}, d))),
            el('div', { class: 'cal-grid' }, ...cells),
            el('div', { class: 'cal-legend' },
              el('span', { class: 'legend-item' }, el('span', { class: 'dot lvl-hi' }), 'High importance'),
              el('span', { class: 'legend-item' }, el('span', { class: 'dot lvl-mid' }), 'Medium'),
              el('span', { class: 'legend-item' }, el('span', { class: 'dot lvl-lo' }), 'Low'),
              el('span', { class: 'legend-item' }, icon('alert', 12), 'Over target'),
              el('span', { class: 'legend-note' }, 'Drag topic dots to reschedule'))),
          side)));
    };

    const unsubscribe = store.subscribe(render);
    render();
    return unsubscribe;
  },
};
