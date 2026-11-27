# Native track spike (M1.5)

`Theme.qml` is **generated** from `design/tokens.json` by `tools/build-tokens.mjs`. It is a QML singleton exposing the palette, both themes, density, radii, gutter and motion durations, so the native shell and the web lab share one design language.

Not yet run: this environment has no Qt 6 or Wayland session. Next step (Roadmap M1.5): in a Fedora Kinoite VM, register `Theme.qml` as a singleton in a `qmldir`, render a test window with a title bar, a button and a switch, and compare against `tests/ui/screenshots/`.
