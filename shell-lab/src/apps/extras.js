// Clipboard, Screenshot (layout snapshot), App Library and Daily Brief.
import { $, $$, esc, hhmm, longDate } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { renderWallpaper } from '../shell/wallpaper.js';
import { fileIcon, fmtDate } from './files.js';
import { todayStr } from './calendar.js';

const CATEGORIES = { Essentials: ['files', 'notes', 'calendar', 'tasks', 'brief'], Internet: ['web', 'software'], Tools: ['terminal', 'monitor', 'clipboard', 'screenshot', 'assist'], Media: ['media'], System: ['settings', 'library', 'about', 'welcome'] };

export function clipboardApp(ctx) {
  return {
    name: 'Clipboard', icon: 'copy', w: 560, h: 520, pad: true,
    mount(body) {
      const { store } = ctx;
      function draw() {
        const items = store.get('clipboard'), on = store.get('clipboardOn');
        body.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><span class="muted" style="font-size:var(--t-sm)">Text you copy inside YUKI. Stays on this device.</span>
            <span class="row" style="gap:8px;min-height:0"><span class="faint" style="font-size:var(--t-sm)">History</span><button class="tog" role="switch" id="cOn" aria-checked="${on}" aria-label="Clipboard history"></button></span></div>
          ${items.length ? `<div class="list">${items.map((c, i) => `<div class="item clipitem"><span class="clip">${esc(c.text)}</span><small>${hhmm(new Date(c.time))}</small><button class="ibtn" data-copy="${i}" aria-label="Copy again">${ic('copy')}</button><button class="ibtn" data-del="${i}" aria-label="Remove from history">${ic('x')}</button></div>`).join('')}</div>
            <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn sm" id="cClear">Clear history…</button></div>`
          : `<div class="empty"><b>Nothing copied yet.</b><span>Copy text anywhere in YUKI, or press Enter on a Command answer.</span></div>`}`;
        $('#cOn', body).onclick = () => store.set('clipboardOn', !on);
        $$('[data-copy]', body).forEach(b => (b.onclick = () => ctx.copyText(items[+b.dataset.copy].text)));
        $$('[data-del]', body).forEach(b => (b.onclick = () => { store.set('clipboard', items.filter((_, i) => i !== +b.dataset.del)); announce('Removed'); }));
        $('#cClear', body)?.addEventListener('click', async () => { if (await ctx.confirm('Clear clipboard history?', 'Everything in the list will be removed.', 'Clear')) store.set('clipboard', []); });
      }
      const off = store.subscribe(p => { if (p.startsWith('clipboard') || p === '*') draw(); });
      draw();
      return { unmount: off };
    },
  };
}

/** Screenshot: draws a faithful layout snapshot of the YUKI desktop (wallpaper, widgets, windows, taskbar) to PNG.
 *  Real pixel capture of the screen needs xdg-desktop-portal in the native build; browsers block it here. */
export function screenshotApp(ctx) {
  return {
    name: 'Screenshot', icon: 'camera', w: 560, h: 520, pad: true,
    mount(body, { win }) {
      let mode = 'desktop', delay = 0, lastUrl = null;
      body.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:var(--t-sm)">${ic('info')} Saves a <b style="color:var(--t1);font-weight:500">layout snapshot</b> of YUKI — wallpaper, widgets, windows and taskbar — as a PNG in Pictures/Screenshots. Pixel-perfect capture of any screen arrives with the native build (xdg-desktop-portal).</p>
        <div class="setrow"><div><b id="sm">Capture</b></div><div class="seg" role="group" aria-labelledby="sm"><button data-m="desktop">Whole desktop</button><button data-m="window">Front window</button><button data-m="area">Area…</button></div></div>
        <div class="setrow"><div><b id="sd">Delay</b></div><div class="seg" role="group" aria-labelledby="sd"><button data-d="0">None</button><button data-d="3">3 s</button><button data-d="5">5 s</button></div></div>
        <div class="row" style="margin-top:14px;gap:8px"><button class="btn pri" id="sGo">${ic('camera')}Take snapshot</button><span class="faint" id="sMsg" role="status"></span></div>
        <div id="sPrev" style="margin-top:12px"></div>`;
      const sync = () => { $$('[data-m]', body).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === mode))); $$('[data-d]', body).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.d === delay))); };
      $$('[data-m]', body).forEach(b => (b.onclick = () => { mode = b.dataset.m; sync(); }));
      $$('[data-d]', body).forEach(b => (b.onclick = () => { delay = +b.dataset.d; sync(); }));
      sync();
      $('#sGo', body).onclick = async () => {
        let region = null;
        if (mode === 'area') { ctx.wm.minimize(win); region = await ctx.pickArea(); ctx.wm.focus(win); if (!region) return; }
        if (delay) { for (let s = delay; s > 0; s--) { $('#sMsg', body).textContent = `Capturing in ${s}…`; await new Promise(r => setTimeout(r, 1000)); } }
        const hide = mode !== 'window'; if (hide) win.el.style.visibility = 'hidden';
        const target = mode === 'window' ? ctx.wm.visible().filter(w => !w.min && w !== win).sort((a, b) => b.z - a.z)[0] : null;
        if (mode === 'window' && !target) { $('#sMsg', body).textContent = 'Open another window first.'; return; }
        const canvas = await snapshot(ctx, target ? { x: target.el.offsetLeft, y: target.el.offsetTop, w: target.el.offsetWidth, h: target.el.offsetHeight } : region, win);
        win.el.style.visibility = '';
        const flash = document.createElement('div'); flash.className = 'flash'; document.body.append(flash); setTimeout(() => flash.remove(), 500);
        const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
        const d = new Date(), name = `Screenshot ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} at ${hhmm(d).replace(':', '.')}.${String(d.getSeconds()).padStart(2, '0')}.png`;
        await ctx.vfs.mkdir('/Pictures/Screenshots').catch(() => {});
        if (!(await ctx.vfs.exists('/Pictures/Screenshots'))) await ctx.vfs.mkdir('/Pictures/Screenshots');
        const path = await ctx.vfs.write('/Pictures/Screenshots/' + name, blob, { overwrite: false });
        if (lastUrl) URL.revokeObjectURL(lastUrl); lastUrl = URL.createObjectURL(blob);
        $('#sMsg', body).textContent = 'Saved to Pictures/Screenshots';
        $('#sPrev', body).innerHTML = `<img src="${lastUrl}" alt="Snapshot preview" style="max-width:100%;border:1px solid var(--line);border-radius:8px"><div class="row" style="gap:8px"><button class="btn sm" id="sShow">Show in Files</button></div>`;
        $('#sShow', body).onclick = () => ctx.openApp('files', '/Pictures/Screenshots');
        ctx.notifications.post({ app: 'system', title: 'Snapshot saved', body: name, priority: 'low' });
        announce('Snapshot saved');
        return path;
      };
      return { unmount: () => lastUrl && URL.revokeObjectURL(lastUrl) };
    },
  };
}

