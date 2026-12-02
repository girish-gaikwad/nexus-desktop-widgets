# Contributing to Nexus Widgets

Thank you for your interest in contributing to Nexus Widgets!

## Development Setup

1. Clone the repository and compile schemas:
   ```bash
   glib-compile-schemas schemas/
   ```
2. Run the automated unit tests:
   ```bash
   gjs -m tests/run-tests.js
   ```
3. Symlink or install to `~/.local/share/gnome-shell/extensions/nexus-desktop-widgets@girish.dev` using `./install.sh`.

## Guidelines

- Follow GPL-3.0 licensing and preserve upstream attribution in `THIRD_PARTY_NOTICES.md`.
- Keep `prefs.js` and `widgets/catalog.js` free of GNOME Shell (`St`, `Clutter`, `Meta`, `Shell`) imports.
- Every widget must clean up all GLib timers, signals, and file monitors in `destroy()`.
- Never store tokens or sensitive user data in plaintext logs.
