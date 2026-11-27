# YUKI OS — Product Vision

> "Silence is a feature." · "Less noise. More control."

## 1. What YUKI is

YUKI OS is a Linux-based desktop operating system with its own desktop experience. It is for everyone who uses a computer: students, professionals, developers, designers, creators, businesses, enthusiasts and complete beginners.

It should feel **calm, minimal, intelligent, premium, elegant, modern, professional, accessible and distinctive**. Someone who has never used Linux should be able to use it on day one; an expert should never feel boxed in.

YUKI is **not** an anime-themed desktop, a game UI, a web dashboard or a Linux skin. The manga influence is atmosphere, not decoration.

## 2. Design thesis

**The screen is a manga page. Art lives behind. Panels sit on top. Gutters separate them.**

| Layer | What it is | Share of the experience |
|---|---|---|
| Art | Wallpaper, lock screen, boot, empty states, a few transitions | ~15% |
| Panels | Windows, Rail, Quick Panel, Command — clean professional UI | ~85% |
| Gutters | Thin rules and consistent spacing that separate panels | the glue |

## 3. Principles

1. **Quiet by default.** Nothing moves, blinks or interrupts without a reason. Notifications earn their place.
2. **One way in.** Yuki Command finds and does anything. The Rail shows what matters now.
3. **Readable first.** Art never sits under text without a veil. Contrast targets are WCAG 2.2 AA minimum, AAA for body text in High Contrast.
4. **Honest software.** A control either works or says it is a prototype. No fake toggles, no hidden telemetry.
5. **Local-first.** Search, commands and AI basics work offline. Cloud is opt-in.
6. **Respect work.** Never silently close or discard user work. Restoration is predictable and user-controlled.
7. **Depth on demand.** Beginners see a clean default; advanced settings are one level deeper, never hidden.

## 4. Who it is for — and what they need first

| Person | First-week need | YUKI answer |
|---|---|---|
| Beginner | "Where is everything?" | Rail + Yuki Command + plain-language Settings |
| Student | Focus, notes, deadlines | Study Space, Silent Mode, Daily Brief, Notes |
| Professional | Calendar, files, meetings | Work Space, Memory Lane, Quick Panel |
| Developer | Terminal, containers, keyboard | Terminal, keyboard-first everything, Flatpak + toolbox |
| Creator | Colour, large files, media | Creative Space, colour-accurate mode, Media |
| Gamer | Performance, no interruptions | Gaming Space, Steam via Flatpak, power profile |

## 5. Signature experiences

- **Yuki Command** — universal launcher: apps, files, settings, actions, calculations, unit conversions, clipboard, recent items, workflows, shortcuts, optional AI. Fast, fuzzy, keyboard-first, extensible providers, works offline.
- **Yuki Flow** — workspaces (Work, Study, Creative, Gaming, Personal, custom) that remember apps, layouts, documents, tasks, widgets, notification and focus preferences. Restoration after restart is offered, never forced.
- **Memory Lane** — find files by what you remember ("the PDF I edited yesterday").
- **Silent Mode** — notifications held, motion reduced, visual noise lowered.
- **Daily Brief** — today's events, tasks, recent documents, important notifications.
- **Yuki AI (optional)** — local-first assistant with explicit, per-scope permissions.

## 6. What success looks like

- A new user can connect Wi-Fi, open a browser, find a file and change the wallpaper without help.
- Keyboard-only and screen-reader users can complete the same tasks.
- Users describe it as "calm" and "fast" — measured by usability sessions, not claimed.
- Updates never leave a machine unbootable (image-based updates with rollback).

## 7. Non-goals (for now)

- Writing a kernel or a new driver stack.
- A proprietary app store or package format.
- Mandatory accounts, mandatory cloud or mandatory AI.
- Replicating Windows, macOS or any Linux desktop layout.

## 8. Artwork and licensing

The three supplied manga images are **reference material** for mood, lighting and composition. They are not licensed for distribution. The shell lab shows them only behind an explicit "reference, not for release" label. Shipping wallpapers must be original or properly licensed (see YUKI_DESIGN_SYSTEM.md §9).
