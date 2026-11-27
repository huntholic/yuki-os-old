// Yuki Calendar + Yuki Tasks. Events live in the store; tasks live in each space (Yuki Flow).
import { $, $$, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';

const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sortEv = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'));

export function calendarApp(ctx) {
  return {
    name: 'Calendar', icon: 'calendar', w: 920, h: 620,
    mount(body) {
      const { store, toast } = ctx;
      let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1), sel = todayStr(), editing = null;
      body.innerHTML = `<div class="cal-wrap"><div class="cal-main">
          <div class="toolbar"><button class="ibtn" id="cPrev" aria-label="Previous month">${ic('back')}</button><h2 id="cTitle" style="margin:0;font-weight:500;font-size:var(--t-lg);min-width:170px;text-align:center"></h2><button class="ibtn" id="cNext" aria-label="Next month">${ic('forward')}</button><button class="btn sm" id="cToday">Today</button></div>
          <div class="cal" id="cGrid" role="grid" aria-labelledby="cTitle"></div></div>
        <aside class="cal-side"><h3 id="dTitle" style="margin:0 0 8px;font-weight:500"></h3><div id="dList"></div>
          <form id="eForm" class="eform" aria-label="Add event"><div class="label" id="eLbl">New event</div>
            <input class="field" name="title" placeholder="Title" aria-label="Event title" required maxlength="120">
            <div class="row" style="gap:6px"><input class="field" type="date" name="date" aria-label="Date"><input class="field" type="time" name="time" aria-label="Time (optional)"></div>
            <div class="row" style="gap:6px"><label class="faint" style="font-size:var(--t-sm)" for="eDur">Minutes</label><input class="field" id="eDur" type="number" name="dur" min="5" max="1440" step="5" value="60" style="width:90px"><span style="flex:1"></span><button type="button" class="btn sm" id="eCancel" hidden>Cancel</button><button class="btn sm pri" id="eSave">Add</button></div>
          </form></aside></div>`;
      const grid = $('#cGrid', body), form = $('#eForm', body);
      const events = () => store.get('events');
      const tasksDue = d => store.get('flow.spaces').flatMap(s => s.tasks.filter(t => t.due === d).map(t => ({ ...t, space: s.name })));

      function draw() {
        $('#cTitle', body).textContent = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
        const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7));
        const byDay = {}; for (const e of events()) (byDay[e.date] ??= []).push(e);
        let html = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dh" role="columnheader">${d}</div>`).join('');
        for (let i = 0; i < 42; i++) {
          const d = new Date(start); d.setDate(start.getDate() + i);
          const k = ymd(d), evs = byDay[k] ?? [], due = tasksDue(k).length;
          html += `<button role="gridcell" data-d="${k}" class="${d.getMonth() !== month.getMonth() ? 'out' : ''} ${k === todayStr() ? 'today' : ''}" aria-selected="${k === sel}" aria-label="${d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${evs.length ? `, ${evs.length} event${evs.length > 1 ? 's' : ''}` : ''}${due ? `, ${due} task${due > 1 ? 's' : ''} due` : ''}" tabindex="${k === sel ? 0 : -1}"><span>${d.getDate()}</span>${evs.slice(0, 3).map(e => `<i title="${esc(e.title)}">${esc(e.time ? e.time + ' ' : '')}${esc(e.title)}</i>`).join('')}${due ? `<em>${due} task${due > 1 ? 's' : ''}</em>` : ''}</button>`;
        }
        grid.innerHTML = html;
        drawDay();
      }
      function drawDay() {
        const d = parseYmd(sel), evs = events().filter(e => e.date === sel).sort(sortEv), due = tasksDue(sel);
        $('#dTitle', body).textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        $('#dList', body).innerHTML = (evs.length || due.length) ? `${evs.map(e => `<div class="ev"><time>${e.time || 'All day'}</time><div><b style="font-weight:500">${esc(e.title)}</b><div class="faint" style="font-size:var(--t-xs)">${e.time ? e.dur + ' min' : ''}</div></div><div class="row" style="gap:0;min-height:0"><button class="ibtn" data-edit="${e.id}" aria-label="Edit ${esc(e.title)}">${ic('edit')}</button><button class="ibtn" data-del="${e.id}" aria-label="Delete ${esc(e.title)}">${ic('trash')}</button></div></div>`).join('')}
          ${due.map(t => `<div class="ev"><time>Task</time><div>${esc(t.text)}<div class="faint" style="font-size:var(--t-xs)">${esc(t.space)}${t.done ? ' · done' : ''}</div></div></div>`).join('')}`
          : `<p class="faint" style="font-size:var(--t-sm)">Nothing planned. Enjoy the quiet.</p>`;
        $$('[data-del]', body).forEach(b => (b.onclick = async () => { const e = events().find(x => x.id === b.dataset.del); if (await ctx.confirm(`Delete “${e.title}”?`, 'This removes the event from your calendar.', 'Delete')) { store.set('events', events().filter(x => x.id !== e.id)); toast('Event deleted'); draw(); } }));
        $$('[data-edit]', body).forEach(b => (b.onclick = () => { const e = events().find(x => x.id === b.dataset.edit); editing = e.id; form.title.value = e.title; form.date.value = e.date; form.time.value = e.time; form.dur.value = e.dur; $('#eLbl', body).textContent = 'Edit event'; $('#eSave', body).textContent = 'Save'; $('#eCancel', body).hidden = false; form.title.focus(); }));
        if (!editing) form.date.value = sel;
      }
      function resetForm() { editing = null; form.reset(); form.date.value = sel; form.dur.value = 60; $('#eLbl', body).textContent = 'New event'; $('#eSave', body).textContent = 'Add'; $('#eCancel', body).hidden = true; }
      form.onsubmit = e => {
        e.preventDefault();
        const ev = { id: editing ?? 'e' + Date.now(), title: form.title.value.trim(), date: form.date.value || sel, time: form.time.value, dur: +form.dur.value || 60, note: '' };
        if (!ev.title) return;
        store.set('events', editing ? events().map(x => (x.id === editing ? ev : x)) : [...events(), ev]);
        toast(editing ? 'Event updated' : `Added “${ev.title}”`, { icon: 'calendar' });
        sel = ev.date; const d = parseYmd(sel); month = new Date(d.getFullYear(), d.getMonth(), 1);
        resetForm(); draw();
      };
      $('#eCancel', body).onclick = resetForm;
      grid.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; sel = b.dataset.d; if (!editing) form.date.value = sel; $$('[data-d]', grid).forEach(x => { x.setAttribute('aria-selected', String(x === b)); x.tabIndex = x === b ? 0 : -1; }); drawDay(); });
      grid.addEventListener('keydown', e => {
        const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!k) return;
        e.preventDefault(); const d = parseYmd(sel); d.setDate(d.getDate() + k); sel = ymd(d);
        if (d.getMonth() !== month.getMonth()) month = new Date(d.getFullYear(), d.getMonth(), 1);
        draw(); grid.querySelector(`[data-d="${sel}"]`)?.focus(); announce(d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }));
      });
      $('#cPrev', body).onclick = () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); draw(); };
      $('#cNext', body).onclick = () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); draw(); };
      $('#cToday', body).onclick = () => { sel = todayStr(); month = new Date(new Date().getFullYear(), new Date().getMonth(), 1); draw(); };
      const off = store.subscribe(p => { if (p === 'events' || p.startsWith('flow')) draw(); });
      draw();
      return { unmount: off };
    },
  };
}

