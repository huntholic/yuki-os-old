"""Capture crisp per-scene footage of the shell lab for the edited film.

Uses the Chrome DevTools screencast (JPEG frames with timestamps) instead of Playwright's low-bitrate
video. Writes /tmp/yuki-film/raw/<scene>/NNNNN.jpg resampled to 30 fps, plus focus events for zooms.
Usage: python3 tools/demo/capture.py
"""
import asyncio, base64, functools, http.server, io, json, math, os, shutil, threading
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = '/tmp/yuki-film/raw'
VW, VH, DPR, FPS = 1440, 810, 1.5, 30


def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, 'shell-lab'))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def mountains():
    im = Image.new('L', (1920, 1080), 0); d = ImageDraw.Draw(im)
    for y in range(1080): d.line([(0, y), (1920, y)], fill=int(30 + 120 * (y / 1080) ** 2))
    for k, (base, amp, tone) in enumerate([(620, 160, 70), (720, 120, 40), (840, 80, 15)]):
        pts = [(x, base - amp * (0.6 * math.sin(x / 210 + k) + 0.4 * math.sin(x / 77 + k * 2))) for x in range(0, 1921, 8)]
        d.polygon(pts + [(1920, 1080), (0, 1080)], fill=tone)
    d.ellipse([1320, 180, 1460, 320], fill=235)
    b = io.BytesIO(); im.filter(ImageFilter.GaussianBlur(1.2)).convert('RGB').save(b, 'JPEG', quality=92); return b.getvalue()


class Rec:
    def __init__(self, pg, cdp):
        self.pg, self.cdp, self.frames, self.events, self.t0, self.on = pg, cdp, [], [], 0, False
        cdp.on('Page.screencastFrame', self._frame)

    def _frame(self, p):
        if self.on: self.frames.append((p['metadata']['timestamp'], p['data']))
        asyncio.ensure_future(self.cdp.send('Page.screencastFrameAck', {'sessionId': p['sessionId']}))

    async def start(self):
        self.frames, self.events, self.on = [], [], True
        await self.cdp.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': int(VW * DPR), 'maxHeight': int(VH * DPR), 'everyNthFrame': 1})
        await self.pg.wait_for_timeout(250)
        self.t0 = self.frames[0][0] if self.frames else asyncio.get_event_loop().time()
        self.wall0 = asyncio.get_event_loop().time()

    def now(self): return asyncio.get_event_loop().time() - self.wall0

    async def focus(self, sel=None, rect=None, pad=36):
        """Mark a zoom target (CSS px) at the current time; sel=None and rect=None means full view."""
        if sel:
            rect = await self.pg.evaluate("(s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height] : null }", sel)
        self.events.append({'t': round(self.now(), 3), 'rect': rect, 'pad': pad})

    async def stop(self, name, length):
        # make sure we have a frame at the end even if nothing changed
        await self.pg.wait_for_timeout(max(0, int((length - self.now()) * 1000)))
        self.on = False
        await self.cdp.send('Page.stopScreencast')
        d = os.path.join(OUT, name); shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
        fr = sorted(self.frames)
        if not fr: raise RuntimeError('no frames for ' + name)
        base = fr[0][0]; n = int(length * FPS); j = 0
        for i in range(n):
            t = i / FPS
            while j + 1 < len(fr) and fr[j + 1][0] - base <= t: j += 1
            with open(os.path.join(d, f'{i:05d}.jpg'), 'wb') as f: f.write(base64.b64decode(fr[j][1]))
        json.dump({'length': length, 'events': self.events, 'vw': VW, 'vh': VH}, open(os.path.join(d, 'meta.json'), 'w'))
        print(f'{name}: {len(fr)} source frames → {n}')


