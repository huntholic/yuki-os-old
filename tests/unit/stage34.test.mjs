import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVFS, memoryBackend, normalize, join, dirname, basename, typeOf, validName, seedHome, TRASH } from '../../shell-lab/src/core/vfs.js';
import { parse, search, looksLikeFileQuery } from '../../shell-lab/src/core/memorylane.js';
import { parseIntent, parseWhen, summarize } from '../../shell-lab/src/core/intents.js';
import { render } from '../../shell-lab/src/core/markdown.js';
import { validate, describe, run } from '../../shell-lab/src/core/workflows.js';

// ---------- paths + VFS ----------
test('paths normalise safely (no escaping the root)', () => {
  assert.equal(normalize('/a/./b/../c//d'), '/a/c/d');
  assert.equal(normalize('../../etc/passwd'), '/etc/passwd');
  assert.equal(join('/Documents', '..', 'Notes', 'x.md'), '/Notes/x.md');
  assert.equal(dirname('/a/b.txt'), '/a'); assert.equal(dirname('/a'), '/'); assert.equal(basename('/a/b.txt'), 'b.txt');
  assert.equal(typeOf('Report.PDF'), 'pdf'); assert.equal(typeOf('x', true), 'folder'); assert.equal(typeOf('noext'), 'file');
  assert.throws(() => validName('a/b')); assert.throws(() => validName('  ')); assert.throws(() => validName('..'));
});
const fresh = async () => { const v = createVFS(memoryBackend()); await seedHome(v); return v; };
test('vfs: seed creates home folders and sample files', async () => {
  const v = await fresh();
  const names = (await v.list('/')).map(e => e.name).sort();
  assert.deepEqual(names, ['Documents', 'Downloads', 'Music', 'Notes', 'Pictures', 'Videos']);
  assert.match(await v.readText('/Notes/Welcome to YUKI.md'), /Silence is a feature/);
});
test('vfs: write never overwrites when asked not to', async () => {
  const v = await fresh();
  const p = await v.write('/Documents/Reading list.txt', 'new', { overwrite: false });
  assert.equal(p, '/Documents/Reading list 2.txt');
  assert.match(await v.readText('/Documents/Reading list.txt'), /Reading list/);
});
test('vfs: rename, move, duplicate', async () => {
  const v = await fresh();
  const r = await v.rename('/Documents/Budget.csv', 'Budget 2026.csv');
  assert.equal(r, '/Documents/Budget 2026.csv');
  await assert.rejects(v.rename('/Documents/Budget 2026.csv', 'Reading list.txt'), /already exists/);
  const m = await v.move(r, '/Downloads');
  assert.equal(m, '/Downloads/Budget 2026.csv');
  await assert.rejects(v.move('/Documents', '/Documents'), /itself/);
  const d = await v.duplicate('/Notes/Ideas.md');
  assert.equal(d, '/Notes/Ideas 2.md');
});
test('vfs: trash is safe and restorable; empty is explicit', async () => {
  const v = await fresh();
  await v.trash('/Notes/Ideas.md');
  assert.equal(await v.exists('/Notes/Ideas.md'), false);
  const t = await v.trashList();
  assert.equal(t.length, 1); assert.equal(t[0].from, '/Notes/Ideas.md');
  assert.equal((await v.walk('/')).some(f => f.path.startsWith(TRASH)), false, 'trash is hidden from walk');
  const back = await v.restore(t[0].name);
  assert.equal(back, '/Notes/Ideas.md');
  await v.trash('/Notes/Ideas.md'); await v.emptyTrash();
  assert.equal((await v.trashList()).length, 0);
  await assert.rejects(v.trash('/'), /can’t/);
});
test('vfs: folders move with their contents', async () => {
  const v = await fresh();
  const f = await v.mkdir('/Documents/Work');
  await v.write(f + '/a.txt', 'A');
  await v.move(f, '/Downloads');
  assert.equal(await v.readText('/Downloads/Work/a.txt'), 'A');
  assert.equal((await v.usage()).files, 7);
});

