// Web (address bar + web apps) and Software (Flathub catalogue). Honest about what the lab can do.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { resolve, hostOf, ENGINES, CATALOGUE } from '../core/web.js';

const QUICK = [
  ['Google', 'https://www.google.com'], ['YouTube', 'https://www.youtube.com'], ['Gmail', 'https://mail.google.com'],
  ['Maps', 'https://maps.google.com'], ['Wikipedia', 'https://www.wikipedia.org'], ['GitHub', 'https://github.com'],
];

/** Open a URL in a real browser tab. Returns false when the browser blocked it. */
export function openExternal(url, ctx) {
  // Note: with the "noopener" feature window.open always returns null, so detach the opener by hand.
  const w = window.open(url, '_blank');
  if (w) { try { w.opener = null; } catch { /* cross-origin already */ } return true; }
  if (ctx) {
    ctx.toast('Your browser blocked the new tab — link copied instead.', { icon: 'link' });
    ctx.copyText(url);
    return false;
  }
  return true;
}

export function addWebApp(ctx, name, url) {
  const list = ctx.store.get('webapps');
  if (list.some(w => w.url === url)) { ctx.toast('Already in your web apps', { icon: 'globe' }); return false; }
  ctx.store.set('webapps', [...list, { id: 'web-' + Date.now().toString(36), name: name || hostOf(url), url }]);
  ctx.toast(`Added “${name || hostOf(url)}” to your apps`, { icon: 'globe' }); announce('Web app added');
  return true;
}

export function webApp(ctx) {
  return {
    name: 'Web', icon: 'globe', w: 820, h: 600,
    mount(body, { arg } = {}) {
      const { store } = ctx;
      const engine = () => store.get('webEngine') in ENGINES ? store.get('webEngine') : 'google';
      body.innerHTML = `<div class="web">
        <form class="wbar" id="wForm" role="search">
          <span class="wicon">${ic('globe')}</span>
          <input id="wIn" class="field" autocomplete="off" spellcheck="false" aria-label="Search the web or type an address" placeholder="Search ${ENGINES[engine()].name} or type an address">
          <button class="btn pri" id="wGo">Go</button>
        </form>
        <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;padding:0 var(--pad)">
          <span class="faint" style="font-size:var(--t-sm)" id="lbEng">Search with</span>
          <div class="seg" role="group" aria-labelledby="lbEng" id="wEng">${Object.entries(ENGINES).map(([k, e]) => `<button type="button" data-e="${k}" aria-pressed="${k === engine()}">${e.name}</button>`).join('')}</div>
          <button type="button" class="btn sm ghost" id="wAdd" style="margin-left:auto">${ic('plus')}Add as web app</button>
        </div>
        <h3 class="label" style="margin:18px var(--pad) 6px">Quick links</h3>
        <div class="lib" id="wQuick"></div>
        <h3 class="label" style="margin:14px var(--pad) 6px">Your web apps</h3>
        <div class="lib" id="wMine"></div><p class="faint" id="wHint" style="margin:0 var(--pad);font-size:var(--t-sm)">Type an address above and choose “Add as web app” — it appears here, in Command and in App Library.</p>
        <p class="faint wnote">Shell lab: pages open in a new tab of the browser you are using now — most sites don’t allow being shown inside another page. In YUKI OS, links open in Firefox (included) or any browser you choose as default, such as Chrome or Brave from Software.</p>
      </div>`;
      const inp = $('#wIn', body);
      if (typeof arg === 'string') inp.value = arg;
      const cell = (name, url, mine) => `<div class="libcell"><button data-url="${esc(url)}" aria-label="Open ${esc(name)} (${esc(hostOf(url))}) in a new tab"><span class="ico">${mine ? `<b style="font-weight:500;font-size:18px">${esc(name.slice(0, 1).toUpperCase())}</b>` : ic(name === 'YouTube' ? 'play' : name === 'Gmail' ? 'bell' : name === 'Maps' ? 'home' : name === 'GitHub' ? 'code' : name === 'Wikipedia' ? 'book' : 'search')}</span><span>${esc(name)}</span><small class="faint" style="font-size:var(--t-xs)">${esc(hostOf(url))}</small></button>${mine ? `<button class="ibtn pin" data-rm="${esc(url)}" aria-label="Remove ${esc(name)}">${ic('x')}</button>` : ''}</div>`;
      function draw() {
        $('#wQuick', body).innerHTML = QUICK.map(([n, u]) => cell(n, u, false)).join('');
        const mine = store.get('webapps');
        $('#wMine', body).innerHTML = mine.map(w => cell(w.name, w.url, true)).join('');
        $('#wHint', body).hidden = mine.length > 0;
        $$('[data-url]', body).forEach(b => (b.onclick = () => openExternal(b.dataset.url, ctx)));
        $$('[data-rm]', body).forEach(b => (b.onclick = () => { store.set('webapps', store.get('webapps').filter(w => w.url !== b.dataset.rm)); announce('Removed'); }));
        $$('#wEng [data-e]', body).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.e === engine())));
        inp.placeholder = `Search ${ENGINES[engine()].name} or type an address`;
      }
      $('#wForm', body).onsubmit = e => { e.preventDefault(); const r = resolve(inp.value, engine()); if (r) openExternal(r.url, ctx); };
      $$('#wEng [data-e]', body).forEach(b => (b.onclick = () => store.set('webEngine', b.dataset.e)));
      $('#wAdd', body).onclick = async () => {
        const r = resolve(inp.value, engine());
        if (!r || r.kind !== 'url') { ctx.toast('Type a website address first, like youtube.com', { icon: 'globe' }); inp.focus(); return; }
        const name = await ctx.promptText('Name this web app', hostOf(r.url).split('.')[0].replace(/^./, c => c.toUpperCase()));
        if (name) addWebApp(ctx, name.trim().slice(0, 40), r.url);
      };
      const unsub = store.subscribe(p => { if (p === '*' || p === 'webapps' || p === 'webEngine') draw(); });
      draw(); setTimeout(() => inp.focus(), 50);
      return { arg: a => { if (typeof a === 'string') inp.value = a; inp.focus(); }, unmount: unsub };
    },
  };
}

