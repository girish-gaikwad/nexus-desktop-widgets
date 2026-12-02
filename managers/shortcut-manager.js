import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { logWarn } from '../utils/logger.js';

const EDIT_BINDING_NAME = 'edit-mode-shortcut';

export class ShortcutManager {
    constructor(settingsManager, onToggleEditMode) {
        this._settingsManager = settingsManager;
        this._onToggleEditMode = onToggleEditMode;
        this._registered = false;
        this._register();
        this._unwatch = this._settingsManager.watch(EDIT_BINDING_NAME, () => {
            this._unregister();
            this._register();
        });
    }

    _register() {
        try {
            Main.wm.addKeybinding(
                EDIT_BINDING_NAME,
                this._settingsManager.raw,
                Meta.KeyBindingFlags.NONE,
                Shell.ActionMode.NORMAL,
                () => {
                    if (this._onToggleEditMode) {
                        this._onToggleEditMode();
                    }
                }
            );
            this._registered = true;
        } catch (e) {
            logWarn('ShortcutManager', 'Could not register edit-mode shortcut:', e.message);
        }
    }

    _unregister() {
        if (!this._registered) return;
        try {
            Main.wm.removeKeybinding(EDIT_BINDING_NAME);
        } catch (_e) {
            // Ignore
        }
        this._registered = false;
    }

    destroy() {
        if (this._unwatch) {
            this._unwatch();
            this._unwatch = null;
        }
        this._unregister();
    }
}
