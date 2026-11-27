# YUKI OS

> **Silence is a feature.** A calm, black-and-white desktop for everyone — with a quiet manga touch in ink, panels and gutters.

![YUKI desktop with the Ensō wallpaper](docs/media/shot-desktop.png)

**▶ Film (90 s):** [`docs/media/yuki-film.mp4`](docs/media/yuki-film.mp4)

---

## What this is — honestly

YUKI OS is a Linux-based operating system in progress. This repository contains:

| | Status |
|---|---|
| **Shell lab** — the full desktop experience, running in a browser | ✅ Works today. Tested: 91 unit tests, 174 UI checks |
| **Design system** — one token file → CSS and Qt/QML | ✅ Works today |
| **Native kit** — Fedora bootc image, KWin script, QML shell, services | ⚠️ Written, **not yet built or booted** |

So: you can use and judge the experience today; you cannot install YUKI on a computer yet.
Anything in the lab that would need real hardware (Wi-Fi, Bluetooth, power) is shown disabled
and says why. No feature is faked.

## Try it

```bash
git clone <this repo> yuki && cd yuki
python3 -m http.server 8080 -d shell-lab
# open http://localhost:8080   (Chrome, Edge, Firefox or Safari)
```
No install, no build, no dependencies, no network calls.

## What you get

**Desktop**
- One taskbar: YUKI button, space icons, pinned + running apps, tray, clock, notifications
- Windows that snap with even manga-panel gutters — mouse, touch or keyboard
- **Yuki Flow** spaces (Work, Study, Creative, Gaming, Personal + your own): each keeps its windows, wallpaper, widgets, tasks and Silent Mode. Switching never closes anything
- **Silent Mode**, quiet hours, per-app notification rules, Notification Center, Quick Panel
- Wallpaper: **Ensō** (original, procedural) by default — or **any picture of your own** (fill / fit / centre, black-and-white or colour, per space)

**Yuki Command** (`Ctrl K`) — apps, files, settings, spaces, actions, workflows, maths, unit conversion, timers, clipboard, recent. Offline; ranks 5,000 items in ~15 ms.

**Browser & apps** — **Web** searches Google (or DuckDuckGo/Bing), opens addresses and lets you save any site as an app. **Software** lists Flathub apps — Chrome, Brave, Firefox, VLC, Spotify, LibreOffice, Krita, Steam… — with the real install command. In YUKI OS, Firefox is built in and Software installs Flatpaks in one click.

**Apps** — Files (real private storage, tabs, preview, Trash with restore), Notes (Markdown), Calendar, Tasks, Terminal (real commands on your files), System Monitor, Media, Clipboard, Screenshot, App Library, Daily Brief, Settings, Welcome, About.

**Intelligence, with consent**
- **Memory Lane** — find files the way you remember them: *"pdf from last week"*, *"notes about wallpaper"*. Reads inside files only after you say yes.
- **Yuki Assist** — open apps, add events and notes, start timers, switch spaces. Asks before every new kind of action, logs everything, refuses to delete. (No language model in this build — it says so.)
- **Workflows** — "Focus session", "Start work", "Wind down", or build your own.

**Accessibility** — keyboard for everything (`F6` moves between regions), screen-reader names on every control, high contrast, text size, density, reduced motion, large touch targets, phone layout.

| | |
|---|---|
| ![Command](docs/media/shot-command.png) | ![Memory Lane](docs/media/shot-memory-lane.png) |
| ![Yuki Assist asks first](docs/media/shot-assist.png) | ![Daily Brief](docs/media/shot-brief.png) |
| ![Web](docs/media/shot-web.png) | ![Software](docs/media/shot-software.png) |
| ![Terminal](docs/media/shot-terminal.png) | ![Your own wallpaper](docs/media/shot-custom-wallpaper.png) |

## Keyboard
`Ctrl K` Command · `Alt 1–9` spaces · `Alt Shift 1–9` move window · `Alt ← → ↑` snap · `Alt Q` Quick Panel · `Alt N` notifications · `Alt S` Silent · `Alt L` lock · `F6` next region · `?` all shortcuts

## Test it
```bash
tools/check.sh      # tokens up to date → unit tests → UI tests (Playwright + Chrome)
```
Last verified (27 Nov 2026): **91/91 unit**, **174/174 UI checks**, two consecutive green runs. CI: `.github/workflows/ci.yml`.

## Repository
| Path | What |
|---|---|
| `docs/` | Vision, architecture, design system, roadmap, security, testing, build guide, changelog |
| `design/tokens.json` | Single source of design truth |
| `shell-lab/` | The desktop (ES modules, no dependencies) |
| `native/` | Stage 5 kit — image, KWin, QML, services (unverified) |
| `tests/` | Unit (Node) and UI (Playwright) suites |
| `press/` | Press kit and post drafts |
| `tools/demo/` | `capture.py` + `film/render.py` re-make the film |

## Roadmap
Stages 1–4 done in the lab · Stage 5 written, needs a Linux build machine · Stage 6 public preview (this). Next: boot the image in a VM, real QML components, a screen-reader audit with real users, original wallpaper set by an artist, a local model behind Assist's permission layer. Details: `docs/YUKI_ROADMAP.md`.

## Contributing
Read `CONTRIBUTING.md`. Ground rule: never fake functionality.

## Licence
MIT — see `LICENSE`. Lab-only reference images are **not** part of this repository (they are unlicensed); the public build hides the option entirely.
