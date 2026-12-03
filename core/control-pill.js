import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';
import { ResourceTracker, isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';
import { easeActor } from '../utils/animations.js';
import { WIDGET_CATEGORIES } from './widget-registry.js';
import { GEOMETRY } from '../themes/tokens.js';
import { IconChip, loadIcon, setEllipsize, setIconSource } from '../widgets/ui/components.js';

/**
 * Nexus Control Pill — floating glass utility bar with grouped Quick Add gallery,
 * hover tooltips, and custom weighted iconography.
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
        onToggleTheme,
        onOpenPreferences,
    }) {
        this._settingsManager = settingsManager;
        this._monitorManager = monitorManager;
        this._themeManager = themeManager;
        this._registry = registry;
        this._onToggleEditMode = onToggleEditMode;
        this._onToggleLock = onToggleLock;
        this._onAddWidget = onAddWidget;
        this._onToggleTheme = onToggleTheme;
        this._onOpenPreferences = onOpenPreferences;
        this._tracker = new ResourceTracker();

        this._dragging = false;
        this._dragStart = null;
        this._addMenu = null;
        this._tooltip = null;

        this.actor = new St.BoxLayout(boxLayoutProps({
            vertical: false,
            name: 'nexus-control-pill',
            style_class: 'nexus-control-pill',
            reactive: true,
            can_focus: true,
            track_hover: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        watchActorLifecycle(this.actor);

        this._buildButtons();
        this._setupDrag();
        this.updatePosition();
        this.updateTheme();
        this.updateState();
    }

    _buildButtons() {
        this._dragHandle = loadIcon('drag-handle', 13);
        this._dragHandle.add_style_class_name('nexus-pill-grip');
        this.actor.add_child(this._dragHandle);

        this._editBtn = this._makeButton('edit', 'Toggle Edit Mode', () => {
            if (this._onToggleEditMode) this._onToggleEditMode();
        });
        this._lockBtn = this._makeButton('unlock', 'Lock / Unlock Layout', () => {
            if (this._onToggleLock) this._onToggleLock();
        });
        this._addBtn = this._makeButton('plus', 'Add Widget', () => {
            this._toggleQuickAddMenu();
        });
        this._themeBtn = this._makeButton('moon', 'Toggle Light / Dark', () => {
            if (this._onToggleTheme) this._onToggleTheme();
        });
        this._prefsBtn = this._makeButton('settings', 'Widget Manager & Preferences', () => {
            if (this._onOpenPreferences) this._onOpenPreferences();
        });

        this.actor.add_child(this._editBtn);
        this.actor.add_child(this._lockBtn);
        this._divider = new St.Widget({
            width: 1,
            height: 16,
            y_align: Clutter.ActorAlign.CENTER,
            style: 'background-color: rgba(242, 244, 248, 0.14); margin: 0 3px;',
        });
        this.actor.add_child(this._divider);
        this.actor.add_child(this._addBtn);
        this.actor.add_child(this._themeBtn);
        this.actor.add_child(this._prefsBtn);
    }

    _makeButton(iconName, tooltipText, onClick) {
        const icon = loadIcon(iconName, 15);
        const btn = new St.Button({
            style_class: 'nexus-pill-btn',
            can_focus: true,
            track_hover: true,
            accessible_name: tooltipText,
            child: icon,
        });
        btn._icon = icon;
        btn._tooltipText = tooltipText;
        this._tracker.connectSignal(btn, 'clicked', onClick);
        this._tracker.connectSignal(btn, 'notify::hover', () => {
            if (btn.hover) this._showTooltip(btn, tooltipText);
            else this._hideTooltip();
        });
        return btn;
    }

    _showTooltip(anchorBtn, text) {
        if (this._dragging || this._addMenu) return;
        const parent = this.actor.get_parent();
        if (!parent) return;

        if (!this._tooltip || isActorDestroyed(this._tooltip)) {
            this._tooltip = new St.Label({
                name: 'nexus-pill-tooltip',
                reactive: false,
            });
            watchActorLifecycle(this._tooltip);
            parent.add_child(this._tooltip);
        }

        const tokens = this._themeManager.resolveForInstance(null);
        this._tooltip.text = text;
        this._tooltip.set_style([
            `background-color: ${tokens.surfaceHex}`,
            `color: ${tokens.textPrimary}`,
            `border: 1px solid ${tokens.borderColor}`,
            `border-radius: 7px`,
            `padding: 4px 8px`,
            `font-size: 10.5px`,
            `font-weight: 600`,
            `box-shadow: ${tokens.shadow}`,
        ].join('; ') + ';');

        const [bx] = anchorBtn.get_transformed_position();
        const tipW = Math.max(80, this._tooltip.width || 110);
        const workArea = this._monitorManager.getWorkArea('primary');
        const tx = Math.max(workArea.x + 8, Math.min(bx + anchorBtn.width / 2 - tipW / 2, workArea.x + workArea.width - tipW - 8));
        const ty = this.actor.y > workArea.y + 44
            ? this.actor.y - 30
            : this.actor.y + this.actor.height + 6;
        this._tooltip.set_position(Math.round(tx), Math.round(ty));
        this._tooltip.show();
    }

    _hideTooltip() {
        if (this._tooltip && !isActorDestroyed(this._tooltip)) {
            this._tooltip.hide();
        }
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
            this._hideTooltip();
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
        this._hideTooltip();
        if (this._addMenu) {
            this._closeQuickAddMenu();
            return;
        }
        const parent = this.actor.get_parent();
        if (!parent) return;

        const tokens = this._themeManager.resolveForInstance(null);
        const reducedMotion = this._settingsManager.getBoolean('reduced-motion');

        const menu = new St.BoxLayout(boxLayoutProps({
            vertical: true,
            style_class: 'nexus-quick-add-menu',
            reactive: true,
        }));
        watchActorLifecycle(menu);

        menu.set_style([
            `background-color: ${tokens.surfaceBg}`,
            `color: ${tokens.text}`,
            `border: none`,
            `border-radius: ${GEOMETRY.cardRadius}px`,
            `padding: 12px`,
            `box-shadow: ${tokens.shadow}`,
        ].join('; ') + ';');

        const topHeader = new St.BoxLayout(boxLayoutProps({
            vertical: false,
            y_align: Clutter.ActorAlign.CENTER,
            style: 'margin-bottom: 6px; padding: 0 4px;',
        }));
        topHeader.add_child(new St.Label({
            text: 'ADD WIDGET',
            x_expand: true,
            style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.9px; color: ${tokens.textSecondary};`,
        }));
        const closeBtn = new St.Button({
            style_class: 'nexus-w-icon-btn',
            child: loadIcon('close', 12, tokens.textMuted),
        });
        closeBtn.connect('clicked', () => this._closeQuickAddMenu());
        topHeader.add_child(closeBtn);
        menu.add_child(topHeader);

        const scroll = new St.ScrollView({
            style: 'max-height: 330px; width: 276px;',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        const list = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 8px;' }));

        for (const cat of WIDGET_CATEGORIES) {
            const defs = this._registry.getByCategory(cat.id);
            if (defs.length === 0) continue;

            const catSection = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 3px;' }));
            catSection.add_child(new St.Label({
                text: cat.name.toUpperCase(),
                style: `font-family: "${tokens.monoFamily}"; font-size: 9px; font-weight: 700; letter-spacing: 0.8px; color: ${tokens.textMuted}; padding: 2px 6px;`,
            }));

            for (const def of defs) {
                const row = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 10px;',
                }));
                row.add_child(IconChip(def.icon, tokens, { size: 28, iconSize: 15, color: tokens.accent }));

                const textCol = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    style: 'spacing: 1px;',
                }));
                textCol.add_child(setEllipsize(new St.Label({
                    text: def.name,
                    style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
                })));
                textCol.add_child(setEllipsize(new St.Label({
                    text: def.description,
                    style: `font-size: 10px; color: ${tokens.textMuted};`,
                })));
                row.add_child(textCol);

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
                catSection.add_child(btn);
            }
            list.add_child(catSection);
        }

        scroll.set_child(list);
        menu.add_child(scroll);
        parent.add_child(menu);

        const [px, py] = [this.actor.x, this.actor.y];
        const menuW = 296;
        const menuH = 368;
        const workArea = this._monitorManager.getWorkArea('primary');
        const mx = Math.max(workArea.x + 12, Math.min(px - 40, workArea.x + workArea.width - menuW - 12));
        const my = py - menuH - 8 >= workArea.y ? py - menuH - 8 : py + this.actor.height + 8;
        menu.set_position(Math.round(mx), Math.round(my));
        this._addMenu = menu;

        if (!reducedMotion) {
            menu.opacity = 0;
            menu.translation_y = 6;
            easeActor(menu, { opacity: 255, translation_y: 0 }, { duration: 160, reducedMotion });
        }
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

        const pillW = Math.max(216, this.actor.width || 236);
        const pillH = Math.max(38, this.actor.height || 42);

        const x = savedX >= 0
            ? Math.min(Math.max(workArea.x + 12, savedX), workArea.x + workArea.width - pillW - 12)
            : workArea.x + Math.round((workArea.width - pillW) / 2);
        const y = savedY >= 0
            ? Math.min(Math.max(workArea.y + 12, savedY), workArea.y + workArea.height - pillH - 12)
            : workArea.y + 14;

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

        setIconSource(this._lockBtn._icon, locked ? 'lock' : 'unlock');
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
        if (this._dragHandle && !isActorDestroyed(this._dragHandle)) {
            this._dragHandle.set_style(`color: ${tokens.textMuted};`);
        }
        if (this._themeBtn?._icon && !isActorDestroyed(this._themeBtn._icon)) {
            setIconSource(this._themeBtn._icon, tokens.isDark ? 'sun' : 'moon');
        }
        for (const btn of [this._editBtn, this._lockBtn, this._addBtn, this._themeBtn, this._prefsBtn]) {
            if (btn?._icon && !isActorDestroyed(btn._icon)) {
                btn._icon.set_style(`color: ${tokens.textPrimary};`);
            }
        }
        if (this._divider && !isActorDestroyed(this._divider)) {
            this._divider.set_style(`background-color: ${tokens.borderSubtle}; margin: 0 3px;`);
        }
    }

    destroy() {
        this._closeQuickAddMenu();
        if (this._tooltip && !isActorDestroyed(this._tooltip)) {
            this._tooltip.destroy();
        }
        this._tooltip = null;
        this._tracker.destroyAll();
        if (this.actor && !isActorDestroyed(this.actor)) {
            this.actor.destroy();
        }
        this.actor = null;
    }
}
