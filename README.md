# Nexus Widgets

A modular, native GNOME Shell desktop widget ecosystem built with GJS, St/Clutter, and GTK4/Libadwaita.

## Features

- **15 Functional Native Widgets**:
  - **Time & Productivity**: Clock (Digital & Analog), Calendar, Pomodoro, Todo
  - **System & Hardware**: System HUD, NVIDIA Monitor (`nvidia-smi`), Terminal Monitor
  - **Media & Environment**: Music Player (MPRIS2 + Local Folder GStreamer playback), Weather (Open-Meteo), Ambient Scene (Cairo Lava/Particles/Waves)
  - **Personal Workspace**: Quick Notes, App Launcher, Folder Launcher, GitHub Activity, Clipboard (opt-in privacy)
- **Responsive Desktop Grid**: Configurable cell size, spacing, margin, grid snapping, collision detection, and Edit/Lock modes.
- **Nexus Control Pill**: Minimal floating controller for toggling Edit Mode, locking layout, adding widgets, switching themes, and opening Preferences.
- **8 Switchable Visual Themes**:
  - *Nexus Original* (dark graphite + pista green accents)
  - *Grid Desktop* (crisp structured cards)
  - *Desktop Widgets Glass* (clear/regular/frosted glass + tint)
  - *Paper*, *Cyberpunk*, *Liquid Glass*, *Anime*, *Obsidian*
  - System, Light, Dark, and Automatic time-based appearance + per-widget overrides.
- **Native GTK4/Libadwaita Manager**: Overview, Widget Library, Desktop Layout, Appearance with live preview, Preferences, and About.

## Requirements

- GNOME Shell 45, 46, 47, or 48 (tested on GNOME Shell 46 Wayland / Pop!_OS)
- `glib-compile-schemas`
- Optional: `nvidia-smi` for NVIDIA GPU monitoring, GStreamer (`gi://Gst`) for local music playback

## Installation

```bash
./install.sh
```

Then enable the extension:

```bash
gnome-extensions enable nexus-desktop-widgets@girish.dev
```

## Uninstallation

```bash
./uninstall.sh
```

## Running Unit Tests

```bash
gjs -m tests/run-tests.js
```

## License

Licensed under **GPL-3.0**. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
