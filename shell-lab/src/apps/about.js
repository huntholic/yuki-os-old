// About this build — what is implemented, what is a prototype, what is planned. Environment facts are real.
import { esc } from '../core/dom.js';

export const STATUS = [
  ['Design tokens + generator (CSS and QML)', 'Implemented', 'design/tokens.json → tokens.css, Theme.qml'],
  ['Themes, accents, high contrast, text size, density, motion, transparency', 'Implemented', 'Contrast ratios unit-tested; persisted'],
  ['Boot, lock screen with accessibility options', 'Implemented', 'Lock is a UI demo: no authentication in the lab'],
  ['Window manager: move, resize, snap with gutters, full screen, keyboard', 'Implemented', 'Geometry unit-tested'],
  ['Taskbar, space chips, tray, clock, notifications', 'Implemented', 'Drag to reorder pinned apps; context menus'],
  ['Yuki Command: apps, files, settings, spaces, actions, workflows, maths, units, timers, recent, clipboard', 'Implemented', 'Offline; < 50 ms for 5,000 items (unit-tested)'],
  ['Yuki Flow spaces with restore-after-consent', 'Implemented', 'Switching never closes windows'],
  ['Notifications, Notification Center, quiet hours, per-app permissions', 'Implemented', 'Policy unit-tested'],
  ['Quick Panel', 'Partial', 'Silent, theme, night light, lab brightness, volume work; Wi-Fi/Bluetooth/power need native services'],
  ['Widgets: clock, tasks, note, status', 'Implemented', 'Per space; mouse + keyboard'],
  ['Files: real files (OPFS), tabs, sort, filter, preview, drag & drop, trash, storage', 'Implemented', 'Private to this browser; native build uses the real disk'],
  ['Memory Lane: search by type, time and words; content with consent', 'Implemented', 'Parser unit-tested'],
  ['Notes, Calendar, Tasks, Terminal, System Monitor, Media, Clipboard, App Library, Daily Brief', 'Implemented', 'Terminal works on YUKI files; Monitor shows browser metrics'],
  ['Web: search (Google, DuckDuckGo, Bing), addresses, quick links, your own web apps', 'Implemented', 'Opens real browser tabs; sites can’t be embedded'],
  ['Software: Flathub catalogue, search, real install commands', 'Partial', 'Installing needs YUKI OS (Flatpak); copy command / open Flathub work'],
  ['Screenshot', 'Partial', 'Layout snapshot to PNG; pixel capture needs xdg-desktop-portal'],
  ['Yuki Assist: local intents, permission prompts, action log', 'Implemented', 'No language model in this build'],
  ['Workflows: built-in and your own', 'Implemented', 'Validated; stops safely on failure'],
  ['Linux image, KWin policy, QML shell, installer, updates, recovery', 'Written, not built', 'native/ — needs a Linux CI runner and test hardware'],
];

export function aboutApp() {
  return {
    name: 'About this build', icon: 'info', w: 760, h: 600, pad: true,
    mount(body) {
      const mq = q => (matchMedia(q).matches ? 'yes' : 'no');
      const env = [
        ['Viewport', `${innerWidth}×${innerHeight}`],
        ['Pixel ratio', (devicePixelRatio || 1).toFixed(2)],
        ['Logical CPU cores', navigator.hardwareConcurrency ?? 'not reported'],
        ['Device memory', navigator.deviceMemory ? navigator.deviceMemory + ' GB (approx.)' : 'not reported'],
        ['Language', navigator.language],
        ['Prefers dark', mq('(prefers-color-scheme: dark)')],
        ['Prefers reduced motion', mq('(prefers-reduced-motion: reduce)')],
        ['Pointer', matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse / trackpad'],
      ];
      body.innerHTML = `
        <div class="row" style="gap:14px;align-items:center;margin-bottom:6px">
          <svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="M18 44 L46 20" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>
          <div><h2 style="margin:0;font-weight:500;font-size:var(--t-xl)">YUKI OS · shell lab 0.5.0</h2><div class="muted">Stages 1–4 in the lab · Stage 5–6 kits written</div></div>
        </div>
        <p class="muted" style="max-width:66ch">This is the design and interaction laboratory for YUKI OS, running in your browser. It is <b style="color:var(--t1);font-weight:500">not an operating system</b> and cannot change your hardware or files. The production shell will be Qt/QML on KWin, on a Fedora bootc image — see <span class="mono">docs/YUKI_ARCHITECTURE.md</span>.</p>
        <h3 class="label" style="margin:22px 0 6px">What works in this build</h3>
        <table class="t"><thead><tr><th scope="col">Feature</th><th scope="col">Status</th><th scope="col">Notes</th></tr></thead><tbody>
        ${STATUS.map(([f, s, n]) => `<tr><td>${esc(f)}</td><td><span class="tag ${s === 'Implemented' ? 'ok' : 'sim'}">${s}</span></td><td class="muted">${esc(n)}</td></tr>`).join('')}
        </tbody></table>
        <h3 class="label" style="margin:22px 0 6px">This device (read from your browser)</h3>
        <dl class="kv">${env.map(([k, v]) => `<dt>${esc(k)}</dt><dd class="mono">${esc(v)}</dd>`).join('')}</dl>`;
      return {};
    },
  };
}