// ---------- Memory Lane ----------
const NOW = new Date(2026, 10, 27, 12); // Friday 27 Nov 2026
const D = (d, h = 10) => new Date(2026, 10, d, h).getTime();
const files = [
  { name: 'Tax return.pdf', path: '/Documents/Tax return.pdf', type: 'pdf', modified: D(26) },
  { name: 'Lecture 4.pdf', path: '/Downloads/Lecture 4.pdf', type: 'pdf', modified: D(18) },
  { name: 'Budget.csv', path: '/Documents/Budget.csv', type: 'sheet', modified: D(27), text: 'rent groceries' },
  { name: 'Trip.png', path: '/Pictures/Trip.png', type: 'image', modified: D(3) },
  { name: 'Ideas.md', path: '/Notes/Ideas.md', type: 'text', modified: D(20), text: 'wallpaper series brush stroke' },
];
test('memory lane: understands type + time', () => {
  const p = parse('the pdf I edited yesterday', NOW);
  assert.deepEqual(p.types, ['pdf']); assert.ok(p.labels.includes('Yesterday'));
  assert.deepEqual(search('the pdf I edited yesterday', files, NOW).results.map(f => f.name), ['Tax return.pdf']);
});
test('memory lane: last week, weekdays and months', () => {
  assert.deepEqual(search('pdf from last week', files, NOW).results.map(f => f.name), ['Lecture 4.pdf']);
  assert.deepEqual(search('notes from friday', files, NOW).results.map(f => f.name), ['Ideas.md']);
  assert.deepEqual(search('photos in november', files, NOW).results.map(f => f.name), ['Trip.png']);
});
test('memory lane: words match names, paths and (consented) content', () => {
  assert.deepEqual(search('groceries', files, NOW).results.map(f => f.name), ['Budget.csv']);
  assert.deepEqual(search('notes about brush', files, NOW).results.map(f => f.name), ['Ideas.md']);
  assert.equal(search('zebra', files, NOW).results.length, 0);
});
test('memory lane: latest pdf sorts newest first', () => {
  assert.equal(search('open my latest pdf', files, NOW).results[0].name, 'Tax return.pdf');
  assert.ok(looksLikeFileQuery('latest pdf')); assert.ok(!looksLikeFileQuery('silent mode'));
});

// ---------- intents ----------
const ctx = { now: NOW, apps: { notes: { name: 'Notes' }, files: { name: 'Files' } }, spaces: [{ id: 'study', name: 'Study' }, { id: 'work', name: 'Work' }] };
test('intents: settings, spaces, apps', () => {
  assert.deepEqual(parseIntent('turn on silent mode', ctx), { intent: 'toggle', args: { what: 'silent', on: true }, scope: 'settings' });
  assert.equal(parseIntent('night light off', ctx).args.on, false);
  assert.deepEqual(parseIntent('switch to study space', ctx).args, { id: 'study', name: 'Study' });
  assert.equal(parseIntent('open notes', ctx).args.id, 'notes');
  assert.equal(parseIntent('open the moon', ctx).intent, 'unknown');
});
test('intents: notes, tasks, timers, files', () => {
  assert.deepEqual(parseIntent('note: buy milk', ctx).args, { text: 'buy milk' });
  assert.deepEqual(parseIntent('add task revise chapter 3 to study', ctx).args, { text: 'revise chapter 3', space: 'study' });
  assert.equal(parseIntent('remind me in 10 min to stretch', ctx).args.ms, 600000);
  assert.equal(parseIntent('find the pdf I edited yesterday', ctx).args.query, 'the pdf I edited yesterday');
});
test('intents: events with natural dates', () => {
  const e = parseIntent('schedule design review tomorrow at 3pm', ctx);
  assert.equal(e.intent, 'event'); assert.equal(e.args.title, 'Design review'); assert.equal(e.args.date, '2026-11-28'); assert.equal(e.args.time, '15:00');
  assert.deepEqual(parseWhen('on monday at 10', NOW), { date: '2026-11-30', time: '10:00' });
  assert.deepEqual(parseWhen('today 9:30', NOW), { date: '2026-11-27', time: '09:30' });
  assert.equal(parseWhen('sometime', NOW), null);
});
test('intents: destructive requests are refused, help and explain work', () => {
  assert.equal(parseIntent('delete all my files', ctx).intent, 'refuse-destructive');
  assert.equal(parseIntent('help', ctx).intent, 'help');
  assert.equal(parseIntent('what is silent mode?', ctx).args.topic, 'silent mode');
});
test('summarize is extractive and bounded', () => {
  const t = 'YUKI is calm. The taskbar keeps apps and spaces together. Spaces remember windows and tasks. Silent Mode holds notifications. The wallpaper is an ink circle. Tests check every feature.';
  const s = summarize(t, 2);
  assert.equal(s.length, 2); s.forEach(x => assert.ok(t.includes(x)));
});

