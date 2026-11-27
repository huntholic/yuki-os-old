# YUKI OS — Design System

Source of truth: `design/tokens.json` → generated into `shell-lab/styles/tokens.css` (web) and `qml-spike/Theme.qml` (native) by `tools/build-tokens.mjs`. **Never hand-edit generated files.**

## 1. Concept

**The screen is a manga page. Art lives behind. Panels sit on top. Gutters separate them.**
85% professional interface, 15% artistic identity. Art is allowed in: lock screen, wallpaper, optional backgrounds, boot/loading, empty states, a small number of transitions. Never inside working surfaces.

## 2. Colour

| Token | Hex | Use |
|---|---|---|
| obsidian | `#050505` | Dark background, ink on light accent |
| charcoal | `#171717` | Raised surfaces (dark) |
| graphite | `#303030` | Strong borders, inactive controls (dark) |
| ash | `#777777` | Tertiary text, icons at rest |
| silver | `#D8D8D8` | Secondary text on dark, borders on light |
| white | `#FFFFFF` | Primary text (dark), surfaces (light) |

Semantic roles (per theme): `bg, win, s1, s2, s3, line, line2, t1, t2, t3, acc, accInk, glass, tone`.
Colour is used **only** for: the optional user accent, status meaning that must not rely on colour alone (always paired with icon + text), and user content.

Accents (opt-in): Mono (default), Silver, Red `#E5484D`, Blue `#3E8BFF`, Green `#3FA26B`, Amber `#F0A020`. Each ships with a tested ink colour for text on it.

### Contrast targets
- Body text on surfaces: ≥ 7:1 (t1), secondary ≥ 4.5:1 (t2). Tertiary (t3) is for non-essential metadata only; in High Contrast it is raised to ≥ 4.5:1.
- Focus ring: 2px accent, ≥ 3:1 against adjacent colours.
- Text over art always sits on a veil (gradient to obsidian ≥ 70%).

## 3. Typography

| Role | Family | Size / line | Weight |
|---|---|---|---|
| Display (lock clock) | Geist | clamp(80–168px) / 0.9 | 200 |
| Title (window, sheet) | Geist | 20–22px / 1.2 | 500 |
| Body | Geist | 14px (user-scalable 12–20) / 1.5 | 400 |
| Label | Geist | 11px uppercase, +0.08em | 500 |
| Numbers, system info, clock in status | Geist Mono | 12–13px | 400 |
| Japanese text (only where language requires) | Noto Sans JP | as body | 400 |

Fallback chain: Geist → Inter → system-ui. Japanese characters are **never** used as decoration.

## 4. Space, size, shape

- Base unit 4px. Scale: 2, 4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 56.
- Density presets change only row height and padding: compact (32/12), normal (38/16), roomy (44/20).
- Radii: window 10, control 7, pill 999, tile 12.
- Minimum touch target 44×44 when a touch pointer is detected; 30×30 for pointer-only icon buttons.

## 5. Elevation, glass, borders

- Borders: 1px `line` inside surfaces, 1px `line2` on window frames.
- Shadows: one level for windows/sheets, one for popovers. No glow.
- Glass (`backdrop-filter`) is allowed only on small chrome surfaces (Rail, status cluster, toasts) and is disabled by **Reduce transparency**.

## 6. Motion

| Token | Value | Use |
|---|---|---|
| `fast` | 120ms | hover, press |
| `base` | 220ms | toggles, popovers |
| `window` | 260–280ms | window open/close, snap |
| `ease` | cubic-bezier(.2,.8,.2,1) | everything that enters |

Reduced motion (system preference or setting) collapses all durations to ~0 and removes the ink wipe. Nothing essential is communicated by motion alone.

## 7. Components (shell lab)

`btn` (default, primary, ghost, small) · `ibtn` (icon button, needs aria-label) · `field` · `seg` (segmented, uses `aria-pressed`) · `tog` (switch, `role=switch` + `aria-checked`) · range · `kbd` · `tag` (with `sim` variant for simulated data) · `label` · list `item` · `card` · `empty` (illustrated empty state) · window frame · popover · toast · context menu.

Every interactive component must have: visible focus, keyboard operation, accessible name, disabled state, and a defined hover/press feedback.

## 8. Icons

24×24 grid, 1.6px stroke, round caps and joins, no fills, optical centre. One concept per icon; label always available (tooltip or text). Icons are defined once in `src/core/icons.js`.

## 9. Manga details — allowed list

| Detail | Where | Rule |
|---|---|---|
| Ink-line boot mark | Boot | Circle + slash drawn as an ink stroke; ≤ 1.8s total |
| Cinematic lock screen | Lock | Monochrome art, slow 18s settle, veil behind clock |
| Ink wipe | Space switching | Diagonal wipe ≤ 500ms, off under reduced motion |
| Screentone | Empty states, selection hint | 5–7px dot grid at ≤ 8% opacity |
| Panel gutters | Snapped windows | 6px gutter, square-ish corners when tiled |
| Illustrated empty states | Apps with no content | Circular crop of licensed/original art + plain sentence |

### Wallpaper guidelines
- Monochrome, high contrast, generous negative space on the **left third** (where the clock and widgets live).
- Subject on the right or centre-right; no text or lettering in the art.
- Ship only original or licensed works; record licence in `assets/wallpapers/LICENSES.md`.
- The default wallpaper is **Ink** — an original, procedurally drawn brush stroke (no third-party art).

## 10. Brand mark

A circle (the page) cut by a single diagonal stroke (the blade/gutter). Stroke ratio 1 : 2 (ring : slash). Works at 16px. Wordmark: "YUKI" in Geist Mono, tracked +0.6em, or "yuki" in Geist 500 in UI chrome.

## 11. Writing

Short, plain, kind. Verbs on buttons ("Turn on Silent Mode", not "Silent Mode Activation"). Never blame the user. Say what happened and what to do next. Label prototypes plainly: "Simulated — this demo can't change your hardware."
