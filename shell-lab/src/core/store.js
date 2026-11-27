// Versioned preference store with migrations, corruption recovery and change events.
// Storage is injected so the same code runs in tests (Map) and the browser (localStorage).

import { defaultSpaces } from './spaces.js';

export const SCHEMA_VERSION = 4;

export const DEFAULTS = Object.freeze({
  version: SCHEMA_VERSION,
  appearance: { theme: 'dark', accent: 'mono', wallpaper: 'ink', transparency: 'full', customWall: '', wallFit: 'fill', wallMono: true, showRefs: false },
  accessibility: { contrast: 'normal', fontSize: 14, density: 'normal', motion: 'system' },
  windows: {},            // last geometry per app id
  pinned: ['files', 'web', 'notes', 'calendar', 'terminal', 'brief', 'settings'],
  firstRun: true,
  notifications: { silent: false, allowUrgent: true, quiet: { enabled: false, start: '22:00', end: '07:00' }, perms: {}, volume: 60, sound: true, history: [] },
  quick: { brightness: 100, nightLight: false },
  flow: { current: 'work', spaces: defaultSpaces(), layouts: {}, restore: 'ask' },
  recent: [],
  clipboard: [],
  clipboardOn: true,
  webapps: [],
  webEngine: 'google',
  events: [],
  workflows: [],
  assist: { perms: {}, log: [] },
  memoryLane: { content: null },   // null = not asked yet · true/false = user's choice
  vfsSeeded: false,
});

/** Migrations from older shapes. Each takes the raw object and returns the next version. */
export const MIGRATIONS = {
  // v0 = the audited prototype shape: flat keys {theme, wall, fs, density, motion, accent, contrast}
  0: raw => ({
    version: 1,
    appearance: {
      theme: raw.theme ?? 'dark',
      accent: raw.accent ?? 'mono',
      wallpaper: ({ hands: 'ref-hands', blade: 'ref-blade', eyes: 'ref-eyes', none: 'plain' })[raw.wall] ?? 'ink',
      transparency: 'full',
    },
    accessibility: {
      contrast: raw.contrast ?? 'normal',
      fontSize: typeof raw.fs === 'number' ? raw.fs : 14,
      density: raw.density ?? 'normal',
      motion: raw.motion === 'reduced' ? 'reduced' : 'system',
    },
  }),
  // v1 → v2: Stage 2 adds notifications, quick panel, Yuki Flow, recent items, clipboard. Existing data is kept.
  1: raw => ({ ...raw, version: 2 }),
  // v2 → v3: Stage 3–4 adds calendar events, custom workflows, Yuki Assist permissions, Memory Lane consent.
  2: raw => ({ ...raw, version: 3, ...(JSON.stringify(raw.pinned) === JSON.stringify(['welcome', 'settings', 'about']) ? { pinned: ['files', 'notes', 'calendar', 'terminal', 'brief', 'settings'] } : {}) }),
  // v3 → v4: Web app added; pin it only if the person still has the v3 default pins
  3: raw => ({ ...raw, version: 4, ...(JSON.stringify(raw.pinned) === JSON.stringify(['files', 'notes', 'calendar', 'terminal', 'brief', 'settings']) ? { pinned: ['files', 'web', 'notes', 'calendar', 'terminal', 'brief', 'settings'] } : {}) }),
};

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const k of Object.keys(over ?? {})) {
    out[k] = isObj(base?.[k]) && isObj(over[k]) ? merge(base[k], over[k]) : over[k];
  }
  return out;
}
const clone = v => JSON.parse(JSON.stringify(v));

