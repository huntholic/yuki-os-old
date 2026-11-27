// Yuki Media — plays your own audio, video and images (from YUKI Files or picked/dropped from your computer).
import { $, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { basename, join, extOf, MIME } from '../core/vfs.js';

export function mediaApp(ctx) {
  return {
    name: 'Media', icon: 'play', w: 860, h: 560,
    mount(body, { arg }) {
      const { vfs, toast } = ctx;
      let items = [], idx = -1, url = null, picked = new Map();
      body.innerHTML = `<div class="player">
        <div class="stage" id="mStage"></div>
        <aside class="plist"><div class="row" style="padding:10px;gap:6px;flex-wrap:wrap">
            <label class="btn sm" tabindex="0">${ic('upload')}Open files…<input type="file" id="mPick" accept="audio/*,video/*,image/*" multiple hidden></label>
            <button class="btn sm" id="mSave" disabled>Save to Music</button></div>
          <div class="list" id="mList" role="listbox" aria-label="Playlist"></div></aside></div>`;
      const stage = $('#mStage', body);
      const kind = n => ({ audio: 'audio', video: 'video', image: 'image' })[['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'].includes(extOf(n)) ? 'audio' : ['mp4', 'webm', 'mov', 'mkv'].includes(extOf(n)) ? 'video' : ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(extOf(n)) ? 'image' : ''];
      async function library() {
        const fromVfs = (await Promise.all(['/Music', '/Videos', '/Pictures'].map(d => vfs.walk(d).catch(() => [])))).flat().filter(f => kind(f.name)).map(f => ({ name: f.name, path: f.path, kind: kind(f.name) }));
        items = [...fromVfs, ...[...picked.entries()].map(([k, f]) => ({ name: f.name, picked: k, kind: kind(f.name) }))];
        drawList();
      }
      function drawList() {
        $('#mList', body).innerHTML = items.length ? items.map((it, i) => `<button class="item" role="option" data-i="${i}" aria-selected="${i === idx}">${ic(it.kind === 'audio' ? 'music' : it.kind === 'video' ? 'film' : 'image')}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.name)}</span>${it.picked ? '<small>not saved</small>' : ''}</button>`).join('')
          : `<div class="faint" style="padding:12px;font-size:var(--t-sm)">Your Music, Videos and Pictures folders are empty. Use “Open files…” or drop files here.</div>`;
        $('#mSave', body).disabled = !items[idx]?.picked;
      }
      async function play(i) {
        if (url) URL.revokeObjectURL(url);
        idx = i; const it = items[i]; drawList(); if (!it) return;
        const blob = it.picked ? picked.get(it.picked) : await vfs.readBlob(it.path);
        url = URL.createObjectURL(new Blob([blob], { type: MIME[extOf(it.name)] ?? blob.type }));
        stage.innerHTML = it.kind === 'image' ? `<img src="${url}" alt="${esc(it.name)}">`
          : it.kind === 'video' ? `<video src="${url}" controls autoplay></video>`
          : `<div class="np"><div class="disc" aria-hidden="true">${ic('music', 'lg')}</div><h2>${esc(it.name.replace(/\.[^.]+$/, ''))}</h2><audio src="${url}" controls autoplay></audio></div>`;
        const m = stage.querySelector('audio,video');
        if (m) { m.volume = ctx.store.get('notifications.volume') / 100 || 0.6; m.onended = () => { const n = items.findIndex((x, j) => j > i && x.kind !== 'image'); if (n >= 0) play(n); }; m.play?.().catch(() => toast('Press play to start (the browser blocked autoplay)', { icon: 'play' })); }
      }
      $('#mList', body).addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) play(+b.dataset.i); });
      const add = files => { for (const f of files) if (kind(f.name)) picked.set(f.name + f.size, f); library().then(() => play(items.findIndex(x => x.picked))); };
      $('#mPick', body).onchange = e => { add([...e.target.files]); e.target.value = ''; };
      body.addEventListener('dragover', e => e.preventDefault());
      body.addEventListener('drop', e => { e.preventDefault(); add([...e.dataTransfer.files]); });
      $('#mSave', body).onclick = async () => { const it = items[idx]; if (!it?.picked) return; const dir = it.kind === 'audio' ? '/Music' : it.kind === 'video' ? '/Videos' : '/Pictures'; await vfs.write(join(dir, it.name), picked.get(it.picked), { overwrite: false }); picked.delete(it.picked); toast(`Saved to ${basename(dir)}`); await library(); };
      body.addEventListener('keydown', e => { if (e.key === ' ' && !e.target.closest('button,input')) { const m = stage.querySelector('audio,video'); if (m) { e.preventDefault(); m.paused ? m.play() : m.pause(); } } });
      stage.innerHTML = `<div class="empty"><span class="big">${ic('play', 'lg')}</span><b>Play your own music and videos.</b><span>Nothing is streamed — files stay on your device.</span></div>`;
      library().then(() => { if (typeof arg === 'string') { const i = items.findIndex(x => x.path === arg); if (i >= 0) play(i); } });
      return { arg: a => library().then(() => { const i = items.findIndex(x => x.path === a); if (i >= 0) play(i); }), unmount: () => url && URL.revokeObjectURL(url) };
    },
  };
}
