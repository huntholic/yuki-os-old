# Contributing to YUKI OS

Thank you for helping. YUKI is calm by design — contributions should be too.

## Before you start
- Read `docs/YUKI_PRODUCT_VISION.md` and `docs/YUKI_DESIGN_SYSTEM.md`.
- Open an issue first for anything bigger than a small fix, so we agree on the direction.

## Ground rules
1. **Never fake functionality.** A control either works or is clearly labelled as a prototype / "needs native build".
2. **Keyboard and screen reader first.** Every control has a name, a focus style and a keyboard path.
3. **Tokens, not values.** Colours, spacing, radius and motion come from `design/tokens.json`. Run `node tools/build-tokens.mjs` after changing it.
4. **No hidden telemetry, no secrets, no network calls** in the shell lab.
5. **Destructive actions are confirmed** and, where possible, reversible (Trash, not delete).
6. No decorative Japanese characters, no characters/mascots; the manga touch is in ink, panels and gutters.

## Workflow
```bash
node tools/build-tokens.mjs
python3 -m http.server 8080 -d shell-lab
tools/check.sh          # tokens → unit tests → UI tests (must be green)
```
- Pure logic goes in `shell-lab/src/core/` with unit tests in `tests/unit/`.
- UI behaviour gets a check in `tests/ui/test_shell.py`.
- Commits: Conventional Commits (`feat(files): …`, `fix(wm): …`).
- PRs: describe what changed, how you tested it, and attach a screenshot for UI changes.

## Native work (`native/`)
Everything there is unverified until it builds in CI and boots in a VM. If you get it running, please document exactly what you changed in `docs/YUKI_TESTING.md`.
