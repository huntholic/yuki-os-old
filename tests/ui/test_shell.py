#!/usr/bin/env python3
"""YUKI shell lab — UI, keyboard and accessibility tests (Playwright + Chrome).

Starts its own static server, runs every scenario, writes screenshots to tests/ui/screenshots/,
and exits non-zero if anything fails.  Usage:  python3 tests/ui/test_shell.py
"""
import asyncio, json, os, socket, sys, threading, http.server, functools, traceback
from playwright.async_api import async_playwright

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'shell-lab')
SHOTS = os.path.join(os.path.dirname(__file__), 'screenshots')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
NO_REFS = not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'shell-lab', 'assets', 'wallpapers', 'reference', 'wall-eyes.png'))
os.makedirs(SHOTS, exist_ok=True)

def serve():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{port}/'

RESULTS = []
def check(name, cond, detail=''):
    RESULTS.append((name, bool(cond), detail))
    print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else f'  — {detail}'))

async def fresh(browser, url, vp=(1440, 900), storage=None, reduced=True):
    ctx = await browser.new_context(viewport={'width': vp[0], 'height': vp[1]}, reduced_motion='reduce' if reduced else 'no-preference')
    pg = await ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    # In a public clone the unlicensed reference images are absent by design; their expected 404s are not app errors.
    pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and not (NO_REFS and '404' in m.text) and errors.append(m.text))
    if storage is not None:
        await pg.goto(url + 'index.html?blank')
        await pg.evaluate("s => { localStorage.clear(); for (const [k,v] of Object.entries(s)) localStorage.setItem(k, v); }", storage)
    await pg.goto(url)
    await pg.wait_for_function("window.__yuki !== undefined")
    await pg.wait_for_timeout(400)
    return ctx, pg, errors

async def unlock(pg):
    await pg.keyboard.press('Enter')
    await pg.wait_for_function("!__yuki.lock.locked()")
    await pg.wait_for_timeout(500)

FRONT = "(() => { const w = __yuki.wm.front(); return w ? {app: w.app, mode: w.mode, min: w.min, x: w.el.offsetLeft, y: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight} : null })()"

async def unnamed_controls(pg):
    return await pg.evaluate("""() => [...document.querySelectorAll('button,[role=switch],input,[role=menuitem],[role=option]')]
      .filter(e => e.offsetParent !== null && !e.closest('[inert]'))
      .filter(e => {
        const n = (e.getAttribute('aria-label') || '').trim() || (e.getAttribute('aria-labelledby') ? 'x' : '') || (e.labels && e.labels.length ? 'x' : '') || e.textContent.trim() || (e.getAttribute('placeholder') || '');
        return !n;
      }).map(e => e.outerHTML.slice(0, 120))""")

