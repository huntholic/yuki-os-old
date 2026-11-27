// Boot animation and lock screen.
import { $, esc, hhmm, longDate } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce, trapFocus } from '../core/a11y.js';
import { renderWallpaper, byId } from './wallpaper.js';

export function runBoot(node, { reduced }) {
  return new Promise(resolve => {
    const total = reduced ? 250 : 1900;
    const finish = () => { node.classList.add('done'); node.setAttribute('aria-busy', 'false'); setTimeout(() => node.remove(), 750); removeEventListener('keydown', skip); resolve(); };
    const skip = () => { clearTimeout(t); finish(); };
    const t = setTimeout(finish, total);
    addEventListener('keydown', skip, { once: true });
  });
}

export function createLock({ node, store, device, onUnlock, setAccessibility }) {
  let release = null, timer = null, unsub = null;
  const locked = () => !node.classList.contains('away');

  function render() {
    const wp = byId(store.get('appearance.wallpaper'));
    const x = store.get('accessibility');
    node.innerHTML = `
      <div class="art" aria-hidden="true"></div>
      <div class="veil" aria-hidden="true"></div>
      <div class="lstat">
        <span id="lkNet"></span>
        <button id="lkA11yBtn" aria-expanded="false" aria-controls="lockA11y">${ic('a11y')}<span>Accessibility</span></button>
      </div>
      <div id="lockA11y" role="group" aria-label="Accessibility options" hidden>
        <div class="row" style="justify-content:space-between"><span>Larger text</span><button class="tog" role="switch" data-k="big" aria-checked="${x.fontSize >= 17}" aria-label="Larger text"></button></div>
        <div class="row" style="justify-content:space-between"><span>High contrast</span><button class="tog" role="switch" data-k="hc" aria-checked="${x.contrast === 'high'}" aria-label="High contrast"></button></div>
        <div class="row" style="justify-content:space-between"><span>Reduce motion</span><button class="tog" role="switch" data-k="rm" aria-checked="${x.motion === 'reduced'}" aria-label="Reduce motion"></button></div>
      </div>
      <div class="info">
        <div class="t" id="lkT" aria-hidden="true"></div>
        <div class="d" id="lkD"></div>
        <div class="who">
          <div class="av" aria-hidden="true"><svg viewBox="0 0 64 64" width="22" height="22"><circle cx="32" cy="32" r="22" fill="none" stroke="#fff" stroke-width="3"/><path d="M18 44 L46 20" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg></div>
          <div style="display:grid"><b style="font-weight:500">Guest</b><span style="font-size:12px;color:#aaa">Shell lab session</span></div>
          <button class="unlock" id="lkGo">Unlock</button>
        </div>
        <div class="hint">Demo build — there is no password here. In YUKI OS this is where you authenticate (password, PIN or security key).</div>
      </div>
      ${wp.kind === 'reference' ? `<div class="reflabel">Reference art · not licensed for release</div>` : ''}`;
    const own = store.get('appearance.wallpaper') === 'custom' && document.querySelector('#wp .img.custom');
    if (own) $('.art', node).replaceChildren(own.cloneNode(true));
    else renderWallpaper($('.art', node), wp.id, { dark: true, detail: 1 });
    $('#lkGo', node).onclick = unlock;
    const ab = $('#lkA11yBtn', node), panel = $('#lockA11y', node);
    ab.onclick = () => { panel.hidden = !panel.hidden; ab.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) panel.querySelector('.tog').focus(); };
    panel.addEventListener('click', e => {
      const t = e.target.closest('.tog'); if (!t) return;
      const on = t.getAttribute('aria-checked') !== 'true';
      t.setAttribute('aria-checked', String(on));
      setAccessibility(t.dataset.k, on);
    });
    unsub?.();
    unsub = device.subscribe(s => {
      const n = $('#lkNet', node); if (!n) return;
      n.innerHTML = `${ic(s.online ? 'wifi' : 'wifiOff')} ${s.online ? 'Online' : 'Offline'}${s.battery ? ` · ${ic(s.battery.charging ? 'charging' : 'battery')} ${s.battery.level}%` : ''}`;
    });
    tick();
  }
  function tick() {
    const d = new Date();
    const t = $('#lkT', node), dd = $('#lkD', node);
    if (t) t.textContent = hhmm(d);
    if (dd) dd.textContent = `${longDate(d)} · ${hhmm(d)}`;
  }
  function lock() {
    render();
    node.classList.remove('away');
    node.removeAttribute('aria-hidden');
    node.inert = false;
    document.getElementById('desk').inert = true;
    clearInterval(timer); timer = setInterval(tick, 10000);
    release = trapFocus(node, document.activeElement);
    setTimeout(() => $('#lkGo', node)?.focus(), 50);
    announce('Locked');
  }
  function unlock() {
    if (!locked()) return;
    node.classList.add('away');
    node.setAttribute('aria-hidden', 'true');
    node.inert = true;
    document.getElementById('desk').inert = false;
    clearInterval(timer);
    release?.(); release = null;
    announce('Unlocked');
    onUnlock();
  }
  node.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('#lockA11y,#lkA11yBtn')) { e.preventDefault(); unlock(); } });
  return { lock, unlock, locked, render };
}
