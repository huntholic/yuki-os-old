// YUKI virtual file system. Two backends with one interface:
//   memory  — tests and fallback when browser storage is blocked
//   opfs    — Origin Private File System: real, persistent files private to this site
// Nothing here can reach the user's real disk; the native build maps the same API onto KIO/GIO.

export const HOME_DIRS = ['Documents', 'Pictures', 'Music', 'Videos', 'Downloads', 'Notes'];
export const TRASH = '/.Trash';
const TRASH_META = TRASH + '/.meta.json';

const EXT = {
  pdf: ['pdf'], doc: ['doc', 'docx', 'odt', 'rtf'], sheet: ['xls', 'xlsx', 'ods', 'csv'],
  slides: ['ppt', 'pptx', 'odp', 'key'], image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'heic'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'], video: ['mp4', 'webm', 'mov', 'mkv', 'avi'],
  code: ['js', 'mjs', 'ts', 'py', 'json', 'html', 'css', 'sh', 'rs', 'go', 'c', 'cpp', 'java', 'qml', 'yml', 'yaml', 'toml'],
  text: ['txt', 'md', 'log', 'rst'], archive: ['zip', 'tar', 'gz', '7z', 'rar', 'xz'],
};
const BY_EXT = Object.fromEntries(Object.entries(EXT).flatMap(([t, l]) => l.map(e => [e, t])));
export const TYPE_LABEL = { folder: 'Folder', pdf: 'PDF', doc: 'Document', sheet: 'Spreadsheet', slides: 'Presentation', image: 'Image', audio: 'Audio', video: 'Video', code: 'Code', text: 'Text', archive: 'Archive', file: 'File' };
export const TEXT_TYPES = new Set(['text', 'code', 'sheet']);
export const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json' };

// ---------- paths ----------
export function normalize(p) {
  const out = [];
  for (const part of String(p).split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop(); else out.push(part);
  }
  return '/' + out.join('/');
}
export const join = (...ps) => normalize(ps.join('/'));
export const dirname = p => { const n = normalize(p); return n === '/' ? '/' : n.slice(0, n.lastIndexOf('/')) || '/'; };
export const basename = p => normalize(p).split('/').pop();
export const extOf = name => { const i = name.lastIndexOf('.'); return i > 0 ? name.slice(i + 1).toLowerCase() : ''; };
export const typeOf = (name, isDir = false) => (isDir ? 'folder' : BY_EXT[extOf(name)] ?? 'file');
export function validName(name) {
  const n = String(name ?? '').trim();
  if (!n) throw new Error('Give it a name.');
  if (n === '.' || n === '..' || /[/\\\0]/.test(n)) throw new Error('Names can’t contain / or \\.');
  if (n.length > 120) throw new Error('That name is too long (120 characters max).');
  return n;
}

// ---------- memory backend ----------
export function memoryBackend() {
  const nodes = new Map([['/', { kind: 'dir', modified: Date.now() }]]);
  const now = () => Date.now();
  return {
    name: 'memory', persistent: false,
    async stat(p) { const n = nodes.get(normalize(p)); return n ? { kind: n.kind, size: n.kind === 'file' ? n.blob.size : 0, modified: n.modified } : null; },
    async ls(dir) {
      const d = normalize(dir), pre = d === '/' ? '/' : d + '/';
      if (nodes.get(d)?.kind !== 'dir') throw new Error('Not a folder: ' + d);
      return [...nodes.entries()].filter(([k]) => k !== d && k.startsWith(pre) && !k.slice(pre.length).includes('/'))
        .map(([k, n]) => ({ name: k.slice(pre.length), kind: n.kind, size: n.kind === 'file' ? n.blob.size : 0, modified: n.modified }));
    },
    async mkdir(p) { const n = normalize(p); if (!nodes.has(dirname(n)) && n !== '/') await this.mkdir(dirname(n)); if (!nodes.has(n)) nodes.set(n, { kind: 'dir', modified: now() }); },
    async read(p) { const n = nodes.get(normalize(p)); if (n?.kind !== 'file') throw new Error('No such file: ' + p); return n.blob; },
    async write(p, blob) { const n = normalize(p); if (nodes.get(dirname(n))?.kind !== 'dir') throw new Error('Folder does not exist: ' + dirname(n)); if (nodes.get(n)?.kind === 'dir') throw new Error('A folder has that name.'); nodes.set(n, { kind: 'file', blob, modified: now() }); },
    async rm(p) { const n = normalize(p); for (const k of [...nodes.keys()]) if (k === n || k.startsWith(n + '/')) nodes.delete(k); },
  };
}

