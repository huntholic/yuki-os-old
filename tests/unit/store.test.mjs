import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, DEFAULTS, SCHEMA_VERSION, sanitize } from '../../shell-lab/src/core/store.js';

const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
};

test('fresh store returns defaults', () => {
  const s = createStore({ key: 'k', storage: mem() });
  assert.equal(s.get('appearance.theme'), 'dark');
  assert.equal(s.get('version'), SCHEMA_VERSION);
  assert.deepEqual(s.get('pinned'), DEFAULTS.pinned);
});

test('set persists and notifies subscribers', () => {
  const st = mem();
  const s = createStore({ key: 'k', storage: st });
  const seen = [];
  s.subscribe(p => seen.push(p));
  assert.equal(s.set('appearance.theme', 'light'), true);
  assert.deepEqual(seen, ['appearance.theme']);
  assert.equal(JSON.parse(st.getItem('k')).appearance.theme, 'light');
  assert.equal(createStore({ key: 'k', storage: st }).get('appearance.theme'), 'light');
});

test('get returns copies, not live state', () => {
  const s = createStore({ key: 'k', storage: mem() });
  const all = s.get();
  all.appearance.theme = 'light';
  assert.equal(s.get('appearance.theme'), 'dark');
});

test('invalid values are sanitised', () => {
  const s = createStore({ key: 'k', storage: mem() });
  s.set('appearance.theme', 'purple');
  s.set('accessibility.fontSize', 99);
  assert.equal(s.get('appearance.theme'), 'dark');
  assert.equal(s.get('accessibility.fontSize'), 20);
  s.set('accessibility.fontSize', 'abc');
  assert.equal(s.get('accessibility.fontSize'), 14);
});

test('corrupt storage falls back to defaults and keeps a backup', () => {
  const st = mem({ k: '{not json' });
  const s = createStore({ key: 'k', storage: st });
  assert.equal(s.get('appearance.theme'), 'dark');
  assert.equal(st.getItem('k.corrupt'), '{not json');
});

test('v0 prototype shape migrates all the way to the current version', () => {
  const st = mem({ k: JSON.stringify({ theme: 'light', wall: 'eyes', fs: 16, density: 'compact', motion: 'reduced', accent: 'blue' }) });
  const s = createStore({ key: 'k', storage: st });
  assert.equal(s.get('version'), SCHEMA_VERSION);
  assert.equal(s.get('appearance.theme'), 'light');
  assert.equal(s.get('appearance.wallpaper'), 'ref-eyes');
  assert.equal(s.get('appearance.accent'), 'blue');
  assert.equal(s.get('accessibility.fontSize'), 16);
  assert.equal(s.get('accessibility.density'), 'compact');
  assert.equal(s.get('accessibility.motion'), 'reduced');
});

test('unknown future version is treated as corrupt, not crashed on', () => {
  const st = mem({ k: JSON.stringify({ version: -5 }) });
  assert.doesNotThrow(() => createStore({ key: 'k', storage: st }));
});

test('blocked storage does not throw', () => {
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const s = createStore({ key: 'k', storage: bad });
  assert.equal(s.set('appearance.theme', 'light'), false);
  assert.equal(s.get('appearance.theme'), 'light');
  assert.doesNotThrow(() => s.reset());
});

test('reset restores defaults and notifies', () => {
  const s = createStore({ key: 'k', storage: mem() });
  s.set('appearance.accent', 'red');
  let called = '';
  s.subscribe(p => (called = p));
  s.reset();
  assert.equal(s.get('appearance.accent'), 'mono');
  assert.equal(called, '*');
});

test('sanitize repairs missing collections', () => {
  const x = sanitize({ ...JSON.parse(JSON.stringify(DEFAULTS)), pinned: 'nope', windows: [] });
  assert.ok(Array.isArray(x.pinned));
  assert.deepEqual(x.windows, {});
});

test('v1 data migrates to the current version and keeps existing preferences', () => {
  const st = mem({ k: JSON.stringify({ version: 1, appearance: { theme: 'light', accent: 'red' }, pinned: ['about'] }) });
  const s = createStore({ key: 'k', storage: st });
  assert.equal(s.get('version'), SCHEMA_VERSION);
  assert.equal(s.get('appearance.accent'), 'red');
  assert.deepEqual(s.get('pinned'), ['about']);
  assert.equal(s.get('flow.current'), 'work');
  assert.equal(s.get('notifications.silent'), false);
});

test('v2 sanitising repairs bad Stage 2 data', () => {
  const st = mem({ k: JSON.stringify({ version: 3,
    notifications: { silent: 'yes', quiet: { enabled: true, start: '25:99', end: '07:00' }, perms: { a: 'allow', b: 'evil' }, volume: 900, history: [{ title: 'ok', time: 1 }, 'bad'] },
    quick: { brightness: 5 }, flow: { current: 'ghost', spaces: [{ id: 'x', name: 'X', widgets: [{ type: 'clock' }, { type: 'virus' }] }], restore: 'sometimes' } }) });
  const s = createStore({ key: 'k', storage: st });
  assert.equal(s.get('notifications.silent'), false);
  assert.equal(s.get('notifications.quiet.start'), '22:00');
  assert.deepEqual(s.get('notifications.perms'), { a: 'allow' });
  assert.equal(s.get('notifications.volume'), 100);
  assert.equal(s.get('notifications.history').length, 1);
  assert.equal(s.get('quick.brightness'), 30);
  assert.equal(s.get('flow.current'), 'x');
  assert.deepEqual(s.get('flow.spaces')[0].widgets, [{ type: 'clock' }]);
  assert.equal(s.get('flow.restore'), 'ask');
});

test('v3 sanitising: events, workflows, assist, memory lane consent', () => {
  const st = mem({ k: JSON.stringify({ version: 3,
    events: [{ title: 'Ok', date: '2026-11-28', time: '25:00' }, { title: 'Bad date', date: 'tomorrow' }],
    assist: { perms: { files: 'allow', notes: 'maybe' }, log: [{ text: 'x' }, 7] }, memoryLane: { content: 'yes' } }) });
  const s = createStore({ key: 'k', storage: st });
  assert.equal(s.get('events').length, 1);
  assert.equal(s.get('events')[0].time, '');
  assert.deepEqual(s.get('assist.perms'), { files: 'allow' });
  assert.equal(s.get('assist.log').length, 1);
  assert.equal(s.get('memoryLane.content'), null);
});

test('custom wallpaper: needs a safe path, otherwise falls back to Ensō', () => {
  const ok = sanitize({ ...structuredClone(DEFAULTS), appearance: { ...DEFAULTS.appearance, wallpaper: 'custom', customWall: '/Pictures/Wallpapers/me.jpg', wallFit: 'fit', wallMono: false } });
  assert.equal(ok.appearance.wallpaper, 'custom'); assert.equal(ok.appearance.wallFit, 'fit'); assert.equal(ok.appearance.wallMono, false);
  const bad = sanitize({ ...structuredClone(DEFAULTS), appearance: { ...DEFAULTS.appearance, wallpaper: 'custom', customWall: '../../etc/x', wallFit: 'zoom' } });
  assert.equal(bad.appearance.wallpaper, 'ink'); assert.equal(bad.appearance.customWall, ''); assert.equal(bad.appearance.wallFit, 'fill');
  assert.equal(DEFAULTS.appearance.wallpaper, 'ink');
});
