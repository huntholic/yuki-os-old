import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../shell-lab/src/core/geometry.js';

const VP = { w: 1440, h: 900 };
const A = G.workArea(VP);

test('workArea leaves room for the taskbar', () => {
  assert.deepEqual(A, { x: 8, y: 10, w: 1424, h: 806 });
});

test('fitSize enforces minimum and maximum', () => {
  assert.deepEqual(G.fitSize({ x: 0, y: 0, w: 10, h: 10 }, A), { x: 0, y: 0, w: G.MIN_W, h: G.MIN_H });
  assert.deepEqual(G.fitSize({ x: 0, y: 0, w: 5000, h: 5000 }, A), { x: 0, y: 0, w: A.w, h: A.h });
});

test('fitSize never exceeds a tiny area (phone)', () => {
  const small = G.workArea({ w: 300, h: 400 });
  const r = G.fitSize({ x: 0, y: 0, w: 600, h: 600 }, small);
  assert.ok(r.w <= small.w && r.h <= small.h);
});

test('keepOnScreen pulls a window fully off the right back into reach', () => {
  const r = G.keepOnScreen({ x: 3000, y: 2000, w: 600, h: 400 }, A);
  assert.ok(r.x <= A.x + A.w - G.MIN_VISIBLE);
  assert.ok(r.y <= A.y + A.h - G.TITLE_H);
});

test('keepOnScreen keeps the title bar on screen', () => {
  assert.equal(G.keepOnScreen({ x: 100, y: -500, w: 600, h: 400 }, A).y, A.y);
});

test('keepOnScreen after a resolution change (1440→800 wide)', () => {
  const before = { x: 1100, y: 300, w: 500, h: 400 };
  const after = G.keepOnScreen(before, G.workArea({ w: 800, h: 600 }));
  assert.ok(after.x + G.MIN_VISIBLE <= 800, 'still reachable');
  assert.ok(after.w <= 784);
});

test('cascade offsets and wraps after six windows', () => {
  const a = G.cascade(0, { w: 600, h: 400 }, A);
  const b = G.cascade(1, { w: 600, h: 400 }, A);
  const g = G.cascade(6, { w: 600, h: 400 }, A);
  assert.equal(b.x - a.x, 28);
  assert.deepEqual(g, a);
});

test('snapRect halves leave a gutter and fill the area', () => {
  const l = G.snapRect('left', A, 6), r = G.snapRect('right', A, 6);
  assert.equal(r.x - (l.x + l.w), 6);
  assert.equal(l.x, A.x);
  assert.equal(r.x + r.w, A.x + A.w);
});

test('snapRect quarters tile without overlap', () => {
  const q = ['tl', 'tr', 'bl', 'br'].map(k => G.snapRect(k, A, 6));
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(!overlap(q[i], q[j]));
});

test('snapRect rejects unknown kinds', () => {
  assert.throws(() => G.snapRect('diagonal', A));
});

test('detectSnap edges and corners', () => {
  assert.equal(G.detectSnap({ x: 2, y: 450 }, VP), 'left');
  assert.equal(G.detectSnap({ x: 1439, y: 450 }, VP), 'right');
  assert.equal(G.detectSnap({ x: 700, y: 3 }, VP), 'max');
  assert.equal(G.detectSnap({ x: 1, y: 10 }, VP), 'tl');
  assert.equal(G.detectSnap({ x: 1439, y: 895 }, VP), 'br');
  assert.equal(G.detectSnap({ x: 700, y: 450 }, VP), null);
});

test('nextSnap keyboard transitions', () => {
  assert.equal(G.nextSnap(null, 'left'), 'left');
  assert.equal(G.nextSnap('left', 'right'), null);
  assert.equal(G.nextSnap('left', 'up'), 'tl');
  assert.equal(G.nextSnap('tl', 'up'), 'max');
  assert.equal(G.nextSnap('max', 'down'), null);
  assert.equal(G.nextSnap(null, 'down'), 'min');
  assert.throws(() => G.nextSnap(null, 'sideways'));
});

test('resizeFrom east/south grows and respects minimum', () => {
  const s = { x: 100, y: 100, w: 500, h: 400 };
  assert.deepEqual(G.resizeFrom(s, 'se', 50, 60, A), { x: 100, y: 100, w: 550, h: 460 });
  const tiny = G.resizeFrom(s, 'se', -1000, -1000, A);
  assert.equal(tiny.w, G.MIN_W); assert.equal(tiny.h, G.MIN_H);
});

test('resizeFrom west keeps the right edge fixed and stops at the area edge', () => {
  const s = { x: 300, y: 100, w: 500, h: 400 };
  const r = G.resizeFrom(s, 'w', -100, 0, A);
  assert.equal(r.x + r.w, 800); assert.equal(r.w, 600);
  const far = G.resizeFrom(s, 'w', -5000, 0, A);
  assert.equal(far.x, A.x); assert.equal(far.x + far.w, 800);
});

test('resizeFrom east cannot pass the area edge', () => {
  const s = { x: 1000, y: 100, w: 300, h: 300 };
  const r = G.resizeFrom(s, 'e', 5000, 0, A);
  assert.equal(r.x + r.w, A.x + A.w);
});
