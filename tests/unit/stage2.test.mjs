import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, looksLikeMath, format, tokenize } from '../../shell-lab/src/core/calc.js';
import { convert, formatConversion } from '../../shell-lab/src/core/units.js';
import { decide, inQuietHours, group, validate, toMin } from '../../shell-lab/src/core/notify.js';
import { defaultSpaces, addSpace, renameSpace, removeSpace, summarize, MAX_SPACES } from '../../shell-lab/src/core/spaces.js';
import { search, parseTimer, fmtDuration } from '../../shell-lab/src/core/command.js';

// ---------- calculator ----------
test('calc: precedence, power (right-assoc), unary minus, percent', () => {
  assert.equal(evaluate('2+3*4'), 14);
  assert.equal(evaluate('(2+3)*4'), 20);
  assert.equal(evaluate('2^3^2'), 512);
  assert.equal(evaluate('-3^2'), -9);
  assert.equal(evaluate('2^-1'), 0.5);
  assert.equal(evaluate('50%'), 0.5);
  assert.equal(evaluate('1,200 × 3'), 3600);
  assert.equal(evaluate('10 ÷ 4'), 2.5);
});
test('calc: functions and constants', () => {
  assert.equal(evaluate('sqrt(16)+abs(-2)'), 6);
  assert.ok(Math.abs(evaluate('sin(pi/2)') - 1) < 1e-12);
  assert.equal(evaluate('log(1000)'), 3);
});
test('calc: rejects unsafe or invalid input without eval', () => {
  assert.throws(() => evaluate('alert(1)'));
  assert.throws(() => evaluate('constructor'));
  assert.throws(() => evaluate('2+'));
  assert.throws(() => evaluate('1/0'));
  assert.throws(() => evaluate('(1+2'));
  assert.throws(() => tokenize('2 $ 3'));
});
test('calc: detection and formatting', () => {
  assert.ok(looksLikeMath('12*8'));
  assert.ok(looksLikeMath('sqrt(2)'));
  assert.ok(!looksLikeMath('settings'));
  assert.ok(!looksLikeMath('10 km to mi'));
  assert.equal(format(1234567), '1,234,567');
  assert.equal(format(0.1 + 0.2), '0.3');
});

// ---------- units ----------
test('units: length, mass, data, time, speed, volume', () => {
  assert.equal(+convert('10 km to mi').result.toFixed(4), 6.2137);
  assert.equal(+convert('1 lb in kg').result.toFixed(5), 0.45359);
  assert.equal(convert('2 gb to mb').result, 2000);
  assert.equal(convert('90 min to h').result, 1.5);
  assert.equal(+convert('100 km/h to mph').result.toFixed(2), 62.14);
  assert.equal(+convert('1 gallon to liters').result.toFixed(3), 3.785);
});
test('units: temperature both ways', () => {
  assert.equal(convert('100 c to f').result, 212);
  assert.equal(+convert('72 fahrenheit in celsius').result.toFixed(2), 22.22);
  assert.equal(convert('0 c to k').result, 273.15);
});
test('units: incompatible or unknown units return null', () => {
  assert.equal(convert('10 km to kg'), null);
  assert.equal(convert('10 parsecs to km'), null);
  assert.equal(convert('hello'), null);
});
test('units: readable output', () => {
  assert.equal(formatConversion(convert('100 c to f')), '100 °C = 212 °F');
});

// ---------- notifications ----------
const at = (h, m = 0) => new Date(2026, 10, 27, h, m);
const base = { silent: false, allowUrgent: true, quiet: { enabled: false }, perms: {}, now: at(12) };
test('notify: quiet hours across midnight', () => {
  const q = { enabled: true, start: '22:00', end: '07:00' };
  assert.ok(inQuietHours(at(23), q));
  assert.ok(inQuietHours(at(3), q));
  assert.ok(!inQuietHours(at(7), q));
  assert.ok(!inQuietHours(at(12), q));
  assert.ok(inQuietHours(at(13), { enabled: true, start: '12:30', end: '14:00' }));
  assert.ok(!inQuietHours(at(23), { ...q, enabled: false }));
  assert.equal(toMin('07:30'), 450);
});
test('notify: normal delivery, low priority goes quietly to the center', () => {
  assert.equal(decide({ app: 'a', priority: 'normal' }, base), 'banner');
  assert.equal(decide({ app: 'a', priority: 'low' }, base), 'center');
});
test('notify: Silent Mode holds everything except urgent (when allowed)', () => {
  const ctx = { ...base, silent: true };
  assert.equal(decide({ app: 'a', priority: 'high' }, ctx), 'center');
  assert.equal(decide({ app: 'a', priority: 'urgent' }, ctx), 'banner');
  assert.equal(decide({ app: 'a', priority: 'urgent' }, { ...ctx, allowUrgent: false }), 'center');
});
test('notify: quiet hours behave like Silent Mode', () => {
  const ctx = { ...base, now: at(23), quiet: { enabled: true, start: '22:00', end: '07:00' } };
  assert.equal(decide({ app: 'a', priority: 'normal' }, ctx), 'center');
});
test('notify: per-app permissions win over everything', () => {
  assert.equal(decide({ app: 'a', priority: 'urgent' }, { ...base, perms: { a: 'off' } }), 'drop');
  assert.equal(decide({ app: 'a', priority: 'urgent' }, { ...base, perms: { a: 'center' } }), 'center');
});
test('notify: grouping and validation', () => {
  const g = group([{ app: 'x', time: 1, read: true }, { app: 'y', time: 3 }, { app: 'x', time: 2 }]);
  assert.deepEqual(g.map(x => x.app), ['y', 'x']);
  assert.equal(g[1].items[0].time, 2);
  assert.equal(g[1].unread, 1);
  assert.throws(() => validate({ title: '  ' }));
  assert.equal(validate({ title: 'Hi', priority: 'weird' }).priority, 'normal');
});

