"""Render the edited YUKI film from captured footage (tools/demo/capture.py).

python3 tools/demo/film/render.py            → docs/media/yuki-film.mp4
python3 tools/demo/film/render.py --stills   → a few full-size test frames in /tmp/yuki-film/stills
"""
import asyncio, functools, http.server, json, os, shutil, subprocess, sys, threading, wave
import numpy as np
from playwright.async_api import async_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
WORK = '/tmp/yuki-film'
FPS = 30
ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS)]

CHAPTERS = [
    ('s1-desktop', 'A calm desktop', 'One taskbar. Your spaces, your apps, a quiet tray. Nothing blinks for attention.'),
    ('s2-command', 'Find anything', 'Yuki Command — apps, files, maths and units. Ctrl K. Fully offline.'),
    ('s3-flow', 'Spaces that remember', 'Snap windows with even gutters. Switch spaces — nothing ever closes.'),
    ('s4-memory', 'Memory Lane', 'Search the way you remember. It asks before reading inside your files.'),
    ('s5-assist', 'An assistant that asks', 'Yuki Assist asks first, logs everything — and never deletes.'),
    ('s6-brief', 'Your day, quietly', 'Daily Brief: events, tasks and recent files on one calm screen.'),
    ('s7-terminal', 'Real tools', 'A terminal that works on your files. Deletions go to Trash.'),
    ('s9-apps', 'The web, and your apps', 'Search Google, save sites as apps. Chrome, Brave, VLC and more from Flathub.'),
    ('s8-wallpaper', 'Make it yours', 'Ensō by default — or any picture you love. Light or dark.'),
]


def scenes():
    out = [{'id': 'intro', 'kind': 'intro', 'length': 5.0}]
    for i, (sid, title, sub) in enumerate(CHAPTERS, 1):
        meta = json.load(open(f'{WORK}/raw/{sid}/meta.json'))
        n = len([f for f in os.listdir(f'{WORK}/raw/{sid}') if f.endswith('.jpg')])
        out.append({'id': sid, 'kind': 'footage', 'index': i, 'total': len(CHAPTERS), 'title': title, 'sub': sub,
                    'length': meta['length'], 'events': meta['events'], 'frames': n})
    out.append({'id': 'outro', 'kind': 'outro', 'length': 6.0})
    return out


def music(total, path):
    """A soft ambient pad, generated here (no third-party audio). Am9 → Fmaj7 → Cmaj7 → G6."""
    sr = 48000; n = int(total * sr); t = np.arange(n) / sr
    chords = [[57, 64, 67, 71, 76], [53, 60, 64, 69, 76], [48, 55, 64, 67, 71], [55, 62, 64, 71, 74]]
    hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    seg = 8.0; out = np.zeros(n)
    for k in range(int(np.ceil(total / seg)) + 1):
        c = chords[k % 4]; s0 = k * seg - 1.5
        env = np.clip((t - s0) / 2.5, 0, 1) * np.clip((s0 + seg + 3.0 - t) / 3.0, 0, 1)
        env = np.sin(env * np.pi / 2) ** 2
        for j, m in enumerate(c):
            f = hz(m) * (1 + 0.0015 * np.sin(2 * np.pi * 0.11 * t + j))
            v = (0.55 if j == 0 else 0.32) * (1 + 0.15 * np.sin(2 * np.pi * (0.07 + 0.02 * j) * t))
            out += env * v * (np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t + 0.3))
    # gentle echo for space
    for d, g in [(0.37, .28), (0.71, .17), (1.13, .1)]:
        k = int(d * sr); out[k:] += g * out[:-k]
    out /= np.max(np.abs(out)) + 1e-9
    fade = np.clip(t / 2.0, 0, 1) * np.clip((total - t) / 3.0, 0, 1)
    out = out * fade * 0.22
    st = np.stack([out, np.roll(out, int(0.012 * sr))], 1)
    pcm = (st * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())


async def main():
    stills = '--stills' in sys.argv
    os.makedirs(f'{WORK}/stage', exist_ok=True); shutil.copy(os.path.join(HERE, 'stage.html'), f'{WORK}/stage/index.html')
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=WORK); http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
    sc = scenes(); parts = []
    os.makedirs(f'{WORK}/parts', exist_ok=True); os.makedirs(f'{WORK}/stills', exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
        pg = await (await b.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=1)).new_page()
        await pg.goto('http://127.0.0.1:8797/stage/index.html'); await pg.evaluate('document.fonts.ready')
        for s in sc:
            await pg.evaluate('s => setup(s)', s)
            if stills:
                for t in ([2.6, 4.2] if s['kind'] != 'footage' else [0.2, 1.4, s['length'] * 0.55, s['length'] - 0.3]):
                    await pg.evaluate('t => render(t)', t)
                    await pg.screenshot(path=f"{WORK}/stills/{s['id']}-{t:05.2f}.jpg", type='jpeg', quality=92)
                continue
            n = int(round(s['length'] * FPS)); tmp = f"{WORK}/parts/{s['id']}.part.mp4"; final = f"{WORK}/parts/{s['id']}.mp4"
            ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-', *ENC, tmp], stdin=subprocess.PIPE)
            for i in range(n):
                await pg.evaluate('t => render(t)', i / FPS)
                ff.stdin.write(await pg.screenshot(type='jpeg', quality=92))
            ff.stdin.close()
            if ff.wait() != 0: raise SystemExit('ffmpeg failed on ' + s['id'])
            os.replace(tmp, final); parts.append(final); print('rendered', s['id'], n, 'frames', flush=True)
        await b.close()
    srv.shutdown()
    if stills: return
    with open(f'{WORK}/parts/list.txt', 'w') as f: f.writelines(f"file '{x}'\n" for x in parts)
    total = sum(s['length'] for s in sc)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{WORK}/parts/list.txt', '-c', 'copy', f'{WORK}/silent.mp4'], check=True)
    music(total, f'{WORK}/music.wav')
    out = os.path.join(ROOT, 'docs', 'media', 'yuki-film.mp4'); tmp = out.replace('.mp4', '.part.mp4')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{WORK}/silent.mp4', '-i', f'{WORK}/music.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', tmp], check=True)
    os.replace(tmp, out); print(out)

asyncio.run(main())
