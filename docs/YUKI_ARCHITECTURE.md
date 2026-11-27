# YUKI OS — Architecture

Status: **proposal v1 (27 Nov 2026)**. Decisions marked *Recommended* are open for review; sources are listed in §9.

---

## 1. Audit of the existing project (27 Nov 2026)

| Item | What it was | Functional? | Verdict |
|---|---|---|---|
| `yuki-os/index.html` (+ 3 PNGs) | Earlier single-file web prototypes (panels strip, animated character, etc.) | Partly — demo JS only, no state model, no tests | **Deleted** on request. Nothing reusable beyond ideas. |
| `yuki/style.css` (340 lines) | Design tokens + components for a desktop shell: palette, light/high-contrast themes, density, motion, Rail, status cluster, windows, Command, Quick Panel, toasts, app styles | Visual only — `index.html` referenced an `app.js` that did not exist | **Kept and refactored** into `design/tokens.json` + `shell-lab/styles/*` (tokens preserved 1:1). |
| `yuki/index.html` (80 lines) | Markup skeleton for boot, lock, desktop, Rail, overlays | No behaviour | Replaced by `shell-lab/index.html` with the same regions + ARIA landmarks. |
| Reference images (3) | Manga art: hands with two blades, eyes, woman with blade | — | Kept under `assets/wallpapers/reference/` as **unlicensed reference**; never default; labelled in UI. The "eyes" image contains Japanese SFX lettering. |

**Technical debt found in `style.css`:**
- One monolithic file mixing tokens, components and app-specific rules.
- Mobile layout forced windows with `!important` overrides (fragile).
- `#lock[hidden]{display:block}` hack fighting the `hidden` attribute.
- Heavy `backdrop-filter` on many surfaces (performance cost on low-end GPUs).
- Stage-3 app styles (calendar, terminal, player…) with no app behind them.

**Architectural risks found:** no state model, no persistence contract, no tests, no separation between shell, window manager and apps, unlicensed art as default.

---

## 2. What we are building — layers and boundaries

```
┌─────────────────────────────────────────────────────────────┐
│ 7. Yuki Apps        Files · Settings · Notes · Calendar ·    │  Qt 6 / QML apps (+ Flatpak 3rd-party)
│                     Terminal · Monitor · Media · Clipboard … │
├─────────────────────────────────────────────────────────────┤
│ 6. Yuki AI (opt.)   yuki-aid  — local model runtime, D-Bus,  │  separate service, permission-gated
│                     scoped permissions, optional cloud       │
├─────────────────────────────────────────────────────────────┤
│ 5. Yuki Shell       Rail · Command · Quick Panel · Notif.    │  QML on layer-shell surfaces
│                     Center · Lock · Widgets · Flow           │
├─────────────────────────────────────────────────────────────┤
│ 4. Window mgmt      KWin (Wayland compositor) + Yuki KWin    │  proven compositor, our policy
│                     scripts/effects for snapping & Flow      │
├─────────────────────────────────────────────────────────────┤
│ 3. System services  systemd · logind · NetworkManager ·      │  existing, D-Bus APIs
│                     BlueZ · PipeWire/WirePlumber · UPower ·  │
│                     power-profiles-daemon · polkit · portals │
├─────────────────────────────────────────────────────────────┤
│ 2. Update/recovery  bootc / OSTree image updates, signed,    │  transactional, rollback
│                     rollback, recovery entry                 │
├─────────────────────────────────────────────────────────────┤
│ 1. Linux foundation Fedora (Atomic / bootc base image)       │  kernel, drivers, firmware
└─────────────────────────────────────────────────────────────┘
```

Boundaries are **D-Bus interfaces and Wayland protocols**, never shared memory or private imports. Each layer can be replaced without rewriting the one above it.

---

## 3. Linux foundation — options compared

