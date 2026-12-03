# Nexus Widgets — Implementation Progress

## Completed
- [x] Phase 0: Environment inspection (GNOME 46.0 Wayland, GJS 1.80.2, NVIDIA RTX 3050 Laptop GPU)
- [x] Phase 0: Cloned and inspected `pelach/grid-desktop` and `r3nhick/desktop-widgets`
- [x] Phase 0: Inspected previous `linux-widget/nexus-extension` (untouched)
- [x] Phase 0: License audit (GPL-3.0) & `THIRD_PARTY_NOTICES.md`
- [x] Phase 1: Project foundation (`/home/girish/projects/nexus-desktop-widgets`), clean Git `main` branch, GSettings schema compiled
- [x] Phase 2: Desktop grid engine (`LayoutEngine`), `DesktopController`, `DragController`, `ResizeController`, `EditController`, `ControlPill`
- [x] Phase 3: Widget engine (`WidgetRegistry`, `WidgetInstance`, `WidgetEngine`, `ResourceTracker`, multi-instance & responsive sizing)
- [x] Phase 4: Theme engine (`ThemeManager`, 8 distinct presets, `GlassBackdrop`, tint mode, per-widget overrides)
- [x] Phase 5: All 15 functional widgets implemented
- [x] Phase 6: Native GTK4/Libadwaita Preferences (Overview, Widget Library, Desktop Layout, Appearance, Preferences, About)
- [x] Phase 7: Automated GJS unit tests & local installation (`install.sh`)
- [x] Phase 8: Open-source documentation (`README.md`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `THIRD_PARTY_NOTICES.md`, `CHANGELOG.md`)
- [x] Round 3 & Round 4 (Phase 0 + Phase 1):
  - Simplified theme system to Light & Dark + 6 curated accent swatches + per-widget `cardStyle` (`default`, `accent`, `inverse`)
  - Replaced fixed grid with adaptive square grid (`140px` target cell, `16px` gap), 5 size classes, and size matrix clamping
  - Bumped layout migration to v3 (`CURRENT_LAYOUT_VERSION = 3`) and added `UnavailableState` clamping
  - Converted 55 symbolic SVGs to GNOME-compatible filled outline paths and fixed Step 0 bugs
  - Upgraded Widget Manager (`prefs.js` & `preferences/pages/*`) with reactive cross-page sync, size-class selector, and folder picker

## Runtime Note (Wayland)
- Re-run `./install.sh` to sync the updated extension to `~/.local/share/gnome-shell/extensions/nexus-desktop-widgets@girish.dev/`.
- On GNOME Shell Wayland, log out and log back in (or start a nested `dbus-run-session -- gnome-shell --nested --wayland` session) so GNOME Shell reloads the updated ES modules.
