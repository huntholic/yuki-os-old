import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveTheme } from '../../shell-lab/src/core/theme.js';
import { DEFAULTS } from '../../shell-lab/src/core/store.js';
import { generateCSS, generateQML } from '../../tools/build-tokens.mjs';

const tokens = JSON.parse(readFileSync(new URL('../../design/tokens.json', import.meta.url)));
const env = { systemDark: false, systemReducedMotion: true, coarsePointer: false };
const prefs = over => ({ appearance: { ...DEFAULTS.appearance, ...over.a }, accessibility: { ...DEFAULTS.accessibility, ...over.x } });

test('auto theme follows the system', () => {
  assert.equal(resolveTheme(prefs({ a: { theme: 'auto' } }), env).theme, 'light');
  assert.equal(resolveTheme(prefs({ a: { theme: 'auto' } }), { ...env, systemDark: true }).theme, 'dark');
  assert.equal(resolveTheme(prefs({ a: { theme: 'dark' } }), env).theme, 'dark');
});

test('motion "system" follows the OS; explicit choice wins', () => {
  assert.equal(resolveTheme(prefs({}), env).motion, 'reduced');
  assert.equal(resolveTheme(prefs({ x: { motion: 'full' } }), env).motion, 'full');
});

test('coarse pointer enables large targets', () => {
  assert.equal(resolveTheme(prefs({}), { ...env, coarsePointer: true }).pointer, 'coarse');
});

test('palette matches the brand spec exactly', () => {
  assert.deepEqual(tokens.palette, { obsidian: '#050505', charcoal: '#171717', graphite: '#303030', ash: '#777777', silver: '#D8D8D8', white: '#FFFFFF' });
});

test('both themes define the same roles', () => {
  assert.deepEqual(Object.keys(tokens.themes.dark).sort(), Object.keys(tokens.themes.light).sort());
});

// WCAG relative luminance contrast
const lum = hex => {
  const c = hex.replace('#', '').match(/../g).map(h => parseInt(h, 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

for (const th of ['dark', 'light']) {
  const t = tokens.themes[th];
  test(`${th}: primary text ≥ 7:1 and secondary ≥ 4.5:1 on window surface`, () => {
    assert.ok(ratio(t.t1, t.win) >= 7, `t1 ${ratio(t.t1, t.win).toFixed(2)}`);
    assert.ok(ratio(t.t2, t.win) >= 4.5, `t2 ${ratio(t.t2, t.win).toFixed(2)}`);
  });
  test(`${th}: high-contrast tertiary text ≥ 4.5:1`, () => {
    assert.ok(ratio(tokens.contrastHigh[th].t3, t.win) >= 4.5);
  });
  test(`${th}: every accent has readable ink (≥ 4.5:1)`, () => {
    for (const [name, a] of Object.entries(tokens.accents)) {
      const [acc, ink] = a[th];
      assert.ok(ratio(acc, ink) >= 4.5, `${name} ${ratio(acc, ink).toFixed(2)}`);
    }
  });
}

test('generated CSS contains every theme role and accent', () => {
  const css = generateCSS(tokens);
  for (const k of Object.keys(tokens.themes.dark)) assert.ok(css.includes(`--${k.replace(/[A-Z]/g, m => '-' + m.toLowerCase())}:`), k);
  for (const a of Object.keys(tokens.accents).filter(a => a !== 'mono')) assert.ok(css.includes(`data-accent=${a}`), a);
});

test('generated CSS on disk is up to date', () => {
  const onDisk = readFileSync(new URL('../../shell-lab/styles/tokens.css', import.meta.url), 'utf8');
  assert.equal(onDisk, generateCSS(tokens), 'run: node tools/build-tokens.mjs');
});

test('generated QML is a singleton with both themes', () => {
  const qml = generateQML(tokens);
  assert.match(qml, /pragma Singleton/);
  assert.match(qml, /darkTheme/);
  assert.match(qml, /lightTheme/);
  assert.match(qml, /gutter: 6/);
});
