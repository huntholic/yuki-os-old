// Yuki Settings — Stage 1: Appearance, Accessibility, Keyboard, Privacy are real.
// Remaining sections are documented placeholders that state their future system service (no fake controls).
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { WALLPAPERS, offered, renderWallpaper, drawInk } from '../shell/wallpaper.js';
import { MIME, extOf } from '../core/vfs.js';
import { SOURCES, testPing } from '../shell/notifications.js';
import { WIDGET_TYPES } from '../shell/widgets.js';
import { SCOPES } from '../core/intents.js';
import { STEP_TYPES, validate as validateWf, describe as describeStep } from '../core/workflows.js';

const ACCENTS = [['mono', 'Mono', '#ffffff'], ['silver', 'Silver', '#d8d8d8'], ['red', 'Red', '#e5484d'], ['blue', 'Blue', '#3e8bff'], ['green', 'Green', '#3fa26b'], ['amber', 'Amber', '#f0a020']];

export const PLANNED = [
  ['display', 'Display', 'monitor', 'Resolution, scaling, refresh rate, night light, multiple displays.', 'KWin output management (kscreen)'],
  ['audio', 'Audio', 'speaker', 'Output and input devices, volume per app, alert sounds.', 'PipeWire / WirePlumber'],
  ['network', 'Network', 'wifi', 'Wi-Fi, Ethernet, VPN, proxy, hotspot.', 'NetworkManager'],
  ['bluetooth', 'Bluetooth', 'bluetooth', 'Pairing, devices, battery levels of accessories.', 'BlueZ'],
  ['mouse', 'Mouse', 'mouse', 'Pointer speed, acceleration, primary button.', 'libinput via KWin'],
  ['touchpad', 'Touchpad', 'touchpad', 'Tap to click, natural scrolling, gestures.', 'libinput via KWin'],
  ['power', 'Power & battery', 'power', 'Power mode, battery health, sleep, lid behaviour.', 'UPower, power-profiles-daemon, logind'],
  ['security', 'Security', 'shield', 'Screen lock, disk encryption status, firewall, Secure Boot status.', 'polkit, firewalld, systemd-cryptenroll'],
  ['accounts', 'Accounts', 'user', 'Users, sign-in options, online accounts (optional).', 'AccountsService'],
  ['applications', 'Applications', 'grid', 'Installed apps, permissions, default apps, startup apps.', 'Flatpak + portals'],
  ['updates', 'Updates', 'download', 'Update channel (stable, beta, dev), release notes, rollback.', 'bootc / rpm-ostree'],
  ['recovery', 'Recovery', 'lifebuoy', 'Roll back to the previous system, reset settings, recovery environment.', 'bootc rollback, systemd-boot'],
  ['developer', 'Developer options', 'code', 'Containers (toolbox), SSH, debug logging, design-token inspector.', 'toolbox / distrobox, journald'],
];

const PAGES = [
  ['appearance', 'Appearance', 'palette', 'theme dark light auto accent colour wallpaper transparency'],
  ['accessibility', 'Accessibility', 'a11y', 'contrast text size font density motion animation screen reader'],
  ['notifications', 'Notifications', 'bell', 'silent mode quiet hours do not disturb sound volume permissions'],
  ['spaces', 'Spaces', 'layers', 'workspaces flow restore session wallpaper per space'],
  ['widgets', 'Widgets', 'grid', 'clock tasks note status desktop'],
  ['workflows', 'Workflows', 'workflow', 'automation steps routine focus custom'],
  ['assist', 'Yuki Assist', 'assist', 'ai assistant permissions log privacy'],
  ['keyboard', 'Keyboard', 'keyboard', 'shortcuts keys'],
  ['privacy', 'Privacy', 'shield', 'data stored reset delete'],
];
export const SETTINGS_INDEX = [...PAGES.map(([id, t, icon, k]) => ({ id, title: t, icon, keywords: k, real: true })), ...PLANNED.map(([id, t, icon, d]) => ({ id, title: t, icon, keywords: d, real: false }))];

