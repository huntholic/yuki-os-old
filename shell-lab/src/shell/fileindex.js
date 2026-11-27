// Memory Lane index over the VFS. Content of text files is indexed only with the user's consent.
import { TEXT_TYPES } from '../core/vfs.js';
import { search as mlSearch } from '../core/memorylane.js';

export function createFileIndex({ vfs, store }) {
  let entries = [], ready = null, timer = null;
  async function rebuild() {
    const withText = store.get('memoryLane.content') === true;
    const files = await vfs.walk('/');
    entries = await Promise.all(files.map(async f => {
      if (withText && TEXT_TYPES.has(f.type) && f.size < 200_000) { try { return { ...f, text: (await vfs.readText(f.path)).slice(0, 20000) }; } catch { /* unreadable */ } }
      return f;
    }));
    return entries;
  }
  const refresh = () => { clearTimeout(timer); timer = setTimeout(() => (ready = rebuild()), 120); };
  vfs.onChange(refresh);
  store.subscribe(p => { if (p.startsWith('memoryLane') || p === '*') refresh(); });
  ready = rebuild();
  return {
    ready: () => ready,
    all: () => entries,
    recent: (n = 10) => [...entries].sort((a, b) => b.modified - a.modified).slice(0, n),
    search: q => mlSearch(q, entries),
    refresh,
  };
}
