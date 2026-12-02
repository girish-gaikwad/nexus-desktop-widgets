import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const decoder = new TextDecoder('utf-8');
const encoder = new TextEncoder();

export function getConfigDir() {
    return GLib.build_filenamev([GLib.get_user_config_dir(), 'nexus-desktop-widgets']);
}

export function getCacheDir() {
    return GLib.build_filenamev([GLib.get_user_cache_dir(), 'nexus-desktop-widgets']);
}

export function ensureDir(path) {
    const dir = Gio.File.new_for_path(path);
    if (!dir.query_exists(null)) {
        dir.make_directory_with_parents(null);
    }
    return path;
}

export function readJsonFile(path, fallback = null) {
    try {
        const file = Gio.File.new_for_path(path);
        if (!file.query_exists(null)) {
            return fallback;
        }
        const [ok, bytes] = file.load_contents(null);
        if (!ok) return fallback;
        return JSON.parse(decoder.decode(bytes));
    } catch (_e) {
        return fallback;
    }
}

export function writeJsonAtomic(path, data) {
    const parent = GLib.path_get_dirname(path);
    ensureDir(parent);
    const json = JSON.stringify(data, null, 2);
    const file = Gio.File.new_for_path(path);
    file.replace_contents(
        encoder.encode(json),
        null,
        false,
        Gio.FileCreateFlags.REPLACE_DESTINATION,
        null
    );
}

export function readTextFile(path, fallback = '') {
    try {
        const file = Gio.File.new_for_path(path);
        if (!file.query_exists(null)) return fallback;
        const [ok, bytes] = file.load_contents(null);
        return ok ? decoder.decode(bytes) : fallback;
    } catch (_e) {
        return fallback;
    }
}
