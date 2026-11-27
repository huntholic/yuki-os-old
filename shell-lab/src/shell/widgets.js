// Desktop widgets — per space, draggable, resizable, keyboard-movable. Content is real (tasks/notes persist).
import { $, esc, hhmm, longDate } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';

export const WIDGET_TYPES = {
  clock: { name: 'Clock', icon: 'clock', w: 440, h: 200, minW: 260, minH: 140 },
  tasks: { name: 'Tasks', icon: 'tasks', w: 340, h: 240, minW: 240, minH: 140 },
  note: { name: 'Note', icon: 'note', w: 340, h: 200, minW: 220, minH: 120 },
  status: { name: 'Status', icon: 'info', w: 300, h: 190, minW: 220, minH: 140 },
};
const GRID = 8;
const snapG = v => Math.round(v / GRID) * GRID;

function defaultRect(type, index, list) {
  const t = WIDGET_TYPES[type];
  if (type === 'status') return { x: Math.max(24, innerWidth - t.w - 24), y: 24, w: t.w, h: t.h };
  let y = 32;
  for (const w of list.slice(0, index)) if (w.type !== 'status') y += (w.h ?? WIDGET_TYPES[w.type].h) + 16;
  return { x: 40, y, w: t.w, h: t.h };
}
function clampRect(r, minW, minH) {
  const maxW = innerWidth - 16, maxH = innerHeight - 96;
  const w = Math.max(minW, Math.min(r.w, maxW)), h = Math.max(minH, Math.min(r.h, maxH));
  return { x: Math.max(0, Math.min(r.x, innerWidth - 80)), y: Math.max(0, Math.min(r.y, innerHeight - 84 - 40)), w, h };
}

