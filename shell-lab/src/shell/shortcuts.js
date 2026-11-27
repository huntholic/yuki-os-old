// Global keyboard shortcuts with a discoverable registry (shown in Settings → Keyboard and Welcome).

const tokenFromEvent = e => {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
  if (e.code === 'Backquote') return '`';
  if (e.code === 'Comma') return ',';
  if (e.code === 'Space') return 'Space';
  return e.key.length === 1 ? e.key.toUpperCase() : e.key;
};

export function comboFromEvent(e) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(tokenFromEvent(e));
  return parts.join('+');
}

export const pretty = combo => combo
  .replace('Mod', /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl')
  .replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('ArrowUp', '↑').replace('ArrowDown', '↓')
  .split('+').join(' ');

export function createShortcuts() {
  const list = [];
  return {
    /** @param {string} combo e.g. 'Alt+ArrowLeft' @param {string} label @param {(e:KeyboardEvent)=>boolean|void} run @param {string} group */
    add(combo, label, run, group = 'General') { list.push({ combo, label, run, group }); },
    list: () => list.filter(s => s.label).map(({ combo, label, group }) => ({ combo, label, group, keys: pretty(combo) })),
    /** returns true if handled */
    handle(e) {
      const c = comboFromEvent(e);
      for (const s of list) {
        if (s.combo === c) {
          const r = s.run(e);
          if (r !== false) { e.preventDefault(); return true; }
        }
      }
      return false;
    },
  };
}