async function snapshot(ctx, region, skip) {
  const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
  const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  // wallpaper: copy the live canvas or draw the image
  const wp = document.querySelector('#wp canvas');
  if (wp) g.drawImage(wp, 0, 0, W, H);
  else { g.fillStyle = css('--bg'); g.fillRect(0, 0, W, H); const img = document.querySelector('#wp .img'); if (img) { const src = getComputedStyle(img).backgroundImage.slice(5, -2); await new Promise(res => { const im = new Image(); im.onload = () => { const s = Math.max(W / im.width, H / im.height); g.filter = 'grayscale(1)'; g.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s); g.filter = 'none'; res(); }; im.onerror = res; im.src = src; }); } }
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const panel = (el, title) => {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 30; g.shadowOffsetY = 12;
    g.fillStyle = getComputedStyle(el).backgroundColor || css('--win'); rr(r.left, r.top, r.width, r.height, 10); g.fill(); g.restore();
    g.strokeStyle = css('--line2'); rr(r.left + .5, r.top + .5, r.width - 1, r.height - 1, 10); g.stroke();
    if (title) { g.fillStyle = css('--t1'); g.font = `500 13px ${css('--ui')}`; g.fillText(title, r.left + 40, r.top + 25); g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(r.left, r.top + 40); g.lineTo(r.left + r.width, r.top + 40); g.stroke(); }
    // text lines of the window body, as ink
    g.fillStyle = css('--t2'); g.font = `13px ${css('--ui')}`;
    const top = r.top + (title ? 52 : 18);
    el.querySelectorAll(title ? '.wb h2, .wb b, .wb p, .wb td, .wb .item span, .wb label' : '.big, .dt, .label, .task label, textarea, dd').forEach(t => {
      const b = t.getBoundingClientRect(); if (b.top < top || b.bottom > r.bottom || !t.textContent.trim()) return;
      g.font = `${getComputedStyle(t).fontWeight} ${getComputedStyle(t).fontSize} ${css('--ui')}`;
      g.fillStyle = getComputedStyle(t).color; g.fillText((t.value ?? t.textContent).trim().slice(0, 80), b.left, b.top + parseFloat(getComputedStyle(t).fontSize));
    });
  };
  document.querySelectorAll('#widgets .wd').forEach(w => (w.classList.contains('clock') ? (() => { const b = w.querySelector('.big').getBoundingClientRect(); g.fillStyle = getComputedStyle(w).color; g.font = `200 ${getComputedStyle(w.querySelector('.big')).fontSize} ${css('--ui')}`; g.fillText(w.querySelector('.big').textContent, b.left, b.bottom - 8); g.font = `300 17px ${css('--ui')}`; g.fillText(w.querySelector('.dt').textContent, b.left, b.bottom + 22); })() : panel(w, '')));
  ctx.wm.visible().filter(w => !w.min && w !== skip).sort((a, b) => a.z - b.z).forEach(w => panel(w.el, ctx.apps[w.app].name));
  panel(document.getElementById('taskbar'), '');
  if (!region) return c;
  const out = document.createElement('canvas'); out.width = region.w * dpr; out.height = region.h * dpr;
  out.getContext('2d').drawImage(c, region.x * dpr, region.y * dpr, region.w * dpr, region.h * dpr, 0, 0, region.w * dpr, region.h * dpr);
  return out;
}

