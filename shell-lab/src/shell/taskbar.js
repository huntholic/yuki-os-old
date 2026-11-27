// Taskbar (the Rail, v2): YUKI button · Space switcher ‖ apps ‖ tray · clock · notifications.
// Plus the Quick Panel and the Spaces popover that hang from it. Device data comes only from real browser APIs.
import { $, esc, hhmm, roving } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { trapFocus, announce } from '../core/a11y.js';

const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="21" fill="none" stroke="currentColor" stroke-width="4"/><path d="M17 45 L47 19" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>';

/** Real device state the browser exposes (never invented). */
export function createDeviceState() {
  const state = { online: navigator.onLine, battery: null, net: navigator.connection?.effectiveType ?? null };
  const subs = new Set();
  const emit = () => subs.forEach(f => f(state));
  addEventListener('online', () => { state.online = true; emit(); });
  addEventListener('offline', () => { state.online = false; emit(); });
  navigator.connection?.addEventListener?.('change', () => { state.net = navigator.connection.effectiveType; emit(); });
  navigator.getBattery?.().then(b => {
    const upd = () => { state.battery = { level: Math.round(b.level * 100), charging: b.charging }; emit(); };
    upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd);
  }).catch(() => {});
  return { get: () => state, subscribe: f => (subs.add(f), f(state), () => subs.delete(f)) };
}

/** Small helper for anchored popovers with focus trap + outside click. */
function popover(node, trigger, render) {
  let release = null;
  const isOpen = () => !node.hidden;
  function open() { render(); node.hidden = false; trigger.setAttribute('aria-expanded', 'true'); release = trapFocus(node, trigger); (node.querySelector('[autofocus]') ?? node.querySelector('button,input'))?.focus(); }
  function close() { if (!isOpen()) return; node.hidden = true; trigger.setAttribute('aria-expanded', 'false'); release?.(); release = null; }
  trigger.addEventListener('click', () => (isOpen() ? close() : open()));
  document.addEventListener('pointerdown', e => { if (isOpen() && !node.contains(e.target) && !trigger.contains(e.target)) close(); }, true);
  return { open, close, isOpen, refresh: () => isOpen() && render() };
}

