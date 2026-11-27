"""Record the YUKI shell-lab demo video (Playwright → webm → mp4). Usage: python3 tools/demo/record.py"""
import asyncio, io, os, json, subprocess, shutil, threading, http.server, functools
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'docs', 'media'); os.makedirs(OUT, exist_ok=True)
W, H = 1600, 900
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, 'shell-lab'))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), h); threading.Thread(target=s.serve_forever, daemon=True).start(); return s

def mountains():  # an original sample photo-like picture for the custom-wallpaper scene
    im = Image.new('L', (1920, 1080), 0); d = ImageDraw.Draw(im)
    for y in range(1080): d.line([(0, y), (1920, y)], fill=int(30 + 120 * (y / 1080) ** 2))
    import math
    for k, (base, amp, tone) in enumerate([(620, 160, 70), (720, 120, 40), (840, 80, 15)]):
        pts = [(x, base - amp * (0.6 * math.sin(x / 210 + k) + 0.4 * math.sin(x / 77 + k * 2))) for x in range(0, 1921, 8)]
        d.polygon(pts + [(1920, 1080), (0, 1080)], fill=tone)
    d.ellipse([1320, 180, 1460, 320], fill=235)
    b = io.BytesIO(); im.filter(ImageFilter.GaussianBlur(1.2)).convert('RGB').save(b, 'JPEG', quality=90); return b.getvalue()

CAP = """(t) => { let c = document.getElementById('democap'); if (!c) { c = document.createElement('div'); c.id = 'democap';
 c.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:99999;padding:10px 20px;border-radius:999px;background:rgba(0,0,0,.82);color:#fff;font:500 17px Inter,system-ui,sans-serif;letter-spacing:.01em;border:1px solid rgba(255,255,255,.18);transition:opacity .35s;pointer-events:none;white-space:nowrap';
 document.body.append(c); } c.style.opacity = t ? 1 : 0; if (t) c.textContent = t; }"""
CARD = """([a, b]) => { let c = document.getElementById('democard'); if (!a) { c?.remove(); return; } if (!c) { c = document.createElement('div'); c.id = 'democard';
 c.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#000;color:#fff;display:grid;place-content:center;text-align:center;gap:14px;font-family:Inter,system-ui,sans-serif';
 document.body.append(c); } c.innerHTML = '<svg width="120" height="120" viewBox="0 0 64 64" style="margin:0 auto 10px"><circle cx="32" cy="32" r="22" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M14 46 L50 18" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg><div style="font-size:64px;font-weight:200;letter-spacing:.32em;padding-left:.32em">' + a + '</div><div style="font-size:22px;color:#aaa;font-weight:300">' + b + '</div>'; }"""

