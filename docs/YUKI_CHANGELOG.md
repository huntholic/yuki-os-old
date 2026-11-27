# YUKI OS — Changelog

Format: Keep a Changelog. Versions follow `0.<stage>.<milestone>` until the first public alpha.

## [0.5.0] — 2026-11-27 — Web, Software, edited film

### Added
- **Web** app: search with Google (default), DuckDuckGo or Bing, or type an address; quick links; **web apps** — save any site as an app (shows in Command and App Library). Opens real browser tabs.
- **Software** app: Flathub catalogue (Firefox, Google Chrome, Brave, Chromium, Edge, Telegram, Discord, Signal, Zoom, Thunderbird, LibreOffice, ONLYOFFICE, Obsidian, VS Code, VLC, Spotify, OBS, Kdenlive, Audacity, GIMP, Inkscape, Krita, Blender, Steam, RetroArch) with search, categories, real install commands and Flathub pages. Install is disabled in the lab and says why.
- Command: "Open <address>" for typed addresses, and "Search Google for …" as a last-place fallback.
- Native: Firefox kept as default browser (Kinoite base image), Discover shown as "Software", opt-in recommended apps on first boot.
- Edited demo film (`docs/media/yuki-film.mp4`).

### Changed
- Pinned apps add Web (migration v3 → v4 only touches the old default set).

## [0.4.0] — 2026-11-27 — Stages 3–6: apps, intelligence, native kit, public preview

### Added
- **Files** on real private storage (OPFS; memory fallback): places, tabs, breadcrumbs, list/grid, sort, filter, preview, drag & drop move + upload, rename, duplicate, Trash with restore and "delete forever" (confirmed), storage use, keyboard (arrows, Enter, F2, Delete, Shift+F10).
- **Memory Lane**: search by type, time and words ("pdf from last week"); reading inside files only after consent (Settings → Privacy).
- **Notes** (Markdown, autosave, safe preview), **Calendar**, **Tasks** (due dates, all spaces), **Terminal** (works on YUKI files; `rm` → Trash), **System Monitor**, **Media**, **Clipboard**, **Screenshot** (layout snapshot → PNG), **App Library**, **Daily Brief**.
- **Yuki Assist**: local intents, permission per scope (once / always / never), action log, refuses destructive requests. No language model — stated in the app.
- **Workflows**: build your own in Settings; validated; run from Command.
- **Custom wallpaper**: choose any picture (Settings → Appearance or Files → Set as wallpaper); Fill / Fit / Centre; black-and-white or colour; per space; Ensō stays the default.
- **native/** (unverified): bootc Containerfile (Fedora Kinoite), KWin snapping + spaces script, Plasma shell sketch, hardened Memory Lane service, polkit policy, image build + signing CI.
- **Release kit**: MIT licence, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, CI, issue templates, landing page, press kit, social posts, demo video.

### Changed
- Pinned apps: Files, Notes, Calendar, Terminal, Daily Brief, Settings (migration v2 → v3 keeps your own pins).

### Fixed
- Right-click on a file could open the desktop menu instead of the file menu.

## [0.2.0] — 2026-11-27 — Stage 2 (Core experience) + desktop redesign

### Added
- **Taskbar (Rail v2):** one bar — YUKI button (opens Command), space chips (one icon per space, current inverted, dot = has windows), pinned/running apps (active app inverted, ink underline for running), system tray, clock, notification bell with unread badge. Manga-panel double gutters between sections. Drag to reorder pinned apps.
- **Yuki Command:** provider architecture; calculator (safe parser, no eval), unit conversion (length, mass, data, time, speed, volume, temperature), timers/reminders, workflows (Focus session, Start work, Wind down), recent items, clipboard history, spaces, actions, settings; grouped results, Tab between groups, hint items for features not built yet.
- **Yuki Flow:** Work, Study, Creative, Gaming, Personal + custom spaces (up to 9). Each remembers windows, wallpaper, widgets, tasks, note and Silent Mode. Switching hides — never closes — windows. Delete moves windows. Restore after restart asks first ("Always restore" optional).
- **Notifications:** priorities, per-app permissions (banners / center only / off), Silent Mode, quiet hours, urgent breakthrough, grouping, history, banners with actions, soft chime. Notification Center with clear/dismiss and empty state.
- **Quick Panel:** Silent Mode, theme, night light, brightness (dims YUKI), alert volume, battery/network from the browser; Wi-Fi, Bluetooth, power mode shown disabled with the native service they need.
- **Widgets:** Clock, Tasks, Note, Status — per space; drag, resize, 8 px grid, keyboard move mode.
- **Settings:** Notifications, Spaces, Widgets pages; clipboard history controls in Privacy.
- **Wallpaper "Ensō":** original procedural ink circle cut by a blade stroke — the YUKI mark as art.

### Changed
- Top-left clock and top-right status pill replaced by the taskbar + clock widget. Store schema v2 (migrates v0/v1).

### Fixed (found by tests)
- `-3^2` evaluated to 9 (now −9, standard precedence).
- Flow could overwrite a saved session at startup before the user chose to restore it — writes are now held until the decision.

### Verified
70/70 unit tests · 114/114 UI checks (two consecutive green runs).

## [0.1.0] — 2026-11-27 — Stage 1, Milestone 1 (Foundation)

### Added
- Product vision, architecture (with foundation/compositor/shell comparison and sources), design system, roadmap, security, testing and build docs.
- `design/tokens.json` and `tools/build-tokens.mjs` generating `tokens.css` and `qml-spike/Theme.qml`.
- Shell lab: boot animation, cinematic lock screen, original procedural "Ink" wallpaper, top-left date, status cluster, floating Rail frame, window manager (drag, resize, minimise, maximise, fullscreen, snap to halves/quarters with gutters, keyboard cycling, focus, stay-on-screen), title-bar context menu, toasts, Settings (Appearance, Accessibility, About-this-build), persistence with schema version + migration.
- Unit tests (geometry, store, theme, tokens) and Playwright UI tests.

### Changed
- `style.css` from the audit split into generated tokens + base/components/shell styles; values preserved.
- Mobile window layout now computed by the window manager instead of `!important` CSS overrides.

### Removed
- Earlier single-file web prototypes (`yuki-os/`), animated character, panels strip — deleted on request.

### Fixed (found by the new tests)
- Accent ink colours now meet 4.5:1 in both themes.
- Window restore after a drag-snap returns to the pre-drag position.
- Final pointer position applied on release; drags/resizes can't get stuck if pointer capture is lost.
- `[hidden]` always hides; phone Settings navigation no longer overlaps.

### Verified
44/44 unit tests, 61/61 UI checks (see YUKI_TESTING.md §5).

### Known issues
See YUKI_TESTING.md §6.
