# Phase 0 — Architecture & Licensing Research

## 1. Environment
- **OS:** Pop!_OS / Linux
- **GNOME Shell:** 46.0
- **Session:** Wayland (`XDG_SESSION_TYPE=wayland`)
- **GJS:** 1.80.2
- **Tools verified:** `glib-compile-schemas`, `gnome-extensions`, `nvidia-smi`, `msgfmt`

## 2. Reference Comparison

| Aspect | Grid Desktop (`pelach/grid-desktop`) | Desktop Widgets (`r3nhick/desktop-widgets`) | Previous Project (`linux-widget/nexus-extension`) | Nexus Widgets (Target) |
|---|---|---|---|---|
| **License** | GPL-3.0 | GPL-3.0 | Custom | **GPL-3.0** |
| **Target GNOME** | 48–51 | 50–51 | 46 | **45–48 (tested on 46 Wayland)** |
| **Grid System** | 1x1 logical grid, collision detection, drop placeholder, Cairo grid overlay | 20px snap + cell sizes, alignment guides, edit mode | Freeform x/y + resize handles, no collision grid | **Hybrid: configurable grid (cols/rows/cell size/gap) + freeform snap + collision detection + edit/lock mode** |
| **Widget Model** | `widgetFactory` + `widgets/<cat>/<name>.js` | Self-contained `widgets/<type>/widget.js` | `BaseWidget` class + `WIDGET_REGISTRY` | **Modular `WidgetRegistry` + `WidgetInstance` + `WidgetLifecycle` with multi-instance & responsive sizes** |
| **Styling & Themes** | Pure Clutter/inline styles, accent color, font/radius/opacity | CSS + `WidgetGlass` (`Shell.BlurEffect` + Cogl shader) + `tintPalette` | 3-tier CSS (`transparent`, `translucent`, `solid`) + 5 flavors | **First-class `ThemeManager` with inheritance (System -> Global Theme -> Tokens -> Per-widget override) + Grid/Glass/Nexus Original + 5 flavors** |
| **Persistence** | GSettings JSON (`widgets`) | GSettings + `layoutDoc.js` | `~/.config/nexus-widgets/config.json` | **GSettings for extension prefs + versioned JSON (`~/.config/nexus-desktop-widgets/layout.json`) with migrations** |
| **Preferences UI** | Multi-page Adw/GTK4 (`appearancePage`, `storePage`, etc.) | Adw/GTK4 `prefs.js` + `widgetPickerDialog` | Basic `prefs.js` + in-shell modal | **Native GTK4/Libadwaita `prefs.js` (Overview, Widget Library, Desktop Layout, Appearance, Preferences, About) + Nexus Control Pill** |

## 3. Licensing Conclusion
Both reference repositories are **GPL-3.0**. Nexus Widgets adopts **GPL-3.0** to remain fully compatible with all adapted utilities (`actorLifecycle`, `gnomeCompat`, Liquid Glass shader concepts, and grid algorithms) and documents all upstream authors in `THIRD_PARTY_NOTICES.md`.