async def main():
    srv = serve(); url = 'http://127.0.0.1:8791/'
    tmp = '/tmp/yuki-video'; shutil.rmtree(tmp, ignore_errors=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        # prepare storage in a non-recorded context (same origin shares nothing across contexts, so prime inside the recorded one quickly)
        ctx = await b.new_context(viewport={'width': W, 'height': H}, record_video_dir=tmp, record_video_size={'width': W, 'height': H})
        pg = await ctx.new_page()
        cap = lambda t: pg.evaluate(CAP, t)
        card = lambda a, s='': pg.evaluate(CARD, [a, s])
        wait = pg.wait_for_timeout
        await pg.goto(url + '?demo')
        await pg.evaluate("localStorage.setItem('yuki.shell-lab', JSON.stringify({version:3, firstRun:false}))")
        await pg.goto(url); await card('YUKI', 'Silence is a feature.'); await wait(3200)
        await card('', ''); await wait(2400)
        await cap('Lock screen — calm, with accessibility options before you sign in'); await wait(2200)
        await pg.keyboard.press('Enter'); await wait(1400)
        await cap('One taskbar: YUKI button, spaces, apps, tray'); await wait(2600)

        await cap('Yuki Command — Ctrl K finds everything, offline'); await pg.keyboard.press('Control+k'); await wait(700)
        await pg.keyboard.type('1299*12/100', delay=70); await wait(1500)
        await pg.fill('#cmdq', ''); await pg.keyboard.type('5 km in miles', delay=60); await wait(1500)
        await pg.fill('#cmdq', ''); await pg.keyboard.type('project plan', delay=70); await wait(1500)
        await pg.keyboard.press('Escape'); await wait(300)

        await cap('Files on real storage — tabs, preview, Trash with restore'); await pg.evaluate("__yuki.wm.open('files','/Documents')"); await wait(1300)
        await pg.click('#fList tr:has-text("Project plan.md")'); await wait(1600)
        await cap('Memory Lane — search by what you remember'); await pg.click('#fq'); await pg.keyboard.type('text files from today', delay=55); await wait(2200)
        await pg.fill('#fq', ''); await wait(300)
        await pg.keyboard.press('Alt+ArrowLeft'); await wait(500)
        await cap('Snap with even gutters — mouse or keyboard'); await pg.evaluate("__yuki.wm.open('notes')"); await wait(900)
        await pg.keyboard.press('Alt+ArrowRight'); await wait(2000)

        await cap('Yuki Flow — each space keeps its own windows'); await pg.keyboard.press('Alt+3'); await wait(1600)
        await pg.evaluate("__yuki.wm.open('media')"); await wait(1500)
        await pg.keyboard.press('Alt+1'); await wait(1800)
        await cap('Switching never closes anything'); await wait(1600)

        await cap('Silent Mode — notifications wait quietly'); await pg.keyboard.press('Alt+q'); await wait(1100)
        await pg.click('#qp [data-q=silent]') if await pg.locator('#qp [data-q=silent]').count() else None; await wait(1300)
        await pg.keyboard.press('Escape'); await wait(500)
        if await pg.evaluate("__yuki.store.get('notifications.silent')"): await pg.evaluate("__yuki.store.set('notifications.silent', false)")

        await cap('Yuki Assist — asks before it acts, logs everything'); await pg.evaluate("__yuki.wm.open('assist')"); await wait(900)
        await pg.click('#aIn'); await pg.keyboard.type('schedule design review tomorrow at 3pm', delay=45); await pg.keyboard.press('Enter'); await wait(1800)
        await pg.click('.perm [data-a=once]'); await wait(2000)
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await wait(300)

        await cap('Daily Brief — your day on one screen'); await pg.evaluate("__yuki.wm.open('brief')"); await wait(3000)
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await wait(300)

        await cap('Terminal — real commands on your YUKI files'); await pg.evaluate("__yuki.wm.open('terminal')"); await wait(800)
        for c in ['neofetch', 'ls Documents', 'calc 2^16']:
            await pg.keyboard.type(c, delay=60); await pg.keyboard.press('Enter'); await wait(700)
        await wait(1200); await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await wait(300)

        await pg.evaluate("__yuki.wm.list ? __yuki.wm.list().forEach(w => __yuki.wm.close(w)) : null"); await pg.evaluate("(() => { let w; while ((w = __yuki.wm.front())) __yuki.wm.close(w); })()"); await wait(500)
        await cap('Ensō by default — or any picture of your own'); await pg.evaluate("__yuki.wm.open('settings','appearance')"); await wait(1500)
        await pg.set_input_files('#wpFile', files=[{'name': 'Mountains.jpg', 'mimeType': 'image/jpeg', 'buffer': mountains()}]); await wait(1200)
        await pg.evaluate("__yuki.wm.minimize ? __yuki.wm.minimize(__yuki.wm.front()) : null"); await wait(2600)
        await pg.evaluate("__yuki.wm.open('settings','appearance')"); await wait(900)
        await pg.click('[data-set="appearance.theme"] [data-v=light]'); await cap('Light theme, accents, high contrast, text size'); await wait(2200)
        await pg.click('[data-set="appearance.theme"] [data-v=dark]'); await pg.click('[data-set="appearance.wallpaper"] [data-v=ink]'); await wait(1600)
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await cap(''); await wait(1600)

        await card('YUKI', 'Shell lab preview · open source (MIT) · native build in progress'); await wait(4200)
        vid = pg.video; await ctx.close(); src = await vid.path()
        await b.close()
    srv.shutdown()
    mp4 = os.path.join(OUT, 'yuki-demo.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], check=True)
    print(mp4)

asyncio.run(main())
