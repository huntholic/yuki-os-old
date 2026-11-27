// Yuki Flow controller: spaces, layout memory, user-controlled restoration. Pure rules in core/spaces.js.
import { $, esc } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce, trapFocus } from '../core/a11y.js';
import { addSpace, renameSpace, removeSpace, summarize } from '../core/spaces.js';

export function createFlow({ store, wm, bus, apps, desk }) {
  const spaces = () => store.get('flow.spaces');
  const current = () => spaces().find(s => s.id === store.get('flow.current')) ?? spaces()[0];
  // Hold layout writes until the restore decision is made, so a saved session can never be overwritten at startup.
  let holdPersist = true, pt = null;

  function persistLayout() {
    if (holdPersist) return;
    const layouts = {};
    for (const w of wm.snapshot()) (layouts[w.space] ??= []).push({ app: w.app, rect: w.rect, mode: w.mode, min: w.min });
    store.set('flow.layouts', layouts);
  }
  const schedule = () => { clearTimeout(pt); pt = setTimeout(persistLayout, 250); };
  ['win:open', 'win:close', 'win:change', 'win:space'].forEach(e => bus.on(e, schedule));

  function updateSpace(id, patch) {
    store.set('flow.spaces', spaces().map(s => (s.id === id ? { ...s, ...patch } : s)));
  }

  function switchTo(id) {
    const sp = spaces().find(s => s.id === id);
    if (!sp || sp.id === current().id) return false;
    store.set('flow.current', id);
    if (document.documentElement.dataset.motion !== 'reduced') { desk.classList.remove('ink-wipe'); void desk.offsetWidth; desk.classList.add('ink-wipe'); desk.addEventListener('animationend', () => desk.classList.remove('ink-wipe'), { once: true }); }
    wm.setSpace(id);
    store.set('notifications.silent', !!sp.silent);
    const n = wm.visible().length;
    announce(`${sp.name} space. ${n ? `${n} window${n > 1 ? 's' : ''}` : 'No windows'}${sp.silent ? '. Silent Mode on' : ''}`);
    return true;
  }
  const switchIndex = i => { const s = spaces()[i]; return s ? switchTo(s.id) : false; };

  function add(name) { const next = addSpace(spaces(), name); store.set('flow.spaces', next); announce(`Space ${next.at(-1).name} added`); return next.at(-1).id; }
  function rename(id, name) { store.set('flow.spaces', renameSpace(spaces(), id, name)); announce('Space renamed'); }
  function remove(id) {
    const { spaces: rest, moveTo } = removeSpace(spaces(), id, current().id);
    const gone = spaces().find(s => s.id === id);
    if (id === current().id) switchTo(moveTo);
    for (const w of wm.list().filter(w => w.space === id)) wm.moveToSpace(w, moveTo); // re-home, never close
    store.set('flow.spaces', rest);
    announce(`${gone.name} deleted. Its windows moved to ${rest.find(s => s.id === moveTo).name}`);
  }

  function restore() {
    const layouts = store.get('flow.layouts'), ids = new Set(spaces().map(s => s.id));
    let count = 0;
    for (const [sid, list] of Object.entries(layouts)) {
      const target = ids.has(sid) ? sid : current().id;
      for (const e of list) { if (apps[e.app] && !wm.byApp(e.app)) { wm.open(e.app, undefined, { space: target, rect: e.rect, mode: e.mode, min: e.min, restore: true }); count++; } }
    }
    wm.setSpace(current().id);
    holdPersist = false; persistLayout();
    announce(`Restored ${count} window${count === 1 ? '' : 's'}`);
    return count;
  }

  /** Offer to restore the previous session. Never restores without consent unless the user chose "Always". */
  function offerRestore(dialog, { onDone } = {}) {
    const layouts = store.get('flow.layouts');
    const total = Object.values(layouts).reduce((n, l) => n + l.filter(e => apps[e.app]).length, 0);
    const mode = store.get('flow.restore');
    if (!total || mode === 'never') { holdPersist = false; persistLayout(); onDone?.(false); return; }
    if (mode === 'always') { restore(); onDone?.(true); return; }
    holdPersist = true; // keep the saved session safe until the user decides
    const text = summarize(layouts, spaces(), a => apps[a]?.name ?? a);
    dialog.innerHTML = `
      <div class="row" style="gap:12px;align-items:flex-start">${ic('layers', 'lg')}<div style="flex:1"><b style="font-weight:500" id="rsT">Pick up where you left off?</b>
        <div class="muted" style="font-size:var(--t-md);margin-top:2px">${esc(text)}</div></div></div>
      <label class="row" style="gap:8px;font-size:var(--t-sm);min-height:auto"><input type="checkbox" id="rsAlways"> Always restore without asking</label>
      <div class="row" style="justify-content:flex-end;gap:8px;min-height:auto"><button class="btn" id="rsNo">Not now</button><button class="btn pri" id="rsYes">Restore ${total} window${total > 1 ? 's' : ''}</button></div>`;
    dialog.setAttribute('aria-labelledby', 'rsT');
    dialog.hidden = false;
    const release = trapFocus(dialog);
    $('#rsYes', dialog).focus();
    const done = ok => {
      if ($('#rsAlways', dialog).checked) store.set('flow.restore', 'always');
      dialog.hidden = true; release();
      if (ok) restore(); else { holdPersist = false; }
      onDone?.(ok);
    };
    $('#rsYes', dialog).onclick = () => done(true);
    $('#rsNo', dialog).onclick = () => done(false);
    dialog.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
  }

  wm.setSpace(current().id);
  return { spaces, current, switchTo, switchIndex, add, rename, remove, updateSpace, offerRestore, restore, persistLayout, isHolding: () => holdPersist };
}
