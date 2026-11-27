// Yuki Assist — local intent engine. No language model: a fixed, inspectable grammar.
// Every intent declares the permission scope it needs; the shell asks before using it.

export const SCOPES = {
  files: 'Read your files', notes: 'Create and edit notes', calendar: 'Add calendar events', tasks: 'Add tasks',
  settings: 'Change settings', spaces: 'Switch spaces', apps: 'Open apps', timers: 'Start timers',
};

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Parse "tomorrow at 3pm", "today 15:30", "on friday at 10", "next monday" → {date:'YYYY-MM-DD', time:'HH:MM'|''} */
export function parseWhen(s, now = new Date()) {
  const t = s.toLowerCase();
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate()), found = false;
  if (/\btomorrow\b/.test(t)) { d.setDate(d.getDate() + 1); found = true; }
  else if (/\btoday\b|\btonight\b/.test(t)) found = true;
  else {
    const m = t.match(new RegExp(`\\b(next )?(${DAYS.join('|')})\\b`));
    if (m) { let add = (DAYS.indexOf(m[2]) - d.getDay() + 7) % 7; if (add === 0 || m[1]) add += add === 0 ? 7 : 0; d.setDate(d.getDate() + add); found = true; }
    const dm = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (!m && dm) { d = new Date(dm[3] ? (+dm[3] < 100 ? 2000 + +dm[3] : +dm[3]) : now.getFullYear(), +dm[2] - 1, +dm[1]); found = true; }
  }
  let time = '';
  const tm = t.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || t.match(/\bat\s*(\d{1,2})(?::(\d{2}))?\b/) || t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (tm) {
    let h = +tm[1]; const mi = tm[2] ? +tm[2] : 0, ap = tm[3];
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    if (h < 24 && mi < 60) { time = `${pad(h)}:${pad(mi)}`; found = true; }
  }
  if (/\btonight\b/.test(t) && !time) time = '20:00';
  return found ? { date: ymd(d), time } : null;
}

