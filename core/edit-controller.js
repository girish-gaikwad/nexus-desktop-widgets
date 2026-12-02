import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';
import { ResourceTracker, isActorDestroyed } from '../utils/cleanup.js';

/**
 * Manages Edit Mode overlays on each widget: selection outline,
 * contextual action bar (Settings, Lock, Remove), and edit-mode styling.
 */
export class EditController {
    constructor(widgetInstance, { onRemove, onOpenSettings, onToggleLock }) {
        this._widget = widgetInstance;
        this._onRemove = onRemove;
        this._onOpenSettings = onOpenSettings;
        this._onToggleLock = onToggleLock;
        this._tracker = new ResourceTracker();
        this._actionBar = null;
        this._lockIcon = null;

        this._buildActionBar();
    }

    _buildActionBar() {
        this._actionBar = new St.BoxLayout(boxLayoutProps({
            vertical: false,
            style_class: 'nexus-edit-actions',
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
            visible: false,
        }));

        const settingsBtn = this._makeBtn('emblem-system-symbolic', 'Widget Settings', () => {
            if (this._onOpenSettings) this._onOpenSettings(this._widget.id);
        });

        this._lockIcon = new St.Icon({
            icon_name: this._widget.record.locked ? 'changes-prevent-symbolic' : 'changes-allow-symbolic',
            icon_size: 13,
        });
        const lockBtn = new St.Button({
            style_class: 'nexus-edit-action-btn',
            can_focus: true,
            child: this._lockIcon,
        });
        this._tracker.connectSignal(lockBtn, 'clicked', () => {
            if (this._onToggleLock) this._onToggleLock(this._widget.id);
        });

        const removeBtn = this._makeBtn('window-close-symbolic', 'Remove Widget', () => {
            if (this._onRemove) this._onRemove(this._widget.id);
        }, 'nexus-edit-action-btn-danger');

        this._actionBar.add_child(settingsBtn);
        this._actionBar.add_child(lockBtn);
        this._actionBar.add_child(removeBtn);

        this._widget.overlayLayer.add_child(this._actionBar);
    }

    _makeBtn(iconName, _tooltip, onClick, extraClass = '') {
        const btn = new St.Button({
            style_class: `nexus-edit-action-btn ${extraClass}`.trim(),
            can_focus: true,
            child: new St.Icon({ icon_name: iconName, icon_size: 13 }),
        });
        this._tracker.connectSignal(btn, 'clicked', onClick);
        return btn;
    }

    setEditMode(enabled) {
        if (isActorDestroyed(this._widget.actor)) return;
        if (enabled) {
            this._widget.actor.add_style_class_name('nexus-widget-edit-mode');
            if (this._actionBar) this._actionBar.show();
        } else {
            this._widget.actor.remove_style_class_name('nexus-widget-edit-mode');
            if (this._actionBar) this._actionBar.hide();
        }
        this.syncLockState();
    }

    syncLockState() {
        if (this._lockIcon && !isActorDestroyed(this._lockIcon)) {
            this._lockIcon.icon_name = this._widget.record.locked
                ? 'changes-prevent-symbolic'
                : 'changes-allow-symbolic';
        }
    }

    destroy() {
        this._tracker.destroyAll();
        this._actionBar = null;
        this._lockIcon = null;
    }
}
