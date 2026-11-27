# native/ — YUKI OS on real hardware (Stage 5)

> **Status: written, NOT built or booted.** Everything here was authored without a Linux build
> machine, a VM or test hardware. Treat it as a reviewed starting point, not a working OS image.
> The first CI run will almost certainly need fixes. Track that in `docs/YUKI_TESTING.md` → KI-9.

| Part | Path | What it is | Verified? |
|---|---|---|---|
| OS image | `image/Containerfile` | Fedora Kinoite (KDE, atomic) bootc image + YUKI layer | No |
| Image build | `../.github/workflows/image.yml` | Build, sign (cosign), push to GHCR, make ISO with bootc-image-builder | No |
| Window policy | `kwin/yuki-tiling/` | KWin script: snap with gutters, spaces ↔ virtual desktops | No |
| Shell | `shell/` | Plasma shell package (QML) using generated `Theme.qml` | No |
| Services | `services/` | `yuki-indexd` (Memory Lane index), hardened systemd units | No |
| Policy | `polkit/` | Only admins may change system-wide YUKI settings | No |

## Why this stack
See `docs/YUKI_ARCHITECTURE.md`. In short: an image-based OS (bootc) gives atomic updates and
one-command rollback; KWin is a mature Wayland compositor we configure instead of replacing;
Qt 6/QML lets the shell use the same design tokens as the lab.

## Build it (on Linux with podman)
```bash
podman build -t ghcr.io/<you>/yuki-os:dev -f native/image/Containerfile .
# make an installer ISO
sudo podman run --rm -it --privileged --security-opt label=type:unconfined_t \
  -v ./output:/output -v /var/lib/containers/storage:/var/lib/containers/storage \
  quay.io/centos-bootc/bootc-image-builder:latest --type iso ghcr.io/<you>/yuki-os:dev
```
Test in a VM first (GNOME Boxes / virt-manager, UEFI, 4 GB RAM, 40 GB disk).

## Browser and apps
- **Browser:** Firefox is part of the Kinoite base image, so it works offline on first boot. Set as default in `/etc/xdg/mimeapps.list`; people can change it.
- **Google Chrome, Brave, Edge…** install from **Software** (KDE Discover with the Flatpak backend) or `flatpak install flathub com.google.Chrome`. Note: the Chrome package on Flathub is community-maintained, not built by Google.
- **Other apps:** Flathub through Software. Each Flatpak runs sandboxed; permissions are shown before install. Terminal tools: `toolbox` / `distrobox`. Rare system packages: `rpm-ostree install` (needs a reboot).
- **First boot:** Welcome offers `usr/share/yuki/recommended-apps.txt` as tick-boxes. Nothing installs without a tick.
- **Shell lab equivalents:** the Web app opens real browser tabs; Software shows the same Flathub IDs and copies the exact install command.

## Update, rollback, recovery
- Update: `sudo bootc upgrade` (staged; applied on reboot). Channels = image tags `:stable`, `:beta`.
- Rollback: `sudo bootc rollback` then reboot — the previous image comes back unchanged.
- Recovery: pick the previous deployment in the boot menu. `/etc` and `/var` (your files) are kept.
- Switch channel: `sudo bootc switch ghcr.io/<you>/yuki-os:beta`.

## Not done yet (honest list)
Installer branding, first-boot setup (accounts, disk encryption), hardware tiles in Quick Panel
(NetworkManager, BlueZ, UPower, PipeWire over D-Bus), xdg-desktop-portal screenshot, Secure Boot
signing of anything custom, accessibility audit with Orca, real-hardware testing.
