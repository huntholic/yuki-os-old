// Memory Lane — find files by what you remember: type, time, words. Pure and offline.
// "the pdf I edited yesterday", "notes from last week about budget", "photos this month".

const TYPE_WORDS = {
  pdf: ['pdf', 'pdfs'], doc: ['doc', 'docs', 'document', 'documents', 'word'], sheet: ['sheet', 'sheets', 'spreadsheet', 'spreadsheets', 'csv', 'excel'],
  slides: ['slides', 'presentation', 'deck'], image: ['image', 'images', 'photo', 'photos', 'picture', 'pictures', 'screenshot', 'screenshots', 'png', 'jpg'],
  audio: ['audio', 'song', 'songs', 'music', 'track', 'mp3'], video: ['video', 'videos', 'clip', 'clips', 'movie', 'mp4'],
  code: ['code', 'script', 'scripts', 'source'], text: ['note', 'notes', 'text', 'txt', 'markdown', 'md'], archive: ['zip', 'archive', 'archives'],
};
const STOP = new Set('the a an i my me from on in at of to that which with about file files was were is it this those these opened edited made saved wrote downloaded find show open get latest recent last newest new and or for'.split(' '));
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAY = 86400000;
const startOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * @param {string} q
 * @param {Date} now
 * @returns {{types:string[], from:number|null, to:number|null, words:string[], labels:string[], newest:boolean}}
 */
export function parse(q, now = new Date()) {
  let s = ` ${String(q).toLowerCase().replace(/[“”"'?!.,]/g, ' ')} `;
  const labels = [], types = [];
  let from = null, to = null, newest = false;
  const today = startOf(now);
  const range = (a, b, label) => { from = a; to = b; labels.push(label); };
  const take = re => { const m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };

  if (take(/\b(latest|newest|most recent|last one)\b/)) { newest = true; labels.push('Newest first'); }
  if (take(/\btoday\b/)) range(today, today + DAY, 'Today');
  else if (take(/\byesterday\b/)) range(today - DAY, today, 'Yesterday');
  else if (take(/\bthis week\b/)) { const d = (now.getDay() + 6) % 7; range(today - d * DAY, today + DAY, 'This week'); }
  else if (take(/\blast week\b/)) { const d = (now.getDay() + 6) % 7; range(today - (d + 7) * DAY, today - d * DAY, 'Last week'); }
  else if (take(/\bthis month\b/)) range(new Date(now.getFullYear(), now.getMonth(), 1).getTime(), today + DAY, 'This month');
  else if (take(/\blast month\b/)) range(new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime(), 'Last month');
  else {
    const m = take(/\b(?:last |past )?(\d+) days?( ago)?\b/);
    if (m) { const n = +m[1]; m[2] ? range(today - n * DAY, today - (n - 1) * DAY, `${n} days ago`) : range(today - n * DAY, today + DAY, `Last ${n} days`); }
    else {
      const dm = take(new RegExp(`\\b(?:on |last )?(${DAYS.join('|')})\\b`));
      if (dm) { const want = DAYS.indexOf(dm[1]); let back = (now.getDay() - want + 7) % 7; if (back === 0) back = 7; range(today - back * DAY, today - (back - 1) * DAY, dm[1][0].toUpperCase() + dm[1].slice(1)); }
      else {
        const mm = take(new RegExp(`\\b(?:in )?(${MONTHS.join('|')})\\b`));
        if (mm) { const mi = MONTHS.indexOf(mm[1]); const y = mi > now.getMonth() ? now.getFullYear() - 1 : now.getFullYear(); range(new Date(y, mi, 1).getTime(), new Date(y, mi + 1, 1).getTime(), mm[1][0].toUpperCase() + mm[1].slice(1)); }
      }
    }
  }
  for (const [t, ws] of Object.entries(TYPE_WORDS)) {
    if (ws.some(w => new RegExp(`\\b${w}\\b`).test(s))) { types.push(t); for (const w of ws) s = s.replace(new RegExp(`\\b${w}\\b`, 'g'), ' '); }
  }
  types.forEach(t => labels.push(t === 'text' ? 'Notes & text' : t[0].toUpperCase() + t.slice(1)));
  const words = s.split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
  if (words.length) labels.push(`About “${words.join(' ')}”`);
  return { types, from, to, words, labels, newest };
}

/**
 * Score an index entry against a parsed query. -1 = excluded.
 * @param {{name:string, path:string, type:string, modified:number, text?:string}} e
 */
export function score(e, p) {
  if (p.types.length && !p.types.includes(e.type)) return -1;
  if (p.from != null && (e.modified < p.from || e.modified >= p.to)) return -1;
  let s = 1;
  if (p.words.length) {
    const name = e.name.toLowerCase(), path = e.path.toLowerCase(), text = (e.text ?? '').toLowerCase();
    let hit = 0;
    for (const w of p.words) {
      if (name.includes(w)) { s += 10; hit++; }
      else if (path.includes(w)) { s += 5; hit++; }
      else if (text.includes(w)) { s += 3; hit++; }
    }
    if (!hit) return -1;
    s += hit === p.words.length ? 10 : 0;
  }
  return s;
}

export function search(q, entries, now = new Date()) {
  const p = parse(q, now);
  const res = entries.map(e => ({ e, s: score(e, p) })).filter(r => r.s >= 0);
  res.sort((a, b) => (p.newest || !p.words.length ? b.e.modified - a.e.modified : b.s - a.s || b.e.modified - a.e.modified));
  return { parsed: p, results: res.map(r => r.e) };
}

/** A query "looks like" Memory Lane if it mentions a file type or a time. */
export const looksLikeFileQuery = q => { const p = parse(q); return p.types.length > 0 || p.from != null || /\b(file|files|document|pdf|photo|note)s?\b/i.test(q); };
