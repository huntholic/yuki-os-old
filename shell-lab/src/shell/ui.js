// Shared shell UI primitives: context menu, toasts, tooltips.
import { esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';

/** @typedef {{label:string, icon?:string, kbd?:string, run?:()=>void, disabled?:boolean}|'-'} MenuItem */

export function createContextMenu(node) {
  let opener = null;
  const items = () => [...node.querySelectorAll('[role=menuitem]:not([aria-disabled=true])')];
  function close(restore = true) {
    if (node.hidden) return;
    node.hidden = true;
    node.replaceChildren();
    document.removeEventListener('pointerdown', outside, true);
    if (restore && opener && document.contains(opener)) opener.focus();
    opener = null;
  }
  const outside = e => { if (!node.contains(e.target)) close(false); };
  /** @param {MenuItem[]} list */
  function open(list, x, y, { label = 'Menu' } = {}) {
    close(false);
    opener = document.activeElement;
    node.setAttribute('aria-label', label);
    node.innerHTML = list.map((it, i) => it === '-'
      ? '<div class="hr" role="separator"></div>'
      : `<button class="item" role="menuitem" data-i="${i}" ${it.disabled ? 'aria-disabled="true"' : ''} tabindex="-1">${it.icon ? ic(it.icon) : '<span style="width:16px"></span>'}<span>${esc(it.label)}</span>${it.kbd ? `<small>${esc(it.kbd)}</small>` : ''}</button>`).join('');
    node.classList.add('list');
    node.hidden = false;
    const r = node.getBoundingClientRect();
    node.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px';
    node.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
    items()[0]?.focus();
    node.onclick = e => {
      const b = e.target.closest('[role=menuitem]');
      if (!b || b.getAttribute('aria-disabled') === 'true') return;
      const it = list[+b.dataset.i];
      close();
      it.run?.();
    };
    node.onkeydown = e => {
      const f = items(), i = f.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); f[(i + 1) % f.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); f[(i - 1 + f.length) % f.length]?.focus(); }
      else if (e.key === 'Home') { e.preventDefault(); f[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); f.at(-1)?.focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); close(); }
    };
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
  }
  return { open, close, isOpen: () => !node.hidden };
}

export function createToaster(node) {
  return function toast(message, { icon = 'check', ms = 3200 } = {}) {
    const t = document.createElement('div');
    t.className = 'toast glass';
    t.setAttribute('role', 'status');
    t.innerHTML = `<span class="ic">${ic(icon)}</span><b style="align-self:center;font-weight:400">${esc(message)}</b>`;
    node.prepend(t);
    while (node.children.length > 3) node.lastElementChild.remove();
    announce(message);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, ms);
  };
}

/** Tooltips for any element with data-tip inside root (hover + keyboard focus). */
export function attachTooltips(root) {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('aria-hidden', 'true'); // the element itself carries aria-label
  document.body.append(tip);
  const show = el => {
    tip.textContent = el.dataset.tip;
    const r = el.getBoundingClientRect();
    tip.style.left = r.left + r.width / 2 + 'px';
    tip.style.top = r.top - 8 + 'px';
    tip.classList.add('show');
  };
  const hide = () => tip.classList.remove('show');
  root.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el) show(el); });
  root.addEventListener('pointerout', e => { if (e.target.closest('[data-tip]')) hide(); });
  root.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) show(el); });
  root.addEventListener('focusout', hide);
  root.addEventListener('pointerdown', hide);
}

/** Touch long-press → contextmenu event (touch support where hardware permits). */
export function enableLongPress(root, ms = 520) {
  let timer = null, start = null;
  root.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    start = { x: e.clientX, y: e.clientY, target: e.target };
    timer = setTimeout(() => {
      start.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y }));
    }, ms);
  });
  const cancel = e => { if (timer && (!start || e.type !== 'pointermove' || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10)) { clearTimeout(timer); timer = null; } };
  root.addEventListener('pointermove', cancel);
  root.addEventListener('pointerup', cancel);
  root.addEventListener('pointercancel', cancel);
}

/** Modal dialogs: prompt, confirm, and an area picker for Screenshot. Keyboard and screen-reader friendly. */
export function createDialogs(node) {
  let busy = null;
  function show(html, label) {
    node.innerHTML = html; node.hidden = false; node.setAttribute('aria-label', label);
    document.getElementById('scrim').hidden = false;
  }
  function hide() { node.hidden = true; node.replaceChildren(); document.getElementById('scrim').hidden = true; }
  function run(build) {
    if (busy) return Promise.resolve(null);
    const opener = document.activeElement;
    busy = new Promise(resolve => build(v => { hide(); busy = null; opener?.focus?.(); resolve(v); }));
    return busy;
  }
  const trapTab = done => e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
    if (e.key === 'Tab') { const f = [...node.querySelectorAll('input,button')]; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  };
  return {
    prompt(title, value = '') {
      return run(done => {
        show(`<form class="dlg"><h2 id="dT">${esc(title)}</h2><input class="field" id="dIn" aria-labelledby="dT" value="${esc(value)}" maxlength="120"><div class="row" style="justify-content:flex-end;gap:8px"><button type="button" class="btn" id="dNo">Cancel</button><button class="btn pri">OK</button></div></form>`, title);
        const f = node.querySelector('form'), inp = node.querySelector('#dIn');
        inp.focus(); const dot = value.lastIndexOf('.'); inp.setSelectionRange(0, dot > 0 ? dot : value.length);
        f.onsubmit = e => { e.preventDefault(); done(inp.value.trim() || null); };
        node.querySelector('#dNo').onclick = () => done(null);
        node.onkeydown = trapTab(done);
      });
    },
    confirm(title, body, ok = 'OK') {
      return run(done => {
        show(`<div class="dlg" role="alertdialog" aria-labelledby="dT" aria-describedby="dB"><h2 id="dT">${esc(title)}</h2><p id="dB" class="muted">${esc(body)}</p><div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" id="dNo">Cancel</button><button class="btn pri" id="dOk">${esc(ok)}</button></div></div>`, title);
        node.querySelector('#dNo').focus();
        node.querySelector('#dNo').onclick = () => done(false);
        node.querySelector('#dOk').onclick = () => done(true);
        node.onkeydown = trapTab(v => done(v ?? false));
      }).then(v => !!v);
    },
    pickArea() {
      return new Promise(resolve => {
        const o = document.createElement('div'); o.className = 'areapick'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Select an area. Drag with the mouse, or press Enter for the whole screen, Escape to cancel.');
        o.innerHTML = '<div class="hint">Drag to select an area · Enter = whole screen · Esc = cancel</div><div class="sel" hidden></div>'; o.tabIndex = 0;
        document.body.append(o); o.focus();
        const sel = o.querySelector('.sel'); let s = null;
        const finish = r => { o.remove(); resolve(r); };
        o.onkeydown = e => { if (e.key === 'Escape') finish(null); if (e.key === 'Enter') finish({ x: 0, y: 0, w: innerWidth, h: innerHeight }); };
        o.onpointerdown = e => { s = { x: e.clientX, y: e.clientY }; o.setPointerCapture(e.pointerId); sel.hidden = false; };
        o.onpointermove = e => { if (!s) return; Object.assign(sel.style, { left: Math.min(s.x, e.clientX) + 'px', top: Math.min(s.y, e.clientY) + 'px', width: Math.abs(e.clientX - s.x) + 'px', height: Math.abs(e.clientY - s.y) + 'px' }); };
        o.onpointerup = e => { if (!s) return; const r = { x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY), w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y) }; finish(r.w > 8 && r.h > 8 ? r : null); };
      });
    },
  };
}
