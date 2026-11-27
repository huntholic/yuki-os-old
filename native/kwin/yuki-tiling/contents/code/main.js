// YUKI snapping for KWin 6 — UNVERIFIED. Mirrors shell-lab/src/core/geometry.js snapRect().
const GUTTER = 8;

function area(w) { return workspace.clientArea(KWin.MaximizeArea, w); }

function snapRect(a, zone) {
  const g = GUTTER, hw = (a.width - 3 * g) / 2, hh = (a.height - 3 * g) / 2;
  const L = a.x + g, R = a.x + 2 * g + hw, T = a.y + g, B = a.y + 2 * g + hh;
  const fullH = a.height - 2 * g, fullW = a.width - 2 * g;
  switch (zone) {
    case 'left': return { x: L, y: T, width: hw, height: fullH };
    case 'right': return { x: R, y: T, width: hw, height: fullH };
    case 'tl': return { x: L, y: T, width: hw, height: hh };
    case 'tr': return { x: R, y: T, width: hw, height: hh };
    case 'bl': return { x: L, y: B, width: hw, height: hh };
    case 'br': return { x: R, y: B, width: hw, height: hh };
    case 'max': return { x: L, y: T, width: fullW, height: fullH };
  }
  return null;
}

function snap(zone) {
  const w = workspace.activeWindow;
  if (!w || !w.normalWindow || !w.resizeable) return;
  const r = snapRect(area(w), zone);
  if (r) w.frameGeometry = r;
}

registerShortcut('YUKI snap left', 'YUKI: snap left', 'Meta+Left', () => snap('left'));
registerShortcut('YUKI snap right', 'YUKI: snap right', 'Meta+Right', () => snap('right'));
registerShortcut('YUKI maximise', 'YUKI: fill with gutters', 'Meta+Up', () => snap('max'));
registerShortcut('YUKI top-left', 'YUKI: top-left quarter', 'Meta+Alt+Left', () => snap('tl'));
registerShortcut('YUKI top-right', 'YUKI: top-right quarter', 'Meta+Alt+Right', () => snap('tr'));
registerShortcut('YUKI bottom-left', 'YUKI: bottom-left quarter', 'Meta+Ctrl+Left', () => snap('bl'));
registerShortcut('YUKI bottom-right', 'YUKI: bottom-right quarter', 'Meta+Ctrl+Right', () => snap('br'));

// Spaces = virtual desktops. Alt+1..5 switch, Alt+Shift+1..5 move the window (same as the lab).
for (let i = 1; i <= 5; i++) {
  registerShortcut('YUKI space ' + i, 'YUKI: go to space ' + i, 'Alt+' + i, () => {
    const d = workspace.desktops[i - 1]; if (d) workspace.currentDesktop = d;
  });
  registerShortcut('YUKI move to space ' + i, 'YUKI: move window to space ' + i, 'Alt+Shift+' + i, () => {
    const w = workspace.activeWindow, d = workspace.desktops[i - 1]; if (w && d) w.desktops = [d];
  });
}
