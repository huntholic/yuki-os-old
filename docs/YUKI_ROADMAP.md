# YUKI OS — Roadmap

No calendar dates are promised. Complexity: S (days), M (weeks), L (1–3 months), XL (quarter+), for a small team. Each stage ends with a review against its acceptance criteria; nothing is called done without test evidence.

Two tracks run in parallel:
- **Lab track** — `shell-lab/` (web) to design and specify behaviour quickly, with unit-tested logic.
- **Native track** — Qt/QML shell on KWin inside a Fedora bootc image.

---

## Stage 1 — Foundation  *(current)*

| | |
|---|---|
| Objectives | Audit, architecture, design system, theme infrastructure, desktop shell frame, reliable window management |
| Deliverables | 8 docs · `design/tokens.json` + generator · shell lab: boot, lock, desktop, status cluster, Rail frame, window manager, Settings (Appearance, Accessibility), About (implemented vs prototype) · unit + UI tests · native spike: `Theme.qml` generated |
| Dependencies | None |
| Acceptance | Themes (dark/light/auto), accent, contrast, density, text size, motion and transparency all persist across reload; windows can be dragged, resized, snapped (halves, quarters, maximise), minimised, closed, cycled by keyboard and never end up off-screen after a viewport change; every control has an accessible name; all tests pass |
| Testing | `node --test` unit suites; Playwright UI suite incl. keyboard-only path and 360px viewport |
| Risks | Lab drifts from native → mitigated by shared tokens + ported tests |
| Complexity | M |

### Milestone plan inside Stage 1
1. **M1.1 Tokens & themes** — tokens.json, generator, CSS split, theme engine. ✅ this session
2. **M1.2 Shell frame** — boot, lock, wallpaper (original Ink default), status cluster, Rail frame. ✅ this session
3. **M1.3 Window manager** — geometry module + WM + keyboard + context menu on title bar. ✅ this session
4. **M1.4 Settings v0** — Appearance + Accessibility pages wired to the theme engine. ✅ this session
5. **M1.5 Native spike** — run `Theme.qml` in a minimal QML window on KWin (needs a Linux VM; not possible in this environment).

## Stage 2 — Core experience  *(complete in the lab — 0.2.0)*

| | |
|---|---|
| Objectives | Rail (pinned/running/workspace/command), Yuki Command, Quick Panel, Notification Center, Yuki Flow workspaces, widgets |
| Deliverables | Command with provider API (apps, settings, actions, calc, units, recent, clipboard); fuzzy ranking; Flow with per-space layouts + restore prompt; notification model with priorities, grouping, quiet hours, per-app permission; widgets (drag, resize, arrange) |
| Dependencies | Stage 1 |
| Acceptance | Command returns first results < 50 ms for 5k items in the lab (measured); Flow restore never closes a window without confirmation; notifications respect Silent Mode + per-app rules |
| Testing | Provider unit tests, ranking golden tests, Flow snapshot/restore tests, a11y of overlays |
| Risks | Command scope creep → provider interface frozen before adding AI |
| Complexity | L |
| Result | Done in the shell lab: unified taskbar (YUKI button, space chips, apps, tray, clock, bell), Yuki Command with providers (apps, settings, spaces, actions, workflows, calculator, unit conversion, timers, recent, clipboard), Yuki Flow (5 default + custom spaces, per-space windows/wallpaper/widgets/tasks/note/Silent, user-controlled restore), notifications (priorities, grouping, Silent Mode, quiet hours, per-app permissions, history, banners, sound), Notification Center, Quick Panel (real where the browser allows; hardware tiles disabled with reasons), widgets (clock, tasks, note, status; drag, resize, keyboard move). Command ranks 5,000 items in ~15 ms (budget 50 ms). |

## Stage 3 — Applications  *(complete in the lab — 0.4.0)*

