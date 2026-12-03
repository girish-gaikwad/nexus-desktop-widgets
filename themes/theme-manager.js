import { resolveEffectiveDarkMode, resolveThemeTokens } from './tokens.js';

/**
 * Coordinates global Light/Dark appearance, curated accent swatch selection,
 * and per-widget cardStyle resolution across all mounted widgets.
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

        for (const key of ['appearance-mode', 'accent-color']) {
            this._unwatchers.push(this._settingsManager.watch(key, notify));
        }
        this._unwatchers.push(this._settingsManager.watchInterface('color-scheme', notify));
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

    isEffectiveDark() {
        const appearanceMode = this._settingsManager.getString('appearance-mode');
        return resolveEffectiveDarkMode(appearanceMode, this.isSystemDark());
    }

    resolveForInstance(instanceRecord = null, { scale = 1.0, sizeMode = 'standard' } = {}) {
        const isDark = this.isEffectiveDark();
        const accentId = this._settingsManager.getString('accent-color') || 'violet';
        const cardStyle = instanceRecord?.settings?.cardStyle || 'default';

        return resolveThemeTokens({
            isDark,
            accentId,
            cardStyle,
            scale,
            sizeMode,
        });
    }

    toggleLightDark() {
        const nextMode = this.isEffectiveDark() ? 'light' : 'dark';
        this._settingsManager.setString('appearance-mode', nextMode);
        return nextMode;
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
