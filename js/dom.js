/** Small element builder: el('button', { class: 'btn', onclick: fn }, 'Label') */
export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class' || key === 'className') node.className = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (['checked', 'disabled', 'value', 'readOnly'].includes(key)) node[key] = value;
    else if (key === 'ariaLabel') node.setAttribute('aria-label', value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return node;
}

/** A labelled form field. */
export function field(labelText, ...children) {
  return el('div', {}, el('label', { class: 'label' }, labelText), ...children);
}