export function createWidgets({ layer, store, flow, device, notifications, bus, menu }) {
  let timer = null;
  const list = () => flow.current().widgets;
  const save = next => flow.updateSpace(flow.current().id, { widgets: next });

  function render() {
    clearInterval(timer);
    const sp = flow.current();
    const ws = sp.widgets;
    layer.replaceChildren();
    ws.forEach((w, i) => {
      const t = WIDGET_TYPES[w.type];
      const r = clampRect(w.x == null ? defaultRect(w.type, i, ws) : w, t.minW, t.minH);
      const el = document.createElement('section');
      el.className = `wd glass ${w.type}`;
      el.tabIndex = 0;
      el.dataset.type = w.type;
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', `${t.name} widget`);
      Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      el.innerHTML = `<div class="wh"><span class="label${w.type === 'clock' ? ' sr' : ''}">${esc(t.name)}${w.type === 'tasks' ? ' · ' + esc(sp.name) : ''}</span><button class="ibtn" data-wmenu aria-label="${esc(t.name)} widget options">${ic('more')}</button></div><div class="wd-body"></div><div class="wrz" aria-hidden="true"></div>`;
      layer.append(el);
      fill(el, w.type, sp);
      wire(el, w.type, t);
    });
    timer = setInterval(() => layer.querySelectorAll('.wd.clock,.wd.status').forEach(el => fill(el, el.dataset.type, flow.current())), 10000);
  }

  function fill(el, type, sp) {
    const body = $('.wd-body', el);
    if (type === 'clock') {
      const d = new Date(), h = d.getHours();
      body.innerHTML = `<div class="big" aria-label="${hhmm(d)}">${hhmm(d)}</div><div class="dt">${esc(longDate(d))}</div><div class="sp">${esc(h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')} · ${esc(sp.name)} space</div>`;
    } else if (type === 'status') {
      const s = device.get(), n = notifications.unread(), silent = store.get('notifications.silent');
      body.innerHTML = `<dl class="kv"><dt>Network</dt><dd>${s.online ? 'Online' : 'Offline'}</dd><dt>Battery</dt><dd>${s.battery ? `${s.battery.level}%${s.battery.charging ? ' · charging' : ''}` : 'Not reported'}</dd><dt>Unread</dt><dd>${n}</dd><dt>Silent</dt><dd>${silent ? 'On' : 'Off'}</dd></dl>`;
    } else if (type === 'tasks') {
      const tasks = sp.tasks;
      body.innerHTML = `<div class="tasks" role="list">${tasks.length ? tasks.map(t => `<div class="task" role="listitem"><input type="checkbox" id="tk-${esc(t.id)}" data-tid="${esc(t.id)}" ${t.done ? 'checked' : ''}><span><label for="tk-${esc(t.id)}">${esc(t.text)}</label></span><button class="ibtn" data-tdel="${esc(t.id)}" aria-label="Delete task ${esc(t.text)}">${ic('x')}</button></div>`).join('') : `<span class="faint" style="font-size:var(--t-md)">No tasks in this space yet.</span>`}</div>
        <form class="add"><input name="t" placeholder="Add a task…" aria-label="Add a task to ${esc(sp.name)}" maxlength="140"><button class="ibtn" aria-label="Add task">${ic('plus')}</button></form>`;
      const setTasks = next => flow.updateSpace(sp.id, { tasks: next });
      body.querySelectorAll('[data-tid]').forEach(c => (c.onchange = () => { setTasks(flow.current().tasks.map(t => (t.id === c.dataset.tid ? { ...t, done: c.checked } : t))); announce(c.checked ? 'Task done' : 'Task reopened'); }));
      body.querySelectorAll('[data-tdel]').forEach(b => (b.onclick = () => { setTasks(flow.current().tasks.filter(t => t.id !== b.dataset.tdel)); fill(el, type, flow.current()); announce('Task deleted'); $('input[name=t]', body)?.focus(); }));
      $('form', body).onsubmit = e => { e.preventDefault(); const v = e.target.t.value.trim(); if (!v) return; setTasks([...flow.current().tasks, { id: 't' + Date.now(), text: v, done: false }]); fill(el, type, flow.current()); $('input[name=t]', body).focus(); announce('Task added'); };
    } else if (type === 'note') {
      body.innerHTML = `<textarea aria-label="Note for ${esc(sp.name)} space" placeholder="Write something for this space…" maxlength="2000"></textarea>`;
      const ta = $('textarea', body); ta.value = sp.note; let nt;
      ta.oninput = () => { clearTimeout(nt); nt = setTimeout(() => flow.updateSpace(sp.id, { note: ta.value }), 400); };
    }
  }

  function rectOf(el) { return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }; }
  function persist(el) {
    const r = rectOf(el);
    save(list().map(w => (w.type === el.dataset.type ? { ...w, ...r } : w)));
  }
  function place(el, r, t) {
    const c = clampRect({ x: snapG(r.x), y: snapG(r.y), w: snapG(r.w), h: snapG(r.h) }, t.minW, t.minH);
    Object.assign(el.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' });
  }

  function wire(el, type, t) {
    const head = $('.wh', el), grip = $('.wrz', el);
    head.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button')) return;
      head.setPointerCapture(e.pointerId);
      const s = rectOf(el), px = e.clientX, py = e.clientY;
      const mv = ev => place(el, { ...s, x: s.x + ev.clientX - px, y: s.y + ev.clientY - py }, t);
      const up = ev => { mv(ev); head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); persist(el); };
      head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
    });
    grip.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.stopPropagation(); grip.setPointerCapture(e.pointerId);
      const s = rectOf(el), px = e.clientX, py = e.clientY;
      const mv = ev => place(el, { ...s, w: s.w + ev.clientX - px, h: s.h + ev.clientY - py }, t);
      const up = ev => { mv(ev); grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); persist(el); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up);
    });
    const openMenu = (x, y) => menu.open([
      { label: 'Move or resize with keyboard', icon: 'move', run: () => keyboardMode(el, t) },
      { label: 'Reset position', run: () => { save(list().map(w => (w.type === type ? { type } : w))); render(); } },
      '-',
      { label: `Remove ${t.name} widget`, icon: 'x', run: () => remove(type) },
    ], x, y, { label: `${t.name} widget options` });
    $('[data-wmenu]', el).onclick = e => { const r = e.currentTarget.getBoundingClientRect(); openMenu(r.left, r.bottom + 4); };
    el.addEventListener('contextmenu', e => { if (e.target.closest('textarea,input')) return; e.preventDefault(); e.stopPropagation(); openMenu(e.clientX, e.clientY); });
  }

  function keyboardMode(el, t) {
    el.classList.add('moving'); el.focus();
    announce('Move mode. Arrow keys move, Shift plus arrows resize, Enter or Escape to finish.', { assertive: true });
    const onKey = e => {
      const r = rectOf(el), step = GRID * (e.altKey ? 4 : 1);
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (k) {
        e.preventDefault(); e.stopPropagation();
        if (e.shiftKey) place(el, { ...r, w: r.w + k[0] * step, h: r.h + k[1] * step }, t);
        else place(el, { ...r, x: r.x + k[0] * step, y: r.y + k[1] * step }, t);
      } else if (e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        el.classList.remove('moving'); el.removeEventListener('keydown', onKey, true); persist(el); announce('Widget placed');
      }
    };
    el.addEventListener('keydown', onKey, true);
  }

  function add(type) {
    if (!WIDGET_TYPES[type] || list().some(w => w.type === type)) return false;
    save([...list(), { type }]); render(); announce(`${WIDGET_TYPES[type].name} widget added`); return true;
  }
  function remove(type) { save(list().filter(w => w.type !== type)); render(); announce(`${WIDGET_TYPES[type].name} widget removed`); }
  function reset() { save(list().map(w => ({ type: w.type }))); render(); }

  bus.on('win:space', render);
  bus.on('notify:change', () => layer.querySelectorAll('.wd.status').forEach(el => fill(el, 'status', flow.current())));
  device.subscribe(() => layer.querySelectorAll('.wd.status').forEach(el => fill(el, 'status', flow.current())));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 120); });
  render();
  return { render, add, remove, reset, has: type => list().some(w => w.type === type) };
}
