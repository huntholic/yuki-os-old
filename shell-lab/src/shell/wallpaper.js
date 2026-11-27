// Wallpapers. "Ink" is an original, procedurally drawn brush stroke (no third-party art).
// Reference images are unlicensed mood references and are always labelled as such.

export const WALLPAPERS = [
  { id: 'ink', name: 'Ensō', kind: 'original', note: 'Original · procedural' },
  { id: 'plain', name: 'Obsidian', kind: 'original', note: 'Original · solid' },
  { id: 'ref-hands', name: 'Two Blades', kind: 'reference', src: 'assets/wallpapers/reference/wall-hands.png', note: 'Reference — not licensed for release' },
  { id: 'ref-blade', name: 'Edge', kind: 'reference', src: 'assets/wallpapers/reference/wall-blade.png', note: 'Reference — not licensed for release' },
  { id: 'ref-eyes', name: 'Awake', kind: 'reference', src: 'assets/wallpapers/reference/wall-eyes.png', note: 'Reference — not licensed for release', mask: 'eyes' },
];
/** Wallpapers offered in pickers. Reference art (unlicensed) only when the lab toggle is on. */
export const offered = showRefs => WALLPAPERS.filter(w => showRefs || w.kind !== 'reference');
export const byId = id => WALLPAPERS.find(w => w.id === id) ?? WALLPAPERS[0];

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Draw the default wallpaper "Ensō": one dry-brush circle (the page) cut by a fine stroke (the blade) —
 * the YUKI mark as ink. Original, procedural, deterministic (seeded). The left ~40% stays quiet for widgets.
 * @param {HTMLCanvasElement} canvas
 * @param {{w:number,h:number,dark:boolean,seed?:number,detail?:number}} o
 */
export function drawInk(canvas, { w, h, dark, seed = 11, detail = 1 }) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const paper = dark ? '#050505' : '#ecebe8', ink = dark ? '255,255,255' : '8,8,8';
  c.fillStyle = paper; c.fillRect(0, 0, w, h);
  const r = rng(seed);
  const cx = w * (w > h ? 0.68 : 0.5), cy = h * 0.46, R = Math.min(w * (w > h ? 0.26 : 0.4), h * 0.36);

  // soft halo behind the circle
  const g = c.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.9);
  g.addColorStop(0, `rgba(${ink},${dark ? 0.06 : 0.05})`); g.addColorStop(1, `rgba(${ink},0)`);
  c.fillStyle = g; c.fillRect(0, 0, w, h);

  // ensō: arc from -110° clockwise ~318°, heavy start, dry tail
  const a0 = (-110 * Math.PI) / 180, sweep = (318 * Math.PI) / 180;
  const thick = R * 0.2;
  const bristles = Math.round(170 * detail), steps = Math.round(260 * detail);
  for (let b = 0; b < bristles; b++) {
    const off = (r() - 0.5) * 2;
    const alpha = 0.3 + r() * 0.65;
    const dry = 0.5 + r() * 0.45;
    c.strokeStyle = `rgba(${ink},${alpha.toFixed(3)})`;
    c.lineWidth = 0.5 + r() * 1.7;
    c.beginPath();
    let on = false;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const press = t < 0.07 ? Math.sin((t / 0.07) * Math.PI / 2) * 0.95 + 0.05 : 1 - Math.pow((t - 0.07) / 0.93, 1.6) * 0.82; // brush lands softly, lifts dry
      const wob = 1 + 0.025 * Math.sin(t * 9 + b * 0.3);
      const rr = R * wob + off * thick * press * 0.5;
      const ang = a0 + sweep * t;
      const x = cx + Math.cos(ang) * rr, y = cy + Math.sin(ang) * rr;
      if (t > dry && r() < (t - dry) * 2.6) { on = false; continue; }
      if (!on) { c.moveTo(x, y); on = true; } else c.lineTo(x, y);
    }
    c.stroke();
  }
  // splatter where the brush landed
  const sx = cx + Math.cos(a0) * R, sy = cy + Math.sin(a0) * R;
  for (let i = 0; i < 70 * detail; i++) {
    const d = r() * thick * 2.2, ang = r() * Math.PI * 2;
    c.fillStyle = `rgba(${ink},${(0.25 + r() * 0.6).toFixed(2)})`;
    c.beginPath(); c.arc(sx + Math.cos(ang) * d, sy + Math.sin(ang) * d, r() * 2 + 0.3, 0, Math.PI * 2); c.fill();
  }
  // the blade: a fine tapered stroke crossing the circle
  const x1 = cx - R * 1.35, y1 = cy + R * 0.95, x2 = cx + R * 1.45, y2 = cy - R * 1.05;
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = `rgba(${ink},${[0.9, 0.35, 0.15][k]})`;
    c.lineWidth = [1.6, 3.5, 7][k];
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  const fade = c.createLinearGradient(x1, y1, x2, y2);
  fade.addColorStop(0, paper); fade.addColorStop(0.18, 'rgba(0,0,0,0)'); fade.addColorStop(0.85, 'rgba(0,0,0,0)'); fade.addColorStop(1, paper);
  c.strokeStyle = fade; c.lineWidth = 10; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();

  // faint screentone in the top-right corner
  c.fillStyle = `rgba(${ink},${dark ? 0.07 : 0.08})`;
  for (let y = 6; y < h * 0.42; y += 7) for (let x = w * 0.6 + (y % 14 ? 3.5 : 0); x < w; x += 7) {
    const f = ((x - w * 0.6) / (w * 0.4)) * (1 - y / (h * 0.42));
    if (r() < f * 0.85) c.fillRect(x, y, 1, 1);
  }
}

/**
 * Render a wallpaper into a container (replaces its content).
 * @param {HTMLElement} host
 * @param {string} id
 * @param {{dark:boolean, detail?:number}} o
 */
export const CUSTOM = { id: 'custom', name: 'Your picture', kind: 'custom', note: 'From your files' };
const FIT = { fill: 'cover', fit: 'contain', center: 'auto' };

export function renderWallpaper(host, id, { dark, detail = 1, src = '', fit = 'fill' }) {
  if (id === 'custom') {
    host.replaceChildren();
    const d = document.createElement('div');
    d.className = 'img custom';
    d.style.cssText = `background:${dark ? '#050505' : '#ececea'} url("${src}") center/${FIT[fit] ?? 'cover'} no-repeat`;
    host.append(d);
    return CUSTOM;
  }
  const wp = byId(id);
  host.replaceChildren();
  if (wp.id === 'ink') {
    const cv = document.createElement('canvas');
    host.append(cv);
    const { width, height } = host.getBoundingClientRect();
    drawInk(cv, { w: width || innerWidth, h: height || innerHeight, dark, detail });
  } else if (wp.id === 'plain') {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;inset:0;background:${dark ? '#050505' : '#ececea'}`;
    host.append(d);
  } else {
    const d = document.createElement('div');
    d.className = 'img' + (wp.mask ? ' m-' + wp.mask : '');
    d.style.backgroundImage = `url("${wp.src}")`;
    host.append(d);
  }
  return wp;
}
