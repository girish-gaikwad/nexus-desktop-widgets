import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { logDebug } from '../utils/logger.js';

export const SCHEMA_ID = 'org.gnome.shell.extensions.nexus-desktop-widgets';

/**
 * Wraps Gio.Settings for Nexus Widgets with safe signal cleanup.
 */
export class SettingsManager {
    constructor(gioSettings = null) {
        this._settings = gioSettings || this._loadDefaultSettings();
        this._connections = [];
        this._interfaceSettings = null;
        try {
            this._interfaceSettings = new Gio.Settings({ schema_id: 'org.gnome.desktop.interface' });
        } catch (_e) {
            this._interfaceSettings = null;
        }
    }

    _loadDefaultSettings() {
        const schemaDir = GLib.build_filenamev([
            GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]),
            '..',
            'schemas',
        ]);
        const source = Gio.SettingsSchemaSource.new_from_directory(
            schemaDir,
            Gio.SettingsSchemaSource.get_default(),
            false
        );
        const schema = source.lookup(SCHEMA_ID, true);
        if (!schema) {
            throw new Error(`GSettings schema "${SCHEMA_ID}" not found in ${schemaDir}`);
        }
        return new Gio.Settings({ settings_schema: schema });
    }

    get raw() {
        return this._settings;
    }

    get interfaceSettings() {
        return this._interfaceSettings;
    }

    getBoolean(key) {
        return this._settings.get_boolean(key);
    }

    setBoolean(key, value) {
        this._settings.set_boolean(key, Boolean(value));
    }

    getInt(key) {
        return this._settings.get_int(key);
    }

    setInt(key, value) {
        this._settings.set_int(key, Math.round(value));
    }

    getDouble(key) {
        return this._settings.get_double(key);
    }

    setDouble(key, value) {
        this._settings.set_double(key, Number(value));
    }

    getString(key) {
        return this._settings.get_string(key);
    }

    setString(key, value) {
        this._settings.set_string(key, String(value));
    }

    getStrv(key) {
        return this._settings.get_strv(key);
    }

    setStrv(key, value) {
        this._settings.set_strv(key, value);
    }

    watch(key, callback) {
        const id = this._settings.connect(`changed::${key}`, () => {
            logDebug('SettingsManager', `Key changed: ${key}`);
            callback(key);
        });
        this._connections.push({ obj: this._settings, id });
        return () => this._disconnect(this._settings, id);
    }

    watchAny(callback) {
        const id = this._settings.connect('changed', (_s, key) => {
            callback(key);
        });
        this._connections.push({ obj: this._settings, id });
        return () => this._disconnect(this._settings, id);
    }

    watchInterface(key, callback) {
        if (!this._interfaceSettings) return () => {};
        const id = this._interfaceSettings.connect(`changed::${key}`, () => callback(key));
        this._connections.push({ obj: this._interfaceSettings, id });
        return () => this._disconnect(this._interfaceSettings, id);
    }

    _disconnect(obj, id) {
        try {
            obj.disconnect(id);
        } catch (_e) {
            // Ignore
        }
        this._connections = this._connections.filter(c => !(c.obj === obj && c.id === id));
    }

    destroy() {
        for (const { obj, id } of this._connections) {
            try {
                obj.disconnect(id);
            } catch (_e) {
                // Ignore
            }
        }
        this._connections = [];
        this._settings = null;
        this._interfaceSettings = null;
    }
}
