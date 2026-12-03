# Nexus Widgets

A native GNOME Shell desktop widget ecosystem built with GJS, St/Clutter, Cairo, and a GTK4/Libadwaita Widget Manager.

---

## Demo

### Dark Bento Mode (Green Accent)
![Nexus Widgets — Dark Bento Demo](docs/screenshots/demo-dark-bento.png)

### Light Bento Mode (Orange Accent)
![Nexus Widgets — Light Bento Demo](docs/screenshots/demo-light-bento.png)

---

## Collaborate & Add Your Own Style of Widgets

> **Want to build your own desktop widget or visual style?**
> Collaborators and contributors are warmly invited! Feel free to fork this repo, design your own style of widgets (custom Bento cards, Cairo visuals, system monitors, or workspace tools), and open a Pull Request.
>
> - Register your widget metadata in [`widgets/catalog.js`](widgets/catalog.js) and register its module in [`widgets/index.js`](widgets/index.js)
> - Implement the widget UI under `widgets/<your-widget>/index.js` using shared components in `widgets/ui/`
> - Keep repo media/screenshots organized under `docs/screenshots/`

---

## Download Latest Extension

- **Latest Release (Extension ZIP):** [Download from GitHub Releases](https://github.com/girish-gaikwad/nexus-desktop-widgets/releases/latest)
  ```bash
  gnome-extensions install --force nexus-desktop-widgets@girish.dev.shell-extension.zip
  gnome-extensions enable nexus-desktop-widgets@girish.dev
  ```
- **From Source:**

```bash
git clone https://github.com/girish-gaikwad/nexus-desktop-widgets.git
cd nexus-desktop-widgets
./install.sh
gnome-extensions enable nexus-desktop-widgets@girish.dev
```

> On Wayland, log out and log back in after installing so GNOME Shell discovers and loads the extension.
> Installing the **Inter** font (`fonts-inter` / `inter-font`) gives the intended numeral and label typography.

To uninstall:

```bash
./uninstall.sh
```

---

## Overview & Features

- **Light & Dark Bento Design System:** Clean Light and Dark themes following your system color scheme (or forced Light/Dark), 6 curated accent swatches (Violet, Blue, Teal, Green, Orange, Pink), and per-widget **Card Styles** (`Default`, `Accent`, `Inverse`).
- **Adaptive Desktop Grid:** Automatically computes square grid cells (`140px` target, `16px` gap, responsive outer margin — `12×6` on `1920×1080`) with snapping, collision detection, Edit Mode (`Super+Shift+W`), and Layout Lock.
- **15 Native Widgets:**
  - **Time & Productivity:** Clock (`minimal`, `editorial`, `analog`, `technical`), Calendar, Pomodoro, Todo
  - **System & Hardware:** System HUD, NVIDIA Monitor (`nvidia-smi`), Terminal Monitor
  - **Media & Environment:** Music Player (MPRIS2 + local GStreamer playback), Weather (Open-Meteo), Ambient Scene (Cairo)
  - **Personal Workspace:** Quick Notes, App Launcher, Folder Launcher, GitHub Activity, Clipboard (opt-in privacy)
- **GTK4 / Libadwaita Widget Manager:** Overview, searchable & filterable Widget Library, Desktop Layout & per-widget configuration (`Card Style`, quick size classes, lock, settings), Appearance, Preferences, and About.
- **Custom SVG Iconography:** 55 stroke-expanded symbolic SVG icons + 8 multi-tone weather SVGs (`icons/`).

---

## Requirements

- GNOME Shell **45, 46, 47, or 48**
- `glib-compile-schemas`
- Optional: `nvidia-smi` for NVIDIA GPU monitoring, GStreamer (`gi://Gst`) for local music playback

---

## Contributing

Contributions, bug reports, and widget ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for full guidelines.

```bash
# 1. Compile GSettings schemas after modifying schemas/*.xml
glib-compile-schemas schemas/

# 2. Run the automated GJS unit test suite
gjs -m tests/run-tests.js

# 3. Install locally and test in a nested Wayland session
./install.sh
dbus-run-session -- gnome-shell --nested --wayland
```

---

## License

Licensed under **GPL-3.0**. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
