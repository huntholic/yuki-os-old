// YUKI shell lab — composition root (Stage 2). Wires core services, shell surfaces, providers and apps.
import { $ } from './core/dom.js';
import { createStore } from './core/store.js';
import { createBus } from './core/bus.js';
import { resolveTheme, applyTheme, readEnv, watchEnv } from './core/theme.js';
import { announce } from './core/a11y.js';
import { evaluate, looksLikeMath, format } from './core/calc.js';
import { convert, formatConversion } from './core/units.js';
import { parseTimer, fmtDuration } from './core/command.js';
import { createWM } from './shell/wm.js';
import { createContextMenu, createToaster, attachTooltips, enableLongPress, createDialogs } from './shell/ui.js';
import { createShortcuts } from './shell/shortcuts.js';
import { createDeviceState, mountTaskbar } from './shell/taskbar.js';
import { runBoot, createLock } from './shell/session.js';
import { createCommand } from './shell/command.js';
import { createNotifications } from './shell/notifications.js';
import { createFlow } from './shell/flow.js';
import { createWidgets, WIDGET_TYPES } from './shell/widgets.js';
import { renderWallpaper, WALLPAPERS, offered } from './shell/wallpaper.js';
import { settingsApp, SETTINGS_INDEX } from './apps/settings.js';
import { aboutApp } from './apps/about.js';
import { welcomeApp } from './apps/welcome.js';
import { filesApp } from './apps/files.js';
import { notesApp } from './apps/notes.js';
import { calendarApp, tasksApp } from './apps/calendar.js';
import { terminalApp } from './apps/terminal.js';
import { monitorApp } from './apps/monitor.js';
import { mediaApp } from './apps/media.js';
import { clipboardApp, screenshotApp, libraryApp, briefApp } from './apps/extras.js';
import { webApp, softwareApp, openExternal } from './apps/web.js';
import { resolve as resolveWeb, looksLikeUrl, hostOf, ENGINES } from './core/web.js';
import { assistApp } from './apps/assist.js';
import { createVFS, memoryBackend, opfsBackend, seedHome, typeOf, extOf, dirname, MIME } from './core/vfs.js';
import { looksLikeFileQuery } from './core/memorylane.js';
import { run as runSteps } from './core/workflows.js';
import { createFileIndex } from './shell/fileindex.js';