/** Validate + coerce known fields so bad data can't break the UI. */
export function sanitize(s) {
  const pick = (v, allowed, d) => (allowed.includes(v) ? v : d);
  const a = s.appearance, x = s.accessibility;
  a.theme = pick(a.theme, ['dark', 'light', 'auto'], 'dark');
  a.accent = pick(a.accent, ['mono', 'silver', 'red', 'blue', 'green', 'amber'], 'mono');
  a.customWall = typeof a.customWall === 'string' && a.customWall.startsWith('/') && !a.customWall.includes('..') ? a.customWall.slice(0, 512) : '';
  a.wallFit = pick(a.wallFit, ['fill', 'fit', 'center'], 'fill');
  a.wallMono = a.wallMono !== false;
  a.showRefs = a.showRefs === true;
  a.wallpaper = pick(a.wallpaper, ['ink', 'plain', 'ref-hands', 'ref-blade', 'ref-eyes', ...(a.customWall ? ['custom'] : [])], 'ink');
  a.transparency = pick(a.transparency, ['full', 'reduced'], 'full');
  x.contrast = pick(x.contrast, ['normal', 'high'], 'normal');
  x.density = pick(x.density, ['compact', 'normal', 'roomy'], 'normal');
  x.motion = pick(x.motion, ['system', 'reduced', 'full'], 'system');
  const fs = Number(x.fontSize);
  x.fontSize = Number.isFinite(fs) ? Math.min(20, Math.max(12, Math.round(fs))) : 14;
  if (!Array.isArray(s.pinned)) s.pinned = [...DEFAULTS.pinned];
  if (!isObj(s.windows)) s.windows = {};
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const hm = (v, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d);
  const num = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);
  // notifications
  const n = isObj(s.notifications) ? s.notifications : (s.notifications = clone(DEFAULTS.notifications));
  n.silent = bool(n.silent, false); n.allowUrgent = bool(n.allowUrgent, true); n.sound = bool(n.sound, true);
  n.quiet = isObj(n.quiet) ? n.quiet : {};
  n.quiet = { enabled: bool(n.quiet.enabled, false), start: hm(n.quiet.start, '22:00'), end: hm(n.quiet.end, '07:00') };
  n.perms = isObj(n.perms) ? Object.fromEntries(Object.entries(n.perms).filter(([, v]) => ['allow', 'center', 'off'].includes(v))) : {};
  n.volume = num(n.volume, 0, 100, 60);
  n.history = (Array.isArray(n.history) ? n.history : []).filter(h => isObj(h) && typeof h.title === 'string' && typeof h.time === 'number').slice(0, 100);
  // quick panel
  const q = isObj(s.quick) ? s.quick : (s.quick = clone(DEFAULTS.quick));
  q.brightness = num(q.brightness, 30, 100, 100); q.nightLight = bool(q.nightLight, false);
  // flow
  const f = isObj(s.flow) ? s.flow : (s.flow = clone(DEFAULTS.flow));
  const WT = ['clock', 'tasks', 'note', 'status'];
  f.spaces = (Array.isArray(f.spaces) ? f.spaces : []).filter(sp => isObj(sp) && typeof sp.id === 'string' && typeof sp.name === 'string').slice(0, 9).map(sp => ({
    id: sp.id, name: sp.name.slice(0, 24), icon: ['briefcase', 'book', 'brush', 'gamepad', 'home', 'spark'].includes(sp.icon) ? sp.icon : ({ work: 'briefcase', study: 'book', creative: 'brush', gaming: 'gamepad', personal: 'home' })[sp.id] ?? 'spark', wall: typeof sp.wall === 'string' ? sp.wall : '', silent: bool(sp.silent, false),
    widgets: (Array.isArray(sp.widgets) ? sp.widgets : []).filter(w => isObj(w) && WT.includes(w.type)).slice(0, 8),
    tasks: (Array.isArray(sp.tasks) ? sp.tasks : []).filter(t => isObj(t) && typeof t.text === 'string').slice(0, 50).map(t => ({ id: String(t.id ?? Math.random()), text: t.text.slice(0, 140), done: !!t.done, ...(/^\d{4}-\d{2}-\d{2}$/.test(t.due) ? { due: t.due } : {}) })),
    note: typeof sp.note === 'string' ? sp.note.slice(0, 2000) : '',
  }));
  if (!f.spaces.length) f.spaces = defaultSpaces();
  if (!f.spaces.some(sp => sp.id === f.current)) f.current = f.spaces[0].id;
  f.layouts = isObj(f.layouts) ? f.layouts : {};
  f.restore = ['ask', 'always', 'never'].includes(f.restore) ? f.restore : 'ask';
  s.recent = (Array.isArray(s.recent) ? s.recent : []).filter(r => isObj(r) && typeof r.id === 'string').slice(0, 8);
  s.clipboardOn = bool(s.clipboardOn, true);
  s.webEngine = pick(s.webEngine, ['google', 'duckduckgo', 'bing'], 'google');
  s.webapps = (Array.isArray(s.webapps) ? s.webapps : []).filter(w => isObj(w) && typeof w.name === 'string' && typeof w.url === 'string' && /^https?:\/\//i.test(w.url)).slice(0, 40).map(w => ({ id: String(w.id || w.url).slice(0, 80), name: w.name.slice(0, 40), url: w.url.slice(0, 2000) }));
  s.vfsSeeded = bool(s.vfsSeeded, false);
  s.events = (Array.isArray(s.events) ? s.events : []).filter(e => isObj(e) && typeof e.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).slice(0, 500)
    .map(e => ({ id: String(e.id ?? Math.random()), title: e.title.slice(0, 120), date: e.date, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) ? e.time : '', dur: num(e.dur, 5, 1440, 60), note: typeof e.note === 'string' ? e.note.slice(0, 500) : '' }));
  s.workflows = (Array.isArray(s.workflows) ? s.workflows : []).filter(w => isObj(w) && typeof w.name === 'string' && Array.isArray(w.steps)).slice(0, 20);
  const as = isObj(s.assist) ? s.assist : (s.assist = { perms: {}, log: [] });
  as.perms = isObj(as.perms) ? Object.fromEntries(Object.entries(as.perms).filter(([, v]) => ['allow', 'deny'].includes(v))) : {};
  as.log = (Array.isArray(as.log) ? as.log : []).filter(l => isObj(l) && typeof l.text === 'string').slice(0, 50);
  const ml = isObj(s.memoryLane) ? s.memoryLane : (s.memoryLane = { content: null });
  ml.content = typeof ml.content === 'boolean' ? ml.content : null;
  s.clipboard = (Array.isArray(s.clipboard) ? s.clipboard : []).filter(c => isObj(c) && typeof c.text === 'string').slice(0, 25);
  return s;
}

