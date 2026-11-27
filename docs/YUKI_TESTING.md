# YUKI OS — Testing Strategy

"Never claim a feature is complete without evidence."

## 1. Test pyramid

| Level | Lab track (now) | Native track (later) |
|---|---|---|
| Unit | `node --test tests/unit` — geometry, store/migrations, theme resolution, token generator | Qt Test / Catch2 with the **same cases** ported |
| Integration | Playwright against the lab served locally | KWin scripted sessions in a VM (openQA) |
| UI / visual | Playwright screenshots at 1440×900 and 390×844, dark + light | openQA needles |
| Accessibility | Scripted checks: every button/link has a name, landmarks exist, focus visible, keyboard-only path; manual Orca runs later | Orca + AT-SPI tree assertions; sessions with assistive-tech users |
| Performance | Lab: long-task and input-delay sampling (informational only) | Boot time, app launch, frame time, memory after 8h idle — budgets set after hardware targets are fixed |
| Security | No network calls, no `innerHTML` with user data (lint rule planned) | Image signature verification, SELinux denials = test failures, dependency scans |
| Upgrade / recovery | n/a | Upgrade N-1→N, interrupted update (power cut in VM), rollback, recovery boot |
| Hardware | n/a | Matrix: Intel/AMD/NVIDIA GPU, HiDPI, multi-monitor, touch, laptops |

## 2. How to run (lab)
```bash
node tools/build-tokens.mjs          # regenerate tokens.css + Theme.qml
node --test tests/unit               # unit tests
python3 tests/ui/test_shell.py       # UI tests (needs Chrome + Playwright)
```
`tools/check.sh` runs all three and fails on the first error.

## 3. Acceptance checklist for any shell surface or app
- [ ] Works with keyboard only; focus order logical; Esc closes overlays
- [ ] Every control has an accessible name and role
- [ ] Dark, light and high-contrast readable
- [ ] Text size 12→20 without clipping; compact/normal/roomy densities
- [ ] Reduced motion respected
- [ ] Empty, loading and error states designed
- [ ] Simulated data labelled as simulated

## 4. Failure scenarios to cover
Low memory, app crash (window must close cleanly and offer reopen), network loss, display removed/resolution change (windows clamped back on screen — covered in lab), interrupted update, corrupt preferences (lab: store falls back to defaults and keeps a backup — covered).

## 5. Results — Milestone 1 (27 Nov 2026)
- Unit: **44/44** (geometry 15, store 10, theme + tokens + WCAG contrast 14, fuzzy 5).
- UI: **61/61**, four consecutive green runs after hardening (Chrome, Playwright).
- Bugs found by tests and fixed: 4 accent colours had unreadable text (contrast < 4.5:1); restoring a snapped window returned it to the drag position instead of its pre-drag place; the last pointer movement could be lost on release (resize/move); hidden popovers rendered as empty boxes; phone Settings navigation overlapped.

### Stage 2 (0.2.0)
- Unit: **70/70** (adds calculator, units, notification policy incl. quiet hours across midnight, spaces model, command engine, v1→v2 migration, 5k-item ranking budget: worst ~15 ms of 50 ms).
- UI: **114/114**, two consecutive green runs — includes "switching spaces never closes windows", "deleting a space moves windows", "restore only after consent", Silent/quiet-hours/per-app delivery, Notification Center, Quick Panel, widgets (mouse + keyboard), accessible names in every overlay.

### Stages 3–6 (0.4.0)
- Unit: **90/90** (adds paths + VFS incl. trash/restore, Memory Lane parser, Assist intents incl. refusing destructive requests, extractive summary, Markdown XSS safety, workflow validation, custom-wallpaper settings sanitising).
- UI: **160/160**, two consecutive green runs. New checks: all 12 new apps open with every control named; Files create/rename (F2)/Delete→Trash/Restore on real OPFS storage; Memory Lane asks before reading contents, then finds a note by content; Files tabs; Notes saves real Markdown files and renders safely; Terminal `cd/echo >/cat/ls/calc/find/rm`; Calendar → Daily Brief; Command finds files; Assist asks permission, adds the event on the right date, logs it, refuses "delete all my files"; custom workflow built in Settings runs from Command; Screenshot writes a PNG; custom wallpaper from a picture (fit, colour, survives restart, Files → Set as wallpaper), Ensō stays default.
- Bug found and fixed by these tests: right-clicking a file opened the desktop menu on top of the file menu (the list redrew under the pointer). The desktop menu now ignores events an app already handled.
- Static checks only (no build possible here): native JSON/XML/YAML parse, KWin script syntax.

### 0.5.0
- Unit: **91/91** (adds address-vs-search resolution, unsafe schemes refused, catalogue commands).
- UI: **174/174**, two consecutive green runs (adds Web search opens a real tab, web apps saved and found by Command, typed address offered, Software search + honest disabled Install + real install command copied, accessible names).

## 6. Known issues
| ID | Issue | Severity |
|---|---|---|
| KI-1 | Lab cannot test multi-monitor; geometry module is monitor-agnostic but untested with real outputs | Medium |
| KI-2 | Accessibility checked by script + keyboard; no real screen-reader session yet | Medium |
| KI-3 | Fonts load from Google Fonts in the lab; offline falls back to Inter/system-ui | Low |
| KI-4 | Lab files live in the browser's private storage (OPFS) for this site; clearing site data deletes them. Export what matters. | Medium |
| KI-6 | Timers live in memory; a reload cancels running timers | Low |
| KI-7 | Clipboard history records copies made inside YUKI only (browsers don't expose the system clipboard history) | Info |
| KI-8 | Quick Panel brightness dims YUKI, not the display; Wi-Fi/Bluetooth/power need native services | Info |
| KI-9 | `native/` (image, KWin script, QML shell, services, CI) has never been built or booted | High |
| KI-10 | Yuki Assist has no language model; it understands a fixed set of requests | Info |
| KI-11 | Screenshot is a layout snapshot, not a pixel capture | Info |
| KI-12 | Websites can't be shown inside the lab (sites forbid embedding); Web opens real tabs instead | Info |
| KI-13 | Software can't install in the lab; it shows real Flathub IDs and commands | Info |
| KI-5 | Reference wallpapers are unlicensed and labelled; default is the original Ink wallpaper | Info |