export function libraryApp(ctx) {
  return {
    name: 'App Library', icon: 'grid', w: 720, h: 560,
    mount(body) {
      const { store, apps } = ctx;
      body.innerHTML = `<div style="padding:var(--pad) var(--pad) 0"><input class="field" id="lq" placeholder="Search apps" aria-label="Search apps"></div><div id="lib"></div>
        <p class="faint" style="padding:0 var(--pad) var(--pad);font-size:var(--t-sm)">Get more apps in Software. In YUKI OS, installed Flatpak apps appear here too.</p>`;
      function draw(q = '') {
        const pinned = store.get('pinned');
        $('#lib', body).innerHTML = Object.entries(CATEGORIES).map(([cat, ids]) => {
          const list = ids.filter(id => apps[id] && (!q || apps[id].name.toLowerCase().includes(q)));
          return list.length ? `<h3 class="label" style="margin:16px var(--pad) 0">${cat}</h3><div class="lib">${list.map(id => `<div class="libcell"><button data-open="${id}"><span class="ico">${ic(apps[id].icon)}</span><span>${esc(apps[id].name)}</span></button><button class="ibtn pin" data-pin="${id}" aria-pressed="${pinned.includes(id)}" aria-label="${pinned.includes(id) ? 'Unpin' : 'Pin'} ${esc(apps[id].name)} ${pinned.includes(id) ? 'from' : 'to'} the taskbar">${ic('pin')}</button></div>`).join('')}</div>` : '';
        }).join('') + (() => { const wa = store.get('webapps').filter(w => !q || w.name.toLowerCase().includes(q)); return wa.length ? `<h3 class="label" style="margin:16px var(--pad) 0">Web apps</h3><div class="lib">${wa.map(w => `<div class="libcell"><button data-web="${esc(w.url)}"><span class="ico">${ic('globe')}</span><span>${esc(w.name)}</span></button></div>`).join('')}</div>` : ''; })() || `<div class="empty"><b>No apps match.</b></div>`;
        $$('[data-open]', body).forEach(b => (b.onclick = () => ctx.openApp(b.dataset.open)));
        $$('[data-web]', body).forEach(b => (b.onclick = () => import('./web.js').then(m => m.openExternal(b.dataset.web, ctx))));
        $$('[data-pin]', body).forEach(b => (b.onclick = () => { const id = b.dataset.pin, p = store.get('pinned'); store.set('pinned', p.includes(id) ? p.filter(x => x !== id) : [...p, id]); draw($('#lq', body).value.toLowerCase()); announce(p.includes(id) ? 'Unpinned' : 'Pinned to taskbar'); }));
      }
      $('#lq', body).oninput = e => draw(e.target.value.trim().toLowerCase());
      draw();
      return {};
    },
  };
}

