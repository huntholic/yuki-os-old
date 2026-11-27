import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score, rank } from '../../shell-lab/src/core/fuzzy.js';

test('tiers are ordered exact > prefix > word-start > substring > subsequence', () => {
  const s = q => score(q, 'Settings');
  assert.equal(score('settings', 'Settings'), 1000);
  assert.ok(s('set') > score('ing', 'Reduce settings'));
  assert.ok(score('sett', 'Open Settings') > score('ttin', 'Settings'));
  assert.ok(score('ttin', 'Settings') > score('stg', 'Settings'));
  assert.ok(score('stg', 'Settings') > 0);
});

test('no match returns -1; empty query returns 0', () => {
  assert.equal(score('xyz', 'Settings'), -1);
  assert.equal(score('', 'Settings'), 0);
});

test('case and accents are ignored', () => {
  assert.equal(score('CAFÉ', 'cafe'), 1000);
});

test('rank: shorter prefix matches first, substring matches after, ties keep order', () => {
  const items = ['About', 'Accessibility', 'Appearance', 'Keyboard'];
  assert.deepEqual(rank('a', items, x => [x]), ['About', 'Appearance', 'Accessibility', 'Keyboard']);
  assert.deepEqual(rank('zz', ['b', 'a'], x => [x]), []);
  assert.deepEqual(rank('', ['b', 'a'], x => [x]), ['b', 'a']);
  assert.deepEqual(rank('acc', items, x => [x]), ['Accessibility']);
  assert.deepEqual(rank('kb', items, x => [x]), ['Keyboard']);
});

test('rank uses the best of several fields (keywords)', () => {
  const items = [{ n: 'Appearance', k: 'theme dark light wallpaper' }, { n: 'Accessibility', k: 'contrast text size motion' }];
  assert.equal(rank('wallpaper', items, i => [i.n, i.k])[0].n, 'Appearance');
  assert.equal(rank('contrast', items, i => [i.n, i.k])[0].n, 'Accessibility');
});