export function tasksApp(ctx) {
  return {
    name: 'Tasks', icon: 'tasks', w: 680, h: 580, pad: true,
    mount(body) {
      const { store, flow } = ctx;
      let filter = 'open';
      body.innerHTML = `<form class="row" id="tForm" style="gap:8px;flex-wrap:wrap;margin-bottom:12px" aria-label="Add task">
          <input class="field" name="t" placeholder="What needs doing?" aria-label="Task" style="flex:1;min-width:180px" maxlength="140">
          <label class="sr" for="tSp">Space</label><select class="field" id="tSp" name="sp" style="width:140px"></select>
          <label class="sr" for="tDue">Due date</label><input class="field" type="date" id="tDue" name="due" style="width:150px">
          <button class="btn pri">${ic('plus')}Add</button></form>
        <div class="seg" role="group" aria-label="Show" style="margin-bottom:10px">${[['open', 'To do'], ['today', 'Due today'], ['overdue', 'Overdue'], ['done', 'Done'], ['all', 'All']].map(([v, n]) => `<button data-f="${v}">${n}</button>`).join('')}</div>
        <div id="tList"></div>`;
      const sel = $('#tSp', body);
      function draw() {
        const spaces = flow.spaces(), today = todayStr();
        sel.innerHTML = spaces.map(s => `<option value="${s.id}" ${s.id === flow.current().id ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
        $$('[data-f]', body).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === filter)));
        const keep = t => filter === 'all' || (filter === 'done' ? t.done : !t.done && (filter === 'open' || (filter === 'today' && t.due === today) || (filter === 'overdue' && t.due && t.due < today)));
        const groups = spaces.map(s => ({ s, items: s.tasks.filter(keep) })).filter(g => g.items.length);
        $('#tList', body).innerHTML = groups.length ? groups.map(g => `<section aria-label="${esc(g.s.name)}"><h3 class="label" style="margin:16px 0 4px">${ic(g.s.icon ?? 'layers')} ${esc(g.s.name)}</h3>
          ${g.items.map(t => `<div class="chk"><input type="checkbox" id="tk-${esc(t.id)}" data-s="${g.s.id}" data-t="${esc(t.id)}" ${t.done ? 'checked' : ''}><label for="tk-${esc(t.id)}" style="flex:1">${esc(t.text)}</label>${t.due ? `<span class="tag ${t.due < today && !t.done ? 'ok' : ''}">${t.due < today && !t.done ? 'Overdue · ' : ''}${esc(t.due)}</span>` : ''}<button class="ibtn" data-del="${esc(t.id)}" data-s="${g.s.id}" aria-label="Delete ${esc(t.text)}">${ic('x')}</button></div>`).join('')}</section>`).join('')
          : `<div class="empty"><b>${filter === 'done' ? 'Nothing finished yet.' : 'All clear.'}</b><span>Tasks you add here also show on each space's Tasks widget.</span></div>`;
        $$('input[data-t]', body).forEach(c => (c.onchange = () => { const s = flow.spaces().find(x => x.id === c.dataset.s); flow.updateSpace(s.id, { tasks: s.tasks.map(t => (t.id === c.dataset.t ? { ...t, done: c.checked } : t)) }); announce(c.checked ? 'Done' : 'Reopened'); }));
        $$('[data-del]', body).forEach(b => (b.onclick = () => { const s = flow.spaces().find(x => x.id === b.dataset.s); flow.updateSpace(s.id, { tasks: s.tasks.filter(t => t.id !== b.dataset.del) }); announce('Task deleted'); }));
      }
      $('#tForm', body).onsubmit = e => {
        e.preventDefault(); const f = e.target, text = f.t.value.trim(); if (!text) return;
        const s = flow.spaces().find(x => x.id === f.sp.value);
        flow.updateSpace(s.id, { tasks: [...s.tasks, { id: 't' + Date.now(), text, done: false, ...(f.due.value ? { due: f.due.value } : {}) }] });
        f.t.value = ''; f.due.value = ''; f.t.focus(); announce(`Task added to ${s.name}`);
      };
      $$('[data-f]', body).forEach(b => (b.onclick = () => { filter = b.dataset.f; draw(); }));
      const off = store.subscribe(p => { if (p.startsWith('flow')) draw(); });
      draw();
      return { unmount: off };
    },
  };
}