// ---------- spaces ----------
test('spaces: five defaults with unique ids', () => {
  const s = defaultSpaces();
  assert.deepEqual(s.map(x => x.name), ['Work', 'Study', 'Creative', 'Gaming', 'Personal']);
  assert.equal(new Set(s.map(x => x.id)).size, 5);
});
test('spaces: add custom space with clean name and unique id', () => {
  let s = addSpace(defaultSpaces(), '  Side   Project ');
  assert.equal(s.at(-1).name, 'Side Project');
  assert.equal(s.at(-1).id, 'side-project');
  assert.throws(() => addSpace(s, 'side project'), /already/);
  assert.throws(() => addSpace(s, '   '), /name/);
  s = addSpace(s, 'Work!');
  assert.equal(s.at(-1).id, 'work-2');
  while (s.length < MAX_SPACES) s = addSpace(s, 'S' + s.length);
  assert.throws(() => addSpace(s, 'one too many'), /up to/);
});
test('spaces: rename checks duplicates', () => {
  const s = defaultSpaces();
  assert.equal(renameSpace(s, 'work', 'Office')[0].name, 'Office');
  assert.throws(() => renameSpace(s, 'work', 'study'), /already/);
});
test('spaces: removing a space re-homes its windows, never deletes them', () => {
  const s = defaultSpaces();
  assert.deepEqual(removeSpace(s, 'study', 'study').moveTo, 'work');
  assert.deepEqual(removeSpace(s, 'gaming', 'work').moveTo, 'work');
  assert.equal(removeSpace(s, 'work', 'work').moveTo, 'study');
  assert.throws(() => removeSpace([s[0]], 'work', 'work'), /at least one/);
});
test('spaces: restore summary', () => {
  const text = summarize({ work: [{ app: 'settings' }, { app: 'about' }], study: [] }, defaultSpaces(), a => ({ settings: 'Settings', about: 'About' })[a]);
  assert.equal(text, 'Work: Settings, About');
});

// ---------- command engine ----------
const P = items => () => items;
test('command: empty query shows recent first, then suggestions', () => {
  const r = search('', { static: [P([{ id: 'a', title: 'Settings', group: 'Apps', suggest: true }, { id: 'b', title: 'About', group: 'Apps' }])], query: [], recent: () => [{ id: 'b', title: 'About', group: 'Apps' }] });
  assert.deepEqual(r.map(i => i.id), ['b', 'a']);
  assert.equal(r[0].group, 'Recent');
});
test('command: answers stay on top and broken providers are ignored', () => {
  const r = search('set', { static: [P([{ id: 'a', title: 'Settings', group: 'Apps' }])], query: [() => [{ id: 'ans', title: '42', group: 'Answer' }], () => { throw new Error('boom'); }] });
  assert.deepEqual(r.map(i => i.id), ['ans', 'a']);
});
test('command: timers parse natural phrases', () => {
  assert.deepEqual(parseTimer('timer 5'), { ms: 300000, label: 'Timer' });
  assert.deepEqual(parseTimer('timer 90s'), { ms: 90000, label: 'Timer' });
  assert.deepEqual(parseTimer('remind me in 10 min to stretch'), { ms: 600000, label: 'Stretch' });
  assert.equal(parseTimer('timer 0'), null);
  assert.equal(parseTimer('timer forever'), null);
  assert.equal(fmtDuration(90000), '1.5 min');
});
test('command: performance budget — 5,000 items ranked in < 50 ms', () => {
  const words = ['note', 'settings', 'display', 'audio', 'project', 'report', 'invoice', 'photo', 'music', 'terminal'];
  const items = Array.from({ length: 5000 }, (_, i) => ({ id: 'i' + i, title: `${words[i % 10]} ${words[(i * 7) % 10]} ${i}`, keywords: words[(i * 3) % 10], group: 'Apps' }));
  search('warm', { static: [P(items)], query: [] }); // warm-up (JIT)
  const runs = ['se', 'rep', 'pho mus', 'term 49', 'zz'].map(q => { const t = performance.now(); search(q, { static: [P(items)], query: [] }); return performance.now() - t; });
  const worst = Math.max(...runs);
  console.log(`# command ranking 5k items: worst ${worst.toFixed(1)} ms`);
  assert.ok(worst < 50, `worst ${worst.toFixed(1)} ms`);
});

test('command: Recent group comes before workflows and suggestions', () => {
  const r = search('', { static: [P([{ id: 'w', title: 'Focus', group: 'Workflows', suggest: true }])], query: [], recent: () => [{ id: 'x', title: 'Settings', group: 'Apps' }] });
  assert.deepEqual(r.map(i => i.group), ['Recent', 'Workflows']);
});
