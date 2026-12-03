import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { ResourceTracker, isActorDestroyed } from '../utils/cleanup.js';
import { loadIcon } from '../widgets/ui/components.js';

/**
 * Provides corner and edge resize handles in Edit Mode with grid-span snapping
 * and min/max constraint enforcement.
 */
export class ResizeController {
    constructor(widgetInstance, { layoutEngine, monitorManager, desktopController, settingsManager, getInstances, onCommit }) {
        this._widget = widgetInstance;
        this._layoutEngine = layoutEngine;
        this._monitorManager = monitorManager;
        this._desktopController = desktopController;
        this._settingsManager = settingsManager;
        this._getInstances = getInstances;
        this._onCommit = onCommit;
        this._tracker = new ResourceTracker();

        this._resizing = false;
        this._mode = null;
        this._startX = 0;
        this._startY = 0;
        this._startRect = null;
        this._candidateRect = null;
        this._candidateValid = true;

        this._handles = [];
        this._buildHandles();
        this._attachStageEvents();
    }

    _buildHandles() {
        const defs = [
            { mode: 'se', xAlign: Clutter.ActorAlign.END, yAlign: Clutter.ActorAlign.END, icon: 'resize', cls: 'nexus-resize-handle' },
            { mode: 'e', xAlign: Clutter.ActorAlign.END, yAlign: Clutter.ActorAlign.CENTER, icon: null, cls: 'nexus-resize-edge-v' },
            { mode: 's', xAlign: Clutter.ActorAlign.CENTER, yAlign: Clutter.ActorAlign.END, icon: null, cls: 'nexus-resize-edge' },
        ];

        for (const def of defs) {
            const handle = new St.Button({
                style_class: def.cls,
                reactive: true,
                can_focus: false,
                x_expand: true,
                y_expand: true,
                x_align: def.xAlign,
                y_align: def.yAlign,
                visible: false,
            });
            if (def.icon) {
                handle.set_child(loadIcon(def.icon, 12));
            }

            this._tracker.connectSignal(handle, 'button-press-event', (_h, event) => {
                if (event.get_button() !== Clutter.BUTTON_PRIMARY) {
                    return Clutter.EVENT_PROPAGATE;
                }
                const locked = this._settingsManager.getBoolean('locked') || this._widget.record.locked;
                if (locked) return Clutter.EVENT_PROPAGATE;

                const [sx, sy] = event.get_coords();
                this._resizing = true;
                this._mode = def.mode;
                this._startX = sx;
                this._startY = sy;
                this._startRect = {
                    x: this._widget.actor.x,
                    y: this._widget.actor.y,
                    width: this._widget.actor.width,
                    height: this._widget.actor.height,
                };
                this._widget.actor.add_style_class_name('nexus-widget-resizing');
                return Clutter.EVENT_STOP;
            });

            this._widget.overlayLayer.add_child(handle);
            this._handles.push(handle);
        }
    }

    _attachStageEvents() {
        this._tracker.connectSignal(global.stage, 'motion-event', (_s, event) => {
            if (!this._resizing || isActorDestroyed(this._widget.actor)) {
                return Clutter.EVENT_PROPAGATE;
            }
            const [sx, sy] = event.get_coords();
            const dx = sx - this._startX;
            const dy = sy - this._startY;

            const rawW = this._mode.includes('e') ? this._startRect.width + dx : this._startRect.width;
            const rawH = this._mode.includes('s') ? this._startRect.height + dy : this._startRect.height;

            const workArea = this._monitorManager.getWorkArea(this._widget.record.monitor);
            const grid = this._layoutEngine.getGridDimensions(workArea);
            const snapToGrid = this._settingsManager.getBoolean('snap-to-grid');
            const checkCollision = this._settingsManager.getBoolean('collision-detection');

            if (snapToGrid) {
                const { colSpan, rowSpan } = this._layoutEngine.pixelsToSpan(
                    rawW, rawH, this._widget.definition, null, workArea, this._widget.record.settings
                );
                const snapped = this._layoutEngine.cellRectToPixels(
                    this._widget.record.col,
                    this._widget.record.row,
                    colSpan,
                    rowSpan,
                    workArea
                );
                const collides = checkCollision && this._layoutEngine.hasCollision(
                    snapped,
                    this._getInstances().map(w => w.record),
                    this._widget.id
                );
                this._candidateRect = snapped;
                this._candidateValid = !collides;
                const minSpan = this._layoutEngine.clampSpanToValid(1, 1, this._widget.definition, workArea, this._widget.record.settings);
                const minW = minSpan.colSpan * grid.cell + (minSpan.colSpan - 1) * grid.gap;
                const minH = minSpan.rowSpan * grid.cell + (minSpan.rowSpan - 1) * grid.gap;
                const nextW = Math.max(minW, Math.round(rawW));
                const nextH = Math.max(minH, Math.round(rawH));
                this._widget.actor.set_size(nextW, nextH);
                this._widget.handleLiveResize(nextW, nextH);
                this._desktopController.showDropPlaceholder(snapped, !collides);
            } else {
                const clamped = this._layoutEngine.clampFreeformRect(
                    this._startRect.x, this._startRect.y, rawW, rawH, workArea
                );
                this._candidateRect = { ...this._widget.record, ...clamped };
                this._candidateValid = true;
                this._widget.actor.set_size(clamped.width, clamped.height);
                this._widget.handleLiveResize(clamped.width, clamped.height);
            }
            return Clutter.EVENT_STOP;
        });

        this._tracker.connectSignal(global.stage, 'button-release-event', () => {
            if (!this._resizing) return Clutter.EVENT_PROPAGATE;
            this._resizing = false;
            if (!isActorDestroyed(this._widget.actor)) {
                this._widget.actor.remove_style_class_name('nexus-widget-resizing');
            }
            this._desktopController.hideDropPlaceholder();

            if (this._candidateRect && this._candidateValid) {
                this._onCommit(this._candidateRect);
            } else if (this._startRect && !isActorDestroyed(this._widget.actor)) {
                this._widget.actor.set_size(this._startRect.width, this._startRect.height);
            }
            this._candidateRect = null;
            this._startRect = null;
            return Clutter.EVENT_STOP;
        });
    }

    setVisible(visible) {
        for (const h of this._handles) {
            if (!isActorDestroyed(h)) {
                h.visible = Boolean(visible);
            }
        }
    }

    destroy() {
        this._tracker.destroyAll();
        this._handles = [];
    }
}
