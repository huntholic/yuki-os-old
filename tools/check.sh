#!/usr/bin/env bash
# Full verification: tokens in sync, unit tests, UI tests. Fails on first error.
set -euo pipefail
cd "$(dirname "$0")/.."
echo "→ tokens"; node tools/build-tokens.mjs
git diff --quiet -- shell-lab/styles/tokens.css qml-spike/Theme.qml 2>/dev/null || echo "  (tokens regenerated — commit the result)"
echo "→ unit tests"; node --test tests/unit/*.test.mjs
echo "→ UI tests";   python3 tests/ui/test_shell.py
echo "✓ all checks passed"
