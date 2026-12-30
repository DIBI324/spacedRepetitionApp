import { el } from '../dom.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { openModal } from '../modal.js';
import { WEEKDAY_NAMES } from '../dateUtils.js';

function openMemoryModel() {
  const { content } = openModal({ title: 'About the Memory Model', size: '2xl' });
  const p = (...kids) => el('p', {}, ...kids);
  content.append(el('div', { class: 'prose' },
    el('div', {},
      el('h3', {}, 'FSRS-5'),
      p('This app uses the ', el('strong', {}, 'Free Spaced Repetition Scheduler (FSRS)'),
        ', an open-source algorithm based on the DSR (Difficulty, Stability, Retrievability) memory model proposed by Piotr Woźniak (SuperMemo) and refined through the DHP model in the paper ',
        el('em', {}, '"A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling"'),
        ' (Ye et al., 2022, KDD).'),
      p('FSRS is used by Anki, RemNote, and other major SRS platforms. The implementation follows the published FSRS-5 specification with its 19 default parameters.')),
    el('div', { class: 'prose-part' },
      el('h3', {}, 'Memory model vs. planning model'),
      p(el('strong', {}, 'Memory model (FSRS):'),
        ' Estimates three quantities per topic: ', el('em', {}, 'stability'), ' (how long the memory lasts), ',
        el('em', {}, 'difficulty'), ' (how hard it is to remember), and ', el('em', {}, 'retrievability'),
        ' (current recall probability). From these it computes an ', el('em', {}, 'ideal due date'), ', when retrieval would be most beneficial.'),
      p(el('strong', {}, 'Planning model (custom):'),
        ' Decides which actual calendar day each topic is placed on. It considers the ideal due dates from FSRS, but also your daily target, academic importance, future workload, and manual overrides. The planner redistributes topics that can\'t fit today across future available days rather than dumping them all on tomorrow.'),
      p(el('span', { class: 'fine' }, 'The planning layer is this app\'s own design. It is not part of FSRS or any peer-reviewed cognitive model.'))),
    el('div', { class: 'prose-part' },
      el('h3', {}, 'Key parameters'),
      el('ul', {},
        el('li', {}, el('strong', {}, 'Stability (S): '), 'Days until retention drops to 90%. Grows with successful reviews.'),
        el('li', {}, el('strong', {}, 'Difficulty (D): '), '1–10 scale. Adjusts up on "Again/Hard", down on "Easy".'),
        el('li', {}, el('strong', {}, 'Retrievability (R): '), 'Current probability of recall, 0–100%.'),
        el('li', {}, el('strong', {}, 'Target retention: '), 'The recall level the scheduler maintains (default 90%).'),
        el('li', {}, el('strong', {}, 'Daily target: '), 'Your capacity. The planner respects this unless you accept a recommendation.'),
        el('li', {}, el('strong', {}, 'Importance: '), 'Your academic priority (1–5). Separate from memory urgency.'))),
    el('div', { class: 'prose-part' },
      el('h3', {}, 'Review ratings'),
      p('Each review uses four grades: ', el('strong', {}, 'Again'), " (didn't recall, resets stability), ",
        el('strong', {}, 'Hard'), ' (struggled, small stability gain), ', el('strong', {}, 'Good'),
        ' (recalled, normal gain), ', el('strong', {}, 'Easy'),
        ' (instant, large gain). These directly update the FSRS memory state and reschedule the topic.')),
    el('div', { class: 'prose-part fine-print' },
      el('a', { href: 'https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm', target: '_blank', rel: 'noopener noreferrer' },
        'FSRS Algorithm Wiki'))));
}