async def main():
    srv = serve(); url = 'http://127.0.0.1:8796/'
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        ctx = await b.new_context(viewport={'width': VW, 'height': VH}, device_scale_factor=DPR)
        pg = await ctx.new_page(); cdp = await ctx.new_cdp_session(pg); r = Rec(pg, cdp)
        w = pg.wait_for_timeout
        close_all = lambda: pg.evaluate("(() => { let x; while ((x = __yuki.wm.front())) __yuki.wm.close(x); })()")
        await pg.goto(url); await pg.evaluate("localStorage.clear(); localStorage.setItem('yuki.shell-lab', JSON.stringify({version:3, firstRun:false}))")
        await pg.evaluate("(async () => { const d = await navigator.storage.getDirectory(); for await (const [n] of d.entries()) await d.removeEntry(n, {recursive:true}); })()")
        await pg.goto(url); await pg.wait_for_function('window.__yuki'); await w(2600)

        # 1 — lock → desktop
        await r.start(); await w(1400); await pg.keyboard.press('Enter'); await w(1800)
        await r.focus('#taskbar', pad=60); await w(2400); await r.focus(None)
        await r.stop('s1-desktop', 7.5)

        # 2 — Command
        await r.start(); await w(400); await pg.keyboard.press('Control+k'); await w(250); await r.focus('#cmd', pad=50); await w(500)
        await pg.keyboard.type('1299*12/100', delay=85); await w(1100)
        await pg.fill('#cmdq', ''); await pg.keyboard.type('10 km in miles', delay=70); await w(1100)
        await pg.fill('#cmdq', ''); await pg.keyboard.type('project plan', delay=75); await w(1000)
        await pg.keyboard.press('Escape'); await r.focus(None)
        await r.stop('s2-command', 9.5)

        # 3 — snap + spaces
        await r.start(); await w(300)
        await pg.evaluate("__yuki.wm.open('files','/Documents')"); await w(900); await pg.keyboard.press('Alt+ArrowLeft'); await w(700)
        await pg.evaluate("__yuki.wm.open('notes')"); await w(800); await pg.keyboard.press('Alt+ArrowRight'); await w(1200)
        await r.focus('#tspaces', pad=110); await w(700); await pg.keyboard.press('Alt+3'); await w(900)
        await pg.evaluate("__yuki.wm.open('media')"); await w(1100); await pg.keyboard.press('Alt+1'); await w(600); await r.focus(None)
        await r.stop('s3-flow', 9.5)

        # 4 — Files + Memory Lane
        await close_all(); await pg.evaluate("__yuki.wm.open('files','/Documents')"); await w(500); await pg.keyboard.press('Alt+ArrowUp'); await w(500)
        await r.start(); await w(500); await r.focus('.win.front .fmain', pad=10); await w(500)
        await pg.click('#fq'); await pg.keyboard.type('notes about wallpaper', delay=65); await w(1300)
        await r.focus('.win.front .banner', pad=170); await w(900); await pg.click('#mlYes'); await w(1100)
        await pg.fill('#fq', 'notes about wallpaper '); await w(600); await r.focus('.win.front .fmain', pad=10); await w(1500)
        await r.stop('s4-memory', 9.5)

        # 5 — Assist
        await close_all(); await pg.evaluate("__yuki.wm.open('assist')"); await w(700)
        await r.start(); await w(300); await r.focus('.win.front', pad=30); await w(600)
        await pg.click('#aIn'); await pg.keyboard.type('schedule design review tomorrow at 3pm', delay=50); await w(300)
        await pg.keyboard.press('Enter'); await w(1600); await pg.click('.perm [data-a=once]'); await w(1200)
        await pg.click('#aIn'); await pg.keyboard.type('delete all my files', delay=55); await pg.keyboard.press('Enter'); await w(1400)
        await r.stop('s5-assist', 10)

        # 6 — Daily Brief
        await close_all()
        await r.start(); await w(400); await pg.evaluate("__yuki.wm.open('brief')"); await w(700); await r.focus('.win.front', pad=24); await w(4200)
        await r.stop('s6-brief', 6.5)

        # 7 — Terminal
        await close_all(); await pg.evaluate("__yuki.wm.open('terminal')"); await w(600)
        await r.start(); await w(300); await r.focus('.win.front', pad=24); await w(500)
        for c in ['neofetch', 'ls Documents', 'calc 2^16']:
            await pg.keyboard.type(c, delay=70); await pg.keyboard.press('Enter'); await w(800)
        await r.stop('s7-terminal', 7)

        # 8b — Web + Software
        await close_all(); await pg.evaluate("__yuki.wm.open('web')"); await w(600)
        await r.start(); await w(300); await r.focus('.win.front', pad=24); await w(500)
        await pg.click('#wIn'); await pg.keyboard.type('youtube.com', delay=80); await w(500)
        await pg.click('#wAdd'); await w(700); await pg.keyboard.press('Enter'); await w(1300)
        await pg.evaluate("__yuki.wm.open('software')"); await w(700); await r.focus('.win.front', pad=24); await w(400)
        await pg.click('#sq'); await pg.keyboard.type('chrome', delay=110); await w(700)
        await r.focus('.win.front .sapp', pad=90); await w(500); await pg.click('[data-copy*="com.google.Chrome"]'); await w(1600)
        await r.stop('s9-apps', 10)

        # 8 — wallpaper + themes
        await close_all(); await pg.evaluate("__yuki.wm.open('settings','appearance')"); await w(900)
        await r.start(); await w(300); await r.focus('.win.front .walls', pad=60); await w(1000)
        await pg.set_input_files('#wpFile', files=[{'name': 'Mountains.jpg', 'mimeType': 'image/jpeg', 'buffer': mountains()}]); await w(1000)
        await r.focus(None); await pg.evaluate("__yuki.wm.minimize(__yuki.wm.front())"); await w(2200)
        await pg.evaluate("__yuki.store.set('appearance.theme','light')"); await w(2000)
        await r.stop('s8-wallpaper', 8)
        await b.close()
    srv.shutdown()

asyncio.run(main())
