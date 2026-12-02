import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';
import { ResourceTracker, isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';

/**
 * Nexus Control Pill — minimal, native GNOME floating utility bar
 * for managing desktop widgets without obstructing the workspace.
 */
export class ControlPill {
    constructor({
        settingsManager,
        monitorManager,
        themeManager,
        registry,
        onToggleEditMode,
        onToggleLock,
        onAddWidget,
        onCycleTheme,
        onOpenPreferences,
    }) {
        this._settingsManager = settingsManager;
        this._monitorManager = monitorManager;
        this._themeManager = themeManager;
        this._registry = registry;
        this._onToggleEditMode = onToggleEditMode;
        this._onToggleLock = onToggleLock;
        this._onAddWidget = onAddWidget;
        this._onCycleTheme = onCycleTheme;
        this._onOpenPreferences = onOpenPreferences;
        this._tracker = new ResourceTracker();

        this._dragging = false;
        this._dragStart = null;
        this._addMenu = null;

        this.actor = new St.BoxLayout(boxLayoutProps({
            vertical: false,
            name: 'nexus-control-pill',
            style_class: 'nexus-control-pill',
            reactive: true,
            can_focus: true,
            track_hover: true,
        }));
        watchActorLifecycle(this.actor);

        this._buildButtons();
        this._setupDrag();
        this.updatePosition();
        this.updateTheme();
        this.updateState();
    }

    _buildButtons() {
        this._dragHandle = new St.Icon({
            icon_name: 'open-menu-symbolic',
            icon_size: 13,
            style_class: 'nexus-pill-grip',
        });
        this.actor.add_child(this._dragHandle);

        this._editBtn = this._makeButton('document-edit-symbolic', 'Toggle Edit Mode', () => {
            if (this._onToggleEditMode) this._onToggleEditMode();
        });
        this._lockBtn = this._makeButton('changes-allow-symbolic', 'Lock / Unlock Layout', () => {
            if (this._onToggleLock) this._onToggleLock();
        });
        this._addBtn = this._makeButton('list-add-symbolic', 'Add Widget', () => {
            this._toggleQuickAddMenu();
        });
        this._themeBtn = this._makeButton('applications-graphics-symbolic', 'Switch Theme', () => {
            if (this._onCycleTheme) this._onCycleTheme();
        });
        this._prefsBtn = this._makeButton('preferences-system-symbolic', 'Widget Manager & Preferences', () => {
            if (this._onOpenPreferences) this._onOpenPreferences();
        });

        for (const btn of [this._editBtn, this._lockBtn, this._addBtn, this._themeBtn, this._prefsBtn]) {
            this.actor.add_child(btn);
        }
    }

    _makeButton(iconName, accessibleName, onClick) {
        const icon = new St.Icon({ icon_name: iconName, icon_size: 15 });
        const btn = new St.Button({
            style_class: 'nexus-pill-btn',
            can_focus: true,
            accessible_name: accessibleName,
            child: icon,
        });
        btn._icon = icon;
        this._tracker.connectSignal(btn, 'clicked', onClick);
        return btn;
    }

    _setupDrag() {
        this._tracker.connectSignal(this.actor, 'button-press-event', (_a, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY) return Clutter.EVENT_PROPAGATE;
            const [sx, sy] = event.get_coords();
            this._dragStart = { sx, sy, ax: this.actor.x, ay: this.actor.y };
            this._dragging = false;
            return Clutter.EVENT_PROPAGATE;
        });

        this._tracker.connectSignal(global.stage, 'motion-event', (_s, event) => {
            if (!this._dragStart || isActorDestroyed(this.actor)) return Clutter.EVENT_PROPAGATE;
            const [sx, sy] = event.get_coords();
            const dx = sx - this._dragStart.sx;
            const dy = sy - this._dragStart.sy;
            if (!this._dragging && Math.hypot(dx, dy) < 8) return Clutter.EVENT_PROPAGATE;
            this._dragging = true;
            const workArea = this._monitorManager.getWorkArea('primary');
            const nx = Math.max(workArea.x + 12, Math.min(this._dragStart.ax + dx, workArea.x + workArea.width - this.actor.width - 12));
            const ny = Math.max(workArea.y + 12, Math.min(this._dragStart.ay + dy, workArea.y + workArea.height - this.actor.height - 12));
            this.actor.set_position(Math.round(nx), Math.round(ny));
            return Clutter.EVENT_STOP;
        });

        this._tracker.connectSignal(global.stage, 'button-release-event', () => {
            if (!this._dragStart) return Clutter.EVENT_PROPAGATE;
            const wasDragging = this._dragging;
            this._dragStart = null;
            this._dragging = false;
            if (wasDragging && !isActorDestroyed(this.actor)) {
                this._settingsManager.setInt('control-pill-x', Math.round(this.actor.x));
                this._settingsManager.setInt('control-pill-y', Math.round(this.actor.y));
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        });
    }

    _toggleQuickAddMenu() {
        if (this._addMenu) {
            this._closeQuickAddMenu();
            return;
        }
        const parent = this.actor.get_parent();
        if (!parent) return;

        const menu = new St.BoxLayout(boxLayoutProps({
            vertical: true,
            style_class: 'nexus-quick-add-menu',
            reactive: true,
        }));
        watchActorLifecycle(menu);

        const tokens = this._themeManager.resolveForInstance(null);
        menu.set_style([
            `background-color: ${tokens.surfaceBg}`,
            `color: ${tokens.textPrimary}`,
            `border: 1px solid ${tokens.borderColor}`,
            `border-radius: ${Math.min(14, tokens.radius)}px`,
            `padding: 8px`,
            `box-shadow: ${tokens.shadow}`,
        ].join('; ') + ';');

        const scroll = new St.ScrollView({
            style: 'max-height: 280px; width: 220px;',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        const list = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 2px;' }));

        for (const def of this._registry.getAll()) {
            const row = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'spacing: 8px;' }));
            row.add_child(new St.Icon({ icon_name: def.icon, icon_size: 14 }));
            row.add_child(new St.Label({ text: def.name, y_align: Clutter.ActorAlign.CENTER }));
            const btn = new St.Button({
                style_class: 'nexus-quick-add-item',
                can_focus: true,
                x_expand: true,
                child: row,
            });
            btn.connect('clicked', () => {
                this._closeQuickAddMenu();
                if (this._onAddWidget) this._onAddWidget(def.id);
            });
            list.add_child(btn);
        }

        scroll.set_child(list);
        menu.add_child(scroll);
        parent.add_child(menu);

        const [px, py] = [this.actor.x, this.actor.y];
        const menuW = 236;
        const menuH = 296;
        const workArea = this._monitorManager.getWorkArea('primary');
        const mx = Math.max(workArea.x + 12, Math.min(px, workArea.x + workArea.width - menuW - 12));
        const my = py - menuH - 8 >= workArea.y ? py - menuH - 8 : py + this.actor.height + 8;
        menu.set_position(Math.round(mx), Math.round(my));
        this._addMenu = menu;
    }

    _closeQuickAddMenu() {
        if (this._addMenu && !isActorDestroyed(this._addMenu)) {
            this._addMenu.destroy();
        }
        this._addMenu = null;
    }

    updatePosition() {
        if (isActorDestroyed(this.actor)) return;
        const workArea = this._monitorManager.getWorkArea('primary');
        const savedX = this._settingsManager.getInt('control-pill-x');
        const savedY = this._settingsManager.getInt('control-pill-y');

        const pillW = Math.max(200, this.actor.width || 220);
        const pillH = Math.max(36, this.actor.height || 40);

        const x = savedX >= 0
            ? Math.min(Math.max(workArea.x + 12, savedX), workArea.x + workArea.width - pillW - 12)
            : workArea.x + Math.round((workArea.width - pillW) / 2);
        const y = savedY >= 0
            ? Math.min(Math.max(workArea.y + 12, savedY), workArea.y + workArea.height - pillH - 12)
            : workArea.y + workArea.height - pillH - 20;

        this.actor.set_position(x, y);
    }

    updateState() {
        if (isActorDestroyed(this.actor)) return;
        const visible = this._settingsManager.getBoolean('show-control-pill');
        this.actor.visible = visible;

        const editMode = this._settingsManager.getBoolean('edit-mode');
        const locked = this._settingsManager.getBoolean('locked');

        if (editMode) {
            this._editBtn.add_style_class_name('nexus-pill-btn-active');
        } else {
            this._editBtn.remove_style_class_name('nexus-pill-btn-active');
        }

        this._lockBtn._icon.icon_name = locked ? 'changes-prevent-symbolic' : 'changes-allow-symbolic';
        if (locked) {
            this._lockBtn.add_style_class_name('nexus-pill-btn-active');
        } else {
            this._lockBtn.remove_style_class_name('nexus-pill-btn-active');
        }
    }

    updateTheme() {
        if (isActorDestroyed(this.actor)) return;
        const tokens = this._themeManager.resolveForInstance(null);
        this.actor.set_style([
            `background-color: ${tokens.surfaceBg}`,
            `color: ${tokens.textPrimary}`,
            `border: 1px solid ${tokens.borderColor}`,
            `border-radius: 999px`,
            `box-shadow: ${tokens.shadow}`,
        ].join('; ') + ';');
    }

    destroy() {
        this._closeQuickAddMenu();
        this._tracker.destroyAll();
        if (this.actor && !isActorDestroyed(this.actor)) {
            this.actor.destroy();
        }
        this.actor = null;
    }
}
