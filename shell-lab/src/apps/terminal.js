// Yuki Terminal — a real shell over the YUKI file system and shell services (not a system shell).
import { $, esc } from '../core/dom.js';
import { normalize, join, dirname, basename, TYPE_LABEL } from '../core/vfs.js';
import { evaluate, format } from '../core/calc.js';
import { convert, formatConversion } from '../core/units.js';
import { fmtSize } from './files.js';

const HELP = [
  ['help', 'Show this list'], ['ls [path]', 'List a folder (-l for details)'], ['cd <path>', 'Change folder'], ['pwd', 'Print current folder'],
  ['cat <file>', 'Print a file'], ['echo <text> [> file]', 'Print text, or write it to a file (>> appends)'], ['touch <file>', 'Create an empty file'],
  ['mkdir <name>', 'Create a folder'], ['mv <from> <to-folder>', 'Move'], ['cp <file>', 'Duplicate'], ['rm <path>', 'Move to Trash (safe)'], ['trash', 'List the Trash'],
  ['find <words>', 'Memory Lane search, e.g. find pdf from last week'], ['open <file|app>', 'Open with the right app'], ['space <name>', 'Switch space'],
  ['silent on|off', 'Silent Mode'], ['theme dark|light', 'Theme'], ['notify <text>', 'Send yourself a notification'], ['calc <expr>', 'Calculate'], ['conv <n unit to unit>', 'Convert units'],
  ['date', 'Date and time'], ['whoami', 'Current user'], ['uname', 'System info'], ['neofetch', 'About this system'], ['history', 'Command history'], ['clear', 'Clear the screen (Ctrl L)'],
];

