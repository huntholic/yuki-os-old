# YUKI OS — Security & Privacy

## 1. Principles
- Secure by default; convenience never disables a protection (SELinux stays enforcing, Secure Boot stays on).
- Least privilege for apps (Flatpak sandbox + portals) and for our own services.
- No hidden telemetry. Any future analytics are opt-in, documented, and viewable before sending.
- The user can always see what is stored, where, and delete it.

## 2. Threat model (initial)

| Asset | Threat | Actor | Mitigation |
|---|---|---|---|
| User files | Malicious or compromised app reads everything | Third-party app | Flatpak sandbox, document portal, per-app permissions UI |
| Credentials | Theft from config/logs | Malware, careless code | Secret Service (KWallet) only; no secrets in config, env or logs; secret scanning in CI |
| OS image | Tampered update | Network attacker, compromised mirror | Signed images (cosign/sigstore), verify before staging, TLS pinning to registry |
| Boot chain | Bootkit | Local/physical | Secure Boot, signed UKI, measured boot where TPM available |
| Data at rest | Laptop theft | Physical | LUKS2 full-disk encryption offered by default at install; TPM unlock optional, passphrase fallback |
| Session | Unlocked screen | Physical | Lock on idle/lid, lock screen in a separate process, no notification content on lock by default |
| Search index | Index leaks private content | App, other user | Consent per folder, index stored per user (0700), excluded paths, one-click delete |
| AI assistant | Over-reach, prompt injection from documents | Content attacker | Scoped permissions, explicit confirmation for actions, content treated as data, action log, cloud off by default |
| Network | Tracking, MITM | Network | Firewall (firewalld) on with sane zones, MAC randomisation for Wi-Fi scans, DNS-over-TLS option, VPN integration |
| Supply chain | Malicious dependency | Upstream | Pinned dependencies, SBOM per image, `osv-scanner`/`grype` in CI, reproducible builds goal |

## 3. Controls by layer
- **Foundation:** Fedora kernel + SELinux enforcing, composefs/sealed images (tracking Fedora's work), automatic security updates on the stable channel.
- **Shell:** runs unprivileged; privileged actions go through polkit with clear prompts; lock screen isolated.
- **Apps:** Flatpak with least-privilege manifests for built-ins; Settings → Privacy shows per-app camera, mic, location, files, notifications.
- **Services:** systemd hardening (`ProtectSystem`, `NoNewPrivileges`, `PrivateTmp`, seccomp filters) for `yuki-indexd` and `yuki-aid`.

## 4. Privacy controls (user-facing)
Settings → Privacy & Security will include: Search indexing (on/off, folders), AI (off by default, local/cloud, per-scope permissions, action history), Location, Camera, Microphone, Screen sharing, Clipboard history (on/off, auto-clear), Diagnostics (off; opt-in, preview before send), "What YUKI stores about you" page with delete buttons.

## 5. Vulnerability reporting
`SECURITY.md` in the main repo: private reporting address, PGP key, 90-day coordinated disclosure, advisories published with CVE where applicable, fixes shipped on all supported channels.

## 6. Shell lab specifics (this repository)
- No secrets, tokens or network calls. Lock-screen "password" is not checked or stored — it is a UI demo and says so on screen.
- Preferences are stored in `localStorage` under one versioned key; Settings → About shows exactly what is stored and has a reset.
- User-supplied text is always inserted with `textContent` or escaped.
- Files created in the lab live in the browser's Origin Private File System for this site only; nothing is uploaded. Clearing site data removes them (Files shows this).
- Memory Lane reads names and dates by default; it reads **inside** files only after the user says yes, and the choice can be changed in Settings → Privacy.
- Yuki Assist: every scope (calendar, notes, files, settings…) needs permission — once, always, or never — and every action is written to a log the user can read and clear. Requests to delete are refused and redirected to Trash.
- Workflows are validated before running and stop on the first failed step; they cannot delete anything.
- Custom wallpapers are copied into Pictures/Wallpapers; only the path is stored in settings. Files over 25 MB or non-images are rejected.
- Markdown is rendered by a small escaping renderer (no raw HTML, `javascript:` links blocked) — unit-tested against XSS payloads.
