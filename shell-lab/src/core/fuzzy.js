// Fuzzy matching for Yuki Command. Pure; tested in tests/unit/fuzzy.test.mjs.
// Score tiers: exact (1000) > prefix (800) > word-start (600) > substring (400) > subsequence (≤200). -1 = no match.

const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

export function score(query, text) {
  const q = norm(query).trim();
  const t = norm(text);
  if (!q) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 800 - (t.length - q.length);
  const words = t.split(/[\s\-_/.]+/);
  if (words.some(w => w.startsWith(q))) return 600 - t.indexOf(q);
  const i = t.indexOf(q);
  if (i >= 0) return 400 - i;
  // subsequence with gap penalty
  let ti = 0, gaps = 0, last = -1;
  for (const ch of q) {
    const j = t.indexOf(ch, ti);
    if (j < 0) return -1;
    if (last >= 0) gaps += j - last - 1;
    last = j; ti = j + 1;
  }
  return Math.max(1, 200 - gaps * 5);
}

/**
 * Rank items by the best score across their searchable fields.
 * @template T
 * @param {string} query
 * @param {T[]} items
 * @param {(item:T)=>string[]} fields
 */
export function rank(query, items, fields) {
  return items
    .map((item, i) => ({ item, i, s: Math.max(...fields(item).map(f => score(query, f))) }))
    .filter(r => r.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map(r => r.item);
}
