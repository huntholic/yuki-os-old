// Yuki System Monitor — real measurements the browser exposes about YUKI itself, plus a process list of YUKI windows.
import { $, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { fmtSize } from './files.js';

export function monitorApp(ctx) {
  return {
    name: 'System Monitor', icon: 'activity', w: 840, h: 600, pad: true,
    mount(body) {
      const t0 = performance.timeOrigin;
      const series = { fps: [], heap: [], long: [] };
      let frames = 0, last = performance.now(), raf = 0, longCount = 0, alive = true;
      const po = 'PerformanceObserver' in window && PerformanceObserver.supportedEntryTypes?.includes('longtask') ? new PerformanceObserver(l => { longCount += l.getEntries().length; }) : null;
      po?.observe({ type: 'longtask', buffered: false });
      const loop = now => { frames++; if (alive) raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
      body.innerHTML = `<p class="muted" style="margin:0 0 12px;font-size:var(--t-sm)">${ic('info')} Real browser measurements of YUKI itself. Whole-computer CPU, memory, disks and temperatures come from the native build (procfs, UPower, lm-sensors).</p>
        <div class="mgrid" id="mGrid"></div>
        <h3 class="label" style="margin:18px 0 6px">YUKI windows</h3><div id="mProc"></div>`;
      const spark = (vals, max) => { if (vals.length < 2) return ''; const w = 220, h = 48, m = Math.max(max, ...vals, 1); return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${vals.map((v, i) => `${(i / (vals.length - 1)) * w},${h - (v / m) * (h - 4) - 2}`).join(' ')}"/></svg>`; };
      async function tick() {
        const now = performance.now(), fps = Math.round((frames * 1000) / (now - last)); frames = 0; last = now;
        const mem = performance.memory, heap = mem ? mem.usedJSHeapSize : null;
        series.fps.push(fps); series.long.push(longCount); if (heap) series.heap.push(heap / 1048576);
        for (const k in series) if (series[k].length > 60) series[k].shift();
        let est = null; try { est = await navigator.storage.estimate(); } catch { /* unsupported */ }
        const up = Math.round((Date.now() - t0) / 1000);
        const card = (title, value, sub, chart = '') => `<div class="card"><div class="label">${title}</div><div class="v">${value}</div><div class="faint" style="font-size:var(--t-xs)">${sub}</div>${chart}</div>`;
        $('#mGrid', body).innerHTML = [
          card('Frame rate', `${fps} fps`, 'How smoothly YUKI draws (last second)', spark(series.fps, 60)),
          card('Main-thread stalls', `${longCount}`, po ? 'Tasks longer than 50 ms since this opened' : 'Not reported by this browser', spark(series.long, 5)),
          card('YUKI memory', heap ? fmtSize(heap) : '—', mem ? `JavaScript heap of ${fmtSize(mem.jsHeapSizeLimit)} limit` : 'Not reported by this browser', spark(series.heap, 0)),
          card('YUKI storage', est ? fmtSize(est.usage ?? 0) : '—', est?.quota ? `of ${fmtSize(est.quota)} available to this site` : 'Not reported', ''),
          card('Uptime', `${Math.floor(up / 3600)}h ${Math.floor((up % 3600) / 60)}m ${up % 60}s`, 'Since YUKI started in this tab', ''),
          card('Device', `${navigator.hardwareConcurrency ?? '?'} cores`, `${navigator.deviceMemory ? '~' + navigator.deviceMemory + ' GB RAM · ' : ''}${navigator.connection?.effectiveType?.toUpperCase() ?? ''} ${innerWidth}×${innerHeight} @${devicePixelRatio}x`, ''),
          card('Interface', `${document.getElementsByTagName('*').length} nodes`, 'Elements on screen right now', ''),
        ].join('');
        const wins = ctx.wm.list();
        $('#mProc', body).innerHTML = `<table class="t"><thead><tr><th scope="col">App</th><th scope="col">Space</th><th scope="col">State</th><th></th></tr></thead><tbody>
          ${wins.map(w => `<tr><td>${ic(ctx.apps[w.app].icon)} ${esc(ctx.apps[w.app].name)}</td><td>${esc(ctx.flow.spaces().find(s => s.id === w.space)?.name ?? w.space)}</td><td>${w.min ? 'Minimised' : w.space === ctx.wm.space() ? 'Visible' : 'In another space'}</td><td style="text-align:right">${w.app === 'monitor' ? '' : `<button class="btn sm" data-end="${w.id}">End</button>`}</td></tr>`).join('')}</tbody></table>`;
        body.querySelectorAll('[data-end]').forEach(b => (b.onclick = () => { const w = ctx.wm.list().find(x => x.id === b.dataset.end); if (w) ctx.wm.close(w); }));
      }
      tick(); const iv = setInterval(tick, 1000);
      return { unmount: () => { alive = false; cancelAnimationFrame(raf); clearInterval(iv); po?.disconnect(); } };
    },
  };
}
