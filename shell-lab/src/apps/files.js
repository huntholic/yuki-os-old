// Yuki Files — real files in the browser's private storage (OPFS), Memory Lane search, tabs, trash, previews.
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { basename, dirname, join, TYPE_LABEL, TEXT_TYPES, MIME, extOf, HOME_DIRS } from '../core/vfs.js';

const ICON = { folder: 'folder', image: 'image', audio: 'music', video: 'film', text: 'fileText', code: 'code', pdf: 'file', doc: 'fileText', sheet: 'grid', slides: 'file', archive: 'archive', file: 'file' };
export const fileIcon = t => ICON[t] ?? 'file';
export const fmtSize = b => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`);
export const fmtDate = t => (!t ? '—' : new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' }));
const PLACES = [['recent', 'Recent', 'clock'], ['/', 'Home', 'home'], ...HOME_DIRS.map(d => ['/' + d, d, { Documents: 'fileText', Pictures: 'image', Music: 'music', Videos: 'film', Downloads: 'upload', Notes: 'note' }[d]]), ['trash', 'Trash', 'trash']];

export function filesApp(ctx) {
  return {
    name: 'Files', icon: 'folder', w: 980, h: 620,
    mount(body, { arg }) {
      const { vfs, index, store, menu, toast } = ctx;
      let tabs = [{ path: typeof arg === 'string' ? arg : '/Documents', q: '' }], ti = 0, sel = null, view = 'list', sortBy = 'name', sortDir = 1, filter = 'all', lastRows = [], urls = [];
      const tab = () => tabs[ti];
      body.innerHTML = `<div class="split files">
        <nav class="side list" aria-label="Places">${PLACES.map(([id, n, icon]) => `<button class="item" data-place="${id}" ${id === 'trash' ? 'data-drop="trash"' : id !== 'recent' ? `data-drop="${id}"` : ''}>${ic(icon)}<span>${n}</span></button>`).join('')}
          <div class="storage" id="fStore"></div></nav>
        <div class="fmain">
          <div class="ftabs" role="tablist" aria-label="Tabs"></div>
          <div class="toolbar">
            <button class="ibtn" id="fBack" aria-label="Back">${ic('back')}</button><button class="ibtn" id="fUp" aria-label="Up one folder">${ic('up')}</button>
            <nav class="crumbs" aria-label="Path"></nav><span style="flex:1"></span>
            <div class="fsearch">${ic('search')}<input id="fq" placeholder="Search — try “pdf from last week”" aria-label="Search files with Memory Lane"></div>
          </div>
          <div class="toolbar sub">
            <button class="btn sm" id="fNewDir">${ic('folder')}New folder</button><button class="btn sm" id="fNewFile">${ic('fileText')}New note</button>
            <label class="btn sm" tabindex="0">${ic('upload')}Upload<input type="file" id="fUpl" multiple hidden></label>
            <span style="flex:1"></span>
            <label class="sr" for="fFilter">Filter by type</label><select class="field sm" id="fFilter"><option value="all">All types</option>${['folder', 'text', 'doc', 'pdf', 'sheet', 'image', 'audio', 'video', 'code', 'archive'].map(t => `<option value="${t}">${TYPE_LABEL[t]}s</option>`).join('')}</select>
            <div class="seg" role="group" aria-label="View"><button data-view="list" aria-label="List view">${ic('listView')}</button><button data-view="grid" aria-label="Grid view">${ic('gridView')}</button></div>
          </div>
          <div class="memchips" id="fChips" aria-live="polite"></div>
          <div id="fConsent"></div>
          <div class="fbody"><div class="flist" id="fList" tabindex="0" aria-label="Files"></div><aside class="preview" id="fPrev" aria-label="Preview"></aside></div>
          <div class="fstatus faint" id="fStat"></div>
        </div></div>`;
      const listEl = $('#fList', body), prev = $('#fPrev', body);
      const hist = [];

      // ---------- tabs ----------
      function drawTabs() {
        $('.ftabs', body).innerHTML = tabs.map((t, i) => `<div class="ftab" role="presentation"><button role="tab" aria-selected="${i === ti}" data-tab="${i}">${esc(t.q ? 'Search: ' + t.q : t.path === 'recent' ? 'Recent' : t.path === 'trash' ? 'Trash' : t.path === '/' ? 'Home' : basename(t.path))}</button>${tabs.length > 1 ? `<button class="ibtn" data-close="${i}" aria-label="Close tab">${ic('x')}</button>` : ''}</div>`).join('') + `<button class="ibtn" id="fTabNew" aria-label="New tab">${ic('plus')}</button>`;
        $$('[data-tab]', body).forEach(b => (b.onclick = () => { ti = +b.dataset.tab; sel = null; load(); }));
        $$('[data-close]', body).forEach(b => (b.onclick = () => { tabs.splice(+b.dataset.close, 1); ti = Math.min(ti, tabs.length - 1); load(); }));
        $('#fTabNew', body).onclick = () => { tabs.push({ path: tab().path, q: '' }); ti = tabs.length - 1; load(); };
      }
      function go(path) { hist.push({ ...tab() }); tab().path = path; tab().q = ''; $('#fq', body).value = ''; sel = null; load(); }

      // ---------- data ----------
      async function rows() {
        const t = tab();
        if (t.q) return index.search(t.q).results.map(e => ({ ...e }));
        if (t.path === 'recent') { await index.ready(); return index.recent(40); }
        if (t.path === 'trash') return vfs.trashList();
        return vfs.list(t.path);
      }
      const sorters = { name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }), modified: (a, b) => a.modified - b.modified, size: (a, b) => a.size - b.size, type: (a, b) => a.type.localeCompare(b.type) };
      async function load() {
        drawTabs();
        const t = tab();
        $$('[data-place]', body).forEach(b => b.setAttribute('aria-current', String(b.dataset.place === t.path && !t.q ? 'page' : false)));
        crumbs();
        let r;
        try { r = await rows(); } catch (e) { listEl.innerHTML = `<div class="empty"><b>Can’t open this folder.</b><span>${esc(e.message)}</span></div>`; return; }
        if (filter !== 'all') r = r.filter(x => x.type === filter);
        if (!t.q || t.path) { const s = sorters[sortBy]; r.sort((a, b) => (a.kind === 'dir') !== (b.kind === 'dir') ? (a.kind === 'dir' ? -1 : 1) : s(a, b) * sortDir); }
        if (t.q) r = r; // Memory Lane already ranked
        lastRows = r;
        draw();
        chips();
        consent();
        storage();
      }
      function crumbs() {
        const t = tab(), c = $('.crumbs', body);
        if (t.q || t.path === 'recent' || t.path === 'trash') { c.innerHTML = `<span class="faint">${t.q ? 'Memory Lane' : t.path === 'recent' ? 'Recent files' : 'Trash — restore or delete forever'}</span>`; return; }
        const parts = t.path.split('/').filter(Boolean);
        c.innerHTML = `<button class="crumb" data-go="/">Home</button>` + parts.map((p, i) => `<span class="faint">/</span><button class="crumb" data-go="/${parts.slice(0, i + 1).join('/')}">${esc(p)}</button>`).join('');
        $$('[data-go]', c).forEach(b => (b.onclick = () => go(b.dataset.go)));
      }
      function chips() {
        const t = tab(), el = $('#fChips', body);
        el.innerHTML = t.q ? index.search(t.q).parsed.labels.map(l => `<span class="tag">${esc(l)}</span>`).join('') + `<span class="faint" style="font-size:var(--t-xs)">${lastRows.length} result${lastRows.length === 1 ? '' : 's'}</span>` : '';
      }
      function consent() {
        const el = $('#fConsent', body);
        if (store.get('memoryLane.content') !== null || !tab().q) { el.innerHTML = ''; return; }
        el.innerHTML = `<div class="banner">${ic('shield')}<span>Let Memory Lane read the text inside your notes and documents so you can search by what they say? It stays on this device.</span><button class="btn sm" id="mlNo">Not now</button><button class="btn sm pri" id="mlYes">Allow</button></div>`;
        $('#mlYes', el).onclick = () => { store.set('memoryLane.content', true); toast('Memory Lane will search inside text files'); setTimeout(load, 300); };
        $('#mlNo', el).onclick = () => { store.set('memoryLane.content', false); load(); };
      }
      async function storage() {
        const u = await vfs.usage(); let q = '';
        try { const e = await navigator.storage.estimate(); if (e.quota) q = ` of ${fmtSize(e.quota)} available to this site`; } catch { /* not supported */ }
        $('#fStore', body).innerHTML = `<div class="label" style="padding:14px 10px 6px">Storage</div><div style="padding:0 10px;font-size:var(--t-xs)" class="faint">${u.files} files · ${fmtSize(u.bytes)}${q}</div>
          <div style="padding:6px 10px 0"><span class="tag" title="Files live in this browser's private storage (OPFS)">${ic('shield')} ${vfs.persistent ? 'Private storage · read & write' : 'Temporary (storage blocked)'}</span></div>`;
      }

      // ---------- render ----------
      function draw() {
        const t = tab(), trash = t.path === 'trash' && !t.q;
        if (!lastRows.length) {
          listEl.innerHTML = `<div class="empty"><span class="art" aria-hidden="true"><canvas width="112" height="112" style="width:112px;height:112px"></canvas></span><b>${t.q ? 'Nothing matches.' : trash ? 'Trash is empty.' : 'This folder is empty.'}</b><span>${t.q ? 'Try a type (pdf, photos), a time (yesterday, last week) or a word.' : trash ? 'Deleted files wait here until you empty it.' : 'Drop files here, or use Upload.'}</span></div>`;
          import('../shell/wallpaper.js').then(m => { const cv = listEl.querySelector('canvas'); if (cv) m.drawInk(cv, { w: 112, h: 112, dark: document.documentElement.dataset.theme !== 'light', detail: 0.3 }); });
          $('#fStat', body).textContent = '';
          showPreview(null); return;
        }
        const head = c => `<th scope="col" aria-sort="${sortBy === c ? (sortDir > 0 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${c}">${{ name: 'Name', modified: trash ? 'Deleted' : 'Modified', size: 'Size', type: 'Kind' }[c]}</button></th>`;
        listEl.className = 'flist ' + view;
        listEl.innerHTML = view === 'list'
          ? `<table class="t" role="grid" aria-label="Files"><thead><tr>${head('name')}${head('modified')}${head('size')}${head('type')}${trash ? '<th scope="col">From</th><th></th>' : ''}${t.q ? '<th scope="col">Folder</th>' : ''}</tr></thead><tbody>
            ${lastRows.map((f, i) => `<tr data-i="${i}" draggable="${!trash}" aria-selected="${sel === f.path}" tabindex="-1"><td>${ic(fileIcon(f.type))} ${esc(f.name)}</td><td class="mono faint">${fmtDate(trash ? f.deleted : f.modified)}</td><td class="mono faint">${f.kind === 'dir' ? '—' : fmtSize(f.size)}</td><td class="faint">${TYPE_LABEL[f.type] ?? 'File'}</td>${trash ? `<td class="faint">${esc(dirname(f.from))}</td><td><button class="btn sm" data-restore="${esc(f.name)}">Restore</button></td>` : ''}${t.q ? `<td class="faint">${esc(dirname(f.path))}</td>` : ''}</tr>`).join('')}</tbody></table>`
          : `<div class="fgrid">${lastRows.map((f, i) => `<button class="fcell" data-i="${i}" draggable="${!trash}" aria-selected="${sel === f.path}">${f.type === 'image' ? `<span class="thumb" data-thumb="${esc(f.path)}"></span>` : `<span class="big">${ic(fileIcon(f.type))}</span>`}<span class="nm">${esc(f.name)}</span></button>`).join('')}</div>`;
        $('#fStat', body).textContent = `${lastRows.length} item${lastRows.length === 1 ? '' : 's'}`;
        $$('[data-sort]', listEl).forEach(b => (b.onclick = () => { sortDir = sortBy === b.dataset.sort ? -sortDir : 1; sortBy = b.dataset.sort; load(); }));
        $$('[data-restore]', listEl).forEach(b => (b.onclick = async e => { e.stopPropagation(); const to = await vfs.restore(b.dataset.restore); toast(`Restored to ${dirname(to)}`); load(); }));
        $$('[data-thumb]', listEl).forEach(async el => { const u = URL.createObjectURL(await vfs.readBlob(el.dataset.thumb)); urls.push(u); el.style.backgroundImage = `url("${u}")`; });
        if (trash) $('#fStat', body).innerHTML = `${lastRows.length} item(s) · <button class="btn sm" id="fEmpty">Empty Trash…</button>`;
        $('#fEmpty', body)?.addEventListener('click', confirmEmpty);
        showPreview(lastRows.find(f => f.path === sel) ?? null);
      }
      function confirmEmpty() {
        $('#fStat', body).innerHTML = `<span role="alertdialog" aria-label="Confirm empty trash">Delete ${lastRows.length} item(s) forever? This can’t be undone. <button class="btn sm" id="eNo">Cancel</button> <button class="btn sm pri" id="eYes">Delete forever</button></span>`;
        $('#eNo', body).focus();
        $('#eNo', body).onclick = () => draw();
        $('#eYes', body).onclick = async () => { await vfs.emptyTrash(); toast('Trash emptied'); load(); };
      }
      async function showPreview(f) {
        urls.forEach(u => URL.revokeObjectURL(u)); urls = [];
        if (!f) { prev.innerHTML = `<div class="faint" style="padding:16px;font-size:var(--t-sm)">Select a file to preview it.</div>`; return; }
        let media = '';
        if (f.kind === 'file' && ['image', 'audio', 'video'].includes(f.type) && f.path && !f.path.startsWith('/.Trash')) {
          const blob = await vfs.readBlob(f.path), u = URL.createObjectURL(new Blob([blob], { type: MIME[extOf(f.name)] ?? blob.type })); urls.push(u);
          media = f.type === 'image' ? `<img src="${u}" alt="${esc(f.name)}">` : f.type === 'audio' ? `<audio controls src="${u}"></audio>` : `<video controls src="${u}"></video>`;
        } else if (f.kind === 'file' && TEXT_TYPES.has(f.type) && !f.path.startsWith('/.Trash')) {
          media = `<pre class="code">${esc((await vfs.readText(f.path)).slice(0, 1600))}</pre>`;
        } else media = `<div class="thumbicon">${ic(fileIcon(f.type), 'lg')}</div>`;
        prev.innerHTML = `${media}<b style="font-weight:500;overflow-wrap:anywhere">${esc(f.name)}</b>
          <dl class="kv" style="margin-top:8px"><dt>Kind</dt><dd>${TYPE_LABEL[f.type] ?? 'File'}</dd>${f.kind === 'file' ? `<dt>Size</dt><dd>${fmtSize(f.size)}</dd>` : ''}<dt>Modified</dt><dd>${fmtDate(f.modified)}</dd><dt>Where</dt><dd class="mono" style="font-size:var(--t-xs)">${esc(dirname(f.path))}</dd><dt>Access</dt><dd>Read &amp; write</dd></dl>
          ${f.kind === 'file' && !f.path.startsWith('/.Trash') ? `<div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" id="pOpen">Open</button>${f.type === 'image' ? `<button class="btn sm" id="pWall">${ic('palette')}Set as wallpaper</button>` : ''}<button class="btn sm" id="pDl">${ic('download')}Save a copy</button></div>` : ''}`;
        $('#pOpen', prev)?.addEventListener('click', () => open(f));
        $('#pWall', prev)?.addEventListener('click', () => ctx.setWallpaper(f.path));
        $('#pDl', prev)?.addEventListener('click', async () => { const a = document.createElement('a'); const u = URL.createObjectURL(await vfs.readBlob(f.path)); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); toast('If nothing downloaded, your browser blocked downloads here.', { icon: 'download' }); });
      }

      // ---------- actions ----------
      const rowAt = i => lastRows[+i];
      function open(f) {
        if (!f) return;
        if (f.kind === 'dir') return go(f.path);
        if (tab().path === 'trash') return toast('Restore the file first to open it.', { icon: 'info' });
        ctx.openFile(f.path);
      }
      async function rename(f) {
        const n = await ctx.promptText(`Rename “${f.name}”`, f.name);
        if (!n || n === f.name) return;
        try { const to = await vfs.rename(f.path, n); sel = to; toast('Renamed'); load(); } catch (e) { toast(e.message, { icon: 'info' }); }
      }
      async function trash(f) { try { await vfs.trash(f.path); toast(`Moved “${f.name}” to Trash`, { icon: 'trash' }); sel = null; load(); } catch (e) { toast(e.message, { icon: 'info' }); } }
      function itemMenu(f, x, y) {
        const inTrash = tab().path === 'trash';
        menu.open(inTrash ? [
          { label: 'Restore', icon: 'restore', run: async () => { await vfs.restore(f.name); load(); } },
          { label: 'Delete forever…', icon: 'trash', run: async () => { if (await ctx.confirm(`Delete “${f.name}” forever?`, 'This can’t be undone.', 'Delete forever')) { await vfs.deleteForever(f.name); load(); } } },
        ] : [
          { label: f.kind === 'dir' ? 'Open' : 'Open', icon: f.kind === 'dir' ? 'folder' : 'eye', run: () => open(f) },
          ...(f.kind === 'dir' ? [{ label: 'Open in new tab', icon: 'plus', run: () => { tabs.push({ path: f.path, q: '' }); ti = tabs.length - 1; load(); } }] : []),
          { label: 'Rename…', icon: 'edit', kbd: 'F2', run: () => rename(f) },
          { label: 'Duplicate', icon: 'copy', run: async () => { await vfs.duplicate(f.path); load(); } },
          ...(f.kind === 'file' && f.type === 'image' && !f.path?.startsWith('/.Trash') ? [{ label: 'Set as wallpaper', icon: 'palette', run: () => ctx.setWallpaper(f.path) }] : []),
          { label: 'Copy path', icon: 'copy', run: () => ctx.copyText(f.path, 'Path copied') },
          { label: 'Show in folder', icon: 'folder', run: () => { go(dirname(f.path)); sel = f.path; } },
          '-',
          { label: 'Move to Trash', icon: 'trash', kbd: 'Del', run: () => trash(f) },
        ], x, y, { label: f.name + ' options' });
      }
      listEl.addEventListener('click', e => { const r = e.target.closest('[data-i]'); if (!r) return; sel = rowAt(r.dataset.i).path; draw(); listEl.querySelector('[aria-selected=true]')?.focus(); });
      listEl.addEventListener('dblclick', e => { const r = e.target.closest('[data-i]'); if (r) open(rowAt(r.dataset.i)); });
      listEl.addEventListener('contextmenu', e => { const r = e.target.closest('[data-i]'); if (!r) return; e.preventDefault(); sel = rowAt(r.dataset.i).path; draw(); itemMenu(rowAt(r.dataset.i), e.clientX, e.clientY); });
      listEl.addEventListener('keydown', e => {
        const i = lastRows.findIndex(f => f.path === sel), f = lastRows[i];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault(); const step = view === 'grid' && (e.key === 'ArrowDown' || e.key === 'ArrowUp') ? 4 : 1;
          const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? step : -step;
          const n = lastRows[Math.max(0, Math.min(lastRows.length - 1, (i < 0 ? 0 : i + d)))]; if (n) { sel = n.path; draw(); listEl.querySelector('[aria-selected=true]')?.focus(); announce(n.name); }
        } else if (e.key === 'Enter' && f) { e.preventDefault(); open(f); }
        else if (e.key === 'F2' && f) { e.preventDefault(); rename(f); }
        else if ((e.key === 'Delete' || e.key === 'Backspace') && f && tab().path !== 'trash') { e.preventDefault(); trash(f); }
        else if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') { if (f) { e.preventDefault(); const r = listEl.querySelector('[aria-selected=true]').getBoundingClientRect(); itemMenu(f, r.left + 30, r.bottom); } }
      });
      // drag rows onto places to move; drop OS files to upload
      listEl.addEventListener('dragstart', e => { const r = e.target.closest('[data-i]'); if (r) e.dataTransfer.setData('text/yuki-path', rowAt(r.dataset.i).path); });
      body.addEventListener('dragover', e => { if (e.target.closest('[data-drop], .fbody')) { e.preventDefault(); e.target.closest('[data-drop], .fbody').classList.add('dropping'); } });
      body.addEventListener('dragleave', e => e.target.closest?.('[data-drop], .fbody')?.classList.remove('dropping'));
      body.addEventListener('drop', async e => {
        const zone = e.target.closest('[data-drop], .fbody'); if (!zone) return;
        e.preventDefault(); zone.classList.remove('dropping');
        const from = e.dataTransfer.getData('text/yuki-path'), dest = zone.dataset.drop ?? tab().path;
        if (from) { if (dest === 'trash') return trash({ path: from, name: basename(from) }); if (dest.startsWith('/')) { try { await vfs.move(from, dest); toast(`Moved to ${dest === '/' ? 'Home' : basename(dest)}`); load(); } catch (err) { toast(err.message, { icon: 'info' }); } } return; }
        if (e.dataTransfer.files.length) upload([...e.dataTransfer.files], dest.startsWith('/') ? dest : '/Downloads');
      });
      async function upload(list, dir) {
        for (const f of list) await vfs.write(join(dir, f.name), f, { overwrite: false });
        toast(`${list.length} file${list.length > 1 ? 's' : ''} added to ${dir === '/' ? 'Home' : basename(dir)}`, { icon: 'upload' }); load();
      }
      $('#fUpl', body).onchange = e => { const dir = tab().path.startsWith('/') ? tab().path : '/Downloads'; upload([...e.target.files], dir); e.target.value = ''; };
      $('#fNewDir', body).onclick = async () => { const n = await ctx.promptText('New folder name', 'New folder'); if (!n) return; const dir = tab().path.startsWith('/') ? tab().path : '/Documents'; try { sel = await vfs.mkdir(join(dir, n)); load(); } catch (e) { toast(e.message, { icon: 'info' }); } };
      $('#fNewFile', body).onclick = async () => { const dir = tab().path.startsWith('/') ? tab().path : '/Notes'; const p = await vfs.write(join(dir, 'Untitled.md'), '# Untitled\n', { overwrite: false }); ctx.openFile(p); load(); };
      $('#fBack', body).onclick = () => { const h = hist.pop(); if (h) { Object.assign(tab(), h); $('#fq', body).value = h.q; load(); } };
      $('#fUp', body).onclick = () => { const p = tab().path; if (p.startsWith('/') && p !== '/') go(dirname(p)); };
      $$('[data-place]', body).forEach(b => (b.onclick = () => go(b.dataset.place)));
      let qt; $('#fq', body).addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { tab().q = e.target.value.trim(); sel = null; load(); }, 120); });
      $('#fFilter', body).onchange = e => { filter = e.target.value; load(); };
      $$('[data-view]', body).forEach(b => (b.onclick = () => { view = b.dataset.view; $$('[data-view]', body).forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); }));
      $('[data-view=list]', body).setAttribute('aria-pressed', 'true');
      const off = vfs.onChange(() => load());
      load();
      return { arg: a => { if (typeof a === 'string') go(a); }, unmount: () => { off(); urls.forEach(u => URL.revokeObjectURL(u)); } };
    },
  };
}
