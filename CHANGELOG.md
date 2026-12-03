# Changelog

## 1.1.0 (2026-12-03)
- **Light + Dark Bento System & Adaptive Grid:**
  - Simplified themes to **Light** and **Dark** (`system` | `light` | `dark`) with **6 curated accent swatches** (`violet`, `blue`, `teal`, `green`, `orange`, `pink`) and per-widget `cardStyle` (`default` | `accent` | `inverse`), replacing legacy presets, glass/blur, tint mode, and `themeOverride`.
  - Replaced fixed `110×110` grid cells with an adaptive square grid (`140px` target cell, `16px` gap, responsive outer margin — `12×6` on `1920×1080`), 5 layout size classes (`strip`, `compact`, `wide`, `tall`, `large`), and strict per-widget span bounds (`minSpan` / `defaultSpan` / `maxSpan` / `layouts`).
  - Added `UnavailableState` clamping so offline/unsupported widgets clamp to their smallest valid span without displaying raw error strings.
  - Added v3 layout migration (`CURRENT_LAYOUT_VERSION = 3`) converting legacy pixel dimensions to adaptive grid spans with center-point mapping and collision resolution.
  - Added 63 custom 24×24 SVG icons (`55` GNOME-compatible filled-outline `-symbolic.svg` icons + `8` layered weather SVGs).
  - Fixed Control Pill icon visibility, Calendar homogeneous column alignment + midnight rollover, Clock `BarMeter` import + stacked layout spacing, and Terminal Monitor telemetry guards.
  - Upgraded the GTK4/Libadwaita Widget Manager (`prefs.js`) with reactive cross-page syncing, wrapping category filters, live Appearance toggles, quick size-class selectors, and folder pickers.

## 1.0.0 (2026-12-02)
- Initial release of Nexus Widgets (`nexus-desktop-widgets@girish.dev`).
- Modular widget engine with multi-instance support, lifecycle management, and responsive layouts.
- Desktop grid engine with snapping, collision detection, drag/resize, edit mode, lock mode, and Control Pill.
- 15 functional widgets across Time, System, Media, and Personal Workspace categories.
- Native GTK4/Libadwaita preferences window.