export function briefApp(ctx) {
  return {
    name: 'Daily Brief', icon: 'sunrise', w: 860, h: 620,
    mount(body) {
      const { store, flow, index, notifications } = ctx;
      async function draw() {
        const d = new Date(), h = d.getHours(), today = todayStr();
        const events = store.get('events').filter(e => e.date === today).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
        const tasks = flow.spaces().flatMap(s => s.tasks.filter(t => !t.done).map(t => ({ ...t, space: s }))).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 7);
        await index.ready(); const recent = index.recent(5);
        const important = notifications.list().filter(n => ['high', 'urgent'].includes(n.priority)).slice(0, 4);
        const next = events.find(e => e.time && e.time >= hhmm(d));
        body.innerHTML = `<div class="brief">
          <div><div class="faint">${esc(longDate(d))}</div><h1>${h < 5 ? 'Still up?' : h < 12 ? 'Good morning.' : h < 17 ? 'Good afternoon.' : 'Good evening.'}</h1>
          <p class="muted" style="margin:6px 0 0">${events.length ? `${events.length} event${events.length > 1 ? 's' : ''} today${next ? ` — next: ${esc(next.title)} at ${next.time}` : ''}.` : 'No events today.'} ${tasks.length ? `${tasks.length} open task${tasks.length > 1 ? 's' : ''}.` : 'No open tasks.'}</p></div>
          <div class="bgrid">
            <section class="card"><h3>${ic('calendar')} Today<button class="btn ghost sm" data-open="calendar">Calendar</button></h3>${events.length ? events.map(e => `<div class="ev"><time>${e.time || 'All day'}</time><span>${esc(e.title)}</span></div>`).join('') : '<p class="faint">Nothing scheduled.</p>'}</section>
            <section class="card"><h3>${ic('tasks')} Tasks<button class="btn ghost sm" data-open="tasks">All tasks</button></h3>${tasks.length ? tasks.map(t => `<div class="chk"><input type="checkbox" id="b-${esc(t.id)}" data-s="${t.space.id}" data-t="${esc(t.id)}"><label for="b-${esc(t.id)}" style="flex:1">${esc(t.text)}</label><span class="faint" style="font-size:var(--t-xs)">${esc(t.space.name)}${t.due ? ' · ' + esc(t.due) : ''}</span></div>`).join('') : '<p class="faint">All clear.</p>'}</section>
            <section class="card"><h3>${ic('folder')} Recent files<button class="btn ghost sm" data-open="files">Files</button></h3>${recent.length ? recent.map(f => `<button class="item rf" data-file="${esc(f.path)}">${ic(fileIcon(f.type))}<span style="flex:1;text-align:left">${esc(f.name)}</span><small>${fmtDate(f.modified)}</small></button>`).join('') : '<p class="faint">No files yet.</p>'}</section>
            <section class="card"><h3>${ic('bell')} Important</h3>${important.length ? important.map(n => `<div class="ev"><time>${hhmm(new Date(n.time))}</time><span>${esc(n.title)}</span></div>`).join('') : '<p class="faint">Nothing urgent.</p>'}</section>
          </div>
          <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" id="bFocus">${ic('workflow')}Start a 25-minute focus session</button><button class="btn" data-open="assist">${ic('assist')}Ask Yuki Assist</button></div>
          <p class="faint" style="font-size:var(--t-xs);margin:0">Everything here is computed on this device from your calendar, spaces, files and notifications.</p></div>`;
        $$('[data-open]', body).forEach(b => (b.onclick = () => ctx.openApp(b.dataset.open)));
        $$('[data-file]', body).forEach(b => (b.onclick = () => ctx.openFile(b.dataset.file)));
        $$('input[data-t]', body).forEach(c => (c.onchange = () => { const s = flow.spaces().find(x => x.id === c.dataset.s); flow.updateSpace(s.id, { tasks: s.tasks.map(t => (t.id === c.dataset.t ? { ...t, done: c.checked } : t)) }); }));
        $('#bFocus', body).onclick = () => ctx.runWorkflow('wf-focus');
      }
      draw();
      const off = store.subscribe(p => { if (p === 'events' || p.startsWith('flow')) draw(); });
      return { unmount: off };
    },
  };
}
