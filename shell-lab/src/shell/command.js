// Yuki Command UI. Ranking + providers live in core/command.js (tested, < 50 ms for 5k items).
import { $, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { search } from '../core/command.js';
import { trapFocus, announce } from '../core/a11y.js';

export function createCommand({ node, scrim, providers, onRun }) {
  let results = [], sel = 0, release = null;
  node.innerHTML = `
    <div class="in">${ic('search', 'lg')}<input id="cmdq" role="combobox" aria-expanded="true" aria-controls="cmdres" aria-autocomplete="list" aria-activedescendant="" aria-label="Search apps, settings, spaces and actions, or type a calculation" placeholder="Search, calculate (12*8), convert (10 km to mi), or “timer 5”" autocomplete="off" spellcheck="false"></div>
    <div id="cmdres" class="list" role="listbox" aria-label="Results"></div>
    <div class="foot"><span><span class="kbd">↑</span> <span class="kbd">↓</span> move</span><span><span class="kbd">Enter</span> run</span><span><span class="kbd">Tab</span> next group</span><span><span class="kbd">Esc</span> close</span><span style="margin-left:auto">Works offline</span></div>`;
  const input = $('#cmdq', node), list = $('#cmdres', node);
  const runnable = i => results[i] && !results[i].hint;

  function draw() {
    results = search(input.value, providers);
    if (!runnable(sel)) sel = Math.max(0, results.findIndex((_, i) => runnable(i)));
    let last = '', html = '';
    results.forEach((r, i) => {
      if (r.group !== last) { html += `<div class="grp label" role="presentation">${esc(r.group)}</div>`; last = r.group; }
      html += `<div class="item" role="option" id="cr-${i}" data-i="${i}" aria-selected="${i === sel}" ${r.hint ? 'aria-disabled="true"' : ''}>${ic(r.icon ?? 'search')}<span>${esc(r.title)}</span><small>${esc(r.subtitle ?? '')}</small></div>`;
    });
    const onlyFallback = results.length && results.every(r => r.fallback);
    if (onlyFallback) html = `<div class="empty" style="padding:14px 20px 6px"><span>No results in YUKI for “${esc(input.value)}”.</span></div>` + html;
    list.innerHTML = results.length ? html : `<div class="empty" style="padding:20px"><span>No results for “${esc(input.value)}”.</span><span class="faint" style="font-size:var(--t-sm)">Try an app, a setting like “contrast”, a space, or a sum like 18*4.</span></div>`;
    input.setAttribute('aria-activedescendant', results.length ? 'cr-' + sel : '');
    list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }
  function move(d) {
    if (!results.length) return;
    let i = sel;
    for (let k = 0; k < results.length; k++) { i = (i + d + results.length) % results.length; if (runnable(i)) break; }
    sel = i; draw();
  }
  function nextGroup() {
    if (!results.length) return;
    const g = results[sel]?.group;
    const i = results.findIndex((r, j) => j > sel && r.group !== g && !r.hint);
    sel = i >= 0 ? i : results.findIndex(r => !r.hint); draw();
  }
  function run(i) {
    const r = results[i]; if (!r || r.hint) return;
    close();
    onRun?.(r);
    try { r.run(); } catch (e) { console.error('[yuki] command failed', e); }
  }
  input.addEventListener('input', () => { sel = 0; draw(); announce(`${results.filter(r => !r.hint).length} results`); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Tab') { e.preventDefault(); nextGroup(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  list.addEventListener('click', e => { const it = e.target.closest('[data-i]'); if (it) run(+it.dataset.i); });
  list.addEventListener('pointermove', e => { const it = e.target.closest('[data-i]'); if (it && +it.dataset.i !== sel && runnable(+it.dataset.i)) { sel = +it.dataset.i; draw(); } });
  scrim.addEventListener('click', () => close());

  function open(prefill = '') {
    if (!node.hidden) { input.select(); return; }
    scrim.hidden = false; node.hidden = false;
    input.value = prefill; sel = 0; draw();
    release = trapFocus(node, document.activeElement);
    input.focus();
  }
  function close() { if (node.hidden) return; node.hidden = true; scrim.hidden = true; release?.(); release = null; }
  return { open, close, isOpen: () => !node.hidden };
}
