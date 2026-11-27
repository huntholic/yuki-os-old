// Notification service + banners + Notification Center. Policy lives in core/notify.js (tested).
import { $, esc, hhmm } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce, trapFocus } from '../core/a11y.js';
import { decide, group, validate } from '../core/notify.js';
import { drawInk } from './wallpaper.js';

/** Notification sources known to the lab, shown in Settings → Notifications. */
export const SOURCES = {
  system: { name: 'System', icon: 'info' },
  flow: { name: 'Yuki Flow', icon: 'layers' },
  timers: { name: 'Timers & reminders', icon: 'clock' },
  settings: { name: 'Settings', icon: 'settings' },
  demo: { name: 'Test notifications', icon: 'bell' },
};

let audio = null;
function ping(volume) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime, gain = audio.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.18 * (volume / 100), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    gain.connect(audio.destination);
    [880, 1320].forEach((f, i) => { const o = audio.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(gain); o.start(t + i * 0.07); o.stop(t + 0.5); });
  } catch { /* audio unavailable — silent is fine */ }
}
export const testPing = v => ping(v);

export function createNotifications({ store, bus, toasts, center, openApp }) {
  const actions = new Map(); // id → {label, run} (not persisted)
  let seq = Date.now();
  const hist = () => store.get('notifications.history');
  const save = list => store.set('notifications.history', list.slice(0, 100));
  const unread = () => hist().filter(n => !n.read).length;

  function post(input) {
    const n = { ...validate(input), id: 'n' + ++seq, time: Date.now(), read: false };
    const prefs = store.get('notifications');
    const how = decide(n, { silent: prefs.silent, allowUrgent: prefs.allowUrgent, quiet: prefs.quiet, perms: prefs.perms, now: new Date() });
    if (how === 'drop') return { id: n.id, delivered: 'drop' };
    if (input.action) actions.set(n.id, input.action);
    save([n, ...hist()]);
    if (how === 'banner') {
      banner(n);
      if (prefs.sound && prefs.volume > 0) ping(prefs.volume);
    }
    bus.emit('notify:change');
    if (!center.hidden) renderCenter();
    return { id: n.id, delivered: how };
  }

  function banner(n) {
    const src = SOURCES[n.app] ?? SOURCES.system;
    const t = document.createElement('div');
    t.className = 'toast glass' + (n.priority === 'urgent' ? ' urgent' : '');
    t.setAttribute('role', n.priority === 'urgent' ? 'alert' : 'status');
    const act = actions.get(n.id);
    t.innerHTML = `<span class="ic">${ic(src.icon)}</span><small>${esc(src.name)} · ${hhmm(new Date(n.time))}</small>
      <button class="ibtn close" aria-label="Dismiss notification">${ic('x')}</button>
      <b>${esc(n.title)}</b>${n.body ? `<p>${esc(n.body)}</p>` : ''}
      ${act ? `<div class="acts"><button class="btn sm" data-act>${esc(act.label)}</button></div>` : ''}`;
    toasts.prepend(t);
    while (toasts.children.length > 3) toasts.lastElementChild.remove();
    const remove = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
    t.querySelector('.close').onclick = remove;
    t.querySelector('[data-act]')?.addEventListener('click', () => { remove(); markRead(n.id); act.run(); });
    if (n.priority !== 'urgent') setTimeout(remove, 6000);
    if (n.priority !== 'urgent') announce(`${src.name}: ${n.title}`);
  }

  function markRead(id) { save(hist().map(n => (id === undefined || n.id === id ? { ...n, read: true } : n))); bus.emit('notify:change'); }
  function dismiss(id) { save(hist().filter(n => n.id !== id)); actions.delete(id); bus.emit('notify:change'); renderCenter(); }
  function clearApp(app) { save(hist().filter(n => n.app !== app)); bus.emit('notify:change'); renderCenter(); announce('Cleared'); }
  function clearAll() { save([]); actions.clear(); bus.emit('notify:change'); renderCenter(); announce('All notifications cleared'); }

  // ---- Notification Center ----
  let release = null, opener = null;
  function renderCenter() {
    if (center.hidden) return;
    const d = new Date(), prefs = store.get('notifications');
    const groups = group(hist());
    center.innerHTML = `
      <div class="nch">
        <div class="row" style="justify-content:space-between;align-items:flex-start">
          <div><div class="day">${esc(d.toLocaleDateString(undefined, { weekday: 'long' }))}</div><div class="muted">${esc(d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }))}</div></div>
          <button class="ibtn" id="ncClose" aria-label="Close Notification Center">${ic('x')}</button>
        </div>
        <div class="row" style="justify-content:space-between;margin-top:12px">
          <span><b style="font-weight:500">Silent Mode</b><br><small class="faint">${prefs.silent ? 'Only urgent notifications break through' : 'Notifications can appear as banners'}</small></span>
          <button class="tog" role="switch" id="ncSilent" aria-checked="${prefs.silent}" aria-label="Silent Mode"></button>
        </div>
      </div>
      <div class="ncl" role="list" aria-label="Notifications">
        ${groups.length ? groups.map(g => {
          const src = SOURCES[g.app] ?? SOURCES.system;
          return `<section class="ngrp" aria-label="${esc(src.name)}"><div class="gh">${ic(src.icon)}<b>${esc(src.name)}</b><span class="mono">${g.items.length}</span><button class="btn ghost sm" data-clear="${esc(g.app)}" aria-label="Clear ${esc(src.name)} notifications">Clear</button></div>
            ${g.items.map(n => `<article class="note ${n.read ? '' : 'unread'} ${n.priority === 'urgent' ? 'urgent' : ''}" role="listitem" aria-label="${esc(n.title)}">
              <b>${esc(n.title)}</b><span class="x"><time>${hhmm(new Date(n.time))}</time><button class="ibtn" data-dismiss="${n.id}" aria-label="Dismiss ${esc(n.title)}">${ic('x')}</button></span>
              ${n.body ? `<p>${esc(n.body)}</p>` : ''}
              ${actions.get(n.id) ? `<div><button class="btn sm" data-run="${n.id}" style="margin-top:6px">${esc(actions.get(n.id).label)}</button></div>` : ''}</article>`).join('')}</section>`;
        }).join('') : `<div class="empty"><span class="art" aria-hidden="true"><canvas width="112" height="112" style="width:112px;height:112px"></canvas></span><b>All quiet.</b><span>New notifications will appear here.</span></div>`}
      </div>
      <div class="row" style="padding:10px 14px;border-top:1px solid var(--line);justify-content:space-between">
        <button class="btn ghost sm" id="ncSet">${ic('settings')}Notification settings</button>
        <button class="btn sm" id="ncClear" ${groups.length ? '' : 'disabled'}>Clear all</button>
      </div>`;
    const cv = center.querySelector('canvas');
    if (cv) drawInk(cv, { w: 112, h: 112, dark: document.documentElement.dataset.theme !== 'light', detail: 0.3 });
    $('#ncClose', center).onclick = closeCenter;
    $('#ncSilent', center).onclick = () => { store.set('notifications.silent', !store.get('notifications.silent')); renderCenter(); $('#ncSilent', center).focus(); };
    $('#ncClear', center).onclick = clearAll;
    $('#ncSet', center).onclick = () => { closeCenter(); openApp('settings', 'notifications'); };
    center.querySelectorAll('[data-clear]').forEach(b => (b.onclick = () => clearApp(b.dataset.clear)));
    center.querySelectorAll('[data-dismiss]').forEach(b => (b.onclick = () => dismiss(b.dataset.dismiss)));
    center.querySelectorAll('[data-run]').forEach(b => (b.onclick = () => { const a = actions.get(b.dataset.run); closeCenter(); a?.run(); }));
  }
  function openCenter() {
    if (!center.hidden) return closeCenter();
    opener = document.activeElement;
    center.hidden = false;
    renderCenter();
    release = trapFocus(center, opener);
    $('#ncClose', center)?.focus();
    setTimeout(() => markRead(), 800);
  }
  function closeCenter() { if (center.hidden) return; center.hidden = true; release?.(); release = null; }
  document.addEventListener('pointerdown', e => { if (!center.hidden && !center.contains(e.target) && !e.target.closest('#tbell,#tclock')) closeCenter(); }, true);

  return { post, markRead, dismiss, clearAll, unread, openCenter, closeCenter, isOpen: () => !center.hidden, list: hist };
}
