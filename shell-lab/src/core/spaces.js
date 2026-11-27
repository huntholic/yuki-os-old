// Yuki Flow — pure space model. Windows are never closed by space operations; they are re-homed.

export const MAX_SPACES = 9;

export function defaultSpaces() {
  return [
    { id: 'work', name: 'Work', icon: 'briefcase', wall: '', silent: false, widgets: [{ type: 'clock' }, { type: 'tasks' }], tasks: [], note: '' },
    { id: 'study', name: 'Study', icon: 'book', wall: '', silent: true, widgets: [{ type: 'clock' }, { type: 'tasks' }, { type: 'note' }], tasks: [], note: '' },
    { id: 'creative', name: 'Creative', icon: 'brush', wall: '', silent: false, widgets: [{ type: 'clock' }, { type: 'note' }], tasks: [], note: '' },
    { id: 'gaming', name: 'Gaming', icon: 'gamepad', wall: 'plain', silent: true, widgets: [{ type: 'status' }], tasks: [], note: '' },
    { id: 'personal', name: 'Personal', icon: 'home', wall: '', silent: false, widgets: [{ type: 'clock' }, { type: 'note' }], tasks: [], note: '' },
  ];
}

export function cleanName(name) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
  if (!n) throw new Error('A space needs a name.');
  return n;
}

export function addSpace(spaces, name) {
  if (spaces.length >= MAX_SPACES) throw new Error(`You can have up to ${MAX_SPACES} spaces.`);
  const n = cleanName(name);
  if (spaces.some(s => s.name.toLowerCase() === n.toLowerCase())) throw new Error(`There is already a space called “${n}”.`);
  const base = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'space';
  let id = base, i = 2;
  while (spaces.some(s => s.id === id)) id = `${base}-${i++}`;
  return [...spaces, { id, name: n, icon: 'spark', wall: '', silent: false, widgets: [{ type: 'clock' }], tasks: [], note: '' }];
}

export function renameSpace(spaces, id, name) {
  const n = cleanName(name);
  if (spaces.some(s => s.id !== id && s.name.toLowerCase() === n.toLowerCase())) throw new Error(`There is already a space called “${n}”.`);
  return spaces.map(s => (s.id === id ? { ...s, name: n } : s));
}

/**
 * Remove a space. Its windows must be moved, never discarded.
 * @returns {{spaces:any[], moveTo:string}}
 */
export function removeSpace(spaces, id, current) {
  if (spaces.length <= 1) throw new Error('You need at least one space.');
  const idx = spaces.findIndex(s => s.id === id);
  if (idx < 0) throw new Error('No such space.');
  const rest = spaces.filter(s => s.id !== id);
  const moveTo = id === current ? rest[Math.max(0, idx - 1)].id : current;
  return { spaces: rest, moveTo };
}

/** Summary text for the restore prompt, e.g. "Work: Settings, About · Study: Welcome". */
export function summarize(layouts, spaces, appName) {
  return spaces
    .map(s => ({ s, wins: layouts[s.id] ?? [] }))
    .filter(x => x.wins.length)
    .map(x => `${x.s.name}: ${x.wins.map(w => appName(w.app)).join(', ')}`)
    .join(' · ');
}