export function terminalApp(ctx) {
  return {
    name: 'Terminal', icon: 'terminal', w: 760, h: 500,
    mount(body) {
      const { vfs, store, flow } = ctx;
      let cwd = '/', hist = [], hi = -1;
      body.innerHTML = `<div class="term" role="log" aria-live="polite" aria-label="Terminal output"><div id="out"></div><form id="tf" class="tline"><label for="tin" class="pr" id="prompt"></label><input id="tin" autocomplete="off" spellcheck="false" aria-label="Command"></form></div>`;
      const out = $('#out', body), input = $('#tin', body), termEl = $('.term', body);
      const prompt = () => `you@yuki ${cwd === '/' ? '~' : '~' + cwd} %`;
      const print = (t, cls = '') => { const d = document.createElement('div'); d.className = 'ln ' + cls; d.textContent = t; out.append(d); termEl.scrollTop = 1e9; };
      const abs = p => (!p ? cwd : p.startsWith('/') ? normalize(p) : p === '~' ? '/' : join(cwd, p.replace(/^~\//, '/')));
      function args(line) { const r = []; line.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (_, a, b, c) => r.push(a ?? b ?? c)); return r; }
      $('#prompt', body).textContent = prompt();
      print('YUKI Terminal — your YUKI files and shell. Type "help" for commands.', 'dim');

      const cmds = {
        help: () => HELP.forEach(([c, d]) => print(c.padEnd(24) + d)),
        pwd: () => print(cwd),
        clear: () => { out.replaceChildren(); },
        whoami: () => print('you'),
        date: () => print(new Date().toString()),
        uname: () => print(`YUKI OS shell lab 0.4.0 (browser) · ${navigator.hardwareConcurrency ?? '?'} logical cores · ${navigator.language}`),
        neofetch: () => { ['   .-~~~-.     you@yuki', "  /   /   \\    ---------", ` |   /     |   OS: YUKI shell lab 0.4.0`, ` |  /      |   Shell: yuki-term`, '  \\/     _/    Space: ' + flow.current().name, "   '-..-'      Theme: " + document.documentElement.dataset.theme].forEach(l => print(l)); },
        history: () => hist.slice().reverse().forEach((h, i) => print(String(i + 1).padStart(4) + '  ' + h)),
        async ls(a) {
          const long = a.includes('-l'), p = abs(a.find(x => !x.startsWith('-')));
          const st = await vfs.stat(p); if (!st) throw new Error(`ls: ${p}: no such file or folder`);
          const items = st.kind === 'dir' ? await vfs.list(p) : [{ ...st, kind: 'file' }];
          if (!items.length) return;
          if (long) items.forEach(f => print(`${f.kind === 'dir' ? 'd' : '-'}  ${(f.kind === 'dir' ? '' : fmtSize(f.size)).padStart(9)}  ${(TYPE_LABEL[f.type] ?? '').padEnd(12)} ${f.name}${f.kind === 'dir' ? '/' : ''}`));
          else print(items.map(f => f.name + (f.kind === 'dir' ? '/' : '')).join('   '));
        },
        async cd(a) { const p = abs(a[0] ?? '/'); const st = await vfs.stat(p); if (!st || st.kind !== 'dir') throw new Error(`cd: ${a[0]}: not a folder`); cwd = p; },
        async cat(a) { if (!a[0]) throw new Error('cat: which file?'); const t = await vfs.readText(abs(a[0])); t.split('\n').forEach(l => print(l)); },
        async touch(a) { if (!a[0]) throw new Error('touch: which file?'); const p = abs(a[0]); if (!(await vfs.exists(p))) await vfs.write(p, ''); },
        async mkdir(a) { if (!a[0]) throw new Error('mkdir: name?'); print('created ' + await vfs.mkdir(abs(a[0]))); },
        async mv(a) { if (a.length < 2) throw new Error('mv: usage mv <from> <to-folder>'); const to = abs(a[1]); const st = await vfs.stat(to); print(st?.kind === 'dir' ? 'moved to ' + await vfs.move(abs(a[0]), to) : 'renamed to ' + await vfs.rename(abs(a[0]), basename(to))); },
        async cp(a) { if (!a[0]) throw new Error('cp: which file?'); print('copied to ' + await vfs.duplicate(abs(a[0]))); },
        async rm(a) { const p = a.find(x => !x.startsWith('-')); if (!p) throw new Error('rm: which file?'); await vfs.trash(abs(p)); print(`moved ${p} to Trash (restore it from Files → Trash)`); },
        async trash() { const t = await vfs.trashList(); if (!t.length) return print('Trash is empty.'); t.forEach(f => print(`${f.name}   ← ${f.from}`)); },
        async echo(a, line) {
          const m = line.match(/^echo\s+(.*?)\s*(>>?)\s*(\S+)\s*$/);
          if (m) { const p = abs(m[3]); const text = m[1].replace(/^["']|["']$/g, ''); const prev = m[2] === '>>' && (await vfs.exists(p)) ? await vfs.readText(p) : ''; await vfs.write(p, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + text + '\n'); }
          else print(a.join(' '));
        },
        async find(a) { await ctx.index.ready(); const r = ctx.index.search(a.join(' ')); print(`[${r.parsed.labels.join(' · ') || 'all files'}]`, 'dim'); r.results.slice(0, 30).forEach(f => print(f.path)); if (!r.results.length) print('no matches'); },
        async open(a) {
          const target = a.join(' '); if (!target) throw new Error('open: what?');
          const app = Object.entries(ctx.apps).find(([id, x]) => id === target.toLowerCase() || x.name.toLowerCase() === target.toLowerCase());
          if (app) return ctx.openApp(app[0]);
          const p = abs(target); if (!(await vfs.exists(p))) throw new Error(`open: ${target}: not found`); ctx.openFile(p);
        },
        space(a) { const s = flow.spaces().find(x => x.name.toLowerCase() === (a[0] ?? '').toLowerCase() || x.id === a[0]); if (!s) throw new Error('space: one of ' + flow.spaces().map(x => x.name).join(', ')); flow.switchTo(s.id); },
        silent(a) { if (!['on', 'off'].includes(a[0])) throw new Error('silent: on or off'); store.set('notifications.silent', a[0] === 'on'); print(`Silent Mode ${a[0]}`); },
        theme(a) { if (!['dark', 'light'].includes(a[0])) throw new Error('theme: dark or light'); store.set('appearance.theme', a[0]); },
        notify(a) { ctx.notifications.post({ app: 'system', title: a.join(' ') || 'Hello from Terminal', priority: 'normal' }); },
        calc(a) { print(format(evaluate(a.join(' ')))); },
        conv(a) { const c = convert(a.join(' ')); if (!c) throw new Error('conv: try “conv 10 km to mi”'); print(formatConversion(c)); },
      };
      const names = Object.keys(cmds);

      async function run(line) {
        print(`${prompt()} ${line}`, 'pr');
        if (!line.trim()) return;
        hist.unshift(line); hist = hist.slice(0, 100); hi = -1;
        const a = args(line), c = a.shift();
        const fn = cmds[c];
        try { if (!fn) throw new Error(`${c}: command not found — try "help"`); await fn(a, line); }
        catch (e) { print(e.message, 'err'); }
        $('#prompt', body).textContent = prompt();
      }
      $('#tf', body).onsubmit = e => { e.preventDefault(); const v = input.value; input.value = ''; run(v); };
      input.addEventListener('keydown', async e => {
        if (e.key === 'ArrowUp') { e.preventDefault(); if (hi < hist.length - 1) input.value = hist[++hi]; }
        else if (e.key === 'ArrowDown') { e.preventDefault(); hi = Math.max(-1, hi - 1); input.value = hi < 0 ? '' : hist[hi]; }
        else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); out.replaceChildren(); }
        else if (e.key === 'Tab') {
          e.preventDefault();
          const parts = input.value.split(' '), last = parts.at(-1);
          if (parts.length === 1) { const m = names.filter(n => n.startsWith(last)); if (m.length === 1) input.value = m[0] + ' '; else if (m.length) print(m.join('   '), 'dim'); return; }
          const dir = last.includes('/') ? abs(last.slice(0, last.lastIndexOf('/') + 1) || '/') : cwd, stem = last.split('/').pop();
          try {
            const m = (await vfs.list(dir)).filter(f => f.name.toLowerCase().startsWith(stem.toLowerCase()));
            if (m.length === 1) { parts[parts.length - 1] = last.slice(0, last.length - stem.length) + (m[0].name.includes(' ') ? `"${m[0].name}"` : m[0].name) + (m[0].kind === 'dir' ? '/' : ''); input.value = parts.join(' '); }
            else if (m.length) print(m.map(f => f.name).join('   '), 'dim');
          } catch { /* no completion */ }
        }
      });
      termEl.addEventListener('click', () => { if (!getSelection()?.toString()) input.focus(); });
      setTimeout(() => input.focus(), 50);
      return {};
    },
  };
}
