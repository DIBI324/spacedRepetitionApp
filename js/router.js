/** Hash-based view switching. Each view: { mount(root) } → optional cleanup fn. */
const routes = new Map();
const navListeners = new Set();
let activeName = null;
let teardown = null;

export function registerView(name, view) { routes.set(name, view); }
export function go(name) { location.hash = name; }
export function onNavigate(fn) { navListeners.add(fn); }

function resolve() {
  const requested = location.hash.slice(1);
  const target = routes.has(requested) ? requested : 'studio';
  if (target === activeName) return;

  teardown?.();
  teardown = null;
  activeName = target;

  const root = document.getElementById('view');
  root.replaceChildren();
  const cleanup = routes.get(target).mount(root);
  teardown = typeof cleanup === 'function' ? cleanup : null;
  navListeners.forEach(fn => fn(target));
}

export function startRouter() {
  window.addEventListener('hashchange', resolve);
  resolve();
}