/**
 * @param {{key:string, storage:{getItem(k:string):string|null,setItem(k:string,v:string):void,removeItem(k:string):void}}} opts
 */
export function createStore({ key, storage }) {
  const listeners = new Set();
  let state = load();

  function load() {
    let raw = null;
    try { raw = storage.getItem(key); } catch { /* storage blocked */ }
    if (!raw) return sanitize(clone(DEFAULTS));
    try {
      let data = JSON.parse(raw);
      if (!isObj(data)) throw new Error('not an object');
      let v = typeof data.version === 'number' ? data.version : 0;
      while (v < SCHEMA_VERSION) {
        const m = MIGRATIONS[v];
        if (!m) throw new Error('no migration from v' + v);
        data = { ...m(data) };
        v = data.version;
      }
      return sanitize(merge(clone(DEFAULTS), data));
    } catch (e) {
      try { storage.setItem(key + '.corrupt', raw); } catch { /* ignore */ }
      return sanitize(clone(DEFAULTS));
    }
  }

  function persist() {
    try { storage.setItem(key, JSON.stringify(state)); return true; } catch { return false; }
  }

  return {
    /** @param {string} [path] dot path */
    get(path) {
      if (!path) return clone(state);
      return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), state);
    },
    set(path, value) {
      const keys = path.split('.');
      const next = clone(state);
      let o = next;
      for (const k of keys.slice(0, -1)) { if (!isObj(o[k])) o[k] = {}; o = o[k]; }
      o[keys.at(-1)] = value;
      state = sanitize(next);
      const saved = persist();
      for (const fn of listeners) fn(path, state);
      return saved;
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() {
      state = sanitize(clone(DEFAULTS));
      try { storage.removeItem(key); } catch { /* ignore */ }
      persist();
      for (const fn of listeners) fn('*', state);
    },
    raw() { try { return storage.getItem(key); } catch { return null; } },
  };
}
