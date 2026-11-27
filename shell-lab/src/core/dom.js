// DOM helpers. All user-facing strings go through esc() or textContent.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pad2 = n => String(n).padStart(2, '0');
export const hhmm = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());
export const longDate = d => d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** Build an element from an HTML string (trusted template, escaped values). */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** Roving tabindex for a toolbar/list: arrows move focus among `selector` items inside `container`. */
export function roving(container, selector, { orientation = 'horizontal' } = {}) {
  const prev = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
  const next = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
  const sync = () => {
    const items = $$(selector, container);
    if (!items.some(i => i.tabIndex === 0) && items[0]) items[0].tabIndex = 0;
    items.forEach(i => { if (i.tabIndex !== 0) i.tabIndex = -1; });
  };
  container.addEventListener('keydown', e => {
    const items = $$(selector, container);
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === prev) j = (i - 1 + items.length) % items.length;
    else if (e.key === next) j = (i + 1) % items.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = items.length - 1;
    if (j === null) return;
    e.preventDefault();
    items.forEach(x => (x.tabIndex = -1));
    items[j].tabIndex = 0;
    items[j].focus();
  });
  container.addEventListener('focusin', e => {
    const items = $$(selector, container);
    if (items.includes(e.target)) { items.forEach(x => (x.tabIndex = -1)); e.target.tabIndex = 0; }
  });
  return sync;
}
