// Welcome — first-run orientation for beginners, with depth for experts one click away.
import { $ } from '../core/dom.js';
import { ic } from '../core/icons.js';

export function welcomeApp(ctx) {
  return {
    name: 'Welcome', icon: 'spark', w: 680, h: 680, pad: true,
    mount(body) {
      const firstRun = ctx.store.get('firstRun');
      body.innerHTML = `
        <h2 style="margin:4px 0 4px;font:300 var(--t-xl)/1.2 var(--ui);font-size:calc(var(--fs) * 2);letter-spacing:-.02em">Welcome to YUKI.</h2>
        <p class="muted" style="margin:0 0 18px;max-width:52ch">Silence is a feature. Here is everything you need to get started — nothing more.</p>
        <div style="display:grid;gap:10px">
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('search', 'lg')}<div><b style="font-weight:500">Find anything</b><div class="muted" style="font-size:var(--t-md)">Press <span class="kbd">Ctrl K</span> or the YUKI button. Find apps and files by what you remember (“pdf from last week”), do maths, convert units, start timers.</div></div></div>
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('snapLeft', 'lg')}<div><b style="font-weight:500">Arrange windows</b><div class="muted" style="font-size:var(--t-md)">Drag a window to a screen edge to snap it, or use <span class="kbd">Alt ←</span> <span class="kbd">Alt →</span> <span class="kbd">Alt ↑</span>. Right-click a title bar for more.</div></div></div>
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('layers', 'lg')}<div><b style="font-weight:500">Spaces for each part of your day</b><div class="muted" style="font-size:var(--t-md)">Work, Study, Creative, Gaming, Personal — switch with <span class="kbd">Alt 1</span>…<span class="kbd">Alt 5</span>. Windows never close when you switch.</div></div></div>
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('assist', 'lg')}<div><b style="font-weight:500">Start your day</b><div class="muted" style="font-size:var(--t-md)">Daily Brief shows today's events, tasks and recent files. Yuki Assist can add events and notes — it always asks first.</div></div></div>
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('moon', 'lg')}<div><b style="font-weight:500">Silence when you need it</b><div class="muted" style="font-size:var(--t-md)">Silent Mode (<span class="kbd">Alt S</span>) holds notifications for later. Only urgent ones break through.</div></div></div>
          <div class="card row" style="align-items:flex-start;gap:14px">${ic('a11y', 'lg')}<div><b style="font-weight:500">Make it yours</b><div class="muted" style="font-size:var(--t-md)">Light or dark, larger text, high contrast, less motion — all in Settings.</div></div></div>
        </div>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:18px">
          <button class="btn pri" id="wA">${ic('palette')}Appearance</button>
          <button class="btn" id="wB">${ic('a11y')}Accessibility</button>
          <button class="btn" id="wK">${ic('keyboard')}Keyboard shortcuts</button>
          <button class="btn" id="wD">${ic('sunrise')}Daily Brief</button>
          <button class="btn ghost" id="wI">${ic('info')}About this build</button>
        </div>
        <div class="setrow" style="margin-top:14px;border-bottom:0"><div><b>Show this at startup</b></div>
          <button class="tog" role="switch" id="wFR" aria-checked="${firstRun}" aria-label="Show Welcome at startup"></button></div>`;
      $('#wA', body).onclick = () => ctx.openApp('settings', 'appearance');
      $('#wB', body).onclick = () => ctx.openApp('settings', 'accessibility');
      $('#wK', body).onclick = () => ctx.openApp('settings', 'keyboard');
      $('#wI', body).onclick = () => ctx.openApp('about');
      $('#wD', body).onclick = () => ctx.openApp('brief');
      $('#wFR', body).onclick = e => { const on = e.currentTarget.getAttribute('aria-checked') !== 'true'; e.currentTarget.setAttribute('aria-checked', String(on)); ctx.store.set('firstRun', on); };
      return {};
    },
  };
}
