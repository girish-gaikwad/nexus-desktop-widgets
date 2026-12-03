import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const _iconCache = new Map();
let _iconsDir = null;

export function setIconsBaseDir(extensionPath) {
    if (extensionPath) {
        _iconsDir = GLib.build_filenamev([extensionPath, 'icons']);
    }
}

export function getIconsDir() {
    if (_iconsDir) return _iconsDir;
    try {
        const currentFile = Gio.File.new_for_uri(import.meta.url);
        const rootDir = currentFile.get_parent()?.get_parent();
        if (rootDir) {
            _iconsDir = rootDir.get_child('icons').get_path();
        }
    } catch (_e) {
        // Fallback ignored
    }
    return _iconsDir;
}

/**
 * Resolves a custom SVG icon from `icons/` as a cached Gio.FileIcon.
 * Prefers `<name>-symbolic.svg` for CSS-recolorable line icons,
 * then `<name>.svg` for multi-tone layered artwork (e.g. weather).
 * Returns null if no matching SVG file exists.
 */
export function resolveCustomGIcon(name) {
    if (!name || typeof name !== 'string') return null;
    if (_iconCache.has(name)) {
        return _iconCache.get(name);
    }

    const dir = getIconsDir();
    if (!dir) return null;

    const candidates = name.endsWith('.svg')
        ? [name]
        : [`${name}-symbolic.svg`, `${name}.svg`];

    for (const filename of candidates) {
        const fullPath = GLib.build_filenamev([dir, filename]);
        if (GLib.file_test(fullPath, GLib.FileTest.EXISTS)) {
            const gicon = Gio.icon_new_for_string(fullPath);
            _iconCache.set(name, gicon);
            return gicon;
        }
    }

    _iconCache.set(name, null);
    return null;
}

export function clearIconCache() {
    _iconCache.clear();
}

export function listCustomIconNames() {
    const dir = getIconsDir();
    if (!dir || !GLib.file_test(dir, GLib.FileTest.IS_DIR)) return [];
    try {
        const d = Gio.File.new_for_path(dir);
        const enumerator = d.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
        const names = [];
        let info;
        while ((info = enumerator.next_file(null)) !== null) {
            const fname = info.get_name();
            if (fname.endsWith('.svg')) {
                names.push(fname.replace(/-symbolic\.svg$/, '').replace(/\.svg$/, ''));
            }
        }
        enumerator.close(null);
        return names.sort();
    } catch (_e) {
        return [];
    }
}