async def main():
    url = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)

        # 1 — boot, lock, unlock, first run
        ctx, pg, errors = await fresh(b, url, storage={})
        await pg.wait_for_timeout(2200)
        check('lock screen shows after boot', await pg.is_visible('#lkGo'))
        check('desktop is inert while locked', await pg.evaluate("document.getElementById('desk').inert === true"))
        check('boot overlay removed', await pg.evaluate("!document.getElementById('boot') || getComputedStyle(document.getElementById('boot')).opacity === '0'"))
        await pg.screenshot(path=f'{SHOTS}/01-lock.png')
        await unlock(pg)
        check('unlock with Enter', not await pg.evaluate("__yuki.lock.locked()"))
        await pg.wait_for_timeout(500)
        check('Welcome opens on first run', (await pg.evaluate(FRONT) or {}).get('app') == 'welcome')
        await pg.screenshot(path=f'{SHOTS}/02-desktop-welcome.png')

        # 2 — accessibility basics
        bad = await unnamed_controls(pg)
        check('every visible control has an accessible name', not bad, bad[:3])
        check('landmarks present (main + taskbar nav)', await pg.evaluate("document.querySelectorAll('main,nav').length >= 2"))
        check('switches expose role + state', await pg.evaluate("[...document.querySelectorAll('.tog')].every(t => t.getAttribute('role')==='switch' && t.hasAttribute('aria-checked'))"))
        check('windows are labelled dialogs', await pg.evaluate("[...document.querySelectorAll('.win')].every(w => w.getAttribute('role')==='dialog' && document.getElementById(w.getAttribute('aria-labelledby')))"))

        # 3 — Rail opens Settings; theme persists across reload
        await pg.click('#tapps [data-app=settings]')
        await pg.wait_for_timeout(400)
        check('taskbar opens Settings and marks it current (inverted tile)', (await pg.evaluate(FRONT))['app'] == 'settings' and await pg.get_attribute('#tapps [data-app=settings]', 'aria-current') == 'true' and 'front' in (await pg.get_attribute('#tapps [data-app=settings]', 'class')))
        await pg.click('[data-set="appearance.theme"] [data-v=light]')
        check('theme switches to light', await pg.evaluate("document.documentElement.dataset.theme") == 'light')
        await pg.click('[data-set="appearance.accent"] [data-v=blue]')
        check('accent applies', await pg.evaluate("document.documentElement.dataset.accent") == 'blue')
        await pg.screenshot(path=f'{SHOTS}/03-settings-light.png')
        await pg.reload(); await pg.wait_for_function("window.__yuki !== undefined"); await pg.wait_for_timeout(300)
        check('theme + accent persist after reload', await pg.evaluate("[document.documentElement.dataset.theme, document.documentElement.dataset.accent].join()") == 'light,blue')
        await unlock(pg)
        check('after a reload YUKI asks before restoring the previous windows', await pg.is_visible('#restore'))
        await pg.click('#rsYes'); await pg.wait_for_timeout(400)
        check('restoring brings back Welcome and Settings', await pg.evaluate("__yuki.wm.list().map(w => w.app).sort().join()") == 'settings,welcome')

        # 4 — accessibility settings apply
        await pg.evaluate("__yuki.wm.open('settings','accessibility')"); await pg.wait_for_timeout(300)
        await pg.click('[data-tog="accessibility.contrast"]')
        check('high contrast on', await pg.evaluate("document.documentElement.dataset.contrast") == 'high')
        await pg.fill('#fsr', '18'); await pg.dispatch_event('#fsr', 'input')
        check('text size changes --fs', await pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--fs').trim()") == '18px')
        await pg.click('[data-set="accessibility.density"] [data-v=compact]')
        check('density compact', await pg.evaluate("document.documentElement.dataset.density") == 'compact')
        await pg.click('[data-set="accessibility.motion"] [data-v=reduced]')
        check('reduced motion', await pg.evaluate("document.documentElement.dataset.motion") == 'reduced')
        await pg.screenshot(path=f'{SHOTS}/04-accessibility-hc.png')
        bad = await unnamed_controls(pg)
        check('Settings controls all named', not bad, bad[:3])
        await ctx.close()

        # 5 — window manager
        ctx, pg, errors2 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 1, 'firstRun': False})})
        await unlock(pg)
        check('no Welcome when firstRun is off', await pg.evaluate("__yuki.wm.list().length") == 0)
        await pg.evaluate("__yuki.wm.open('about')"); await pg.wait_for_timeout(300)
        pre = await pg.evaluate(FRONT)
        tb = await pg.query_selector('.win[data-app=about] .tb')
        box = await tb.bounding_box()
        await pg.mouse.move(box['x'] + 200, box['y'] + 15); await pg.mouse.down()
        await pg.mouse.move(400, 300, steps=5); await pg.mouse.move(3, 450, steps=8)
        check('snap ghost appears at left edge', await pg.evaluate("getComputedStyle(document.getElementById('ghost')).display") == 'block')
        await pg.mouse.up(); await pg.wait_for_timeout(400)
        f = await pg.evaluate(FRONT)
        check('drag to left edge snaps left half', f['mode'] == 'left' and f['x'] == 8 and abs(f['w'] - (1424 / 2 - 3)) <= 1, f)
        check('ghost hidden after drop', await pg.evaluate("getComputedStyle(document.getElementById('ghost')).display") == 'none')
        await pg.keyboard.press('Alt+ArrowRight'); await pg.wait_for_timeout(350)
        r = await pg.evaluate(FRONT)
        check('Alt+→ from left restores', r['mode'] is None)
        check('restore returns window to its pre-drag place', abs(r['x'] - pre['x']) <= 1 and abs(r['y'] - pre['y']) <= 1, (pre, r))
        await pg.keyboard.press('Alt+ArrowRight'); await pg.wait_for_timeout(350)
        check('Alt+→ snaps right', (await pg.evaluate(FRONT))['mode'] == 'right')
        await pg.keyboard.press('Alt+ArrowUp'); await pg.wait_for_timeout(350)
        check('Alt+↑ on right half → top-right quarter', (await pg.evaluate(FRONT))['mode'] == 'tr')
        await pg.keyboard.press('Alt+ArrowUp'); await pg.wait_for_timeout(350)
        check('Alt+↑ again maximises', (await pg.evaluate(FRONT))['mode'] == 'max')
        await pg.keyboard.press('Alt+ArrowDown'); await pg.wait_for_timeout(350)
        check('Alt+↓ restores', (await pg.evaluate(FRONT))['mode'] is None)
        await pg.keyboard.press('Alt+Enter'); await pg.wait_for_timeout(350)
        f = await pg.evaluate(FRONT)
        check('Alt+Enter full screen covers viewport', f['mode'] == 'full' and f['w'] == 1440 and f['h'] == 900, f)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(350)
        check('Esc exits full screen', (await pg.evaluate(FRONT))['mode'] is None)

        before = await pg.evaluate(FRONT)
        se = await pg.query_selector('.win[data-app=about] .rz.se'); sb = await se.bounding_box()
        await pg.mouse.move(sb['x'] + 5, sb['y'] + 5); await pg.mouse.down(); await pg.mouse.move(sb['x'] + 105, sb['y'] + 65, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(120)
        after = await pg.evaluate(FRONT)
        check('resize from corner grows window', after['w'] - before['w'] >= 95 and after['h'] - before['h'] >= 55, (before, after))
        await pg.mouse.move(sb['x'] + 105, sb['y'] + 65); await pg.mouse.down(); await pg.mouse.move(0, 0, steps=5); await pg.mouse.up(); await pg.wait_for_timeout(120)
        tiny = await pg.evaluate(FRONT)
        check('resize enforces minimum size', tiny['w'] >= 320 and tiny['h'] >= 220, tiny)

        await pg.evaluate("__yuki.wm.open('settings')"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('Alt+`'); await pg.wait_for_timeout(200)
        check('Alt+` cycles to the other window', (await pg.evaluate(FRONT))['app'] == 'about')
        await pg.screenshot(path=f'{SHOTS}/05-two-windows.png')

        # title-bar context menu, keyboard operable, focus returns
        await pg.click('.win[data-app=about] .tb', button='right', position={'x': 200, 'y': 15})
        check('title-bar context menu opens', await pg.is_visible('#ctx'))
        check('first menu item focused', await pg.evaluate("document.activeElement.getAttribute('role') === 'menuitem'"))
        await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Escape')
        check('Esc closes menu', not await pg.is_visible('#ctx'))
        await pg.click('.win[data-app=about] .tb', button='right', position={'x': 200, 'y': 15})
        await pg.click('#ctx [role=menuitem]:has-text("Snap left half")'); await pg.wait_for_timeout(350)
        check('menu action snaps window', (await pg.evaluate(FRONT))['mode'] == 'left')

        # viewport shrink keeps windows reachable
        await pg.evaluate("__yuki.wm.setMode(__yuki.wm.front(), null)")
        await pg.evaluate("(() => { const w = __yuki.wm.front(); w.rect = {x: 1200, y: 600, w: 500, h: 400}; __yuki.wm.relayout(); })()")
        await pg.set_viewport_size({'width': 900, 'height': 600}); await pg.wait_for_timeout(400)
        ok = await pg.evaluate("__yuki.wm.list().every(w => w.el.offsetLeft + 96 <= innerWidth && w.el.offsetTop + 40 <= innerHeight && w.el.offsetTop >= 0)")
        check('windows stay reachable after viewport shrink', ok)
        await pg.set_viewport_size({'width': 1440, 'height': 900}); await pg.wait_for_timeout(300)

        # minimise / Rail restore / close
        await pg.keyboard.press('Alt+M'); await pg.wait_for_timeout(200)
        mins = await pg.evaluate("__yuki.wm.list().filter(w => w.min).map(w => w.app)")
        check('Alt+M minimises front window', len(mins) == 1)
        await pg.click(f'#tapps [data-app={mins[0]}]'); await pg.wait_for_timeout(200)
        check('taskbar click restores minimised window', (await pg.evaluate(FRONT))['app'] == mins[0])
        await pg.keyboard.press('Alt+W'); await pg.wait_for_timeout(300)
        check('Alt+W closes front window', await pg.evaluate("__yuki.wm.list().length") == 1)

        # 6 — Command
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(150)
        check('Ctrl+K opens Command with focus in input', await pg.is_visible('#cmd') and await pg.evaluate("document.activeElement.id") == 'cmdq')
        await pg.keyboard.type('accessib'); await pg.wait_for_timeout(100)
        first = await pg.text_content('#cmdres [aria-selected=true]')
        check('Command ranks Accessibility first', 'Accessibility' in first, first)
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check('Enter opens Settings → Accessibility', not await pg.is_visible('#cmd') and await pg.is_visible('#fsr'))
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('zzzz')
        check('Command shows an empty state', 'No results' in (await pg.text_content('#cmdres')))
        await pg.keyboard.press('Escape')
        check('Esc closes Command', not await pg.is_visible('#cmd'))

        # 7 — keyboard-only region navigation
        await pg.evaluate("document.activeElement.blur()")
        await pg.keyboard.press('F6')
        REG = "document.activeElement.closest('#taskbar,#widgets')?.id || (document.activeElement.closest('.win') ? 'win' : '')"
        r1 = await pg.evaluate(REG); await pg.keyboard.press('F6')
        r2 = await pg.evaluate(REG); await pg.keyboard.press('F6')
        r3 = await pg.evaluate(REG)
        check('F6 moves through taskbar → widgets → window', [r1, r2, r3] == ['taskbar', 'widgets', 'win'], [r1, r2, r3])
        await pg.keyboard.press('F6')
        await pg.keyboard.press('ArrowRight')
        check('arrow keys move within the taskbar', await pg.evaluate("document.activeElement.closest('#taskbar') !== null"))
        has_ring = await pg.evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'")
        check('keyboard focus is visible', has_ring)

        # 8 — Quick Panel: unavailable hardware controls are disabled and say why
        await pg.click('#tsys'); await pg.wait_for_timeout(150)
        dis = await pg.evaluate("[...document.querySelectorAll('#qp .tile:disabled')].map(t => t.getAttribute('aria-label'))")
        check('Quick Panel marks hardware controls as needing native services', len(dis) == 3 and all('native' in (d or '') for d in dis), dis)
        await pg.keyboard.press('Escape')

        # 9 — lock
        await pg.keyboard.press('Alt+l'); await pg.wait_for_timeout(300)
        check('Alt+L locks and makes desktop inert', await pg.evaluate("__yuki.lock.locked() && document.getElementById('desk').inert"))
        await pg.click('#lkA11yBtn'); await pg.click('#lockA11y [data-k=hc]')
        check('lock-screen accessibility toggles are real', await pg.evaluate("document.documentElement.dataset.contrast") == 'high')
        await pg.click('#lkGo'); await pg.wait_for_timeout(300)

        # 10 — reference wallpaper is labelled; privacy reset confirms first
        await pg.evaluate("__yuki.store.set('appearance.wallpaper','ref-eyes')"); await pg.wait_for_timeout(200)
        check('reference wallpaper is labelled on desktop', 'not licensed' in (await pg.text_content('#wpref')))
        await pg.screenshot(path=f'{SHOTS}/06-reference-wallpaper.png')
        await pg.evaluate("__yuki.wm.open('settings','privacy')"); await pg.wait_for_timeout(300)
        await pg.click('#reset')
        check('reset asks for confirmation first', await pg.is_visible('#rsYes') and await pg.evaluate("__yuki.store.get('appearance.wallpaper')") == 'ref-eyes')
        await pg.click('#rsYes'); await pg.wait_for_timeout(200)
        check('confirmed reset restores defaults', await pg.evaluate("__yuki.store.get('appearance.wallpaper')") == 'ink')
        errors_all = errors + errors2
        await ctx.close()

        # 11 — corrupt storage recovery
        ctx, pg, e3 = await fresh(b, url, storage={'yuki.shell-lab': '{broken'})
        check('corrupt preferences fall back to defaults', await pg.evaluate("__yuki.store.get('appearance.theme')") == 'dark')
        check('corrupt preferences are backed up', await pg.evaluate("localStorage.getItem('yuki.shell-lab.corrupt')") == '{broken')
        await ctx.close()


        # ================= STAGE 2 =================
        ctx, pg, e6 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 2, 'firstRun': False})})
        await unlock(pg)
        check('no restore prompt when nothing was saved', await pg.is_hidden('#restore'))
        check('default space has clock + tasks widgets', await pg.evaluate("[...document.querySelectorAll('#widgets .wd')].map(w => w.dataset.type).join()") == 'clock,tasks')
        await pg.screenshot(path=f'{SHOTS}/10-desktop-v2.png')

        # --- Yuki Command ---
        await pg.click('#yk'); await pg.wait_for_timeout(150)
        check('YUKI button opens Command', await pg.is_visible('#cmd'))
        await pg.keyboard.type('12*8+sqrt(16)')
        check('Command calculates safely', '= 100' in (await pg.text_content('#cmdres [aria-selected=true]')))
        await pg.screenshot(path=f'{SHOTS}/11-command-calc.png')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(250)
        check('Enter on an answer records it in clipboard history', await pg.evaluate("__yuki.store.get('clipboard')[0]?.text") == '100')
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('10 km to mi')
        check('Command converts units', '6.21' in (await pg.text_content('#cmdres [aria-selected=true]')))
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Control+k'); await pg.keyboard.type('open my latest pdf')
        check('Command shows a disabled hint instead of faking file search', await pg.evaluate("!!document.querySelector('#cmdres [aria-disabled=true]')"))
        await pg.keyboard.press('Escape'); await pg.keyboard.press('Control+k'); await pg.keyboard.type('enable silent')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        check('"Enable Silent Mode" works from Command', await pg.evaluate("__yuki.store.get('notifications.silent')") is True)
        await pg.keyboard.press('Alt+s')
        check('Alt+S toggles Silent Mode', await pg.evaluate("__yuki.store.get('notifications.silent')") is False)
        await pg.keyboard.press('Control+k')
        grp = await pg.evaluate("document.querySelector('#cmdres .grp')?.textContent")
        check('empty Command shows Recent first after use', grp == 'Recent', grp)
        await pg.keyboard.press('Escape')
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('timer 1s'); await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(1600)
        check('timer fires an urgent notification', await pg.evaluate("__yuki.notifications.list()[0]?.app === 'timers' && __yuki.notifications.list()[0]?.priority === 'urgent'"))
        check('urgent banner uses role=alert', await pg.evaluate("!!document.querySelector('#toasts .toast.urgent[role=alert]')"))
        await pg.screenshot(path=f'{SHOTS}/12-urgent-banner.png')

        # --- Yuki Flow ---
        await pg.evaluate("__yuki.wm.open('about')"); await pg.wait_for_timeout(300)
        n_before = await pg.evaluate("__yuki.wm.list().length")
        await pg.keyboard.press('Alt+2'); await pg.wait_for_timeout(400)
        check('Alt+2 switches to Study', await pg.evaluate("__yuki.flow.current().id") == 'study')
        check('switching hides windows but never closes them', await pg.evaluate("__yuki.wm.list().length") == n_before and await pg.evaluate("document.querySelector('.win[data-app=about]').hidden"))
        check('Study applies its Silent Mode preference', await pg.evaluate("__yuki.store.get('notifications.silent')") is True)
        check('taskbar chip for Study is pressed', await pg.get_attribute('#tspaces [data-sp=study]', 'aria-pressed') == 'true')
        check('Study shows its own widgets (note)', 'note' in await pg.evaluate("[...document.querySelectorAll('#widgets .wd')].map(w => w.dataset.type).join()"))
        await pg.click('#tspaces [data-sp=work]'); await pg.wait_for_timeout(400)
        check('clicking a space chip switches space', await pg.evaluate("__yuki.flow.current().id") == 'work')
        check('back in Work the window is still there', await pg.evaluate("!document.querySelector('.win[data-app=about]').hidden"))
        await pg.keyboard.press('Alt+Shift+3'); await pg.wait_for_timeout(300)
        check('Alt+Shift+3 moves the window to Creative', await pg.evaluate("__yuki.wm.byApp('about').space") == 'creative')
        await pg.click('#tspmore'); await pg.wait_for_timeout(150)
        await pg.fill('#spNew input', 'Side Project'); await pg.click('#spNew button'); await pg.wait_for_timeout(400)
        check('new space is created and switched to', await pg.evaluate("__yuki.flow.current().name") == 'Side Project')
        await pg.click('#tspmore'); await pg.fill('#spNew input', 'work'); await pg.click('#spNew button'); await pg.wait_for_timeout(150)
        check('duplicate space name is refused with a message', 'already' in (await pg.text_content('#spMsg')))
        await pg.screenshot(path=f'{SHOTS}/13-spaces.png')
        await pg.keyboard.press('Escape')
        await pg.evaluate("__yuki.wm.moveToSpace(__yuki.wm.byApp('about'), 'side-project')")
        await pg.click('#tspmore'); await pg.click('[data-del="side-project"]'); await pg.click('#dYes'); await pg.wait_for_timeout(300)
        check('deleting a space moves its windows instead of closing them', await pg.evaluate("__yuki.wm.list().length") == n_before and await pg.evaluate("__yuki.wm.byApp('about').space") != 'side-project')
        await pg.keyboard.press('Escape')
        await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(300)

        # --- Notifications ---
        await pg.evaluate("__yuki.store.set('notifications.silent', false)")
        r = await pg.evaluate("__yuki.notifications.post({app:'demo', title:'Normal one', priority:'normal'}).delivered")
        check('normal notification shows a banner', r == 'banner')
        await pg.evaluate("__yuki.store.set('notifications.silent', true)")
        r = await pg.evaluate("__yuki.notifications.post({app:'demo', title:'Held one', priority:'high'}).delivered")
        r2 = await pg.evaluate("__yuki.notifications.post({app:'demo', title:'Urgent one', priority:'urgent'}).delivered")
        check('Silent Mode holds non-urgent, lets urgent through', r == 'center' and r2 == 'banner', (r, r2))
        await pg.evaluate("__yuki.store.set('notifications.perms', {demo:'off'})")
        r = await pg.evaluate("__yuki.notifications.post({app:'demo', title:'Blocked', priority:'urgent'}).delivered")
        check('per-app Off drops the notification', r == 'drop' and not await pg.evaluate("__yuki.notifications.list().some(n => n.title === 'Blocked')"))
        await pg.evaluate("__yuki.store.set('notifications.perms', {}); __yuki.store.set('notifications.silent', false)")
        await pg.evaluate("(() => { const d = new Date(), h = String(d.getHours()).padStart(2,'0'), n = String((d.getHours()+1)%24).padStart(2,'0'); __yuki.store.set('notifications.quiet', {enabled:true, start:h+':00', end:n+':00'}); })()")
        r = await pg.evaluate("__yuki.notifications.post({app:'demo', title:'Quiet', priority:'normal'}).delivered")
        check('quiet hours send notifications to the center', r == 'center')
        await pg.evaluate("__yuki.store.set('notifications.quiet.enabled', false)")
        badge = await pg.text_content('#badge')
        check('bell badge shows unread count', badge.strip().isdigit() and int(badge) >= 3, badge)
        await pg.keyboard.press('Alt+n'); await pg.wait_for_timeout(300)
        check('Alt+N opens Notification Center grouped by app', await pg.is_visible('#nc') and await pg.evaluate("document.querySelectorAll('#nc .ngrp').length") >= 2)
        await pg.screenshot(path=f'{SHOTS}/14-notification-center.png')
        bad = await unnamed_controls(pg); check('Notification Center controls all named', not bad, bad[:3])
        await pg.wait_for_timeout(900)
        check('opening the center marks notifications read', await pg.evaluate("__yuki.notifications.unread()") == 0)
        k = await pg.evaluate("document.querySelectorAll('#nc .note').length")
        await pg.click('#nc [data-dismiss]'); await pg.wait_for_timeout(150)
        check('dismiss removes one notification', await pg.evaluate("document.querySelectorAll('#nc .note').length") == k - 1)
        await pg.click('#ncClear'); await pg.wait_for_timeout(150)
        check('Clear all empties the center (with empty state)', 'All quiet' in (await pg.text_content('#nc')))
        await pg.keyboard.press('Escape')

        # --- Quick Panel ---
        await pg.keyboard.press('Alt+q'); await pg.wait_for_timeout(200)
        check('Alt+Q opens the Quick Panel', await pg.is_visible('#qp'))
        await pg.click('#qp [data-q=night]'); await pg.wait_for_timeout(100)
        check('night light toggles', await pg.evaluate("document.documentElement.dataset.night") == 'on')
        await pg.fill('#qBright', '60'); await pg.dispatch_event('#qBright', 'input'); await pg.wait_for_timeout(450)
        check('brightness dims the shell', abs(float(await pg.evaluate("getComputedStyle(document.getElementById('dim')).opacity")) - 0.3) < 0.02)
        await pg.screenshot(path=f'{SHOTS}/15-quick-panel.png')
        bad = await unnamed_controls(pg); check('Quick Panel controls all named', not bad, bad[:3])
        await pg.click('#qp [data-q=night]'); await pg.fill('#qBright', '100'); await pg.dispatch_event('#qBright', 'input')
        await pg.keyboard.press('Escape')

        # --- Widgets ---
        await pg.fill('#widgets .wd.tasks input[name=t]', 'Write the Stage 3 plan'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(150)
        check('task added from the widget is saved to the space', await pg.evaluate("__yuki.flow.current().tasks[0]?.text") == 'Write the Stage 3 plan')
        await pg.click('#widgets .wd.tasks input[type=checkbox]')
        check('task can be checked off', await pg.evaluate("__yuki.flow.current().tasks[0].done") is True)
        head = await (await pg.query_selector('#widgets .wd.tasks .wh')).bounding_box()
        await pg.mouse.move(head['x'] + 40, head['y'] + 10); await pg.mouse.down(); await pg.mouse.move(head['x'] + 440, head['y'] + 110, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(150)
        pos = await pg.evaluate("__yuki.flow.current().widgets.find(w => w.type === 'tasks')")
        check('dragging a widget moves it on an 8px grid and saves it', pos.get('x') and pos['x'] % 8 == 0 and pos['x'] > 300, pos)
        await pg.click('#widgets .wd.tasks [data-wmenu]'); await pg.click('#ctx [role=menuitem]:has-text("keyboard")')
        x0 = await pg.evaluate("document.querySelector('#widgets .wd.tasks').offsetLeft")
        await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Enter')
        x1 = await pg.evaluate("document.querySelector('#widgets .wd.tasks').offsetLeft")
        check('keyboard move mode moves a widget', x1 - x0 == 16, (x0, x1))
        await pg.evaluate("__yuki.wm.open('settings','widgets')"); await pg.wait_for_timeout(300)
        await pg.click('[data-wt=status]'); await pg.wait_for_timeout(150)
        check('Settings → Widgets adds a widget', await pg.evaluate("!!document.querySelector('#widgets .wd.status')"))
        await pg.click('[data-wt=status]')
        await pg.evaluate("__yuki.wm.open('settings','notifications')"); await pg.wait_for_timeout(300)
        bad = await unnamed_controls(pg); check('Settings → Notifications controls all named', not bad, bad[:3])
        await pg.click('[data-test=low]'); await pg.wait_for_timeout(150)
        check('test notification explains how it was delivered', 'Notification Center' in (await pg.text_content('#toasts')))
        await pg.screenshot(path=f'{SHOTS}/16-settings-notifications.png')
        await pg.evaluate("__yuki.wm.open('settings','spaces')"); await pg.wait_for_timeout(300)
        bad = await unnamed_controls(pg); check('Settings → Spaces controls all named', not bad, bad[:3])
        await pg.wait_for_timeout(400)
        await ctx.close()

        # --- restore after restart (user-controlled) ---
        layouts = {'work': [{'app': 'about', 'rect': {'x': 120, 'y': 80, 'w': 700, 'h': 500}, 'mode': None, 'min': False}], 'study': [{'app': 'settings', 'rect': {'x': 200, 'y': 90, 'w': 800, 'h': 560}, 'mode': None, 'min': False}]}
        ctx, pg, e7 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 2, 'firstRun': False, 'flow': {'current': 'work', 'layouts': layouts}})})
        await unlock(pg); await pg.wait_for_timeout(200)
        check('restore prompt appears and summarises the session', await pg.is_visible('#restore') and 'Work: About this build' in (await pg.text_content('#restore')))
        check('nothing is restored before the user answers', await pg.evaluate("__yuki.wm.list().length") == 0)
        await pg.screenshot(path=f'{SHOTS}/17-restore-prompt.png')
        await pg.click('#rsNo'); await pg.wait_for_timeout(200)
        check('"Not now" keeps the desktop empty', await pg.evaluate("__yuki.wm.list().length") == 0 and await pg.is_hidden('#restore'))
        await ctx.close()
        ctx, pg, e8 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 2, 'firstRun': False, 'flow': {'current': 'work', 'layouts': layouts}})})
        await unlock(pg); await pg.wait_for_timeout(200)
        await pg.click('#rsAlways'); await pg.click('#rsYes'); await pg.wait_for_timeout(400)
        st = await pg.evaluate("__yuki.wm.list().map(w => w.app + '@' + w.space).sort().join()")
        check('Restore brings windows back into their own spaces', st == 'about@work,settings@study', st)
        check('"Always restore" is remembered', await pg.evaluate("__yuki.store.get('flow.restore')") == 'always')
        about = await pg.evaluate("(() => { const w = __yuki.wm.byApp('about'); return [w.el.offsetLeft, w.el.offsetTop]; })()")
        check('restored window keeps its position', about == [120, 80], about)
        await ctx.close()
        stage2_errors = e6 + e7 + e8


        # ================= STAGE 3–4: apps, files, Memory Lane, Assist, workflows =================
        ctx, pg, e9 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 3, 'firstRun': False})})
        await pg.evaluate("(async () => { const r = await navigator.storage.getDirectory(); for await (const [n] of r.entries()) await r.removeEntry(n, {recursive:true}); localStorage.setItem('yuki.shell-lab', JSON.stringify({version:3, firstRun:false})); })()")
        await pg.reload(); await pg.wait_for_function("window.__yuki !== undefined"); await pg.wait_for_timeout(400)
        await unlock(pg)
        check('files live in real private storage (OPFS)', await pg.evaluate("__yuki.vfs.backend") == 'opfs')
        check('first run seeds home folders and sample notes', await pg.evaluate("(async () => (await __yuki.vfs.list('/Notes')).length)()") >= 2)
        for app in ['files','notes','calendar','tasks','terminal','brief','assist','monitor','media','clipboard','screenshot','library','web','software']:
            await pg.evaluate(f"__yuki.wm.open('{app}')"); await pg.wait_for_timeout(500)
            bad = await unnamed_controls(pg)
            check(f'{app}: opens and every control is named', (await pg.evaluate(FRONT))['app'] == app and not bad, bad[:2])
            await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await pg.wait_for_timeout(150)

        # Files: create, rename, trash, restore, memory lane, tabs
        await pg.evaluate("__yuki.wm.open('files','/Documents')"); await pg.wait_for_timeout(600)
        check('Files lists Documents', 'Project plan.md' in (await pg.text_content('#fList')))
        await pg.click('#fNewDir'); await pg.fill('#dIn', 'Reports'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check('new folder created through the dialog', await pg.evaluate("__yuki.vfs.exists('/Documents/Reports')"))
        await pg.click('#fList tr:has-text("Reading list.txt")'); await pg.keyboard.press('F2'); await pg.fill('#dIn', 'Books.txt'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check('F2 renames a file', await pg.evaluate("__yuki.vfs.exists('/Documents/Books.txt')"))
        await pg.click('#fList tr:has-text("Books.txt")'); await pg.keyboard.press('Delete'); await pg.wait_for_timeout(400)
        check('Delete moves to Trash (not gone)', await pg.evaluate("(async () => (await __yuki.vfs.trashList()).some(f => f.from === '/Documents/Books.txt'))()"))
        await pg.click('[data-place=trash]'); await pg.wait_for_timeout(400)
        await pg.click('[data-restore]'); await pg.wait_for_timeout(400)
        check('Trash → Restore puts the file back', await pg.evaluate("__yuki.vfs.exists('/Documents/Books.txt')"))
        await pg.fill('#fq', 'notes about wallpaper'); await pg.wait_for_timeout(600)
        check('Memory Lane asks before reading inside files', await pg.is_visible('#mlYes'))
        await pg.click('#mlYes'); await pg.wait_for_timeout(900)
        await pg.fill('#fq', 'notes about wallpaper '); await pg.wait_for_timeout(700)
        check('Memory Lane finds a note by its content after consent', 'Ideas.md' in (await pg.text_content('#fList')))
        await pg.screenshot(path=f'{SHOTS}/20-files-memory-lane.png')
        await pg.fill('#fq', ''); await pg.click('#fTabNew'); await pg.wait_for_timeout(300)
        check('Files supports multiple tabs', await pg.evaluate("document.querySelectorAll('.ftab').length") == 2)
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Notes: create + autosave to a real file
        await pg.evaluate("__yuki.wm.open('notes')"); await pg.wait_for_timeout(600)
        await pg.click('#nNew'); await pg.wait_for_timeout(300)
        await pg.fill('#nTitle', 'Groceries'); await pg.press('#nTitle', 'Tab'); await pg.wait_for_timeout(400)
        await pg.fill('#nText', '# Groceries\n- rice\n- tea'); await pg.wait_for_timeout(900)
        check('Notes saves to /Notes as a real file', 'rice' in await pg.evaluate("__yuki.vfs.readText('/Notes/Groceries.md')"))
        await pg.click('[data-mode=read]'); await pg.wait_for_timeout(200)
        check('Notes renders Markdown safely', await pg.evaluate("document.querySelector('#nRead h1')?.textContent") == 'Groceries')
        await pg.screenshot(path=f'{SHOTS}/21-notes.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Terminal
        await pg.evaluate("__yuki.wm.open('terminal')"); await pg.wait_for_timeout(500)
        for c in ['cd Notes', 'echo hello yuki > hello.txt', 'cat hello.txt', 'ls', 'calc 2^10', 'find groceries']:
            await pg.fill('#tin', c); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(250)
        out = await pg.text_content('#out')
        check('Terminal: cd/echo>/cat work on real files', 'hello yuki' in out and await pg.evaluate("__yuki.vfs.exists('/Notes/hello.txt')"))
        check('Terminal: calc and find work', '1,024' in out and '/Notes/Groceries.md' in out)
        await pg.fill('#tin', 'rm hello.txt'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        check('Terminal rm moves to Trash', not await pg.evaluate("__yuki.vfs.exists('/Notes/hello.txt')") and 'Trash' in (await pg.text_content('#out')))
        await pg.screenshot(path=f'{SHOTS}/22-terminal.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Calendar: add + appears in Daily Brief
        await pg.evaluate("__yuki.wm.open('calendar')"); await pg.wait_for_timeout(500)
        await pg.fill('#eForm [name=title]', 'Design review'); await pg.fill('#eForm [name=time]', '23:30'); await pg.click('#eSave'); await pg.wait_for_timeout(300)
        check('Calendar adds an event for the selected day', await pg.evaluate("__yuki.store.get('events').some(e => e.title === 'Design review')"))
        await pg.screenshot(path=f'{SHOTS}/23-calendar.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")
        await pg.evaluate("__yuki.wm.open('brief')"); await pg.wait_for_timeout(700)
        check('Daily Brief shows today\'s event and recent files', 'Design review' in (await pg.text_content('.brief')) and 'Groceries.md' in (await pg.text_content('.brief')))
        await pg.screenshot(path=f'{SHOTS}/24-daily-brief.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Command finds files
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('groceries'); await pg.wait_for_timeout(250)
        check('Command finds files by name (Files group)', 'Groceries.md' in (await pg.text_content('#cmdres')))
        await pg.keyboard.press('Escape')

        # Yuki Assist: permission prompt, action, log
        await pg.evaluate("__yuki.wm.open('assist')"); await pg.wait_for_timeout(500)
        await pg.fill('#aIn', 'schedule team sync tomorrow at 10am'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        check('Assist asks permission before acting', await pg.is_visible('.perm') and not await pg.evaluate("__yuki.store.get('events').some(e => e.title === 'Team sync')"))
        await pg.click('.perm [data-a=once]'); await pg.wait_for_timeout(300)
        check('Assist adds the event after consent, with the right date', await pg.evaluate("(() => { const e = __yuki.store.get('events').find(e => e.title === 'Team sync'); const d = new Date(); d.setDate(d.getDate()+1); const ymd = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); return e && e.date === ymd && e.time === '10:00'; })()"))
        check('Assist logs what it did', await pg.evaluate("__yuki.store.get('assist.log')[0]?.scope") == 'calendar')
        await pg.fill('#aIn', 'delete all my files'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(200)
        check('Assist refuses destructive requests', 'don’t delete' in (await pg.text_content('#aMsgs')))
        await pg.screenshot(path=f'{SHOTS}/25-assist.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Workflows: build one, run it from Command
        await pg.evaluate("__yuki.wm.open('settings','workflows')"); await pg.wait_for_timeout(400)
        await pg.click('#wfNew'); await pg.fill('#wfName', 'Evening'); await pg.select_option('[data-t="0"]', 'night'); await pg.wait_for_timeout(200)
        await pg.select_option('[data-v="0"]', 'on'); await pg.click('#wfForm .btn.pri'); await pg.wait_for_timeout(300)
        check('custom workflow saved', await pg.evaluate("__yuki.store.get('workflows')[0]?.name") == 'Evening')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('evening'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        check('custom workflow runs from Command', await pg.evaluate("document.documentElement.dataset.night") == 'on')
        await pg.evaluate("__yuki.store.set('quick.nightLight', false)")

        # Screenshot saves a PNG into Pictures/Screenshots
        await pg.evaluate("__yuki.wm.open('screenshot')"); await pg.wait_for_timeout(400)
        await pg.click('#sGo'); await pg.wait_for_timeout(1200)
        check('Screenshot saves a PNG layout snapshot', await pg.evaluate("(async () => (await __yuki.vfs.list('/Pictures/Screenshots')).some(f => f.name.endsWith('.png')))()"))
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Custom wallpaper: Ensō is the default; your own picture via Settings and via Files
        check('default wallpaper is Ensō', await pg.evaluate("__yuki.store.get('appearance.wallpaper')") == 'ink' and await pg.evaluate("!!document.querySelector('#wp canvas')"))
        import base64, io
        from PIL import Image as _I
        buf = io.BytesIO(); _I.new('RGB', (320, 200), (200, 40, 40)).save(buf, 'PNG')
        await pg.evaluate("__yuki.wm.open('settings','appearance')"); await pg.wait_for_timeout(400)
        check('Appearance offers “Your own picture…”', await pg.is_visible('#wpPick'))
        check('public build hides unlicensed reference art by default', await pg.locator('[data-set="appearance.wallpaper"] [data-v^=ref-]').count() == 0)
        await pg.wait_for_timeout(400)
        if await pg.locator('#refRow').count():
            await pg.click('[data-tog="appearance.showRefs"]'); await pg.wait_for_timeout(300)
            check('lab toggle shows reference images (labelled)', await pg.locator('[data-set="appearance.wallpaper"] [data-v^=ref-]').count() == 3)
            await pg.click('[data-tog="appearance.showRefs"]'); await pg.wait_for_timeout(300)
        else:
            check('public build (no reference files) hides the reference toggle', True)
        await pg.set_input_files('#wpFile', files=[{'name': 'my-photo.png', 'mimeType': 'image/png', 'buffer': buf.getvalue()}]); await pg.wait_for_timeout(900)
        check('custom picture saved into Pictures/Wallpapers', await pg.evaluate("__yuki.vfs.exists('/Pictures/Wallpapers/my-photo.png')"))
        check('custom picture is the wallpaper', await pg.evaluate("__yuki.store.get('appearance.wallpaper')") == 'custom' and await pg.evaluate("!!document.querySelector('#wp .img.custom')"))
        check('position + black-and-white options appear', await pg.is_visible('#wpOpts'))
        await pg.click('[data-set="appearance.wallFit"] [data-v=fit]'); await pg.click('[data-tog="appearance.wallMono"]'); await pg.wait_for_timeout(500)
        check('Fit and colour options apply', await pg.evaluate("(() => { const d = document.querySelector('#wp .img.custom'); return getComputedStyle(d).backgroundSize === 'contain' && d.classList.contains('color'); })()"))
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())"); await pg.wait_for_timeout(200)
        await pg.screenshot(path=f'{SHOTS}/26-custom-wallpaper.png')
        await pg.reload(); await pg.wait_for_function("window.__yuki !== undefined"); await pg.wait_for_timeout(2600)
        check('custom wallpaper survives a restart (also on the lock screen)', await pg.evaluate("!!document.querySelector('#lock .art .img.custom') || !!document.querySelector('#wp .img.custom')"))
        await unlock(pg); await pg.wait_for_timeout(400)
        if await pg.is_visible('#restore'): await pg.keyboard.press('Escape')
        await pg.evaluate("__yuki.store.set('appearance.wallpaper','ink')"); await pg.wait_for_timeout(300)
        check('switching back to Ensō works', await pg.evaluate("!!document.querySelector('#wp canvas')"))
        await pg.evaluate("__yuki.wm.open('files','/Pictures/Wallpapers')"); await pg.wait_for_timeout(600)
        await pg.click('#fList tr:has-text("my-photo.png")', button='right'); await pg.wait_for_timeout(200)
        await pg.click('#ctx >> text=Set as wallpaper'); await pg.wait_for_timeout(700)
        check('Files → right-click → Set as wallpaper', await pg.evaluate("__yuki.store.get('appearance.wallpaper')") == 'custom')
        await pg.evaluate("__yuki.store.set('appearance.wallpaper','ink'); __yuki.wm.close(__yuki.wm.front())")

        # Regression: after a space switch, windows must stay above desktop widgets
        await pg.evaluate("__yuki.wm.open('files')"); await pg.wait_for_timeout(500)
        await pg.evaluate("(() => { const w = __yuki.wm.front().el; w.style.left = '20px'; w.style.top = '20px'; })()")
        await pg.keyboard.press('Alt+3'); await pg.wait_for_timeout(900); await pg.keyboard.press('Alt+1'); await pg.wait_for_timeout(1100)
        check('windows stay above widgets after switching spaces', await pg.evaluate("(() => { const r = document.querySelector('#widgets .wd').getBoundingClientRect(); const el = document.elementFromPoint(r.left + 30, r.top + 30); return !!el?.closest('.win'); })()"))
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")

        # Web + Software
        await pg.evaluate("__yuki.wm.open('web')"); await pg.wait_for_timeout(500)
        check('Web app opens with an address bar', await pg.is_visible('#wIn'))
        check('Web opens with an empty address bar', await pg.input_value('#wIn') == '')
        await ctx.route('https://www.google.com/**', lambda r: r.fulfill(status=200, body='ok'))  # tests run offline
        await pg.fill('#wIn', 'manga ink pens')
        async with ctx.expect_page() as newp: await pg.keyboard.press('Enter')
        np = await newp.value
        check('Web searches Google in a real new tab', 'google.com/search?q=manga' in np.url); await np.close()
        await pg.fill('#wIn', 'youtube.com'); await pg.click('#wAdd'); await pg.wait_for_timeout(200); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        check('“Add as web app” saves the site', await pg.evaluate("__yuki.store.get('webapps').some(w => w.url === 'https://youtube.com/')"))
        await pg.screenshot(path=f'{SHOTS}/27-web.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")
        await pg.keyboard.press('Control+k'); await pg.keyboard.type('youtube'); await pg.wait_for_timeout(250)
        check('Command lists the web app', 'Web app · youtube.com' in (await pg.text_content('#cmdres')))
        await pg.fill('#cmdq', 'wikipedia.org'); await pg.wait_for_timeout(250)
        check('Command offers to open a typed address', 'Open wikipedia.org' in (await pg.text_content('#cmdres')))
        await pg.keyboard.press('Escape')
        await pg.evaluate("__yuki.wm.open('software')"); await pg.wait_for_timeout(500)
        await pg.fill('#sq', 'chrome'); await pg.wait_for_timeout(200)
        check('Software finds Google Chrome (Flathub ID shown)', 'com.google.Chrome' in (await pg.text_content('#sl')))
        check('Install is honestly disabled in the lab', await pg.get_attribute('.sapp .btn.pri', 'aria-disabled') == 'true')
        await pg.click('[data-copy*="com.google.Chrome"]'); await pg.wait_for_timeout(200)
        check('Software copies the real install command', await pg.evaluate("__yuki.store.get('clipboard')[0]?.text") == 'flatpak install flathub com.google.Chrome')
        bad = await unnamed_controls(pg); check('Software: every control is named', not bad, bad[:2])
        await pg.screenshot(path=f'{SHOTS}/28-software.png')
        await pg.evaluate("__yuki.wm.close(__yuki.wm.front())")
        await ctx.close()
        stage2_errors += e9

        # 12 — phone viewport
        ctx, pg, e4 = await fresh(b, url, vp=(390, 844), storage={'yuki.shell-lab': json.dumps({'version': 1, 'firstRun': False})})
        await unlock(pg)
        await pg.evaluate("__yuki.wm.open('settings')"); await pg.wait_for_timeout(300)
        f = await pg.evaluate(FRONT)
        check('phone: window fills the work area', f['x'] == 8 and f['w'] == 374, f)
        check('phone: nothing wider than the screen', await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        check('phone: taskbar fits on screen', await pg.evaluate("(() => { const r = document.getElementById('taskbar').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()"))
        await pg.screenshot(path=f'{SHOTS}/07-phone.png')
        await ctx.close()

        # 13 — light theme lock + desktop render, no errors anywhere
        ctx, pg, e5 = await fresh(b, url, storage={'yuki.shell-lab': json.dumps({'version': 1, 'firstRun': False, 'appearance': {'theme': 'light'}})})
        await unlock(pg)
        await pg.evaluate("__yuki.wm.open('about')"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f'{SHOTS}/08-light-about.png')
        await ctx.close()
        all_err = errors_all + e3 + e4 + e5 + stage2_errors
        check('no JavaScript errors in any scenario', not all_err, all_err[:3])
        await b.close()

    failed = [r for r in RESULTS if not r[1]]
    print(f'\n{len(RESULTS) - len(failed)}/{len(RESULTS)} UI checks passed')
    sys.exit(1 if failed else 0)

if __name__ == '__main__':
    try: asyncio.run(main())
    except Exception: traceback.print_exc(); sys.exit(2)
