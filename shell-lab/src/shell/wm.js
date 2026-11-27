// Window manager for the shell lab. Geometry rules live in core/geometry.js (tested).
import * as G from '../core/geometry.js';
import { ic } from '../core/icons.js';
import { esc } from '../core/dom.js';
import { announce } from '../core/a11y.js';

/**
 * @typedef {{id:string, app:string, el:HTMLElement, body:HTMLElement, rect:G.Rect, mode:null|'max'|'full'|G.SnapKind, min:boolean, z:number, inst?:{unmount?:()=>void, arg?:(a:any)=>void}}} Win
 */
export function createWM({ layer, ghost, store, bus, apps, menu, gutter = 6, getSpaces = () => [] }) {
  /** @type {Map<string,Win>} */
  const wins = new Map();
  let z = 10, seq = 0, opened = 0, current = 'work';
  const viewport = () => ({ w: innerWidth, h: innerHeight });
  const area = () => G.workArea(viewport());
  const compact = () => G.isCompact(area());
  const reduced = () => document.documentElement.dataset.motion === 'reduced';

  const byApp = appId => [...wins.values()].find(w => w.app === appId);
  const visible = () => [...wins.values()].filter(w => w.space === current);
  const ordered = () => visible().sort((a, b) => b.z - a.z);
  const front = () => ordered().find(w => !w.min) ?? null;

  function targetRect(w) {
    const A = area();
    if (w.mode === 'full') return { x: 0, y: 0, w: innerWidth, h: innerHeight };
    if (compact()) return G.snapRect('max', A, 0);
    if (w.mode) return G.snapRect(w.mode, A, gutter);
    return G.keepOnScreen(w.rect, A);
  }

  function apply(w, animate = false) {
    const r = targetRect(w);
    if (!w.mode && !compact()) w.rect = r; // normal rect is kept reachable
    w.el.classList.toggle('anim', animate && !reduced());
    Object.assign(w.el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    w.el.classList.toggle('max', w.mode === 'max' || compact());
    w.el.classList.toggle('full', w.mode === 'full');
    w.el.classList.toggle('snapped', !!w.mode && w.mode !== 'max' && w.mode !== 'full');
    const mb = w.el.querySelector('[data-a=max]');
    const isMax = w.mode === 'max';
    mb.innerHTML = ic(isMax ? 'restore' : 'square');
    mb.setAttribute('aria-label', isMax ? 'Restore' : 'Maximise');
    w.el.dataset.mode = w.mode ?? (compact() ? 'compact' : 'normal');
    if (animate) setTimeout(() => w.el.classList.remove('anim'), 320);
    bus.emit('win:change', w);
  }

  function saveGeometry(w) {
    if (w.mode || compact()) return;
    const all = store.get('windows') ?? {};
    all[w.app] = { ...w.rect };
    store.set('windows', all);
  }

  function focus(w, { moveFocus = true } = {}) {
    if (!w) return;
    if (w.min) { w.min = false; w.el.classList.remove('min'); }
    w.z = ++z;
    w.el.style.zIndex = String(w.z);
    for (const o of wins.values()) o.el.classList.toggle('front', o === w);
    if (moveFocus && !w.el.contains(document.activeElement)) {
      const first = w.body.querySelector('[autofocus],button,input,select,textarea,[tabindex="0"]');
      (first ?? w.el).focus({ preventScroll: true });
    }
    bus.emit('win:focus', w);
  }

  /** @param {{space?:string, rect?:G.Rect, mode?:any, min?:boolean, restore?:boolean}} [opts] */
  function open(appId, arg, opts = {}) {
    const app = apps[appId];
    if (!app) { console.warn('[yuki] unknown app', appId); return null; }
    const existing = byApp(appId);
    if (existing) {
      if (existing.space !== current && !opts.restore) { // bring it here instead of opening a duplicate
        const from = getSpaces().find(s => s.id === existing.space)?.name;
        existing.space = current; existing.el.hidden = false;
        if (from) announce(`${app.name} moved here from ${from}`);
      }
      if (!opts.restore) focus(existing);
      if (arg !== undefined) existing.inst?.arg?.(arg);
      bus.emit('win:change', existing);
      return existing;
    }

    const id = 'w' + ++seq;
    const el = document.createElement('section');
    el.className = 'win front';
    el.tabIndex = -1;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'false');
    el.setAttribute('aria-labelledby', id + '-t');
    el.dataset.app = appId;
    el.innerHTML = `
      <header class="tb">
        <span aria-hidden="true">${ic(app.icon)}</span>
        <h1 class="ttl" id="${id}-t" style="margin:0;font:inherit;font-weight:500">${esc(app.name)}</h1>
        <span class="sp"></span>
        <button class="ibtn" data-a="min" aria-label="Minimise">${ic('minus')}</button>
        <button class="ibtn" data-a="max" aria-label="Maximise">${ic('square')}</button>
        <button class="ibtn" data-a="close" aria-label="Close ${esc(app.name)}">${ic('x')}</button>
      </header>
      <div class="wb ${app.pad ? 'pad' : ''}"></div>
      <div class="load" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="14"/></svg></div>
      <div class="rz e" data-h="e" aria-hidden="true"></div><div class="rz s" data-h="s" aria-hidden="true"></div>
      <div class="rz w" data-h="w" aria-hidden="true"></div><div class="rz se" data-h="se" aria-hidden="true"></div>
      <div class="rz sw" data-h="sw" aria-hidden="true"></div>`;
    const body = el.querySelector('.wb');
    const saved = opts.rect ?? store.get('windows')?.[appId];
    const rect = saved ? G.keepOnScreen(saved, area()) : G.cascade(opened++, { w: app.w, h: app.h }, area());
    /** @type {Win} */
    const w = { id, app: appId, el, body, rect, mode: opts.mode ?? null, min: !!opts.min, z: 0, space: opts.space ?? current };
    wins.set(id, w);
    layer.append(el);
    el.hidden = w.space !== current;
    if (w.min) el.classList.add('min');
    apply(w);
    try {
      w.inst = app.mount(body, { arg, win: w }) ?? {};
    } catch (e) {
      console.error('[yuki] app failed to start', appId, e);
      body.innerHTML = `<div class="empty"><b>${esc(app.name)} couldn't start.</b><span>Close this window and try again. Details are in the browser console.</span></div>`;
    }
    setTimeout(() => el.querySelector('.load')?.remove(), 700);
    wire(w);
    if (!opts.restore) { focus(w); announce(app.name + ' opened'); }
    else { w.z = ++z; el.style.zIndex = String(w.z); }
    bus.emit('win:open', w);
    return w;
  }

  function close(w) {
    if (!w || !wins.has(w.id)) return;
    try { w.inst?.unmount?.(); } catch (e) { console.error(e); }
    wins.delete(w.id);
    const done = () => w.el.remove();
    if (reduced()) done(); else { w.el.classList.add('closing'); setTimeout(done, 170); }
    announce(apps[w.app].name + ' closed');
    bus.emit('win:close', w);
    const next = front();
    if (next) focus(next); else document.querySelector('#taskbar [tabindex="0"]')?.focus();
  }

  function minimize(w) {
    if (!w) return;
    w.min = true;
    w.el.classList.add('min');
    w.el.classList.remove('front');
    announce(apps[w.app].name + ' minimised');
    bus.emit('win:change', w);
    const next = front();
    if (next) focus(next); else document.querySelector(`#taskbar [data-app="${w.app}"]`)?.focus();
  }

  function setMode(w, mode) {
    if (!w) return;
    if (mode === 'min') return minimize(w);
    w.mode = mode;
    apply(w, true);
    announce(mode === null ? 'Window restored' : mode === 'max' ? 'Window maximised' : mode === 'full' ? 'Full screen. Press Escape to exit.' : 'Window snapped ' + ({ left: 'left', right: 'right', tl: 'top left', tr: 'top right', bl: 'bottom left', br: 'bottom right' })[mode]);
  }

  const toggleMax = w => setMode(w, w.mode === 'max' ? null : 'max');

  function wire(w) {
    const { el } = w;
    el.querySelector('[data-a=close]').onclick = () => close(w);
    el.querySelector('[data-a=min]').onclick = () => minimize(w);
    el.querySelector('[data-a=max]').onclick = () => toggleMax(w);
    el.addEventListener('pointerdown', () => { if (w !== front()) focus(w, { moveFocus: false }); });
    const tb = el.querySelector('.tb');
    tb.addEventListener('dblclick', e => { if (!e.target.closest('button')) toggleMax(w); });
    tb.addEventListener('contextmenu', e => { e.preventDefault(); windowMenu(w, e.clientX, e.clientY); });
    tb.addEventListener('keydown', e => { if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') { e.preventDefault(); const r = tb.getBoundingClientRect(); windowMenu(w, r.left + 20, r.bottom); } });

    // drag to move / snap
    tb.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button') || compact() || w.mode === 'full') return;
      const start = { px: e.clientX, py: e.clientY, rect: { ...targetRect(w) } };
      // Where the window should return to if this drag ends in a snap (WM convention: restore = pre-drag place).
      const restoreTo = { ...(w.mode ? G.fitSize(w.rect, area()) : start.rect) };
      let moved = false, snap = null;
      tb.setPointerCapture(e.pointerId);
      const move = ev => {
        const dx = ev.clientX - start.px, dy = ev.clientY - start.py;
        if (!moved && Math.hypot(dx, dy) < 4) return;
        if (!moved && w.mode) { // tear out of a snap/max: keep pointer at same relative x
          const ratio = (start.px - start.rect.x) / start.rect.w;
          const normal = G.fitSize(w.rect, area());
          w.mode = null;
          start.rect = { ...normal, x: start.px - normal.w * ratio, y: start.py - 20 };
          apply(w);
        }
        moved = true;
        const A = area();
        w.rect = { ...w.rect, x: start.rect.x + dx, y: Math.max(A.y, start.rect.y + dy) };
        Object.assign(el.style, { left: w.rect.x + 'px', top: w.rect.y + 'px' });
        snap = G.detectSnap({ x: ev.clientX, y: ev.clientY }, viewport());
        if (snap) {
          const g = G.snapRect(snap, A, gutter);
          Object.assign(ghost.style, { display: 'block', left: g.x + 'px', top: g.y + 'px', width: g.w + 'px', height: g.h + 'px' });
        } else ghost.style.display = 'none';
      };
      let ended = false;
      const up = ev => {
        if (ended) return; ended = true;
        if (ev?.type === 'pointerup') move(ev); // apply the final position (moves can be coalesced into pointerup)
        tb.removeEventListener('pointermove', move);
        tb.removeEventListener('pointerup', up);
        tb.removeEventListener('pointercancel', up);
        ghost.style.display = 'none';
        if (!moved) return;
        if (snap) { w.rect = restoreTo; setMode(w, snap); } else { apply(w); saveGeometry(w); }
      };
      tb.addEventListener('pointermove', move);
      tb.addEventListener('pointerup', up);
      tb.addEventListener('pointercancel', up);
      tb.addEventListener('lostpointercapture', up, { once: true });
    });

    // resize
    el.querySelectorAll('.rz').forEach(h => h.addEventListener('pointerdown', e => {
      if (e.button !== 0 || compact() || w.mode) return;
      e.stopPropagation();
      h.setPointerCapture(e.pointerId);
      const s = { ...w.rect }, px = e.clientX, py = e.clientY;
      const move = ev => {
        w.rect = G.resizeFrom(s, h.dataset.h, ev.clientX - px, ev.clientY - py, area());
        Object.assign(el.style, { left: w.rect.x + 'px', width: w.rect.w + 'px', height: w.rect.h + 'px' });
      };
      let done = false;
      const up = ev => {
        if (done) return; done = true;
        if (ev?.type === 'pointerup') move(ev);
        h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('lostpointercapture', up);
        apply(w); saveGeometry(w);
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
      h.addEventListener('lostpointercapture', up); // never leave a resize stuck
    }));
  }

  function windowMenu(w, x, y) {
    const name = apps[w.app].name;
    menu.open([
      { label: 'Minimise', icon: 'minus', kbd: 'Alt ↓', run: () => minimize(w) },
      { label: w.mode === 'max' ? 'Restore' : 'Maximise', icon: w.mode === 'max' ? 'restore' : 'square', kbd: 'Alt ↑', run: () => toggleMax(w), disabled: compact() },
      { label: w.mode === 'full' ? 'Exit full screen' : 'Full screen', icon: 'full', kbd: 'Alt Enter', run: () => setMode(w, w.mode === 'full' ? null : 'full') },
      '-',
      { label: 'Snap left half', icon: 'snapLeft', kbd: 'Alt ←', run: () => setMode(w, 'left'), disabled: compact() },
      { label: 'Snap right half', icon: 'snapRight', kbd: 'Alt →', run: () => setMode(w, 'right'), disabled: compact() },
      { label: 'Top-left quarter', run: () => setMode(w, 'tl'), disabled: compact() },
      { label: 'Top-right quarter', run: () => setMode(w, 'tr'), disabled: compact() },
      { label: 'Bottom-left quarter', run: () => setMode(w, 'bl'), disabled: compact() },
      { label: 'Bottom-right quarter', run: () => setMode(w, 'br'), disabled: compact() },
      '-',
      ...getSpaces().filter(s => s.id !== w.space).map((s, i) => ({ label: 'Move to ' + s.name, icon: 'layers', run: () => moveToSpace(w, s.id) })),
      '-',
      { label: 'Close ' + name, icon: 'x', kbd: 'Alt W', run: () => close(w) },
    ], x, y, { label: name + ' window menu' });
  }

  function setSpace(id) {
    current = id;
    for (const w of wins.values()) { w.el.hidden = w.space !== id; w.el.classList.remove('front'); }
    const f = front();
    if (f) focus(f, { moveFocus: false });
    bus.emit('win:space', id);
  }
  function moveToSpace(w, id) {
    if (!w) return;
    w.space = id;
    w.el.hidden = id !== current;
    const sp = getSpaces().find(s => s.id === id);
    announce(`${apps[w.app].name} moved to ${sp?.name ?? id}`);
    bus.emit('win:change', w);
    const f = front(); if (f && id !== current) focus(f);
  }
  const snapshot = () => [...wins.values()].map(w => ({ app: w.app, space: w.space, rect: { ...w.rect }, mode: w.mode === 'full' ? null : w.mode, min: w.min }));

  function cycle(dir = 1) {
    const list = visible().filter(w => !w.min).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    if (list.length < 1) return;
    const cur = front();
    const i = Math.max(0, list.indexOf(cur));
    const next = list[(i + dir + list.length) % list.length];
    focus(next);
    announce(apps[next.app].name);
  }

  function relayout() { for (const w of wins.values()) apply(w); }
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(relayout, 60); });

  return {
    open, close, minimize, focus, setMode, toggleMax, cycle, relayout, windowMenu, setSpace, moveToSpace, snapshot,
    front, byApp, list: () => [...wins.values()], visible, space: () => current,
    snapFront(dir) {
      const w = front(); if (!w || compact()) return false;
      const cur = w.mode === 'full' ? 'max' : w.mode;
      setMode(w, G.nextSnap(cur, dir));
      return true;
    },
  };
}