| Criterion | Fedora Atomic / bootc | Debian stable | Ubuntu LTS | Arch-based (e.g. KDE Linux model) |
|---|---|---|---|---|
| Image-based updates + rollback | **Native** (OSTree/bootc; images defined as OCI containers) | Not native (would need our own tooling) | Not for the desktop edition in the way we need | KDE Linux does this, but it is alpha |
| Kernel/Mesa freshness (new hardware) | Good (frequent releases) | Old within a release | Moderate (HWE kernels) | Very fresh |
| Build tooling we can reuse | Containerfile + GitHub/Forgejo CI; Universal Blue image-template; bootc-image-builder for ISO/disk | live-build, debos | Cubic/live-build | Custom |
| Signing | cosign on images is standard in the Universal Blue ecosystem | Manual | Manual | Manual |
| Security defaults | SELinux enforcing, Secure Boot signed kernel, composefs, sealed images in testing | AppArmor | AppArmor | Varies |
| Desktop precedent | Silverblue, Kinoite, COSMIC Atomic, Bluefin, Aurora, Bazzite | — | Pop!_OS (deb-based) | KDE Linux (alpha) |
| Risk | Fedora's 13-month support cycle → must rebase twice a year | Slow hardware enablement | Snap-centric decisions outside our control | Rolling base, small team |

**Recommended: Fedora Atomic via bootc.** It is the only option where transactional, image-based, signed, rollback-able desktops already exist in production, with container-based build pipelines we can adopt instead of inventing. Fedora 44 shipped sealed Atomic Desktop images (UKI + systemd-boot) for testing, and Fedora is moving Atomic Desktops toward bootc builds.

Mitigation for the release cadence: automated nightly rebuilds of the YUKI image on top of the current Fedora base, with an upgrade test gate (see YUKI_TESTING.md).

---

## 4. Compositor & window management — options compared

| Option | Maturity | Layer-shell (needed for our own panels) | Accessibility | Multi-monitor / HDR / VRR | Cost to us |
|---|---|---|---|---|---|
| **KWin** (KDE) | Very mature, Wayland-first in Plasma 6 | Yes (since 2020) | Orca via AT-SPI; long track record | Strong | Low–medium: scripting + effects |
| COSMIC compositor (Smithay, Rust) | Epoch 1 stable Dec 2025 | Yes (Smithay) | Improving | Good | Medium; young ecosystem |
| niri (Smithay, Rust) | Stable for daily use; scrollable tiling | Yes | Basic Orca support since 25.08 | Good | Medium; small maintainer team |
| Mutter / GNOME Shell | Very mature | **No layer-shell** → shell must be a GNOME Shell extension | Strong | Strong | High lock-in to GNOME's shell |
| Our own compositor (Smithay or wlroots) | — | Ours | We must build all of it | We must build all of it | **Very high**; 2–3 years before parity |

**Recommended: KWin as the compositor, with YUKI policy on top** (KWin scripts/effects for snapping, Flow workspaces and window rules). It gives us the most complete, accessible, multi-monitor-capable compositor without owning one. We revisit a custom compositor only if KWin blocks a core YUKI behaviour that cannot be solved upstream.

---

## 5. Desktop shell — options compared

| Option | Notes | Verdict |
|---|---|---|
| Plasma shell package (QML containment + Yuki components on plasmashell) | Reuses Plasma's battle-tested services: notifications, PowerDevil, NetworkManager-Qt, BlueZ-Qt, PipeWire volume, kscreenlocker. We own every visible pixel. | **Recommended for Stage 2–5** |
| Quickshell (QtQuick shell toolkit) | Popular for custom shells; runs on KWin for layer-shell bars/panels, but some features depend on wlroots-style protocols KWin doesn't expose. | Keep as a spike; viable later |
| Web-tech shell (Electron/Tauri/WebKit over Wayland) | Fastest to prototype; higher memory, weaker AT-SPI integration, extra runtime to secure. | **Not for production.** Used only as the *shell lab* (below). |
| GTK4 + layer-shell | Viable, good a11y, but splits the toolkit from KWin/Qt services. | Not chosen |

### The role of the web shell lab
`shell-lab/` is a **design and interaction laboratory**, not the product. It lets us iterate on layout, motion and behaviour in hours instead of days, and it carries **executable specifications**: pure-logic modules (`geometry.js`, `store.js`, `theme.js`, later `command/`) are unit-tested and will be ported 1:1 to QML/C++ with the same test cases.

