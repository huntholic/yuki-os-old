# YUKI OS — Build Guide

## A. Shell lab (this repository, today)

Requirements: Node.js ≥ 20 (no npm packages), Python 3 (only to serve files), Chrome + Playwright for UI tests.

```bash
git clone <repo> yuki && cd yuki
node tools/build-tokens.mjs                    # tokens → CSS + QML
python3 -m http.server 8080 -d shell-lab       # open http://localhost:8080
node --test tests/unit
python3 tests/ui/test_shell.py
```
ES modules require serving over HTTP (opening `index.html` from disk will not load modules).

### Directory structure
```
design/tokens.json          single source of design truth
tools/build-tokens.mjs      generator (no dependencies)
shell-lab/
  index.html                regions + ARIA landmarks
  styles/                   tokens.css (generated) · base · components · shell
  src/core/                 pure logic: store, geometry, theme, fuzzy, calc, units, notify, spaces, command,
                            vfs, memorylane, intents, markdown, workflows (+ dom, a11y, icons)
  src/shell/                session (boot/lock), wm, taskbar, command UI, flow, notifications, widgets,
                            wallpaper, file index, dialogs/menus/toasts, shortcuts
  src/apps/                 files, notes, calendar+tasks, terminal, monitor, media, extras (clipboard,
                            screenshot, library, brief), assist, settings, welcome, about
qml-spike/Theme.qml         generated QML singleton for the native track
native/                     Stage 5 kit (unverified): image, KWin script, QML shell, services, polkit
tests/unit, tests/ui
docs/                       these documents
```

### Coding standards
ES modules, no globals, one responsibility per module, pure logic separated from DOM, state changes only through `store.set()`, events through `bus`, user text via `textContent`/`esc()`. JSDoc types on public functions. Conventional commits.

## B. Native image (Stage 5 — files in `native/`, not yet built; see native/README.md)

1. Start from a Fedora Atomic bootc base (Kinoite for KWin + Plasma services).
2. `Containerfile` layers: YUKI shell package, KWin config/scripts, Yuki apps, fonts, default wallpapers, branding, Flatpak remotes.
3. CI (GitHub/Forgejo Actions): build → test in VM → sign image with cosign → push `ghcr.io/yuki-os/yuki:{dev,beta,stable}`.
4. ISO / disk images via bootc-image-builder.
5. Existing Fedora Atomic users can test with `sudo bootc switch ghcr.io/yuki-os/yuki:dev` and roll back with `sudo bootc rollback`.

Release gates: signed image, SBOM, checksums, release notes, upgrade + rollback test pass, no open critical security issues.