export const settingsView = {
  label: 'Settings',
  icon: 'settings',

  mount(root) {
    let confirming = false;
    let msgTimer = null;
    const msg = el('p', { class: 'success' });
    const flash = text => {
      msg.textContent = text;
      clearTimeout(msgTimer);
      msgTimer = setTimeout(() => { msg.textContent = ''; }, 4000);
    };

    const render = () => {
      const { settings, topics, holidayTopics } = store.get();

      // Slider/number pairs update without re-rendering so focus is kept.
      const dailySlider = el('input', {
        type: 'range', class: 'range', min: 1, max: 20, value: settings.dailyTarget,
        oninput: e => {
          const v = Number(e.target.value);
          store.updateSettings({ dailyTarget: v }, { notify: false });
          dailyNumber.value = v;
        },
      });
      const dailyNumber = el('input', {
        type: 'number', class: 'input num-input', min: 1, max: 50, value: settings.dailyTarget,
        oninput: e => {
          const v = Math.min(50, Math.max(1, Math.round(Number(e.target.value)) || 1));
          store.updateSettings({ dailyTarget: v }, { notify: false });
          dailySlider.value = Math.min(v, 20);
        },
      });

      const retLabel = el('span', { class: 'range-val' }, `${Math.round(settings.targetRetention * 100)}%`);
      const retSlider = el('input', {
        type: 'range', class: 'range', min: 0.7, max: 0.99, step: 0.01, value: settings.targetRetention,
        oninput: e => {
          const v = Number(e.target.value);
          store.updateSettings({ targetRetention: v }, { notify: false });
          retLabel.textContent = `${Math.round(v * 100)}%`;
        },
      });

      const fileInput = el('input', {
        type: 'file', accept: 'application/json', class: 'hidden',
        onchange: async e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          if (!confirm('Importing replaces all current topics and settings. Continue?')) return;
          try {
            await store.importBackup(file);
            flash('Backup imported successfully.');
          } catch (err) {
            flash(err.message || 'Import failed.');
          }
        },
      });

      root.replaceChildren(el('div', { class: 'page page-narrow settings' },
        el('div', { class: 'title-row' }, icon('settings', 22), el('h1', { class: 'page-title' }, 'Settings')),

        el('section', { class: 'card section' },
          el('div', {},
            el('h2', {}, 'Daily target'),
            el('p', { class: 'section-desc' }, 'How many topics per day the planner aims to schedule.')),
          el('div', { class: 'range-row' },
            dailySlider,
            el('div', { class: 'num-row' }, dailyNumber, el('span', { class: 'hint' }, 'topics/day')))),

        el('section', { class: 'card section' },
          el('div', {},
            el('h2', {}, 'Target retention'),
            el('p', { class: 'section-desc' }, 'The probability of recall the scheduler aims to maintain. Higher = more frequent reviews.')),
          el('div', { class: 'range-row' }, retSlider, retLabel),
          el('div', { class: 'range-scale' }, el('span', {}, '70% (fewer reviews)'), el('span', {}, '99% (very frequent)'))),

        el('section', { class: 'card section' },
          el('div', {},
            el('h2', {}, 'Unavailable days'),
            el('p', { class: 'section-desc' }, 'Days the planner will skip when distributing topics.')),
          el('div', { class: 'day-toggles' },
            ...WEEKDAY_NAMES.map((name, idx) => {
              const on = settings.unavailableDays.includes(idx);
              return el('button', {
                class: `day-toggle ${on ? 'on' : ''}`,
                disabled: !on && settings.unavailableDays.length >= 6,
                onclick: () => {
                  const days = on
                    ? settings.unavailableDays.filter(d => d !== idx)
                    : [...settings.unavailableDays, idx];
                  store.updateSettings({ unavailableDays: days });
                },
              }, name.slice(0, 3));
            }))),

        el('section', { class: 'card section' },
          el('div', {},
            el('h2', {}, 'Data & backup'),
            el('p', { class: 'section-desc' }, 'Your data is stored locally in this browser. Export to keep a backup.')),
          el('div', { class: 'data-actions' },
            el('button', { class: 'btn btn-secondary', onclick: () => store.exportBackup() }, icon('download', 16), 'Export backup'),
            el('button', { class: 'btn btn-secondary', onclick: () => fileInput.click() }, icon('upload', 16), 'Import backup'),
            fileInput),
          msg,
          el('div', { class: 'data-meta' }, `${topics.length} SRS topics · ${holidayTopics.length} holiday topics`)),

        el('section', { class: 'card section' },
          el('button', { class: 'info-btn', onclick: openMemoryModel },
            el('span', { class: 'sky-icon' }, icon('info', 18)),
            el('div', {},
              el('h2', {}, 'About the memory model'),
              el('p', { class: 'section-desc' }, 'How the spaced repetition system works')))),

        el('section', { class: 'card section danger' },
          el('h2', {}, 'Danger zone'),
          el('p', { class: 'section-desc' }, 'Permanently delete all topics, holidays, and settings.'),
          confirming
            ? el('div', { class: 'danger-row' },
              el('p', {}, 'Are you sure? This cannot be undone.'),
              el('button', { class: 'btn btn-danger', onclick: () => { confirming = false; store.resetAll(); } }, 'Yes, delete everything'),
              el('button', { class: 'btn btn-secondary', onclick: () => { confirming = false; render(); } }, 'Cancel'))
            : el('div', {},
              el('button', { class: 'btn btn-danger', onclick: () => { confirming = true; render(); } },
                icon('trash', 16), 'Reset all data')))));
    };

    const unsubscribe = store.subscribe(render);
    render();
    return unsubscribe;
  },
};
