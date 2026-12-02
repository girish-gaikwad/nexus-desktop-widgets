/*
 * Adapted from Desktop Widgets (https://github.com/r3nhick/desktop-widgets)
 * Copyright (c) r3nhick and contributors - GPL-3.0
 */
import Clutter from 'gi://Clutter';

let _gnomeMajor = 46;
try {
    const Config = await import('resource:///org/gnome/shell/misc/config.js');
    const parsed = parseInt(String(Config.PACKAGE_VERSION).split('.')[0], 10);
    if (Number.isFinite(parsed)) {
        _gnomeMajor = parsed;
    }
} catch (_e) {
    // Running outside GNOME Shell (e.g. GJS unit tests or GTK4 prefs)
}

export function getGnomeMajorVersion() {
    return _gnomeMajor;
}

export function isGnome51Plus() {
    return _gnomeMajor >= 51;
}

/**
 * Returns St.BoxLayout constructor props compatible with GNOME 45-51+.
 */
export function boxLayoutProps(props = {}) {
    const result = { ...props };
    if (_gnomeMajor >= 51) {
        if ('vertical' in result) {
            result.orientation = result.vertical
                ? Clutter.Orientation.VERTICAL
                : Clutter.Orientation.HORIZONTAL;
            delete result.vertical;
        }
    } else if ('orientation' in result) {
        result.vertical = result.orientation === Clutter.Orientation.VERTICAL;
        delete result.orientation;
    }
    return result;
}