const clean = s => s.replace(/\s+/g, ' ').trim().replace(/^["“']|["”']$/g, '');
const strip = (s, re) => clean(s.replace(re, ' '));

/**
 * @returns {{intent:string, args:any, scope:string|null, destructive?:boolean}}
 */
export function parseIntent(input, ctx = {}) {
  const raw = clean(String(input));
  const s = raw.toLowerCase();
  const apps = ctx.apps ?? {}, spaces = ctx.spaces ?? [];
  if (!s) return { intent: 'empty', args: {}, scope: null };

  if (/^(hi|hello|hey|namaste)\b/.test(s)) return { intent: 'greet', args: {}, scope: null };
  if (/^(help|what can you do|\?)/.test(s)) return { intent: 'help', args: {}, scope: null };

  let m = s.match(/^(?:turn |switch )?(on|off|enable|disable|start|stop)\s+(silent( mode)?|do not disturb|dnd|focus mode|night light)$/) || s.match(/^(silent|night light)\s+(on|off)$/);
  if (m) {
    const what = /night/.test(s) ? 'night' : 'silent';
    const on = /\b(on|enable|start)\b/.test(s);
    return { intent: 'toggle', args: { what, on }, scope: 'settings' };
  }
  m = s.match(/^(?:switch|go|move|change)\s+(?:to\s+)?(?:the\s+)?(.+?)(?:\s+space)?$/);
  if (m) { const sp = spaces.find(x => x.name.toLowerCase() === m[1].trim()); if (sp) return { intent: 'space', args: { id: sp.id, name: sp.name }, scope: 'spaces' }; }

  m = s.match(/^(?:open|launch|start|show)\s+(?:the\s+)?(.+?)(?:\s+app)?$/);
  if (m) { const id = Object.keys(apps).find(k => apps[k].name.toLowerCase() === m[1] || k === m[1]); if (id) return { intent: 'open', args: { id }, scope: 'apps' }; }

  m = s.match(/^(?:set a |start a )?(?:timer|countdown)(?: for)?\s+(\d+(?:\.\d+)?)\s*(s|sec|seconds?|m|min|minutes?|h|hours?)?$/) || s.match(/^remind me in\s+(\d+(?:\.\d+)?)\s*(s|sec|seconds?|m|min|minutes?|h|hours?)(?:\s+to\s+(.+))?$/);
  if (m) { const u = (m[2] ?? 'm')[0]; const ms = +m[1] * (u === 's' ? 1000 : u === 'h' ? 3600000 : 60000); return { intent: 'timer', args: { ms, label: m[3] ? clean(raw.split(/ to /i).slice(1).join(' to ')) : 'Timer' }, scope: 'timers' }; }

  m = raw.match(/^(?:new note|note|write down|jot down|take a note)[:\s]+(.+)$/i);
  if (m) return { intent: 'note', args: { text: clean(m[1]) }, scope: 'notes' };

  m = raw.match(/^(?:add (?:a )?task|todo|to-do|remind me to)[:\s]+(.+?)(?:\s+(?:to|in)\s+(?:the\s+)?(\w+)(?:\s+space)?)?$/i);
  if (m) {
    const sp = m[2] && spaces.find(x => x.name.toLowerCase() === m[2].toLowerCase());
    return { intent: 'task', args: { text: clean(sp ? m[1] : m[0].replace(/^(?:add (?:a )?task|todo|to-do|remind me to)[:\s]+/i, '')), space: sp?.id ?? null }, scope: 'tasks' };
  }

  m = raw.match(/^(?:schedule|add (?:an? )?(?:event|meeting)|book|meeting|event)[:\s]+(.+)$/i);
  if (m) {
    const when = parseWhen(m[1], ctx.now);
    const title = clean(m[1].replace(/\b(tomorrow|today|tonight|next|on|at|this)\b/gi, ' ').replace(new RegExp(`\\b(${DAYS.join('|')})\\b`, 'gi'), ' ').replace(/\b\d{1,2}(:\d{2})?\s*(am|pm)?\b/gi, ' ').replace(/\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, ' ')) || 'Event';
    return { intent: 'event', args: { title: title[0].toUpperCase() + title.slice(1), ...(when ?? { date: ymd(ctx.now ?? new Date()), time: '' }) }, scope: 'calendar' };
  }

  m = s.match(/^(?:find|search( for)?|where is|show me|look for|open my)\s+(.+)$/);
  if (m) return { intent: 'find', args: { query: clean(raw.slice(raw.toLowerCase().indexOf(m[2]))) }, scope: 'files' };

  m = s.match(/^summari[sz]e\s+(?:the\s+|my\s+)?(?:note\s+)?(.+)$/);
  if (m) return { intent: 'summarize', args: { query: m[1] }, scope: 'files' };

  m = s.match(/^(?:what is|what's|what does|explain|how do i|how to)\s+(.+?)\??$/);
  if (m) return { intent: 'explain', args: { topic: m[1] }, scope: null };

  if (/^(delete|remove|erase|empty)\b/.test(s)) return { intent: 'refuse-destructive', args: {}, scope: null, destructive: true };

  return { intent: 'unknown', args: { text: raw }, scope: null };
}

/** Extractive summary: picks the most representative sentences. Honest — no generation. */
export function summarize(text, max = 3) {
  const sentences = String(text).replace(/[#*_>`-]+/g, ' ').split(/(?<=[.!?])\s+|\n+/).map(x => x.trim()).filter(x => x.split(' ').length >= 3);
  if (sentences.length <= max) return sentences;
  const freq = {};
  for (const w of text.toLowerCase().match(/[a-z]{4,}/g) ?? []) freq[w] = (freq[w] ?? 0) + 1;
  const scored = sentences.map((s, i) => ({ s, i, v: (s.toLowerCase().match(/[a-z]{4,}/g) ?? []).reduce((n, w) => n + (freq[w] ?? 0), 0) / Math.sqrt(s.length) }));
  return scored.sort((a, b) => b.v - a.v).slice(0, max).sort((a, b) => a.i - b.i).map(x => x.s);
}
