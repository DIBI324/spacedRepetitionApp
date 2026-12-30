import { el } from './dom.js';
import { icon } from './icons.js';

/**
 * Opens a modal. Returns { close, content, setTitle }.
 * Render into `content`; it is a plain element the caller owns.
 */
export function openModal({ title, size = 'lg' }) {
  const heading = el('h2', {}, title);
  const content = el('div', { class: 'modal-body' });
  let overlay;

  let pressedOutside = false;
  const onKey = e => { if (e.key === 'Escape') close(); };
  function close() {
    overlay.remove();
    window.removeEventListener('hashchange', close);
    document.removeEventListener('keydown', onKey);
  }

  overlay = el('div', {
    class: 'modal-overlay',
    // Only close when the click starts and ends outside, so text selection is safe.
    onmousedown: e => { pressedOutside = e.target === overlay; },
    onclick: e => { if (pressedOutside && e.target === overlay) close(); },
  },
    el('div', { class: `modal modal-${size}`, role: 'dialog', 'aria-modal': 'true' },
      el('div', { class: 'modal-header' },
        heading,
        el('button', { class: 'icon-btn', ariaLabel: 'Close', onclick: close }, icon('x', 18))),
      content));

  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(overlay);
  return { close, content, setTitle: t => { heading.textContent = t; } };
}
