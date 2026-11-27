# Security policy

## Reporting a vulnerability
Please **do not** open a public issue. Use GitHub's private reporting:
repository → **Security** → **Report a vulnerability**.

Include what you found, how to reproduce it, and the impact you expect. We aim to reply within
7 days and to coordinate disclosure within 90 days.

## Scope
- `shell-lab/` — the web shell lab (XSS, data loss, storage handling, permission bypass in Yuki Assist).
- `native/` — image, services, polkit policy (unverified, but reports are welcome).

## What the shell lab does and doesn't do
- No network requests, analytics or telemetry. (Fonts may load from Google Fonts; offline falls back.)
- Settings live in `localStorage`; files live in the browser's private storage (OPFS) for this site.
- The lock screen does not authenticate — it says so on screen.
- Yuki Assist asks before every new kind of action and logs everything it does.

Details: `docs/YUKI_SECURITY.md`.