function safeStorage() {
  try { const k = '__yuki_probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; }
  catch { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
}

const store = createStore({ key: 'yuki.shell-lab', storage: safeStorage() });
const bus = createBus();
const root = document.documentElement;

// ---- files: real private storage (OPFS) with an in-memory fallback ----
let vfs;
try { vfs = createVFS(await opfsBackend()); await vfs.ensureHome(); }
catch { vfs = createVFS(memoryBackend()); }
if (!store.get('vfsSeeded') || !vfs.persistent) { try { await seedHome(vfs); store.set('vfsSeeded', true); } catch (e) { console.error('[yuki] seeding failed', e); } }
const index = createFileIndex({ vfs, store });

// ---- services ----
const menu = createContextMenu($('#ctx'));
const dialogs = createDialogs($('#dialog'));
const toast = createToaster($('#toasts'));
const shortcuts = createShortcuts();
const device = createDeviceState();
/** @type {any} */ let wm, flow, widgets, notifications;
const ctx = { store, bus, toast, shortcuts, resolved: () => resolved, openApp: (id, arg) => wm.open(id, arg) };
const apps = {
  files: filesApp(ctx), notes: notesApp(ctx), calendar: calendarApp(ctx), tasks: tasksApp(ctx), terminal: terminalApp(ctx),
  brief: briefApp(ctx), assist: assistApp(ctx), monitor: monitorApp(ctx), media: mediaApp(ctx), clipboard: clipboardApp(ctx),
  screenshot: screenshotApp(ctx), library: libraryApp(ctx), web: webApp(ctx), software: softwareApp(ctx), settings: settingsApp(ctx), welcome: welcomeApp(ctx), about: aboutApp(ctx),
};
Object.assign(ctx, { vfs, index, menu, apps, confirm: dialogs.confirm, promptText: dialogs.prompt, pickArea: dialogs.pickArea });
wm = createWM({ layer: $('#wins'), ghost: $('#ghost'), store, bus, apps, menu, getSpaces: () => store.get('flow.spaces') });
flow = createFlow({ store, wm, bus, apps, desk: $('#wins') });
notifications = createNotifications({ store, bus, toasts: $('#toasts'), center: $('#nc'), openApp: ctx.openApp });
Object.assign(ctx, { flow, notifications, wm });
/** Open any file with the right app. */
ctx.openFile = path => {
  const t = typeOf(path);
  if (['md', 'txt'].includes(extOf(path))) return wm.open('notes', path);
  if (['image', 'audio', 'video'].includes(t)) return wm.open('media', path);
  if (['text', 'code', 'sheet'].includes(t)) return wm.open('notes', path);
  wm.open('files', dirname(path));
  toast('No app in this build opens this kind of file yet — preview it in Files.', { icon: 'info' });
};

// ---- theme, wallpaper, night light, brightness ----
let resolved, wallKey = '';
function applyAll() {
  resolved = resolveTheme(store.get(), readEnv());
  applyTheme(root, resolved);
  root.dataset.night = store.get('quick.nightLight') ? 'on' : 'off';
  $('#dim').style.opacity = String(((100 - store.get('quick.brightness')) / 100) * 0.75);
  document.body.classList.toggle('silent', !!store.get('notifications.silent'));
  let wall = flow.current().wall || store.get('appearance.wallpaper');
  const ap = store.get('appearance');
  if (wall === 'custom' && !ap.customWall) wall = 'ink';
  const key = `${wall}|${resolved.theme}|${innerWidth}x${innerHeight}|${wall === 'custom' ? ap.customWall + ap.wallFit + ap.wallMono : ''}`;
  if (key !== wallKey) {
    wallKey = key;
    if (wall === 'custom') paintCustom(ap, key);
    else {
      const wp = renderWallpaper($('#wp'), wall, { dark: resolved.theme !== 'light' });
      $('#wpref').textContent = wp.kind === 'reference' ? 'Reference art · not licensed for release' : '';
    }
  }
}
// Custom wallpaper: the picture lives in YUKI files (Pictures/Wallpapers); only its path is in settings.
let customUrl = { path: '', url: '' };
async function paintCustom(ap, key) {
  try {
    if (customUrl.path !== ap.customWall) {
      const blob = await vfs.readBlob(ap.customWall);
      if (customUrl.url) URL.revokeObjectURL(customUrl.url);
      customUrl = { path: ap.customWall, url: URL.createObjectURL(new Blob([blob], { type: MIME[extOf(ap.customWall).toLowerCase()] || blob.type || 'image/png' })) };
    }
    if (key !== wallKey) return;
    renderWallpaper($('#wp'), 'custom', { dark: resolved.theme !== 'light', src: customUrl.url, fit: ap.wallFit });
    $('#wp .img')?.classList.toggle('color', ap.wallMono === false);
    $('#wpref').textContent = '';
  } catch {
    toast('Your wallpaper picture was moved or deleted. Back to Ensō.', { icon: 'palette' });
    store.set('appearance.wallpaper', 'ink');
  }
}
const WALL_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif', 'bmp'];
/** Use a picture as the wallpaper. Accepts a File/Blob (copied into Pictures/Wallpapers) or a YUKI path. */
async function setCustomWallpaper(src, name) {
  let path = src;
  if (typeof src !== 'string') {
    const ext = extOf(name || src.name || '').toLowerCase();
    if (!WALL_TYPES.includes(ext) && !(src.type || '').startsWith('image/')) { toast('That file is not a picture.', { icon: 'image' }); return false; }
    if (src.size > 25 * 1024 * 1024) { toast('Pictures up to 25 MB, please.', { icon: 'image' }); return false; }
    await vfs.mkdir('/Pictures/Wallpapers').catch(() => {});
    path = '/Pictures/Wallpapers/' + (name || src.name || 'wallpaper.png').replace(/[\\/:*?"<>|]/g, '_');
    await vfs.write(path, src, { overwrite: true });
  } else if (!WALL_TYPES.includes(extOf(path).toLowerCase())) { toast('That file is not a picture.', { icon: 'image' }); return false; }
  store.set('appearance.customWall', path);
  store.set('appearance.wallpaper', 'custom');
  customUrl.path = '';
  wallKey = ''; applyAll();
  announce('Wallpaper set'); toast('Wallpaper set', { icon: 'image' });
  return true;
}
applyAll();
watchEnv(applyAll);
store.subscribe(p => { if (p === '*' || /^(appearance|accessibility|quick|notifications\.silent|flow)/.test(p)) applyAll(); });
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(applyAll, 150); });
const setNight = on => { store.set('quick.nightLight', on); announce(on ? 'Night light on' : 'Night light off'); };

// ---- lock ----
let firstUnlock = true;
const lockUI = createLock({
  node: $('#lock'), store, device,
  onUnlock: () => {
    if (!firstUnlock) return;
    firstUnlock = false;
    flow.offerRestore($('#restore'), { onDone: () => { if (store.get('firstRun') && !wm.byApp('welcome')) setTimeout(() => wm.open('welcome'), 300); } });
  },
  setAccessibility: (k, on) => {
    if (k === 'big') store.set('accessibility.fontSize', on ? 18 : 14);
    if (k === 'hc') store.set('accessibility.contrast', on ? 'high' : 'normal');
    if (k === 'rm') store.set('accessibility.motion', on ? 'reduced' : 'system');
  },
});

// ---- widgets ----
widgets = createWidgets({ layer: $('#widgets'), store, flow, device, notifications, bus, menu });
ctx.widgets = widgets;

// ---- clipboard history (copies made inside YUKI only) ----
function remember(text) {
  if (!store.get('clipboardOn') || !text?.trim()) return;
  const t = text.trim().slice(0, 500);
  store.set('clipboard', [{ text: t, time: Date.now() }, ...store.get('clipboard').filter(c => c.text !== t)].slice(0, 25));
}
document.addEventListener('copy', () => remember(String(getSelection() ?? '')));
async function copyText(text, label = 'Copied') {
  remember(text);
  try { await navigator.clipboard.writeText(text); toast(`${label}: ${text}`, { icon: 'copy' }); }
  catch { toast('Saved to clipboard history (this browser blocked direct copying)', { icon: 'copy' }); }
}

ctx.copyText = (t, l) => copyText(t, l);
ctx.setWallpaper = setCustomWallpaper;
// ---- timers ----
ctx.startTimer = o => startTimer(o);
function startTimer({ ms, label }) {
  setTimeout(() => notifications.post({ app: 'timers', priority: 'urgent', title: `${label} — time's up`, body: `${fmtDuration(ms)} timer finished.` }), ms);
  toast(`${label} set for ${fmtDuration(ms)}`, { icon: 'clock' });
}

// ---- workflows (quick, multi-step, reversible) ----
const BUILTIN = [
  { id: 'wf-focus', title: 'Focus session (25 min)', subtitle: 'Study space · Silent · timer', keywords: 'focus pomodoro study deep work', run: () => { flow.switchTo('study'); store.set('notifications.silent', true); startTimer({ ms: 25 * 60000, label: 'Focus session' }); } },
  { id: 'wf-work', title: 'Start work', subtitle: 'Work space · notifications on', keywords: 'work begin morning', run: () => { flow.switchTo('work'); store.set('notifications.silent', false); } },
  { id: 'wf-wind', title: 'Wind down', subtitle: 'Personal space · night light · Silent', keywords: 'evening night relax wind down', run: () => { flow.switchTo('personal'); setNight(true); store.set('notifications.silent', true); } },
];
const WF_ACTIONS = {
  space: id => { if (!flow.spaces().some(s => s.id === id)) throw new Error('That space no longer exists'); flow.switchTo(id); },
  silent: on => store.set('notifications.silent', !!on), night: on => setNight(!!on), theme: t => store.set('appearance.theme', t),
  open: id => { if (!apps[id]) throw new Error('App not found'); wm.open(id); }, timer: m => startTimer({ ms: m * 60000, label: 'Workflow timer' }),
  notify: text => notifications.post({ app: 'system', title: text, priority: 'normal' }),
};
ctx.builtinWorkflows = () => BUILTIN;
ctx.runWorkflow = async id => {
  const b = BUILTIN.find(w => w.id === id); if (b) { b.run(); toast(`${b.title} started`, { icon: 'workflow' }); return; }
  const w = store.get('workflows').find(x => x.id === id); if (!w) return;
  const r = await runSteps(w, WF_ACTIONS);
  toast(r.ok ? `“${w.name}” done` : `“${w.name}” stopped: ${r.error}`, { icon: 'workflow' });
};

// ---- Yuki Command providers ----
const P = {
  apps: () => [...Object.entries(apps).map(([id, a]) => ({ id: 'app-' + id, group: 'Apps', title: a.name, subtitle: 'App', icon: a.icon, keywords: id + (id === 'web' ? ' browser internet google chrome firefox' : id === 'software' ? ' store install download flathub apps' : ''), suggest: true, run: () => wm.open(id) })),
    ...store.get('webapps').map(w => ({ id: 'wa-' + w.id, group: 'Apps', title: w.name, subtitle: 'Web app · ' + hostOf(w.url), icon: 'globe', keywords: 'web ' + hostOf(w.url), run: () => openExternal(w.url, ctx) }))],
  settings: () => SETTINGS_INDEX.map(s => ({ id: 'set-' + s.id, group: 'Settings', title: s.title, subtitle: s.real ? 'Settings' : 'Settings · planned', icon: s.icon, keywords: s.keywords, run: () => wm.open('settings', s.id) })),
  spaces: () => flow.spaces().flatMap((s, i) => [
    { id: 'sp-' + s.id, group: 'Spaces', title: `Switch to ${s.name} space`, subtitle: `Alt ${i + 1}`, icon: 'layers', keywords: `space ${s.name} workspace flow go`, suggest: s.id !== flow.current().id && i < 3, run: () => flow.switchTo(s.id) },
    ...(wm.front() && s.id !== flow.current().id ? [{ id: 'mv-' + s.id, group: 'Spaces', title: `Move window to ${s.name}`, subtitle: `Alt Shift ${i + 1}`, icon: 'layers', keywords: `move send ${s.name}`, run: () => wm.moveToSpace(wm.front(), s.id) }] : []),
  ]),
  actions: () => {
    const silent = store.get('notifications.silent'), night = store.get('quick.nightLight');
    return [
      { id: 'a-silent', group: 'Actions', title: silent ? 'Turn off Silent Mode' : 'Enable Silent Mode', subtitle: 'Alt S', icon: 'moon', keywords: 'silent do not disturb dnd focus quiet notifications', suggest: true, run: () => store.set('notifications.silent', !silent) },
      { id: 'a-nc', group: 'Actions', title: 'Show notifications', subtitle: 'Alt N', icon: 'bell', keywords: 'notification center inbox', run: () => notifications.openCenter() },
      { id: 'a-clear', group: 'Actions', title: 'Clear all notifications', icon: 'bell', keywords: 'clear dismiss notifications', run: () => notifications.clearAll() },
      { id: 'a-qp', group: 'Actions', title: 'Show battery and status', subtitle: 'Quick Panel · Alt Q', icon: 'battery', keywords: 'battery usage power quick panel wifi network brightness volume', run: () => tb.qp.open() },
      { id: 'a-night', group: 'Actions', title: night ? 'Turn off night light' : 'Turn on night light', icon: 'night', keywords: 'night light warm eyes', run: () => setNight(!night) },
      { id: 'a-theme', group: 'Actions', title: resolved.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', icon: 'palette', keywords: 'theme dark light mode', run: () => store.set('appearance.theme', resolved.theme === 'dark' ? 'light' : 'dark') },
      { id: 'a-hc', group: 'Actions', title: store.get('accessibility.contrast') === 'high' ? 'Turn off high contrast' : 'Turn on high contrast', icon: 'a11y', keywords: 'contrast accessibility', run: () => store.set('accessibility.contrast', store.get('accessibility.contrast') === 'high' ? 'normal' : 'high') },
      { id: 'a-lock', group: 'Actions', title: 'Lock screen', subtitle: 'Alt L', icon: 'lock', keywords: 'lock away', run: () => lockUI.lock() },
      { id: 'a-newspace', group: 'Actions', title: 'New space…', icon: 'plus', keywords: 'create add space workspace', run: () => tb.spacePop.open() },
      ...Object.entries(WIDGET_TYPES).map(([id, t]) => widgets.has(id)
        ? { id: 'w-rm-' + id, group: 'Actions', title: `Remove ${t.name} widget`, icon: t.icon, keywords: 'widget desktop remove hide', run: () => widgets.remove(id) }
        : { id: 'w-add-' + id, group: 'Actions', title: `Add ${t.name} widget`, icon: t.icon, keywords: 'widget desktop add show', run: () => widgets.add(id) }),
      { id: 'wp-custom', group: 'Actions', title: 'Wallpaper: choose your own picture…', subtitle: 'Any image from your device or YUKI files', icon: 'image', keywords: 'wallpaper background custom photo picture own upload', run: () => wm.open('settings', 'appearance') },
      ...offered(store.get('appearance.showRefs')).map(w => ({ id: 'wp-' + w.id, group: 'Actions', title: `Wallpaper: ${w.name}`, subtitle: w.kind === 'reference' ? 'Reference art' : 'Original', icon: 'palette', keywords: 'wallpaper background', run: () => store.set('appearance.wallpaper', w.id) })),
    ];
  },
  workflows: () => [...BUILTIN.map(w => ({ ...w, group: 'Workflows', icon: 'workflow', suggest: true })), ...store.get('workflows').map(w => ({ id: w.id, group: 'Workflows', title: w.name, subtitle: `${w.steps.length} step${w.steps.length > 1 ? 's' : ''}`, icon: 'workflow', keywords: 'workflow routine', suggest: true, run: () => ctx.runWorkflow(w.id) }))],
  clipboard: () => store.get('clipboard').map((c, i) => ({ id: 'clip-' + i, group: 'Clipboard', title: c.text.length > 60 ? c.text.slice(0, 60) + '…' : c.text, subtitle: 'Copy again', icon: 'copy', keywords: 'clipboard paste copied ' + c.text, run: () => copyText(c.text) })),
  help: () => [{ id: 'h-keys', group: 'Help', title: 'Keyboard shortcuts', subtitle: '?', icon: 'keyboard', keywords: 'help keys shortcuts ?', suggest: true, run: () => wm.open('settings', 'keyboard') }],
};
const answers = q => {
  const out = [];
  if (looksLikeMath(q)) { try { const v = format(evaluate(q)); out.push({ id: 'calc', group: 'Answer', title: `= ${v}`, subtitle: 'Enter to copy', icon: 'calc', run: () => copyText(v.replace(/,/g, ''), 'Copied') }); } catch { /* not maths after all */ } }
  const c = convert(q); if (c) { const t = formatConversion(c); out.push({ id: 'conv', group: 'Answer', title: t, subtitle: 'Enter to copy', icon: 'ruler', run: () => copyText(t, 'Copied') }); }
  const tm = parseTimer(q); if (tm) out.push({ id: 'timer', group: 'Answer', title: `${tm.label}: ${fmtDuration(tm.ms)}`, subtitle: 'Start timer', icon: 'clock', run: () => startTimer(tm) });
  if (q.trim().length >= 2) {
    const r = index.search(q), fileish = looksLikeFileQuery(q);
    r.results.slice(0, fileish ? 6 : 3).forEach((f, i) => out.push({ id: 'file-' + f.path, group: 'Files', title: f.name, subtitle: (fileish && i === 0 && r.parsed.labels.length ? r.parsed.labels.join(' · ') + ' · ' : '') + (dirname(f.path) === '/' ? 'Home' : dirname(f.path).slice(1)), icon: { folder: 'folder', image: 'image', audio: 'music', video: 'film', text: 'fileText' }[f.type] ?? 'file', run: () => ctx.openFile(f.path) }));
    if (fileish && !r.results.length) out.push({ id: 'files-none', group: 'Files', hint: true, title: 'No files match', subtitle: r.parsed.labels.join(' · '), icon: 'search' });
  }
  const qt = q.trim();
  if (qt.length >= 2 && qt !== '?' && !looksLikeMath(q)) {
    const eng = ENGINES[store.get('webEngine')] ?? ENGINES.google, r = resolveWeb(qt, store.get('webEngine'));
    if (looksLikeUrl(qt)) out.unshift({ id: 'web-open', group: 'Web', title: `Open ${hostOf(r.url)}`, subtitle: 'New browser tab', icon: 'globe', run: () => openExternal(r.url, ctx) });
    else out.push({ id: 'web-search', fallback: true, group: 'Web', title: `Search ${eng.name} for “${qt.slice(0, 60)}”`, subtitle: 'New browser tab', icon: 'search', run: () => openExternal(r.url, ctx) });
  }
  if (q.trim() === '?') out.push(...P.help());
  return out;
};
const recentProvider = () => {
  const pool = [...P.apps(), ...P.settings(), ...P.spaces(), ...P.actions(), ...P.workflows()];
  return store.get('recent').map(r => pool.find(p => p.id === r.id)).filter(Boolean).slice(0, 4);
};
const command = createCommand({
  node: $('#cmd'), scrim: $('#scrim'),
  providers: { static: [P.workflows, P.apps, P.spaces, P.actions, P.settings, P.clipboard, P.help], query: [answers], recent: recentProvider },
  onRun: item => { if (item.id && !['calc', 'conv', 'timer', 'web-open', 'web-search'].includes(item.id) && !item.id.startsWith('clip-')) store.set('recent', [{ id: item.id }, ...store.get('recent').filter(r => r.id !== item.id)].slice(0, 8)); },
});

// ---- taskbar ----
const tb = mountTaskbar({
  node: $('#taskbar'), wm, apps, store, bus, menu, device, notifications, flow,
  openCommand: () => command.open(), openApp: ctx.openApp, lock: () => lockUI.lock(), toast, setNight,
  pops: { qp: $('#qp'), spaces: $('#spacepop') },
});

attachTooltips(document.body);
enableLongPress(document.body);

// ---- desktop context menu ----
$('#desk').addEventListener('contextmenu', e => {
  if (e.defaultPrevented || !e.target.isConnected || e.target.closest('.win,.wd,#taskbar')) return;
  e.preventDefault();
  menu.open([
    { label: 'Search…', icon: 'search', kbd: 'Ctrl K', run: () => command.open() },
    ...Object.entries(WIDGET_TYPES).filter(([id]) => !widgets.has(id)).map(([id, t]) => ({ label: `Add ${t.name} widget`, icon: t.icon, run: () => widgets.add(id) })),
    '-',
    { label: 'Change wallpaper…', icon: 'palette', run: () => wm.open('settings', 'appearance') },
    { label: 'Spaces…', icon: 'layers', run: () => tb.spacePop.open() },
    { label: 'Lock', icon: 'lock', kbd: 'Alt L', run: () => lockUI.lock() },
  ], e.clientX, e.clientY, { label: 'Desktop menu' });
});

// ---- shortcuts ----
const S = shortcuts;
S.add('Mod+K', 'Open Yuki Command', () => command.open(), 'General');
S.add('Alt+Space', 'Open Yuki Command', () => command.open(), 'General');
S.add('Alt+Q', 'Quick Panel', () => (tb.qp.isOpen() ? tb.qp.close() : tb.qp.open()), 'General');
S.add('Alt+N', 'Notification Center', () => notifications.openCenter(), 'General');
S.add('Alt+S', 'Silent Mode on/off', () => { const v = !store.get('notifications.silent'); store.set('notifications.silent', v); announce(v ? 'Silent Mode on' : 'Silent Mode off'); }, 'General');
S.add('Alt+L', 'Lock screen', () => lockUI.lock(), 'General');
S.add('Alt+,', 'Open Settings', () => wm.open('settings'), 'General');
S.add('F6', 'Move between taskbar, widgets and windows', () => cycleRegions(1), 'General');
S.add('Shift+F6', 'Move between regions backwards', () => cycleRegions(-1), 'General');
for (let i = 1; i <= 9; i++) {
  S.add(`Alt+${i}`, i === 1 ? 'Switch to space 1–9' : '', () => (flow.spaces()[i - 1] ? flow.switchIndex(i - 1) : false), 'Spaces');
  S.add(`Alt+Shift+${i}`, i === 1 ? 'Move window to space 1–9' : '', () => { const w = wm.front(), s = flow.spaces()[i - 1]; if (!w || !s) return false; wm.moveToSpace(w, s.id); }, 'Spaces');
}
S.add('Alt+ArrowLeft', 'Snap window left (again to restore)', () => wm.snapFront('left'), 'Windows');
S.add('Alt+ArrowRight', 'Snap window right (again to restore)', () => wm.snapFront('right'), 'Windows');
S.add('Alt+ArrowUp', 'Maximise, or move a half to a quarter', () => wm.snapFront('up'), 'Windows');
S.add('Alt+ArrowDown', 'Restore, then minimise', () => wm.snapFront('down'), 'Windows');
S.add('Alt+Enter', 'Full screen on/off', () => { const w = wm.front(); if (!w) return false; wm.setMode(w, w.mode === 'full' ? null : 'full'); }, 'Windows');
S.add('Alt+`', 'Next window', () => wm.cycle(1), 'Windows');
S.add('Alt+Shift+`', 'Previous window', () => wm.cycle(-1), 'Windows');
S.add('Alt+M', 'Minimise window', () => { const w = wm.front(); if (!w) return false; wm.minimize(w); }, 'Windows');
S.add('Alt+W', 'Close window', () => { const w = wm.front(); if (!w) return false; wm.close(w); }, 'Windows');

function cycleRegions(dir) {
  const regions = [
    () => document.querySelector('#taskbar [tabindex="0"]') ?? document.querySelector('#taskbar button'),
    () => document.querySelector('#widgets .wd'),
    () => { const w = wm.front(); if (!w) return null; return w.body.querySelector('button,input,select,textarea,[tabindex="0"]') ?? w.el; },
  ];
  const a = document.activeElement;
  const cur = a?.closest('#taskbar') ? 0 : a?.closest('#widgets') ? 1 : a?.closest('.win') ? 2 : -1;
  for (let k = 1; k <= regions.length; k++) {
    const t = regions[(((cur + dir * k) % 3) + 3) % 3]();
    if (t) { t.focus(); announce(t.closest('#taskbar') ? 'Taskbar' : t.closest('#widgets') ? 'Widgets' : 'Window'); return; }
  }
}

addEventListener('keydown', e => {
  if (lockUI.locked() || !$('#restore').hidden) return;
  if (e.key === 'Escape') {
    if (command.isOpen()) return command.close();
    if (notifications.isOpen()) return notifications.closeCenter();
    if (tb.qp.isOpen()) return tb.qp.close();
    if (tb.spacePop.isOpen()) return tb.spacePop.close();
    const w = wm.front(); if (w?.mode === 'full') { wm.setMode(w, null); return; }
  }
  if (command.isOpen() && !(e.ctrlKey || e.metaKey)) return;
  if (e.target.matches?.('input,textarea,select') && !e.altKey && !(e.ctrlKey || e.metaKey) && e.key !== 'F6') return;
  shortcuts.handle(e);
});

// ---- start ----
lockUI.lock();
runBoot($('#boot'), { reduced: resolved.motion === 'reduced' }).then(() => $('#lkGo')?.focus());

// Read-only handle for automated UI tests.
window.__yuki = Object.freeze({ store, wm, lock: lockUI, command, flow, notifications, widgets, taskbar: tb, vfs, index, version: '0.5.0' });
