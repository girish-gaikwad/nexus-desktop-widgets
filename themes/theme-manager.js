import { getThemePreset, THEME_LIST } from './presets/index.js';
import { resolveEffectiveDarkMode, resolveThemeTokens } from './tokens.js';

/**
 * Coordinates global theme selection, system appearance tracking,
 * per-widget overrides, and live theme updates across all mounted widgets.
 */
export class ThemeManager {
    constructor(settingsManager) {
        this._settingsManager = settingsManager;
        this._listeners = new Set();
        this._unwatchers = [];

        const notify = () => {
            for (const cb of [...this._listeners]) {
                cb();
            }
        };

        for (const key of [
            'active-theme',
            'appearance-mode',
            'glass-mode',
            'tint-enabled',
            'tint-color',
            'global-opacity',
            'global-radius',
            'accent-color',
            'font-family',
        ]) {
            this._unwatchers.push(this._settingsManager.watch(key, notify));
        }
        this._unwatchers.push(this._settingsManager.watchInterface('color-scheme', notify));
    }

    getPresets() {
        return THEME_LIST;
    }

    isSystemDark() {
        try {
            const iface = this._settingsManager.interfaceSettings;
            if (!iface) return true;
            const scheme = iface.get_string('color-scheme');
            return scheme === 'prefer-dark';
        } catch (_e) {
            return true;
        }
    }

    resolveForInstance(instanceRecord = null) {
        const themeId = instanceRecord?.themeOverride?.themeId
            || this._settingsManager.getString('active-theme');
        const preset = getThemePreset(themeId);
        const appearanceMode = this._settingsManager.getString('appearance-mode');
        const isDark = resolveEffectiveDarkMode(appearanceMode, this.isSystemDark());

        return resolveThemeTokens({
            preset,
            widgetType: instanceRecord?.widgetType || null,
            isDark,
            globalTokens: {
                opacity: this._settingsManager.getDouble('global-opacity'),
                radius: this._settingsManager.getInt('global-radius'),
                accentColor: this._settingsManager.getString('accent-color'),
                useCustomAccent: false,
                fontFamily: this._settingsManager.getString('font-family'),
            },
            instanceOverride: instanceRecord?.themeOverride || null,
            tintEnabled: this._settingsManager.getBoolean('tint-enabled'),
            tintColor: this._settingsManager.getString('tint-color'),
            glassMode: this._settingsManager.getString('glass-mode'),
        });
    }

    cycleTheme() {
        const current = this._settingsManager.getString('active-theme');
        const ids = THEME_LIST.map(t => t.id);
        const idx = ids.indexOf(current);
        const next = ids[(idx + 1) % ids.length];
        this._settingsManager.setString('active-theme', next);
        return next;
    }

    onChanged(cb) {
        this._listeners.add(cb);
        return () => this._listeners.delete(cb);
    }

    destroy() {
        for (const unwatch of this._unwatchers) {
            unwatch();
        }
        this._unwatchers = [];
        this._listeners.clear();
    }
}
