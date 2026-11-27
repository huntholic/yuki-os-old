// Yuki Assist — optional, local, permission-gated helper. No language model in this build:
// it understands a fixed set of requests (core/intents.js), asks before acting, and logs every action.
import { $, esc, hhmm } from '../core/dom.js';
import { ic } from '../core/icons.js';
import { announce } from '../core/a11y.js';
import { parseIntent, summarize, SCOPES } from '../core/intents.js';
import { evaluate, looksLikeMath, format } from '../core/calc.js';
import { convert, formatConversion } from '../core/units.js';
import { fmtDuration } from '../core/command.js';

const TOPICS = {
  'silent mode': 'Silent Mode sends notifications quietly to the Notification Center instead of showing banners. Urgent ones can still break through — you choose in Settings → Notifications. Shortcut: Alt S.',
  'spaces': 'Spaces (Yuki Flow) keep separate desktops for Work, Study, Creative, Gaming and Personal. Each remembers its windows, wallpaper, widgets, tasks and Silent Mode. Switching never closes anything. Alt 1–9.',
  'memory lane': 'Memory Lane finds files by what you remember: a type (pdf, photos), a time (yesterday, last week) and words. Reading inside files needs your permission.',
  'quick panel': 'The Quick Panel (Alt Q) holds Silent Mode, theme, night light, brightness and volume. Wi-Fi, Bluetooth and power arrive with the native build.',
  'quiet hours': 'Quiet hours turn on Silent Mode by themselves during a time range you choose, every day. Settings → Notifications.',
  'yuki command': 'Yuki Command (Ctrl K) finds apps, settings, spaces and files, does maths and unit conversions, starts timers and runs workflows — offline.',
  'workflows': 'Workflows run several steps at once, like “switch to Study, Silent on, 25-minute timer”. Make your own in Settings → Workflows.',
  'trash': 'Deleting in YUKI moves things to the Trash first. Restore them from Files → Trash. Only “Empty Trash” deletes forever, and it asks first.',
  'privacy': 'YUKI keeps your data on this device. Settings → Privacy shows exactly what is stored and lets you reset it. Assist asks before using any permission.',
};