Result: Files on real private storage (OPFS) with tabs, sort, filter, preview, drag & drop, upload, Trash with restore, storage use, "Set as wallpaper"; Notes (Markdown, autosave to real files); Calendar + Tasks (due dates, all spaces); Terminal (real commands on YUKI files; `rm` goes to Trash); System Monitor (real browser metrics, honest about scope); Media (play your own files); Clipboard; Screenshot (layout snapshot → PNG; pixel capture needs a portal); App Library; Daily Brief. Settings gained Workflows, Assist, Privacy (Memory Lane consent, data export/reset) and custom wallpapers. Hardware pages stay labelled "needs native build".

Original plan:

Files (tabs, sort, filter, preview, drag & drop, permissions awareness, storage, trash), Settings (all 18 sections; prototype pages labelled), Notes, Calendar, Tasks, Terminal, System Monitor, App Library, Media, Clipboard, Screenshot, Daily Brief shell.
Acceptance: each app passes the shared app checklist (keyboard, screen reader, empty/error states, density, themes). Complexity: XL.

## Stage 4 — Intelligence  *(complete in the lab — 0.4.0, without a language model)*

Result: Memory Lane ("pdf from last week", "notes about wallpaper") — names and dates always, file contents only after consent; Yuki Assist — a local intent engine (no model, says so) that asks permission per scope (once / always / never), logs every action, and refuses destructive requests; Workflows — built-in + your own, validated, stop safely on failure, runnable from Command; Daily Brief.
Decision: a real local model (e.g. via llama.cpp) is a native-build item; the permission + log layer it must go through is already built and tested.

Original plan:

Memory Lane (consented indexing, natural-language date/type parsing), Yuki AI (local-first, permission prompts, audit log), workflow automation (user-defined, confirm before destructive steps), Daily Brief, smart Flow restoration.
Acceptance: every AI action is visible, reversible or confirmed; OS fully usable with AI disabled. Complexity: XL. Risk: model size vs low-end hardware.

## Stage 5 — System engineering  *(written, not built — 0.4.0)*

Result: `native/` holds a bootc Containerfile on Fedora Kinoite, a KWin script (snap with gutters, spaces ↔ virtual desktops, same shortcuts as the lab), a Plasma shell package sketch using the generated `Theme.qml`, a hardened `yuki-indexd` user service, a polkit policy, and image build + cosign signing CI. **None of it has been built or booted** — that needs a Linux runner and test hardware (KI-9).

Original plan:

Fedora bootc image with YUKI shell, KWin config, services; installer (Anaconda or bootc-image-builder ISO); Secure Boot; disk encryption default; updates with channels + rollback; recovery entry; hardware matrix; performance budgets from measured baselines.
Acceptance: failed update rolls back automatically; install → first boot → update → rollback tested on the hardware matrix. Complexity: XL.

## Stage 6 — Production  *(release kit ready — 0.4.0 "public preview")*

Result: licence (MIT), contributing guide, code of conduct, security policy, CI for unit + UI tests, issue templates, landing page, press kit, social posts, demo video, screenshots. What is published is the **shell lab** — an honest preview of the design and experience, not an installable OS.
Still ahead: alpha image that boots, real-hardware matrix, screen-reader audit with real users, original wallpaper set by an artist, release signing of ISOs.

Original plan:

Public alpha → beta → RC → stable; docs, website, developer guide, vulnerability disclosure, release signing, known-issues list, accessibility audit by real users of assistive tech. Complexity: XL.

---

## Prioritised next actions (after 0.4.0)

1. Run `.github/workflows/image.yml` on a Linux runner; fix until the image builds; boot it in a VM.
2. Replace the Taskbar/Command QML sketches with working components; test on KWin Wayland.
3. Orca screen-reader session + keyboard-only audit with real users.
4. Original wallpaper set (commissioned or made) to replace reference art.
5. Local model behind Yuki Assist's existing permission layer.

### Earlier list (Stage 1)

1. Stand up a Fedora Atomic (Kinoite) VM and run the generated `Theme.qml` spike (M1.5).
2. Freeze the Command provider interface in the lab, with ranking tests.
3. Build Flow snapshot/restore in the lab with the "never discard work" rule as a test.
4. Commission or create original wallpapers to replace reference art.
5. Write the KWin script prototype for snapping with gutters.
