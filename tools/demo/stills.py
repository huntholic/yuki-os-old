"""Capture clean marketing stills (no captions) into docs/media. Usage: python3 tools/demo/stills.py"""
import asyncio, os, functools, http.server, threading
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OUT = os.path.join(ROOT, 'docs', 'media')
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, 'shell-lab')); http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8794), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        pg = await (await b.new_context(viewport={'width': 1600, 'height': 900}, device_scale_factor=1)).new_page()
        await pg.goto('http://127.0.0.1:8794/'); await pg.evaluate("localStorage.setItem('yuki.shell-lab', JSON.stringify({version:3, firstRun:false}))")
        await pg.reload(); await pg.wait_for_function("window.__yuki"); await pg.wait_for_timeout(2400); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
        shot = lambda n: pg.screenshot(path=os.path.join(OUT, f'shot-{n}.png'))
        await shot('desktop')
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('1299*12/100'); await pg.wait_for_timeout(500); await shot('command')
        await pg.keyboard.press('Escape')
        await pg.evaluate("__yuki.wm.open('files','/Documents')"); await pg.wait_for_timeout(800)
        await pg.click('#fList tr:has-text("Project plan.md")'); await pg.keyboard.press('Alt+ArrowLeft')
        await pg.evaluate("__yuki.wm.open('notes')"); await pg.wait_for_timeout(700); await pg.keyboard.press('Alt+ArrowRight'); await pg.wait_for_timeout(700); await shot('flow-snap')
        await pg.evaluate("(() => { let w; while ((w = __yuki.wm.front())) __yuki.wm.close(w); })()")
        await pg.evaluate("__yuki.wm.open('files','/Documents')"); await pg.wait_for_timeout(700)
        await pg.fill('#fq', 'spreadsheets from today'); await pg.wait_for_timeout(900); await shot('memory-lane')
        await b.close()
    srv.shutdown()
asyncio.run(main())