export function assistApp(ctx) {
  return {
    name: 'Yuki Assist', icon: 'assist', w: 560, h: 620,
    mount(body) {
      const { store, vfs, flow, apps } = ctx;
      body.innerHTML = `<div class="assist">
        <div class="ahead"><span class="tag">${ic('shield')} Runs on this device</span><span class="faint" style="font-size:var(--t-xs)">No language model in this build — Assist understands a fixed set of requests. Type “help”.</span></div>
        <div class="msgs" id="aMsgs" role="log" aria-live="polite" aria-label="Conversation"></div>
        <div class="sugg" id="aSugg"></div>
        <form class="row" id="aForm" style="padding:10px 12px;gap:8px;border-top:1px solid var(--line)"><input class="field" id="aIn" placeholder="Ask, e.g. “schedule review tomorrow at 3pm”" aria-label="Message to Yuki Assist" autocomplete="off"><button class="btn pri">Send</button></form></div>`;
      const msgs = $('#aMsgs', body), input = $('#aIn', body);
      const say = (html, who = 'ai') => { const d = document.createElement('div'); d.className = 'm ' + who; d.innerHTML = html; msgs.append(d); msgs.scrollTop = 1e9; return d; };
      const log = (text, scope) => store.set('assist.log', [{ time: Date.now(), text, scope }, ...store.get('assist.log')].slice(0, 50));
      const SUGG = ['schedule design review tomorrow at 3pm', 'note: call the bank on Monday', 'find notes about wallpaper', 'turn on silent mode', 'add task revise chapter 3 to study', 'what is memory lane?'];
      $('#aSugg', body).innerHTML = SUGG.map(s => `<button class="btn sm ghost" data-s="${esc(s)}">${esc(s)}</button>`).join('');
      $('#aSugg', body).onclick = e => { const b = e.target.closest('[data-s]'); if (b) { input.value = b.dataset.s; $('#aForm', body).requestSubmit(); } };
      say('Hi — I can open apps, switch spaces, find files, write notes, add tasks and events, start timers, do maths and explain YUKI features. I always ask before using a permission.');

      function ask(scope) {
        const p = store.get('assist.perms')[scope];
        if (p === 'allow') return Promise.resolve(true);
        if (p === 'deny') { say(`You’ve turned off “${esc(SCOPES[scope])}” for Assist. Change it in Settings → Yuki Assist.`); return Promise.resolve(false); }
        return new Promise(res => {
          const card = say(`<div class="perm"><b>${ic('shield')} Allow Yuki Assist to: ${esc(SCOPES[scope])}?</b><div class="row" style="gap:6px;flex-wrap:wrap;min-height:0;margin-top:8px"><button class="btn sm pri" data-a="once">Allow once</button><button class="btn sm" data-a="always">Always allow</button><button class="btn sm" data-a="deny">Don’t allow</button></div></div>`);
          card.querySelector('[data-a=once]').focus();
          card.onclick = e => {
            const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
            card.querySelectorAll('button').forEach(b => (b.disabled = true));
            if (a === 'always') store.set('assist.perms', { ...store.get('assist.perms'), [scope]: 'allow' });
            if (a === 'deny') { store.set('assist.perms', { ...store.get('assist.perms'), [scope]: 'deny' }); say('Okay — I won’t do that.'); }
            res(a !== 'deny');
            input.focus();
          };
        });
      }

      async function handle(text) {
        say(esc(text), 'me');
        if (looksLikeMath(text)) { try { return say(`= <b>${esc(format(evaluate(text)))}</b>`); } catch { /* fall through */ } }
        const conv = convert(text); if (conv) return say(esc(formatConversion(conv)));
        const it = parseIntent(text, { apps, spaces: flow.spaces(), now: new Date() });
        if (it.scope && !(await ask(it.scope))) return;
        const a = it.args;
        switch (it.intent) {
          case 'greet': return say('Hello! What would you like to do?');
          case 'help': return say(`I understand:<ul class="tight"><li>open <i>app</i> · switch to <i>space</i></li><li>turn on/off silent mode · night light on/off</li><li>timer 10 min · remind me in 5 min to stretch</li><li>note: <i>text</i> · add task <i>text</i> to <i>space</i></li><li>schedule <i>title</i> tomorrow at 3pm</li><li>find <i>what you remember</i> · summarise <i>note name</i></li><li>what is <i>silent mode / spaces / memory lane / trash / privacy</i>?</li><li>maths (12*8) and units (10 km to mi)</li></ul>`);
          case 'toggle':
            if (a.what === 'silent') store.set('notifications.silent', a.on); else store.set('quick.nightLight', a.on);
            log(`${a.what === 'silent' ? 'Silent Mode' : 'Night light'} ${a.on ? 'on' : 'off'}`, 'settings');
            return say(`${a.what === 'silent' ? 'Silent Mode' : 'Night light'} is ${a.on ? 'on' : 'off'}.`);
          case 'space': flow.switchTo(a.id); log(`Switched to ${a.name}`, 'spaces'); return say(`Switched to <b>${esc(a.name)}</b>.`);
          case 'open': ctx.openApp(a.id); log(`Opened ${apps[a.id].name}`, 'apps'); return say(`Opened ${esc(apps[a.id].name)}.`);
          case 'timer': ctx.startTimer({ ms: a.ms, label: a.label }); log(`Timer ${fmtDuration(a.ms)}`, 'timers'); return say(`Timer set for ${fmtDuration(a.ms)}. I’ll notify you.`);
          case 'note': {
            const title = a.text.split(/\s+/).slice(0, 6).join(' ').replace(/[\\/]/g, '-');
            const p = await vfs.write(`/Notes/${title}.md`, `# ${title}\n\n${a.text}\n`, { overwrite: false });
            log(`Created note ${p}`, 'notes');
            const d = say(`Saved a note in <b>Notes</b>. <button class="btn sm" data-open>Open it</button>`); d.querySelector('[data-open]').onclick = () => ctx.openFile(p); return;
          }
          case 'task': {
            const sp = flow.spaces().find(s => s.id === a.space) ?? flow.current();
            flow.updateSpace(sp.id, { tasks: [...sp.tasks, { id: 't' + Date.now(), text: a.text, done: false }] });
            log(`Task “${a.text}” → ${sp.name}`, 'tasks'); return say(`Added to <b>${esc(sp.name)}</b> tasks: ${esc(a.text)}`);
          }
          case 'event': {
            store.set('events', [...store.get('events'), { id: 'e' + Date.now(), title: a.title, date: a.date, time: a.time, dur: 60, note: '' }]);
            log(`Event “${a.title}” ${a.date} ${a.time}`, 'calendar');
            const d = say(`Added <b>${esc(a.title)}</b> on ${esc(new Date(a.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))}${a.time ? ' at ' + a.time : ''}. <button class="btn sm" data-open>Calendar</button>`);
            d.querySelector('[data-open]').onclick = () => ctx.openApp('calendar'); return;
          }
          case 'find': {
            await ctx.index.ready(); const r = ctx.index.search(a.query);
            log(`Searched files: ${a.query}`, 'files');
            if (!r.results.length) return say(`I couldn’t find anything for “${esc(a.query)}”. ${r.parsed.labels.length ? `(I looked for: ${esc(r.parsed.labels.join(', '))})` : ''}`);
            const d = say(`Found ${r.results.length}${r.parsed.labels.length ? ` · <span class="faint">${esc(r.parsed.labels.join(' · '))}</span>` : ''}:<div class="list" style="margin-top:6px">${r.results.slice(0, 5).map((f, i) => `<button class="item" data-f="${i}">${esc(f.name)}<small>${esc(f.path.split('/').slice(0, -1).join('/') || '/')}</small></button>`).join('')}</div>`);
            d.querySelectorAll('[data-f]').forEach(b => (b.onclick = () => ctx.openFile(r.results[+b.dataset.f].path))); return;
          }
          case 'summarize': {
            await ctx.index.ready(); const f = ctx.index.search(a.query).results.find(x => /\.(md|txt)$/.test(x.name));
            if (!f) return say(`I couldn’t find a note matching “${esc(a.query)}”.`);
            const pts = summarize(await vfs.readText(f.path), 3); log(`Summarised ${f.path}`, 'files');
            return say(`Key sentences from <b>${esc(f.name)}</b> <span class="faint">(extracted, not rewritten)</span>:<ul class="tight">${pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`);
          }
          case 'explain': { const k = Object.keys(TOPICS).find(t => a.topic.includes(t) || t.includes(a.topic)); return say(k ? esc(TOPICS[k]) : `I don’t have notes on “${esc(a.topic)}” yet. Try: ${Object.keys(TOPICS).join(', ')}.`); }
          case 'refuse-destructive': return say('I don’t delete things on request. Use Files → Move to Trash — you can always restore from there.');
          default: return say('I didn’t understand that yet. Type <b>help</b> to see what I can do — I’m a fixed set of local commands, not a chatbot.');
        }
      }
      $('#aForm', body).onsubmit = e => { e.preventDefault(); const t = input.value.trim(); if (!t) return; input.value = ''; handle(t).catch(err => say('Something went wrong: ' + esc(err.message))); };
      setTimeout(() => input.focus(), 60);
      return {};
    },
  };
}
