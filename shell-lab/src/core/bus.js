// Tiny typed-by-convention event bus. Event names: 'win:open', 'win:close', 'win:focus', 'win:change', 'lock', 'unlock'.
export function createBus() {
  const map = new Map();
  return {
    on(name, fn) { if (!map.has(name)) map.set(name, new Set()); map.get(name).add(fn); return () => map.get(name).delete(fn); },
    emit(name, payload) {
      for (const fn of map.get(name) ?? []) {
        try { fn(payload); } catch (e) { console.error(`[yuki] listener for ${name} failed`, e); }
      }
    },
  };
}