export function mountTaskbar({ node, wm, apps, store, bus, menu, device, notifications, flow, openCommand, openApp, lock, toast, setNight, pops }) {
  node.innerHTML = `
    <div class="tsec">
      <button class="tbtn" id="yk" aria-label="Open Yuki Command (Ctrl K)" data-tip="Search & launch · Ctrl K">${MARK}</button>
      <div class="spchips" id="tspaces" role="group" aria-label="Spaces"></div>
      <button class="tbtn" id="tspmore" aria-haspopup="dialog" aria-expanded="false" aria-controls="spacepop" aria-label="Manage spaces" data-tip="Manage spaces">${ic('chevronUp')}</button>
    </div>
    <span class="gutter" aria-hidden="true"></span>
    <div class="tsec" id="tapps" role="group" aria-label="Apps"></div>
    <span class="gutter" aria-hidden="true"></span>
    <div class="tsec" id="ttray">
      <button class="tbtn" id="tsys" aria-haspopup="dialog" aria-expanded="false" aria-controls="qp"></button>
      <button class="tbtn" id="tclock" aria-haspopup="dialog" aria-controls="nc"></button>
      <button class="tbtn" id="tbell" aria-haspopup="dialog" aria-controls="nc"><span id="bellIc"></span><span class="badge" id="badge"></span></button>
    </div>`;
  const syncRoving = roving(node, 'button', { orientation: 'horizontal' });
  const appsNode = $('#tapps', node);

  // ---- apps ----
  function renderApps() {
    const pinned = store.get('pinned').filter(id => apps[id]);
    const here = wm.visible().map(w => w.app).filter(id => !pinned.includes(id));
    const fw = wm.front();
    appsNode.innerHTML = [...pinned, ...here].map(id => {
      const w = wm.byApp(id); const inHere = w && w.space === wm.space();
      const isFront = inHere && w === fw && !w.min;
      const state = !w ? 'not running' : !inHere ? 'open in another space' : w.min ? 'minimised' : isFront ? 'active' : 'open';
      return `<button class="tbtn tapp ${inHere ? (w.min ? 'min' : 'run') : ''} ${isFront ? 'front' : ''}" data-app="${id}" data-tip="${esc(apps[id].name)}" aria-label="${esc(apps[id].name)}, ${state}" ${isFront ? 'aria-current="true"' : ''}>${ic(apps[id].icon)}</button>`;
    }).join('');
    syncRoving();
  }
  appsNode.addEventListener('click', e => {
    const b = e.target.closest('[data-app]'); if (!b) return;
    const id = b.dataset.app, w = wm.byApp(id);
    if (!w || w.space !== wm.space()) wm.open(id);
    else if (w === wm.front() && !w.min) wm.minimize(w);
    else wm.focus(w);
  });
  const appMenu = (b, x, y) => {
    const id = b.dataset.app, w = wm.byApp(id), pinned = store.get('pinned'), isPinned = pinned.includes(id);
    menu.open([
      { label: w ? (w.min ? 'Show' : 'Bring to front') : 'Open', icon: apps[id].icon, run: () => wm.open(id) },
      { label: 'Minimise', icon: 'minus', run: () => wm.minimize(w), disabled: !w || w.min || w.space !== wm.space() },
      { label: isPinned ? 'Unpin from taskbar' : 'Pin to taskbar', run: () => store.set('pinned', isPinned ? pinned.filter(p => p !== id) : [...pinned, id]) },
      '-',
      { label: 'Close window', icon: 'x', run: () => wm.close(w), disabled: !w },
    ], x, y - 190, { label: apps[id].name + ' options' });
  };
  appsNode.addEventListener('contextmenu', e => { const b = e.target.closest('[data-app]'); if (!b) return; e.preventDefault(); appMenu(b, e.clientX, e.clientY); });
  appsNode.addEventListener('keydown', e => { const b = e.target.closest('[data-app]'); if (b && ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) { e.preventDefault(); const r = b.getBoundingClientRect(); appMenu(b, r.left, r.top); } });
  // drag an app icon to reorder pinned apps (mouse/touch); keyboard users use the context menu to pin/unpin
  let dragId = null;
  appsNode.addEventListener('pointerdown', e => { const b = e.target.closest('[data-app]'); dragId = b && store.get('pinned').includes(b.dataset.app) ? b.dataset.app : null; });
  appsNode.addEventListener('pointerup', e => {
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-app]');
    if (dragId && b && b.dataset.app !== dragId && store.get('pinned').includes(b.dataset.app)) {
      const p = store.get('pinned').filter(x => x !== dragId); p.splice(p.indexOf(b.dataset.app), 0, dragId);
      store.set('pinned', p); announce('Moved'); }
    dragId = null;
  });

  // ---- space switcher ----
  const chips = $('#tspaces', node), spaceBtn = $('#tspmore', node);
  function renderSpaceBtn() {
    const sp = flow.spaces(), cur = flow.current();
    chips.innerHTML = sp.map((s, i) => {
      const n = wm.list().filter(w => w.space === s.id).length, on = s.id === cur.id;
      return `<button class="sp-chip ${n ? 'has' : ''}" data-sp="${s.id}" aria-pressed="${on}" aria-label="${esc(s.name)} space${n ? `, ${n} window${n > 1 ? 's' : ''}` : ''}" data-tip="${esc(s.name)} · Alt ${i + 1}">${ic(s.icon ?? 'spark')}</button>`;
    }).join('');
    syncRoving();
  }
  chips.addEventListener('click', e => { const b = e.target.closest('[data-sp]'); if (b) flow.switchTo(b.dataset.sp); });
  chips.addEventListener('contextmenu', e => {
    const b = e.target.closest('[data-sp]'); if (!b) return; e.preventDefault();
    const s = flow.spaces().find(x => x.id === b.dataset.sp), w = wm.front();
    menu.open([
      { label: `Go to ${s.name}`, icon: s.icon, run: () => flow.switchTo(s.id) },
      { label: 'Move current window here', icon: 'layers', run: () => wm.moveToSpace(w, s.id), disabled: !w || w.space === s.id },
      '-',
      { label: 'Rename, add or delete spaces…', icon: 'edit', run: () => spacePop.open() },
    ], e.clientX, e.clientY - 150, { label: s.name + ' space options' });
  });
  const spacePop = popover(pops.spaces, spaceBtn, () => renderSpacePop());
  function renderSpacePop(editing = null) {
    const sp = flow.spaces(), cur = flow.current();
    pops.spaces.innerHTML = `
      <div class="row" style="justify-content:space-between;padding:2px 6px 6px"><b style="font-weight:500">Spaces</b><span class="faint" style="font-size:var(--t-xs)">Windows stay open when you switch</span></div>
      <div role="list">${sp.map((s, i) => {
        const n = wm.list().filter(w => w.space === s.id).length;
        return editing === s.id
          ? `<form class="sp-row" data-rename="${s.id}" role="listitem"><input class="field" name="n" value="${esc(s.name)}" aria-label="New name for ${esc(s.name)}" maxlength="24"><button class="btn sm pri">Save</button><button type="button" class="btn sm" data-cancel>Cancel</button></form>`
          : `<div class="sp-row" role="listitem"><button class="sp-item" data-go="${s.id}" ${s.id === cur.id ? 'aria-current="true"' : ''}><span class="num" aria-hidden="true">${ic(s.icon ?? 'spark')}</span><span class="meta"><span>${esc(s.name)}</span><small>${n ? `${n} window${n > 1 ? 's' : ''}` : 'Empty'}${s.silent ? ' · Silent' : ''}</small></span><span class="kbd">Alt ${i + 1}</span></button>
             <button class="ibtn" data-ren="${s.id}" aria-label="Rename ${esc(s.name)}">${ic('edit')}</button>
             <button class="ibtn" data-del="${s.id}" aria-label="Delete ${esc(s.name)}" ${sp.length <= 1 ? 'disabled' : ''}>${ic('trash')}</button></div>`;
      }).join('')}</div>
      <div id="spMsg" class="faint" style="font-size:var(--t-sm);padding:4px 10px" role="status"></div>
      <form class="sp-row" id="spNew" style="padding:6px 4px 2px"><input class="field" name="n" placeholder="New space name" aria-label="New space name" maxlength="24" ${sp.length >= 9 ? 'disabled' : ''}><button class="btn sm" ${sp.length >= 9 ? 'disabled' : ''}>${ic('plus')}Add</button></form>`;
    const msg = $('#spMsg', pops.spaces);
    pops.spaces.querySelectorAll('[data-go]').forEach(b => (b.onclick = () => { spacePop.close(); flow.switchTo(b.dataset.go); }));
    pops.spaces.querySelectorAll('[data-ren]').forEach(b => (b.onclick = () => { renderSpacePop(b.dataset.ren); pops.spaces.querySelector('[data-rename] input').select(); }));
    pops.spaces.querySelector('[data-cancel]')?.addEventListener('click', () => renderSpacePop());
    pops.spaces.querySelector('[data-rename]')?.addEventListener('submit', e => { e.preventDefault(); try { flow.rename(e.target.dataset.rename, e.target.n.value); renderSpacePop(); } catch (err) { msg.textContent = err.message; } });
    pops.spaces.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => {
      const s = sp.find(x => x.id === b.dataset.del), n = wm.list().filter(w => w.space === s.id).length;
      msg.innerHTML = `Delete “${esc(s.name)}”? ${n ? `Its ${n} window${n > 1 ? 's' : ''} will move, not close.` : ''} <button class="btn sm" id="dNo">Keep</button> <button class="btn sm pri" id="dYes">Delete</button>`;
      $('#dNo', msg).focus();
      $('#dNo', msg).onclick = () => renderSpacePop();
      $('#dYes', msg).onclick = () => { try { flow.remove(s.id); renderSpacePop(); } catch (err) { msg.textContent = err.message; } };
    }));
    $('#spNew', pops.spaces).onsubmit = e => { e.preventDefault(); try { const id = flow.add(e.target.n.value); spacePop.close(); flow.switchTo(id); } catch (err) { msg.textContent = err.message; e.target.n.focus(); } };
  }

  // ---- tray: status + Quick Panel ----
  const sys = $('#tsys', node);
  function renderSys() {
    const s = device.get(), silent = store.get('notifications.silent');
    sys.innerHTML = `${silent ? `<span class="silent" title="Silent Mode">${ic('moon')}</span>` : ''}${ic(s.online ? 'wifi' : 'wifiOff')}${s.battery ? `${ic(s.battery.charging ? 'charging' : 'battery')}<span>${s.battery.level}%</span>` : ''}`;
    sys.setAttribute('aria-label', `Quick Panel. ${silent ? 'Silent Mode on. ' : ''}${s.online ? 'Online' : 'Offline'}${s.battery ? `, battery ${s.battery.level}%${s.battery.charging ? ' charging' : ''}` : ''}`);
    sys.dataset.tip = 'Quick Panel · Alt Q';
  }
  const qp = popover(pops.qp, sys, () => renderQP());
  function renderQP() {
    const s = device.get(), q = store.get('quick'), n = store.get('notifications'), theme = document.documentElement.dataset.theme;
    pops.qp.innerHTML = `
      <div class="row" style="justify-content:space-between"><b style="font-weight:500">Quick Panel</b><span class="faint mono" style="font-size:var(--t-xs)">${s.battery ? `${s.battery.level}%${s.battery.charging ? ' · charging' : ''}` : 'battery not reported'}</span></div>
      <div class="tiles">
        <button class="tile" data-q="silent" aria-pressed="${n.silent}">${ic('moon', 'lg')}<span>Silent Mode<small>${n.silent ? 'On · urgent only' : 'Off'}</small></span></button>
        <button class="tile" data-q="theme" aria-pressed="${theme === 'dark'}">${ic(theme === 'dark' ? 'moon' : 'sun', 'lg')}<span>Dark theme<small>${theme === 'dark' ? 'On' : 'Off'}</small></span></button>
        <button class="tile" data-q="night" aria-pressed="${q.nightLight}">${ic('night', 'lg')}<span>Night light<small>${q.nightLight ? 'Warm' : 'Off'}</small></span></button>
        <button class="tile" disabled aria-label="Network: ${s.online ? 'online' : 'offline'}. Changing networks needs the native build">${ic(s.online ? 'wifi' : 'wifiOff', 'lg')}<span>${s.online ? 'Online' : 'Offline'}<small>${s.net ? s.net.toUpperCase() + ' · ' : ''}read-only here</small></span></button>
        <button class="tile" disabled aria-label="Bluetooth needs the native build">${ic('bluetooth', 'lg')}<span>Bluetooth<small>Needs BlueZ (native)</small></span></button>
        <button class="tile" disabled aria-label="Power mode needs the native build">${ic('flash', 'lg')}<span>Power mode<small>Needs power daemon</small></span></button>
      </div>
      <label class="slide">${ic('sun')}<input type="range" id="qBright" min="30" max="100" value="${q.brightness}" aria-label="Brightness (dims YUKI only)"><output id="qBo">${q.brightness}%</output></label>
      <label class="slide">${ic('speaker')}<input type="range" id="qVol" min="0" max="100" value="${n.volume}" aria-label="Alert volume"><output id="qVo">${n.volume}%</output></label>
      <p class="faint" style="margin:0;font-size:var(--t-xs)">In this lab, brightness dims YUKI and volume sets YUKI's alert sound. Wi-Fi, Bluetooth and power will use NetworkManager, BlueZ and power-profiles-daemon in the native build.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-q="lock">${ic('lock')}Lock</button><button class="btn sm" data-q="settings">${ic('settings')}Settings</button><button class="btn sm" data-q="a11y">${ic('a11y')}Accessibility</button></div>`;
    pops.qp.querySelectorAll('[data-q]').forEach(b => (b.onclick = () => {
      const k = b.dataset.q;
      if (k === 'silent') store.set('notifications.silent', !store.get('notifications.silent'));
      if (k === 'theme') store.set('appearance.theme', theme === 'dark' ? 'light' : 'dark');
      if (k === 'night') setNight(!store.get('quick.nightLight'));
      if (k === 'lock') { qp.close(); lock(); return; }
      if (k === 'settings') { qp.close(); openApp('settings'); return; }
      if (k === 'a11y') { qp.close(); openApp('settings', 'accessibility'); return; }
      renderQP(); pops.qp.querySelector(`[data-q="${k}"]`)?.focus();
    }));
    const br = $('#qBright', pops.qp), vo = $('#qVol', pops.qp);
    br.oninput = () => { store.set('quick.brightness', +br.value); $('#qBo', pops.qp).textContent = br.value + '%'; };
    vo.oninput = () => { store.set('notifications.volume', +vo.value); $('#qVo', pops.qp).textContent = vo.value + '%'; };
    vo.onchange = () => import('./notifications.js').then(m => m.testPing(+vo.value));
  }

  // ---- clock + bell ----
  const clock = $('#tclock', node), bell = $('#tbell', node);
  function renderClock() {
    const d = new Date();
    clock.innerHTML = `<b>${hhmm(d)}</b><small>${esc(d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))}</small>`;
    clock.setAttribute('aria-label', `${hhmm(d)}, ${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}. Open Notification Center`);
  }
  function renderBell() {
    const n = notifications.unread();
    $('#bellIc', node).innerHTML = ic('bell');
    $('#badge', node).textContent = n ? String(Math.min(n, 99)) : '';
    bell.setAttribute('aria-label', `Notifications${n ? `, ${n} unread` : ''}. Alt N`);
    bell.dataset.tip = 'Notifications · Alt N';
  }
  clock.onclick = () => notifications.openCenter();
  bell.onclick = () => notifications.openCenter();
  $('#yk', node).onclick = openCommand;

  const all = () => { renderApps(); renderSpaceBtn(); renderSys(); renderBell(); };
  ['win:open', 'win:close', 'win:focus', 'win:change', 'win:space'].forEach(ev => bus.on(ev, () => { renderApps(); renderSpaceBtn(); if (spacePop.isOpen()) renderSpacePop(); }));
  bus.on('notify:change', renderBell);
  store.subscribe(p => { if (p === '*' || p === 'pinned') renderApps(); if (p === '*' || p.startsWith('notifications')) { renderSys(); renderBell(); } if (p === '*' || p.startsWith('flow')) renderSpaceBtn(); if (p.startsWith('quick') || p.startsWith('appearance')) qp.refresh(); });
  device.subscribe(() => { renderSys(); qp.refresh(); });
  renderClock(); setInterval(renderClock, 10000);
  all();
  return { render: all, qp, spacePop };
}
