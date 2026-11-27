// Theme resolution (pure) + application to the document root.

/**
 * @param {{appearance:any, accessibility:any}} prefs
 * @param {{systemDark:boolean, systemReducedMotion:boolean, systemMoreContrast?:boolean, coarsePointer?:boolean}} env
 */
export function resolveTheme(prefs, env) {
  const a = prefs.appearance, x = prefs.accessibility;
  const theme = a.theme === 'auto' ? (env.systemDark ? 'dark' : 'light') : a.theme;
  const motion = x.motion === 'system' ? (env.systemReducedMotion ? 'reduced' : 'full') : x.motion;
  return {
    theme,
    accent: a.accent,
    transparency: a.transparency,
    contrast: x.contrast,
    density: x.density,
    motion,
    pointer: env.coarsePointer ? 'coarse' : 'fine',
    fontSize: x.fontSize,
  };
}

/** Apply resolved attributes to <html>. */
export function applyTheme(root, r) {
  root.dataset.theme = r.theme;
  root.dataset.accent = r.accent;
  root.dataset.transparency = r.transparency;
  root.dataset.contrast = r.contrast;
  root.dataset.density = r.density;
  root.dataset.motion = r.motion;
  root.dataset.pointer = r.pointer;
  root.style.setProperty('--fs', r.fontSize + 'px');
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = r.theme === 'light' ? '#e9e9e9' : '#050505';
}

export function readEnv(win = window) {
  const mq = q => (win.matchMedia ? win.matchMedia(q).matches : false);
  return {
    systemDark: mq('(prefers-color-scheme: dark)'),
    systemReducedMotion: mq('(prefers-reduced-motion: reduce)'),
    systemMoreContrast: mq('(prefers-contrast: more)'),
    coarsePointer: mq('(pointer: coarse)'),
  };
}

/** Re-run `cb` when any relevant system preference changes. */
export function watchEnv(cb, win = window) {
  if (!win.matchMedia) return () => {};
  const qs = ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)', '(prefers-contrast: more)', '(pointer: coarse)']
    .map(q => win.matchMedia(q));
  qs.forEach(m => m.addEventListener('change', cb));
  return () => qs.forEach(m => m.removeEventListener('change', cb));
}