export function settingsApp(ctx) {
  return {
    name: 'Settings', icon: 'settings', w: 860, h: 600,
    mount(body, { arg }) {
      let page = PAGES.some(p => p[0] === arg) || PLANNED.some(p => p[0] === arg) ? arg : 'appearance';
      body.innerHTML = `<div class="split">
        <nav class="side list" aria-label="Settings sections">
          ${PAGES.map(([id, t, icon]) => `<button class="item" data-p="${id}">${ic(icon)}<span>${t}</span></button>`).join('')}
          <div class="label">Coming in Stage 3</div>
          ${PLANNED.map(([id, t, icon]) => `<button class="item" data-p="${id}">${ic(icon)}<span>${t}</span></button>`).join('')}
        </nav>
        <div class="main" tabindex="-1" aria-live="polite"></div></div>`;
      const main = $('.main', body), nav = $('.side', body);
      nav.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) go(b.dataset.p, true); });
      nav.addEventListener('keydown', e => {
        const items = $$('[data-p]', nav), i = items.indexOf(document.activeElement);
        if (i < 0) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      });
      const wallUrls = [];
      const unsub0 = ctx.store.subscribe(path => { if (path === 'appearance.showRefs' && page === 'appearance') { go('appearance', true); return; } if (path === '*' || path.startsWith('appearance') || path.startsWith('accessibility') || path.startsWith('notifications') || path === 'flow.restore') syncControls(); });

      function go(p, focusMain = false) {
        page = p;
        $$('[data-p]', nav).forEach(b => b.setAttribute('aria-current', b.dataset.p === p ? 'page' : 'false'));
        const real = { appearance, accessibility, keyboard, privacy, notifications, spaces, widgets, workflows, assist }[p];
        if (real) real(); else planned(p);
        if (focusMain) main.focus({ preventScroll: true });
        main.scrollTop = 0;
      }

      function appearance() {
        const ap = ctx.store.get('appearance');
        main.innerHTML = `<h2>Appearance</h2><p class="lede">Choose how YUKI looks. Changes apply instantly and are remembered.</p>
          <div class="setrow"><div><b id="lbTheme">Theme</b><small>Automatic follows your system setting.</small></div>
            <div class="seg" role="group" aria-labelledby="lbTheme" data-set="appearance.theme">
              <button data-v="dark">Dark</button><button data-v="light">Light</button><button data-v="auto">Automatic</button></div></div>
          <div class="setrow"><div><b id="lbAcc">Accent colour</b><small>Used for focus, selection and switches. Mono keeps YUKI pure black and white.</small></div>
            <div class="accents" role="group" aria-labelledby="lbAcc" data-set="appearance.accent">
              ${ACCENTS.map(([v, n, c]) => `<button data-v="${v}" aria-label="${n}" data-tip="${n}" style="background:${c}"></button>`).join('')}</div></div>
          <div class="setrow"><div><b>Reduce transparency</b><small>Solid backgrounds instead of frosted glass. Faster on older graphics.</small></div>
            <button class="tog" role="switch" data-tog="appearance.transparency" data-on="reduced" data-off="full" aria-label="Reduce transparency"></button></div>
          <div style="padding-top:16px"><b style="font-weight:500" id="lbWall">Wallpaper</b>
            <div class="walls" role="group" aria-labelledby="lbWall" data-set="appearance.wallpaper">
              ${offered(ap.showRefs || WALLPAPERS.find(w => w.id === ap.wallpaper)?.kind === 'reference').map(w => `<button data-v="${w.id}"><span class="th" data-wp="${w.id}"></span><span>${esc(w.name)}</span><span class="faint" style="font-size:var(--t-xs)">${esc(w.note)}</span></button>`).join('')}
              ${ap.customWall ? `<button data-v="custom"><span class="th" id="wpMine"></span><span>Your picture</span><span class="faint" style="font-size:var(--t-xs);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(ap.customWall.split('/').pop())}</span></button>` : ''}
              <button type="button" class="addwall" id="wpPick" aria-label="Choose your own picture"><span class="th">${ic('plus', 'lg')}</span><span>Your own picture…</span><span class="faint" style="font-size:var(--t-xs)">PNG, JPG, WebP, SVG · up to 25 MB</span></button>
            </div>
            <input type="file" id="wpFile" accept="image/*" hidden>
            <div id="wpOpts" ${ap.wallpaper === 'custom' && ap.customWall ? '' : 'hidden'}>
              <div class="setrow"><div><b id="lbFit">Picture position</b><small>How your picture fills the screen.</small></div>
                <div class="seg" role="group" aria-labelledby="lbFit" data-set="appearance.wallFit"><button data-v="fill">Fill</button><button data-v="fit">Fit</button><button data-v="center">Centre</button></div></div>
              <div class="setrow"><div><b>Black and white</b><small>Show your picture in greyscale to match YUKI. Turn off for full colour.</small></div>
                <button class="tog" role="switch" data-tog="appearance.wallMono" data-on="true" data-off="false" aria-label="Show wallpaper in black and white"></button></div>
            </div>
            <div class="setrow" id="refRow"><div><b>Show design reference images</b><small>Lab only. These manga mood images were supplied for design and are not licensed for release, so public builds hide them.</small></div>
              <button class="tog" role="switch" data-tog="appearance.showRefs" data-on="true" data-off="false" aria-label="Show design reference images"></button></div></div>`;
        $$('[data-wp]', main).forEach(t => renderWallpaper(t, t.dataset.wp, { dark: ctx.resolved().theme !== 'light', detail: 0.35 }));
        bindAll(); syncControls();
        // Public builds ship without the reference folder: hide the toggle when the images aren't there.
        fetch(WALLPAPERS.find(w => w.kind === 'reference').src, { method: 'HEAD' }).then(r => { if (!r.ok) $('#refRow', main)?.remove(); }).catch(() => $('#refRow', main)?.remove());
        const fileIn = $('#wpFile', main);
        $('#wpPick', main).onclick = () => fileIn.click();
        fileIn.onchange = async () => { const f = fileIn.files?.[0]; if (f && await ctx.setWallpaper(f, f.name)) go('appearance', true); fileIn.value = ''; };
        if (ap.customWall) {
          const th = $('#wpMine', main);
          ctx.vfs.readBlob(ap.customWall).then(b => { const u = URL.createObjectURL(new Blob([b], { type: MIME[extOf(ap.customWall).toLowerCase()] || b.type })); wallUrls.push(u); renderWallpaper(th, 'custom', { dark: true, src: u, fit: 'fill' }); th.firstChild?.classList.toggle('color', ap.wallMono === false); }).catch(() => { th.textContent = ''; });
        }
      }

      function accessibility() {
        main.innerHTML = `<h2>Accessibility</h2><p class="lede">Make YUKI easier to see, read and use. Every option also works from the keyboard.</p>
          <div class="setrow"><div><b>High contrast</b><small>Stronger borders and brighter secondary text.</small></div>
            <button class="tog" role="switch" data-tog="accessibility.contrast" data-on="high" data-off="normal" aria-label="High contrast"></button></div>
          <div class="setrow" style="align-items:flex-start"><div style="flex:1"><b><label for="fsr">Text size</label> <span class="mono faint" id="fsv"></span></b><small>From 12 to 20 points. The whole interface scales with it.</small>
            <input id="fsr" type="range" min="12" max="20" step="1" aria-describedby="fsPrev" style="margin-top:12px;max-width:320px">
            <div class="preview-text" id="fsPrev">The quick brown fox jumps over the lazy dog.</div></div></div>
          <div class="setrow"><div><b id="lbDen">Interface density</b><small>How much space controls get.</small></div>
            <div class="seg" role="group" aria-labelledby="lbDen" data-set="accessibility.density"><button data-v="compact">Compact</button><button data-v="normal">Normal</button><button data-v="roomy">Roomy</button></div></div>
          <div class="setrow"><div><b id="lbMot">Motion</b><small>“Follow system” uses your device's reduce-motion setting.</small></div>
            <div class="seg" role="group" aria-labelledby="lbMot" data-set="accessibility.motion"><button data-v="system">Follow system</button><button data-v="reduced">Reduce</button><button data-v="full">Full</button></div></div>
          <div class="setrow"><div><b>Screen readers</b><small>Every control in this build has a name and role, windows announce when they open, close or snap. Checked by automated tests; testing with Orca is planned.</small></div><span class="tag">Status</span></div>
          <div class="setrow"><div><b>Keyboard only</b><small>Tab moves between controls, F6 jumps between the Rail, status area and windows, Esc closes menus.</small></div>
            <button class="btn sm" id="toKeys">See all shortcuts</button></div>`;
        const r = $('#fsr', main);
        r.addEventListener('input', () => ctx.store.set('accessibility.fontSize', +r.value));
        $('#toKeys', main).onclick = () => go('keyboard', true);
        bindAll(); syncControls();
      }

      function keyboard() {
        const groups = {};
        for (const s of ctx.shortcuts.list()) (groups[s.group] ??= []).push(s);
        main.innerHTML = `<h2>Keyboard</h2><p class="lede">YUKI is designed to be used entirely from the keyboard. These shortcuts work anywhere on the desktop.</p>
          ${Object.entries(groups).map(([g, list]) => `<h3 class="label" style="margin:20px 0 6px">${esc(g)}</h3>
            <table class="t"><thead><tr><th scope="col">Action</th><th scope="col">Keys</th></tr></thead><tbody>
            ${list.map(s => `<tr><td>${esc(s.label)}</td><td>${s.keys.split(' ').map(k => `<span class="kbd">${esc(k)}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table>`).join('')}
          <p class="faint" style="font-size:var(--t-sm);margin-top:14px">Shortcuts use Alt so they don't collide with browser shortcuts in this lab. The native build will use the Super key.</p>`;
      }

      function privacy() {
        main.innerHTML = `<h2>Privacy</h2><p class="lede">This build stores your preferences, window and space layouts, tasks, notes, notification history and (if on) clipboard history — in this browser, under one key. Nothing is sent anywhere — the lab makes no network requests except loading its fonts.</p>
          <div class="setrow"><div><b>Stored data</b><small>Exactly what is saved right now (key <span class="mono">yuki.shell-lab</span>).</small></div></div>
          <pre class="code" id="raw"></pre>
          <div class="setrow"><div><b>Memory Lane reads inside files</b><small>Lets search find text inside your notes and documents. Names, types and dates are always searchable. Stays on this device.</small></div>
            <button class="tog" role="switch" data-tog="memoryLane.content" data-on="true" data-off="false" aria-label="Memory Lane reads inside files"></button></div>
          <div class="setrow"><div><b>Clipboard history</b><small>Remembers text you copy inside YUKI so Yuki Command can paste it again. Stays on this device.</small></div>
            <div class="row" style="gap:8px"><button class="btn sm" id="clipClear">Clear</button><button class="tog" role="switch" data-tog="clipboardOn" data-on="true" data-off="false" aria-label="Clipboard history"></button></div></div>
          <div class="setrow"><div><b>Reset everything</b><small>Restores default theme, accessibility settings, pinned apps and window positions. Open windows stay open.</small></div>
            <div id="resetBox"><button class="btn danger" id="reset">Reset…</button></div></div>`;
        $('#clipClear', main).onclick = () => { ctx.store.set('clipboard', []); ctx.toast('Clipboard history cleared'); };
        bindTogs(); syncControls();
        const raw = ctx.store.raw();
        $('#raw', main).textContent = raw ? JSON.stringify(JSON.parse(raw), null, 2) : '(nothing saved yet)';
        $('#reset', main).onclick = () => {
          const box = $('#resetBox', main);
          box.innerHTML = `<div class="row" role="alertdialog" aria-label="Confirm reset"><span class="faint" style="font-size:var(--t-sm)">This can't be undone.</span><button class="btn sm" id="rsNo">Cancel</button><button class="btn sm pri" id="rsYes">Reset</button></div>`;
          $('#rsNo', main).focus();
          $('#rsNo', main).onclick = () => privacy();
          $('#rsYes', main).onclick = () => { ctx.store.reset(); ctx.toast('Settings reset to defaults'); privacy(); };
        };
      }

      function notifications() {
        const n = ctx.store.get('notifications');
        main.innerHTML = `<h2>Notifications</h2><p class="lede">Silence is a feature. Decide what may interrupt you, and when.</p>
          <div class="setrow"><div><b>Silent Mode</b><small>Notifications go quietly to the Notification Center. Also in the Quick Panel (Alt Q).</small></div>
            <button class="tog" role="switch" data-tog="notifications.silent" data-on="true" data-off="false" aria-label="Silent Mode"></button></div>
          <div class="setrow"><div><b>Let urgent notifications through</b><small>Timers and urgent alerts still appear while silent.</small></div>
            <button class="tog" role="switch" data-tog="notifications.allowUrgent" data-on="true" data-off="false" aria-label="Let urgent notifications through Silent Mode"></button></div>
          <div class="setrow" style="flex-wrap:wrap"><div><b>Quiet hours</b><small>Silent Mode switches on by itself during these hours every day.</small></div>
            <div class="row" style="gap:8px"><button class="tog" role="switch" data-tog="notifications.quiet.enabled" data-on="true" data-off="false" aria-label="Quiet hours"></button>
            <label class="sr" for="qhS">Quiet hours start</label><input class="field" type="time" id="qhS" style="width:110px" value="${n.quiet.start}">
            <span class="faint">to</span><label class="sr" for="qhE">Quiet hours end</label><input class="field" type="time" id="qhE" style="width:110px" value="${n.quiet.end}"></div></div>
          <div class="setrow"><div><b>Sound</b><small>A soft two-tone chime for banners.</small></div>
            <div class="row" style="gap:10px"><input type="range" id="nVol" min="0" max="100" value="${n.volume}" aria-label="Alert volume" style="width:140px"><button class="tog" role="switch" data-tog="notifications.sound" data-on="true" data-off="false" aria-label="Notification sound"></button></div></div>
          <h3 class="label" style="margin:22px 0 4px">Per app</h3>
          ${Object.entries(SOURCES).map(([id, s2]) => `<div class="setrow"><div><b>${ic(s2.icon)} ${esc(s2.name)}</b></div>
            <div class="seg" role="group" aria-label="${esc(s2.name)} notifications" data-perm="${id}"><button data-v="allow">Banners</button><button data-v="center">Center only</button><button data-v="off">Off</button></div></div>`).join('')}
          <h3 class="label" style="margin:22px 0 4px">Try it</h3>
          <div class="setrow"><div><b>Send a test notification</b><small>See how each priority behaves with your settings.</small></div>
            <div class="row" style="gap:6px;flex-wrap:wrap">${['low', 'normal', 'high', 'urgent'].map(p2 => `<button class="btn sm" data-test="${p2}">${p2[0].toUpperCase() + p2.slice(1)}</button>`).join('')}</div></div>`;
        const permSync = () => main.querySelectorAll('[data-perm]').forEach(g => { const v = ctx.store.get('notifications.perms')[g.dataset.perm] ?? 'allow'; g.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); });
        main.querySelectorAll('[data-perm]').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; ctx.store.set('notifications.perms', { ...ctx.store.get('notifications.perms'), [g.dataset.perm]: b.dataset.v }); permSync(); announce(`${b.textContent} selected`); }));
        permSync();
        $('#qhS', main).onchange = e => ctx.store.set('notifications.quiet.start', e.target.value);
        $('#qhE', main).onchange = e => ctx.store.set('notifications.quiet.end', e.target.value);
        const vol = $('#nVol', main); vol.oninput = () => ctx.store.set('notifications.volume', +vol.value); vol.onchange = () => testPing(+vol.value);
        main.querySelectorAll('[data-test]').forEach(b => (b.onclick = () => {
          const pr = b.dataset.test;
          const r = ctx.notifications.post({ app: 'demo', priority: pr, title: `${pr[0].toUpperCase() + pr.slice(1)} priority test`, body: 'This is how a ' + pr + ' notification is delivered right now.', action: { label: 'Open settings', run: () => ctx.openApp('settings', 'notifications') } });
          ctx.toast(r.delivered === 'banner' ? 'Shown as a banner' : r.delivered === 'center' ? 'Sent quietly to the Notification Center' : 'Dropped — this app is turned off', { icon: 'bell' });
        }));
        bindTogs(); syncControls();
      }

      function spaces() {
        const f = ctx.store.get('flow'), cur = ctx.flow.current();
        main.innerHTML = `<h2>Spaces</h2><p class="lede">Yuki Flow keeps separate spaces for different parts of your life. Each remembers its windows, wallpaper, widgets, tasks, note and Silent Mode. Switching never closes anything.</p>
          <div class="setrow"><div><b id="lbRes">After a restart</b><small>What happens to your windows next time YUKI starts.</small></div>
            <div class="seg" role="group" aria-labelledby="lbRes" data-set="flow.restore"><button data-v="ask">Ask me</button><button data-v="always">Always restore</button><button data-v="never">Start fresh</button></div></div>
          ${f.spaces.map((sp, i) => `<div class="setrow" style="flex-wrap:wrap"><div><b>${i + 1}. ${esc(sp.name)}${sp.id === cur.id ? ' <span class="tag ok">Current</span>' : ''}</b><small><span class="kbd">Alt ${i + 1}</span> to switch · ${(f.layouts[sp.id] ?? []).length} window(s) · ${sp.tasks.length} task(s)</small></div>
            <div class="row" style="gap:10px;flex-wrap:wrap"><label class="sr" for="sw-${sp.id}">Wallpaper for ${esc(sp.name)}</label>
              <select class="field" id="sw-${sp.id}" data-swall="${sp.id}" style="width:190px"><option value="">Same as Appearance</option>${offered(ctx.store.get('appearance.showRefs') || WALLPAPERS.some(w => w.kind === 'reference' && w.id === sp.wall)).map(w => `<option value="${w.id}" ${sp.wall === w.id ? 'selected' : ''}>${esc(w.name)}${w.kind === 'reference' ? ' (reference)' : ''}</option>`).join('')}${ctx.store.get('appearance.customWall') ? `<option value="custom" ${sp.wall === 'custom' ? 'selected' : ''}>Your picture</option>` : ''}</select>
              <span class="faint" style="font-size:var(--t-sm)">Silent</span><button class="tog" role="switch" data-ssil="${sp.id}" aria-checked="${sp.silent}" aria-label="Silent Mode in ${esc(sp.name)}"></button>
              ${sp.id === cur.id ? '' : `<button class="btn sm" data-sgo="${sp.id}">Switch</button>`}</div></div>`).join('')}
          <p class="faint" style="font-size:var(--t-sm);margin-top:12px">Add, rename or delete spaces from the space button on the taskbar. Deleting a space moves its windows — it never closes them.</p>`;
        main.querySelectorAll('[data-swall]').forEach(s2 => (s2.onchange = () => { ctx.flow.updateSpace(s2.dataset.swall, { wall: s2.value }); announce('Wallpaper updated'); }));
        main.querySelectorAll('[data-ssil]').forEach(t => (t.onclick = () => { const on = t.getAttribute('aria-checked') !== 'true'; t.setAttribute('aria-checked', String(on)); ctx.flow.updateSpace(t.dataset.ssil, { silent: on }); if (t.dataset.ssil === ctx.flow.current().id) ctx.store.set('notifications.silent', on); }));
        main.querySelectorAll('[data-sgo]').forEach(b => (b.onclick = () => { ctx.flow.switchTo(b.dataset.sgo); }));
        bindAll(); syncControls();
      }

      function widgets() {
        const cur = ctx.flow.current();
        main.innerHTML = `<h2>Widgets</h2><p class="lede">Widgets live on the desktop of each space. Drag them by their title, resize from the corner, or use “Move with keyboard” from their ⋯ menu.</p>
          <h3 class="label" style="margin:12px 0 4px">On ${esc(cur.name)}</h3>
          ${Object.entries(WIDGET_TYPES).map(([id, t]) => `<div class="setrow"><div><b>${ic(t.icon)} ${esc(t.name)}</b><small>${{ clock: 'Large time and date.', tasks: 'A to-do list for this space.', note: 'A scratchpad for this space.', status: 'Network, battery, unread notifications, Silent Mode — real data.' }[id]}</small></div>
            <button class="tog" role="switch" data-wt="${id}" aria-checked="${ctx.widgets.has(id)}" aria-label="${esc(t.name)} widget"></button></div>`).join('')}
          <div class="setrow"><div><b>Reset layout</b><small>Put this space's widgets back in their default places.</small></div><button class="btn sm" id="wReset">Reset</button></div>`;
        main.querySelectorAll('[data-wt]').forEach(t => (t.onclick = () => { const on = t.getAttribute('aria-checked') !== 'true'; on ? ctx.widgets.add(t.dataset.wt) : ctx.widgets.remove(t.dataset.wt); t.setAttribute('aria-checked', String(on)); }));
        $('#wReset', main).onclick = () => { ctx.widgets.reset(); ctx.toast('Widget layout reset'); };
      }

      function workflows(editId = null) {
        const custom = ctx.store.get('workflows'), env = { spaces: ctx.flow.spaces(), apps: ctx.apps };
        const editing = editId ? (pendingDraft ?? custom.find(w => w.id === editId) ?? { id: '', name: '', steps: [{ type: 'space', value: ctx.flow.spaces()[0].id }] }) : null;
        pendingDraft = null;
        const valueField = (st, i) => {
          const t = STEP_TYPES[st.type].arg;
          if (t === 'space') return `<select class="field" data-v="${i}" aria-label="Space">${env.spaces.map(sp => `<option value="${sp.id}" ${st.value === sp.id ? 'selected' : ''}>${esc(sp.name)}</option>`).join('')}</select>`;
          if (t === 'app') return `<select class="field" data-v="${i}" aria-label="App">${Object.entries(ctx.apps).map(([id, a]) => `<option value="${id}" ${st.value === id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`;
          if (t === 'onoff') return `<select class="field" data-v="${i}" aria-label="On or off"><option value="on" ${st.value === true || st.value === 'on' ? 'selected' : ''}>On</option><option value="off" ${st.value === false || st.value === 'off' ? 'selected' : ''}>Off</option></select>`;
          if (t === 'theme') return `<select class="field" data-v="${i}" aria-label="Theme"><option value="dark" ${st.value === 'dark' ? 'selected' : ''}>Dark</option><option value="light" ${st.value === 'light' ? 'selected' : ''}>Light</option></select>`;
          if (t === 'minutes') return `<input class="field" type="number" min="1" max="600" data-v="${i}" value="${esc(st.value ?? 25)}" aria-label="Minutes">`;
          return `<input class="field" data-v="${i}" value="${esc(st.value ?? '')}" maxlength="120" aria-label="Reminder text">`;
        };
        main.innerHTML = `<h2>Workflows</h2><p class="lede">Run several steps with one command. Find them in Yuki Command (Ctrl K) or the Daily Brief.</p>
          <h3 class="label" style="margin:12px 0 4px">Built in</h3>
          ${ctx.builtinWorkflows().map(w => `<div class="setrow"><div><b>${esc(w.title)}</b><small>${esc(w.subtitle)}</small></div><button class="btn sm" data-runb="${w.id}">Run</button></div>`).join('')}
          <h3 class="label" style="margin:20px 0 4px">Yours</h3>
          ${custom.length ? custom.map(w => `<div class="setrow"><div><b>${esc(w.name)}</b><small>${esc(w.steps.map(st => describeStep(st, env)).join(' → '))}</small></div><div class="row" style="gap:6px;min-height:0"><button class="btn sm" data-runc="${w.id}">Run</button><button class="btn sm" data-edit="${w.id}">Edit</button><button class="ibtn" data-delw="${w.id}" aria-label="Delete ${esc(w.name)}">${ic('trash')}</button></div></div>`).join('') : '<p class="faint" style="font-size:var(--t-sm)">None yet.</p>'}
          ${editing ? `<form class="card wfedit" id="wfForm" style="margin-top:14px" aria-label="Edit workflow">
              <label class="label" for="wfName">Name</label><input class="field" id="wfName" value="${esc(editing.name)}" maxlength="40" placeholder="e.g. Deep work">
              <div class="label" style="margin-top:12px">Steps</div>
              ${editing.steps.map((st, i) => `<div class="row wfstep" style="gap:6px"><span class="mono faint">${i + 1}</span><select class="field" data-t="${i}" aria-label="Step ${i + 1} type">${Object.entries(STEP_TYPES).map(([k, d]) => `<option value="${k}" ${st.type === k ? 'selected' : ''}>${d.label}</option>`).join('')}</select>${valueField(st, i)}<button type="button" class="ibtn" data-rm="${i}" aria-label="Remove step ${i + 1}">${ic('x')}</button></div>`).join('')}
              <div class="row" style="gap:8px;margin-top:8px"><button type="button" class="btn sm" id="wfAdd">${ic('plus')}Add step</button><span style="flex:1"></span><span class="faint" id="wfErr" role="alert" style="font-size:var(--t-sm)"></span><button type="button" class="btn sm" id="wfCancel">Cancel</button><button class="btn sm pri">Save</button></div></form>`
          : `<button class="btn" id="wfNew" style="margin-top:12px">${ic('plus')}New workflow</button>`}`;
        main.querySelectorAll('[data-runb]').forEach(b => (b.onclick = () => ctx.runWorkflow(b.dataset.runb)));
        main.querySelectorAll('[data-runc]').forEach(b => (b.onclick = () => ctx.runWorkflow(b.dataset.runc)));
        main.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => workflows(b.dataset.edit)));
        main.querySelectorAll('[data-delw]').forEach(b => (b.onclick = async () => { const w = custom.find(x => x.id === b.dataset.delw); if (await ctx.confirm(`Delete “${w.name}”?`, 'The workflow will be removed.', 'Delete')) { ctx.store.set('workflows', custom.filter(x => x.id !== w.id)); workflows(); } }));
        $('#wfNew', main)?.addEventListener('click', () => workflows('__new'));
        if (!editing) return;
        const read = () => ({ id: editing.id, name: $('#wfName', main).value, steps: [...main.querySelectorAll('[data-t]')].map(sel => ({ type: sel.value, value: main.querySelector(`[data-v="${sel.dataset.t}"]`)?.value })) });
        main.querySelectorAll('[data-t]').forEach(sel => (sel.onchange = () => { const st = read(); st.steps[+sel.dataset.t].value = undefined; Object.assign(editing, st); rerender(); }));
        main.querySelectorAll('[data-rm]').forEach(b => (b.onclick = () => { const st = read(); st.steps.splice(+b.dataset.rm, 1); Object.assign(editing, st); rerender(); }));
        $('#wfAdd', main).onclick = () => { const st = read(); if (st.steps.length < 8) st.steps.push({ type: 'silent', value: 'on' }); Object.assign(editing, st); rerender(); };
        $('#wfCancel', main).onclick = () => workflows();
        $('#wfForm', main).onsubmit = e => {
          e.preventDefault();
          const r = validateWf(read(), env);
          if (!r.ok) { $('#wfErr', main).textContent = r.error; return; }
          const list = ctx.store.get('workflows').filter(w => w.id !== editing.id && w.id !== r.wf.id);
          ctx.store.set('workflows', [...list, r.wf]); ctx.toast(`Saved “${r.wf.name}” — run it from Yuki Command`, { icon: 'workflow' }); workflows();
        };
        function rerender() { pendingDraft = { ...editing, steps: editing.steps.map(st => ({ ...st })) }; workflows(editId); }
      }
      let pendingDraft = null;

      function assist() {
        const perms = ctx.store.get('assist.perms'), log = ctx.store.get('assist.log');
        main.innerHTML = `<h2>Yuki Assist</h2><p class="lede">Assist is optional and runs entirely on this device. It asks before using each permission, never deletes anything, and logs every action here. This build has no language model — it understands a fixed set of requests.</p>
          <h3 class="label" style="margin:12px 0 4px">Permissions</h3>
          ${Object.entries(SCOPES).map(([k, label]) => `<div class="setrow"><div><b>${esc(label)}</b></div><div class="seg" role="group" aria-label="${esc(label)}" data-scope="${k}"><button data-v="ask" aria-pressed="${!perms[k]}">Ask</button><button data-v="allow" aria-pressed="${perms[k] === 'allow'}">Allow</button><button data-v="deny" aria-pressed="${perms[k] === 'deny'}">Never</button></div></div>`).join('')}
          <h3 class="label" style="margin:20px 0 4px">Activity</h3>
          ${log.length ? `<table class="t"><thead><tr><th scope="col">When</th><th scope="col">What Assist did</th><th scope="col">Permission</th></tr></thead><tbody>${log.map(l => `<tr><td class="mono faint">${new Date(l.time).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(l.text)}</td><td class="faint">${esc(SCOPES[l.scope] ?? '')}</td></tr>`).join('')}</tbody></table><button class="btn sm" id="alClear" style="margin-top:10px">Clear activity</button>` : '<p class="faint" style="font-size:var(--t-sm)">Nothing yet.</p>'}
          <div class="row" style="margin-top:16px"><button class="btn" id="aOpen">${ic('assist')}Open Yuki Assist</button></div>`;
        main.querySelectorAll('[data-scope]').forEach(g => g.addEventListener('click', e => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          const p2 = { ...ctx.store.get('assist.perms') }; if (b.dataset.v === 'ask') delete p2[g.dataset.scope]; else p2[g.dataset.scope] = b.dataset.v;
          ctx.store.set('assist.perms', p2); g.querySelectorAll('[data-v]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); announce(`${b.textContent} selected`);
        }));
        $('#alClear', main)?.addEventListener('click', () => { ctx.store.set('assist.log', []); assist(); });
        $('#aOpen', main).onclick = () => ctx.openApp('assist');
      }

      function bindTogs() {
        $$('[data-tog]', main).forEach(t => t.addEventListener('click', () => {
          const on = t.getAttribute('aria-checked') !== 'true';
          const v = on ? t.dataset.on : t.dataset.off;
          ctx.store.set(t.dataset.tog, v === 'true' ? true : v === 'false' ? false : v);
        }));
      }

      function planned(p) {
        const [, t, icon, desc, svc] = PLANNED.find(x => x[0] === p);
        main.innerHTML = `<h2>${esc(t)}</h2>
          <div class="empty"><span class="art" aria-hidden="true"><canvas width="112" height="112" style="width:112px;height:112px"></canvas></span>
            <b>Not built yet — planned for Stage 3</b>
            <span style="max-width:46ch">${esc(desc)}</span>
            <span class="tag">${ic(icon)} Will use: ${esc(svc)}</span>
            <span class="faint" style="font-size:var(--t-sm);max-width:46ch">A web page can't read or change these system settings, so this lab shows no controls here rather than pretend ones.</span></div>`;
        drawInk($('canvas', main), { w: 112, h: 112, dark: ctx.resolved().theme !== 'light', seed: p.length * 13, detail: 0.3 });
      }

      function bindAll() {
        $$('[data-set]', main).forEach(g => g.addEventListener('click', e => {
          const b = e.target.closest('[data-v]'); if (!b) return;
          ctx.store.set(g.dataset.set, b.dataset.v);
          announce(`${b.getAttribute('aria-label') || b.textContent.trim()} selected`);
        }));
        bindTogs();
      }
      function syncControls() {
        $$('[data-set]', main).forEach(g => { const v = ctx.store.get(g.dataset.set); $$('[data-v]', g).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v))); });
        $$('[data-tog]', main).forEach(t => t.setAttribute('aria-checked', String(String(ctx.store.get(t.dataset.tog)) === t.dataset.on)));
        const r = $('#fsr', main);
        if (r) { const v = ctx.store.get('accessibility.fontSize'); if (+r.value !== v) r.value = v; $('#fsv', main).textContent = v + ' pt'; r.setAttribute('aria-valuetext', v + ' points'); }
        if (page === 'appearance') { const o = $('#wpOpts', main), a2 = ctx.store.get('appearance'); if (o) o.hidden = !(a2.wallpaper === 'custom' && a2.customWall); $('#wpMine', main)?.firstChild?.classList.toggle('color', a2.wallMono === false); }
        if (page === 'appearance') $$('[data-wp]', main).forEach(t => { if (t.dataset.wp === 'ink' || t.dataset.wp === 'plain') renderWallpaper(t, t.dataset.wp, { dark: ctx.resolved().theme !== 'light', detail: 0.35 }); });
        if (page === 'privacy') { const raw = ctx.store.raw(); const pre = $('#raw', main); if (pre) pre.textContent = raw ? JSON.stringify(JSON.parse(raw), null, 2) : '(nothing saved yet)'; }
      }
      go(page);
      return { arg: p => go(p, true), unmount: () => { unsub0(); wallUrls.forEach(u => URL.revokeObjectURL(u)); } };
    },
  };
}