export function softwareApp(ctx) {
  return {
    name: 'Software', icon: 'bag', w: 900, h: 640,
    mount(body) {
      const cats = ['All', ...new Set(CATALOGUE.map(a => a.cat))];
      let cat = 'All', q = '';
      body.innerHTML = `<div class="split soft">
        <nav class="side" aria-label="Categories"><div class="list" role="tablist" aria-orientation="vertical">${cats.map(c => `<button class="item" role="tab" data-c="${c}" aria-selected="${c === cat}">${esc(c)}</button>`).join('')}</div></nav>
        <div class="main" style="display:flex;flex-direction:column;min-height:0">
          <div class="banner" style="margin:var(--pad) var(--pad) 0">${ic('info')}<span><b style="font-weight:500">Installing needs YUKI OS.</b> A browser can’t install apps. In YUKI OS, Install uses Flatpak from Flathub — each app runs in its own sandbox and you see its permissions first. Here you can copy the command or open the app’s page.</span></div>
          <div style="padding:10px var(--pad) 0"><input class="field" id="sq" placeholder="Search apps — e.g. chrome, photo, music" aria-label="Search apps"></div>
          <div class="soft-list" id="sl" role="list"></div>
        </div></div>`;
      function draw() {
        const list = CATALOGUE.filter(a => (cat === 'All' || a.cat === cat) && (!q || (a.name + ' ' + a.desc + ' ' + a.cat + ' ' + a.id).toLowerCase().includes(q)));
        $('#sl', body).innerHTML = list.length ? list.map(a => `<div class="sapp" role="listitem">
            <span class="ico">${esc(a.name.slice(0, 1))}</span>
            <div class="meta"><b>${esc(a.name)}</b><span class="muted">${esc(a.desc)}</span><code class="faint">${esc(a.id)}</code></div>
            <div class="acts">
              <button class="btn sm pri" aria-disabled="true" data-tip="Installs in YUKI OS (needs the native build)">${ic('download')}Install</button>
              <button class="btn sm" data-copy="${esc(a.cmd)}" aria-label="Copy install command for ${esc(a.name)}">${ic('copy')}Command</button>
              <button class="ibtn" data-page="${esc(a.page)}" aria-label="Open ${esc(a.name)} on Flathub" data-tip="Open on Flathub">${ic('external')}</button>
            </div></div>`).join('') : `<div class="empty"><b>No apps match.</b><span>Flathub has thousands more — search at flathub.org.</span></div>`;
        $$('[data-copy]', body).forEach(b => (b.onclick = () => ctx.copyText(b.dataset.copy, 'Install command copied')));
        $$('[data-page]', body).forEach(b => (b.onclick = () => openExternal(b.dataset.page, ctx)));
        $$('[aria-disabled=true]', body).forEach(b => (b.onclick = () => ctx.toast('Installing apps works in YUKI OS. In this lab, copy the command or open Flathub.', { icon: 'info' })));
      }
      $$('[data-c]', body).forEach(b => (b.onclick = () => { cat = b.dataset.c; $$('[data-c]', body).forEach(x => x.setAttribute('aria-selected', String(x === b))); draw(); }));
      $('#sq', body).oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
      draw();
      return {};
    },
  };
}
