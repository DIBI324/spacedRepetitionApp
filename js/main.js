import { el } from './dom.js';
import { icon } from './icons.js';
import { registerView, go, startRouter, onNavigate } from './router.js';
import { store } from './store.js';
import { studioView } from './views/studio.js';
import { calendarView } from './views/calendar.js';
import { topicsView } from './views/topics.js';
import { holidayView } from './views/holiday.js';
import { flashcardsView } from './views/flashcards.js';
import { settingsView } from './views/settings.js';

const VIEWS = [
  ['studio', studioView],
  ['calendar', calendarView],
  ['topics', topicsView],
  ['holiday', holidayView],
  ['flashcards', flashcardsView],
  ['settings', settingsView],
];

const desktopNav = document.getElementById('nav-desktop');
const mobileNav = document.getElementById('nav-mobile');

for (const [name, view] of VIEWS) {
  registerView(name, view);
  desktopNav.append(el('button', { class: 'nav-btn', 'data-view': name, onclick: () => go(name) },
    icon(view.icon, 16), view.label));
  mobileNav.append(el('button', { class: 'nav-m-btn', 'data-view': name, onclick: () => go(name) },
    icon(view.icon, 18), el('span', {}, view.label)));
}

onNavigate(active => {
  document.querySelectorAll('[data-view]').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.view === active));
});

startRouter();
store.startSync();