// ---------- OPFS backend ----------
export async function opfsBackend() {
  const root = await navigator.storage.getDirectory();
  const parts = p => normalize(p).split('/').filter(Boolean);
  async function dirHandle(p, create = false) { let h = root; for (const s of parts(p)) h = await h.getDirectoryHandle(s, { create }); return h; }
  async function handle(p) {
    const ps = parts(p); if (!ps.length) return { kind: 'directory', h: root };
    const parent = await dirHandle('/' + ps.slice(0, -1).join('/'));
    const name = ps.at(-1);
    try { return { kind: 'file', h: await parent.getFileHandle(name) }; } catch { /* not a file */ }
    try { return { kind: 'directory', h: await parent.getDirectoryHandle(name) }; } catch { return null; }
  }
  return {
    name: 'opfs', persistent: true,
    async stat(p) { const x = await handle(p).catch(() => null); if (!x) return null; if (x.kind === 'directory') return { kind: 'dir', size: 0, modified: 0 }; const f = await x.h.getFile(); return { kind: 'file', size: f.size, modified: f.lastModified }; },
    async ls(dir) {
      const d = await dirHandle(dir); const out = [];
      for await (const [name, h] of d.entries()) {
        if (h.kind === 'file') { const f = await h.getFile(); out.push({ name, kind: 'file', size: f.size, modified: f.lastModified }); }
        else out.push({ name, kind: 'dir', size: 0, modified: 0 });
      }
      return out;
    },
    async mkdir(p) { await dirHandle(p, true); },
    async read(p) { const x = await handle(p); if (x?.kind !== 'file') throw new Error('No such file: ' + p); return x.h.getFile(); },
    async write(p, blob) {
      const d = await dirHandle(dirname(p)); const fh = await d.getFileHandle(basename(p), { create: true });
      const w = await fh.createWritable(); await w.write(blob); await w.close();
    },
    async rm(p) { const ps = parts(p); const parent = await dirHandle('/' + ps.slice(0, -1).join('/')); await parent.removeEntry(ps.at(-1), { recursive: true }); },
  };
}