// ---------- markdown (XSS-safe) ----------
test('markdown renders the subset and escapes everything else', () => {
  assert.match(render('# Title\n- **a**\n- *b*'), /<h1>Title<\/h1>[\s\S]*<strong>a<\/strong>[\s\S]*<em>b<\/em>/);
  assert.ok(!render('<script>alert(1)</script>').includes('<script>'));
  assert.ok(!render('[x](javascript:alert(1))').includes('href="javascript'));
  assert.match(render('[YUKI](https://example.com)'), /rel="noopener noreferrer"/);
  assert.match(render('```\n<b>\n```'), /&lt;b&gt;/);
});

// ---------- workflows ----------
const env = { spaces: [{ id: 'study', name: 'Study' }], apps: { notes: { name: 'Notes' } } };
test('workflows validate every step', () => {
  assert.equal(validate({ name: '', steps: [] }, env).ok, false);
  assert.match(validate({ name: 'X', steps: [{ type: 'space', value: 'nope' }] }, env).error, /space/);
  assert.match(validate({ name: 'X', steps: [{ type: 'timer', value: 0 }] }, env).error, /minutes/);
  const ok = validate({ name: 'Deep work', steps: [{ type: 'space', value: 'study' }, { type: 'silent', value: 'on' }, { type: 'timer', value: '50' }] }, env);
  assert.ok(ok.ok); assert.equal(ok.wf.id, 'wf-deep-work'); assert.equal(ok.wf.steps[1].value, true); assert.equal(ok.wf.steps[2].value, 50);
  assert.equal(describe(ok.wf.steps[0], env), 'Switch to Study');
});
test('workflows run in order and stop at the first failure', async () => {
  const seen = [];
  const r = await run({ steps: [{ type: 'silent', value: true }, { type: 'open', value: 'x' }, { type: 'night', value: true }] },
    { silent: v => seen.push('silent'), open: () => { throw new Error('no app'); }, night: () => seen.push('night') });
  assert.equal(r.ok, false); assert.equal(r.failed.type, 'open'); assert.deepEqual(seen, ['silent']);
});

import { resolve as resolveWeb, looksLikeUrl, hostOf, CATALOGUE } from '../../shell-lab/src/core/web.js';
test('web: addresses vs searches, never unsafe schemes', () => {
  assert.equal(resolveWeb('youtube.com').url, 'https://youtube.com/');
  assert.equal(resolveWeb('https://github.com/x?y=1').kind, 'url');
  assert.equal(resolveWeb('localhost:8080').url, 'https://localhost:8080/');
  assert.equal(resolveWeb('best manga pens').url, 'https://www.google.com/search?q=best%20manga%20pens');
  assert.equal(resolveWeb('weather', 'duckduckgo').url, 'https://duckduckgo.com/?q=weather');
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd']) assert.equal(resolveWeb(bad).kind, 'search', bad);
  assert.equal(resolveWeb('   '), null);
  assert.equal(looksLikeUrl('hello world.com'), false);
  assert.equal(hostOf('https://www.wikipedia.org/x'), 'wikipedia.org');
  assert.ok(CATALOGUE.some(a => a.id === 'com.google.Chrome') && CATALOGUE.every(a => a.cmd.startsWith('flatpak install flathub ')));
});
