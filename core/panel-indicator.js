import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import { loadIcon } from '../widgets/ui/components.js';

/**
 * Subtle GNOME top-bar indicator for one-click access to Nexus Widgets
 * even when application windows are maximized.
 */
export class NexusPanelIndicator {
    constructor({ settingsManager, themeManager, onOpenPreferences }) {
        this._settingsManager = settingsManager;
        this._themeManager = themeManager;
        this._onOpenPreferences = onOpenPreferences;

        this._indicator = new PanelMenu.Button(0.0, 'Nexus Widgets', false);
        const icon = loadIcon('grid', 16);
        icon.add_style_class_name('system-status-icon');
        this._indicator.add_child(icon);

        this._editItem = new PopupMenu.PopupSwitchMenuItem(
            'Edit Mode',
            this._settingsManager.getBoolean('edit-mode')
        );
        this._editItem.connect('toggled', (_item, state) => {
            this._settingsManager.setBoolean('edit-mode', state);
        });
        this._indicator.menu.addMenuItem(this._editItem);

        this._lockItem = new PopupMenu.PopupSwitchMenuItem(
            'Lock Layout',
            this._settingsManager.getBoolean('locked')
        );
        this._lockItem.connect('toggled', (_item, state) => {
            this._settingsManager.setBoolean('locked', state);
        });
        this._indicator.menu.addMenuItem(this._lockItem);

        this._pillItem = new PopupMenu.PopupSwitchMenuItem(
            'Show Control Pill',
            this._settingsManager.getBoolean('show-control-pill')
        );
        this._pillItem.connect('toggled', (_item, state) => {
            this._settingsManager.setBoolean('show-control-pill', state);
        });
        this._indicator.menu.addMenuItem(this._pillItem);

        this._indicator.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        const themeItem = new PopupMenu.PopupMenuItem('Toggle Light / Dark');
        themeItem.connect('activate', () => this._themeManager.toggleLightDark());
        this._indicator.menu.addMenuItem(themeItem);

        const prefsItem = new PopupMenu.PopupMenuItem('Widget Manager & Preferences');
        prefsItem.connect('activate', () => {
            if (this._onOpenPreferences) this._onOpenPreferences();
        });
        this._indicator.menu.addMenuItem(prefsItem);

        Main.panel.addToStatusArea('nexus-widgets-indicator', this._indicator, 0, 'right');

        this._unwatchers = [
            this._settingsManager.watch('edit-mode', () => {
                this._editItem.setToggleState(this._settingsManager.getBoolean('edit-mode'));
            }),
            this._settingsManager.watch('locked', () => {
                this._lockItem.setToggleState(this._settingsManager.getBoolean('locked'));
            }),
            this._settingsManager.watch('show-control-pill', () => {
                this._pillItem.setToggleState(this._settingsManager.getBoolean('show-control-pill'));
            }),
        ];
    }

    destroy() {
        for (const u of this._unwatchers) u();
        this._unwatchers = [];
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
