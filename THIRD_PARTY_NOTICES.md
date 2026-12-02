# Third-Party Notices & Attributions

Nexus Widgets is licensed under the **GNU General Public License v3.0 (GPL-3.0)**.
See [LICENSE](LICENSE) for the full license text.

This project was designed and built using architectural patterns, GNOME Shell
compatibility techniques, and visual concepts studied from and adapted after the
following open-source projects:

## 1. Grid Desktop
- **Repository:** https://github.com/pelach/grid-desktop
- **Author:** pelach and contributors
- **License:** GNU General Public License v3.0 (GPL-3.0)
- **Concepts & Patterns Adapted:**
  - Logical desktop grid math, cell sizing, collision detection, and empty-spot search
  - Drag-and-drop placeholder preview, multi-monitor grid coordination, and layout persistence
  - Cairo-based grid overlay rendering (`St.DrawingArea`)

## 2. Desktop Widgets
- **Repository:** https://github.com/r3nhick/desktop-widgets
- **Author:** r3nhick and contributors
- **Forked from:** Widgets (https://github.com/TheRealSourcer/widgets) by TheRealSourcer
- **License:** GNU General Public License v3.0 (GPL-3.0)
- **Concepts & Patterns Adapted:**
  - Modular widget registry and lifecycle (`render`, `style`, `supportedSizes`)
  - Actor destruction tracking (`utils/actorLifecycle.js`) and GNOME Shell version compatibility helpers (`utils/gnomeCompat.js`)
  - Liquid Glass backdrop architecture (`Shell.BlurEffect` + Cogl shader snippet for Clear/Regular/Frosted appearances) and Tint palette system

## 3. System Icons & Fonts
- **Adwaita Symbolic Icons:** Provided by GNOME / Adwaita icon theme (LGPL-3.0 / CC-BY-SA-3.0) via system `St.Icon` lookups.
- **Open-Meteo Weather API:** Used at runtime by the Weather widget (CC-BY-4.0 data).