// ---------- VFS on top of a backend ----------
export function createVFS(backend) {
  const listeners = new Set();
  const changed = (what, path) => listeners.forEach(f => f(what, path));
  const toBlob = data => (data instanceof Blob ? data : new Blob([data], { type: 'text/plain' }));

  async function list(dir, { hidden = false } = {}) {
    const d = normalize(dir);
    return (await backend.ls(d)).filter(e => hidden || !e.name.startsWith('.'))
      .map(e => ({ ...e, path: join(d, e.name), type: typeOf(e.name, e.kind === 'dir') }));
  }
  async function exists(p) { return !!(await backend.stat(p)); }
  async function uniquePath(p) {
    if (!(await exists(p))) return normalize(p);
    const dir = dirname(p), name = basename(p), ext = extOf(name), stem = ext ? name.slice(0, -(ext.length + 1)) : name;
    for (let i = 2; ; i++) { const q = join(dir, `${stem} ${i}${ext ? '.' + ext : ''}`); if (!(await exists(q))) return q; }
  }
  async function copyTree(from, to) {
    const st = await backend.stat(from);
    if (!st) throw new Error('Not found: ' + from);
    if (st.kind === 'file') return backend.write(to, await backend.read(from));
    await backend.mkdir(to);
    for (const e of await backend.ls(from)) await copyTree(join(from, e.name), join(to, e.name));
  }
  async function trashMeta() { try { return JSON.parse(await (await backend.read(TRASH_META)).text()); } catch { return {}; } }
  async function saveTrashMeta(m) { await backend.mkdir(TRASH); await backend.write(TRASH_META, toBlob(JSON.stringify(m))); }

  const api = {
    backend: backend.name, persistent: backend.persistent,
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    list, exists,
    stat: async p => { const s = await backend.stat(p); return s && { ...s, path: normalize(p), name: basename(p), type: typeOf(basename(p), s.kind === 'dir') }; },
    readText: async p => (await backend.read(p)).text(),
    readBlob: p => backend.read(p),
    async write(p, data, { overwrite = true } = {}) {
      validName(basename(p));
      const target = overwrite ? normalize(p) : await uniquePath(p);
      await backend.write(target, toBlob(data)); changed('write', target); return target;
    },
    async mkdir(p) { validName(basename(p)); const t = await uniquePath(p); await backend.mkdir(t); changed('mkdir', t); return t; },
    async rename(p, newName) {
      const n = validName(newName), to = join(dirname(p), n);
      if (normalize(p) === to) return to;
      if (await exists(to)) throw new Error(`“${n}” already exists here.`);
      await copyTree(normalize(p), to); await backend.rm(p); changed('rename', to); return to;
    },
    async move(p, dir) {
      const from = normalize(p), d = normalize(dir);
      if (d === from || d.startsWith(from + '/')) throw new Error('A folder can’t be moved into itself.');
      if (dirname(from) === d) return from;
      const to = await uniquePath(join(d, basename(from)));
      await copyTree(from, to); await backend.rm(from); changed('move', to); return to;
    },
    async duplicate(p) { const to = await uniquePath(p); await copyTree(normalize(p), to); changed('copy', to); return to; },
    /** Safe delete: move to Trash and remember where it came from. */
    async trash(p) {
      const from = normalize(p);
      if (from === '/' || from === TRASH || from.startsWith(TRASH + '/')) throw new Error('That can’t be moved to the Trash.');
      await backend.mkdir(TRASH);
      const to = await uniquePath(join(TRASH, basename(from)));
      await copyTree(from, to); await backend.rm(from);
      const m = await trashMeta(); m[basename(to)] = { from, deleted: Date.now() }; await saveTrashMeta(m);
      changed('trash', to); return to;
    },
    async trashList() {
      if (!(await exists(TRASH))) return [];
      const m = await trashMeta();
      return (await list(TRASH)).map(e => ({ ...e, from: m[e.name]?.from ?? '/' + e.name, deleted: m[e.name]?.deleted ?? e.modified }));
    },
    async restore(name) {
      const m = await trashMeta(), info = m[name];
      const origin = info?.from ?? '/Documents/' + name;
      await backend.mkdir(dirname(origin));
      const to = await uniquePath(origin);
      await copyTree(join(TRASH, name), to); await backend.rm(join(TRASH, name));
      delete m[name]; await saveTrashMeta(m); changed('restore', to); return to;
    },
    /** Permanent. Callers must confirm with the user first. */
    async emptyTrash() { if (await exists(TRASH)) await backend.rm(TRASH); changed('empty', TRASH); },
    async deleteForever(name) { await backend.rm(join(TRASH, name)); const m = await trashMeta(); delete m[name]; await saveTrashMeta(m); changed('empty', name); },
    /** Every file under a folder (for indexing). Skips Trash and dot-files. */
    async walk(dir = '/', out = []) {
      for (const e of await list(dir)) { if (e.kind === 'dir') await api.walk(e.path, out); else out.push(e); }
      return out;
    },
    async usage() { const files = await api.walk('/'); return { files: files.length, bytes: files.reduce((n, f) => n + f.size, 0) }; },
    async ensureHome() { for (const d of HOME_DIRS) if (!(await exists('/' + d))) await backend.mkdir('/' + d); },
  };
  return api;
}

/** First-run sample files (clearly written by YUKI, owned by the user, deletable). */
export async function seedHome(vfs) {
  await vfs.ensureHome();
  const files = {
    '/Notes/Welcome to YUKI.md': '# Welcome to YUKI\n\nThis note lives in your **Notes** folder — open it in Files, Terminal or Notes.\n\n- Press **Ctrl K** to find anything\n- **Alt 1–5** switches spaces\n- **Alt S** turns on Silent Mode\n\nSilence is a feature.',
    '/Notes/Ideas.md': '# Ideas\n\n- A wallpaper series drawn with one brush stroke each\n- Daily Brief that fits on one screen\n- Keyboard-first everything',
    '/Documents/Project plan.md': '# Project plan\n\n## Stage 3\nApps: Files, Notes, Calendar, Tasks, Terminal.\n\n## Stage 4\nMemory Lane, Yuki Assist, workflows.\n\nReview on Friday.',
    '/Documents/Reading list.txt': 'Reading list\n\n1. The Design of Everyday Things\n2. Thinking in Systems\n3. A Pattern Language',
    '/Documents/Budget.csv': 'Item,Amount\nRent,1200\nGroceries,320\nTransport,90\nBooks,45',
    '/Pictures/Enso sketch.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#050505"/><path d="M60 40 A70 70 0 1 0 150 60" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round"/><path d="M30 170 L175 25" stroke="#fff" stroke-width="2"/></svg>',
  };
  for (const [p, t] of Object.entries(files)) if (!(await vfs.exists(p))) await vfs.write(p, new Blob([t], { type: p.endsWith('.svg') ? 'image/svg+xml' : 'text/plain' }));
}
