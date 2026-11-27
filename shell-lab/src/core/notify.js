// Notification policy (pure). The shell's notification service and the future native daemon share these rules.

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];
export const PERMS = ['allow', 'center', 'off']; // allow = banner + center · center = quietly into the center · off = dropped

/** "HH:MM" → minutes since midnight */
export const toMin = hm => { const [h, m] = String(hm).split(':').map(Number); return ((h || 0) % 24) * 60 + ((m || 0) % 60); };

/** Is `date` inside quiet hours? Handles ranges that cross midnight (22:00 → 07:00). */
export function inQuietHours(date, quiet) {
  if (!quiet?.enabled) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  const s = toMin(quiet.start), e = toMin(quiet.end);
  if (s === e) return false;
  return s < e ? now >= s && now < e : now >= s || now < e;
}

/**
 * Decide how a notification is delivered.
 * @param {{app:string, priority:string}} n
 * @param {{silent:boolean, allowUrgent:boolean, quiet:any, perms:Record<string,string>, now:Date}} ctx
 * @returns {'banner'|'center'|'drop'}
 */
export function decide(n, ctx) {
  const perm = ctx.perms?.[n.app] ?? 'allow';
  if (perm === 'off') return 'drop';
  if (perm === 'center') return 'center';
  const hushed = ctx.silent || inQuietHours(ctx.now, ctx.quiet);
  if (!hushed) return n.priority === 'low' ? 'center' : 'banner';
  return n.priority === 'urgent' && ctx.allowUrgent ? 'banner' : 'center';
}

/** Group notifications by app, newest group first, newest item first. */
export function group(list) {
  const map = new Map();
  for (const n of [...list].sort((a, b) => b.time - a.time)) {
    if (!map.has(n.app)) map.set(n.app, []);
    map.get(n.app).push(n);
  }
  return [...map.entries()].map(([app, items]) => ({ app, items, unread: items.filter(i => !i.read).length }));
}

export function validate(n) {
  if (!n || typeof n.title !== 'string' || !n.title.trim()) throw new TypeError('notification needs a title');
  return {
    app: String(n.app || 'system'),
    title: n.title.trim().slice(0, 120),
    body: String(n.body ?? '').slice(0, 400),
    priority: PRIORITIES.includes(n.priority) ? n.priority : 'normal',
  };
}