The **single source of truth for design** is `design/tokens.json`. `tools/build-tokens.mjs` generates both `shell-lab/styles/tokens.css` and `qml-spike/Theme.qml`, so web and native never drift.

---

## 6. Component map (production target)

| Component | Tech | Talks to |
|---|---|---|
| `yuki-shell` (Rail, status cluster, Quick Panel, Notification Center, widgets, lock UI) | Qt 6 / QML Plasma shell package | KWin (Wayland), D-Bus services |
| `yuki-command` providers | C++/QML plugin API; providers: apps (desktop files), files (index), settings (KCM metadata), actions, calc/units, clipboard, recent, workflows, AI | `yuki-indexd`, `yuki-aid` |
| `yuki-flow` | KWin script + shell state (JSON in `~/.local/state/yuki/flow/`) | KWin, apps via session restore |
| `yuki-indexd` (Memory Lane) | Rust or C++ daemon; consented folders only; SQLite FTS5 | filesystem (inotify/fanotify), D-Bus |
| `yuki-aid` (optional) | Local runtime (llama.cpp-class), D-Bus API, portal-style permission prompts | `yuki-indexd` (only with consent) |
| Settings | QML app; pages map to system services; KCMs reused where they already exist | NetworkManager, BlueZ, PipeWire, UPower, polkit… |
| Apps distribution | Flatpak (Flathub + YUKI remote); built-ins in the image | portals |
| Updates | bootc/OSTree; channels = image tags (`stable`, `beta`, `dev`) | registry (signed with cosign) |

---

## 7. Data & state

- **User preferences:** one versioned JSON document per user (`~/.config/yuki/settings.json`), schema-migrated on load. The shell lab mirrors this with `localStorage` and the same migration code.
- **Flow layouts:** per-space JSON snapshots, written on change and on logout; restored only after the user confirms (or if they set "always restore").
- **Secrets:** never in config files — Secret Service (KWallet) only.
- **Index:** SQLite in `~/.local/share/yuki/index/`, deletable from Settings → Privacy.

---

## 8. Decisions log

| ID | Decision | Status |
|---|---|---|
| ADR-001 | Fedora Atomic via bootc as the foundation | Proposed |
| ADR-002 | KWin as compositor; no custom compositor before Stage 6 review | Proposed |
| ADR-003 | Qt 6 / QML for shell and built-in apps | Proposed |
| ADR-004 | Web shell lab for design/interaction only; never shipped | Accepted |
| ADR-005 | `design/tokens.json` is the single source of design truth | Accepted |
| ADR-006 | Reference manga images are not shipped; originals required | Accepted |

---

## 9. Sources (checked 27 Nov 2026)

- Fedora bootc initiative — https://fedoraproject.org/wiki/Initiatives/Fedora_bootc
- Fedora Atomic Desktops user guide — https://doc.fedoraproject.org/ko/atomic-desktops/
- Build disk images for Atomic Desktops with image-builder (F45 change) — https://fedoraproject.org/wiki/Changes/BuildAtomicDesktopsWithImageBuilder
- Sealed Fedora Atomic Desktop images (Apr 2026) — https://planet.kde.org/siosms-blog-2026-04-27-sealed-fedora-atomic-desktop-bootable-container-images/
- The Register on Fedora 44 sealed images — https://www.theregister.com/2026/04/29/fedora_44_countless_versions/
- LWN on bootc — https://lwn.net/Articles/1042708/
- Universal Blue image-template — https://github.com/ublue-os/image-template
- bootc-image-builder GitHub Action — https://github.com/osbuild/bootc-image-builder-action
- KWin layer-shell implementation — https://invent.kde.org/plasma/kwin/-/merge_requests/202
- Noctalia docs on running a Quickshell shell under KWin — https://docs.noctalia.dev/noctalia/v5.5.0/compositor-settings/kde/
- Quickshell — https://quickshell.org/about
- COSMIC Epoch 1 / Pop!_OS 24.04 — https://system76.com/blog/post/pop-os-letter-from-our-founder
- KDE Linux alpha — https://planet.kde.org/nate-graham-2025-09-06-announcing-the-alpha-release-of-kde-linux
- niri accessibility — https://niri-wm.github.io/niri/Accessibility.html
