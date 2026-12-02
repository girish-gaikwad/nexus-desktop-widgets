import Clutter from 'gi://Clutter';
import { ResourceTracker, isActorDestroyed } from '../utils/cleanup.js';

const DRAG_THRESHOLD_PX = 5;

/**
 * Handles pointer-based dragging of a widget actor with grid snapping,
 * collision preview, and lock awareness.
 */
export class DragController {
    constructor(widgetInstance, { layoutEngine, monitorManager, desktopController, settingsManager, getInstances, onCommit }) {
        this._widget = widgetInstance;
        this._layoutEngine = layoutEngine;
        this._monitorManager = monitorManager;
        this._desktopController = desktopController;
        this._settingsManager = settingsManager;
        this._getInstances = getInstances;
        this._onCommit = onCommit;
        this._tracker = new ResourceTracker();

        this._dragging = false;
        this._pointerDown = false;
        this._startStageX = 0;
        this._startStageY = 0;
        this._startActorX = 0;
        this._startActorY = 0;
        this._candidateRect = null;
        this._candidateValid = true;

        this._attach();
    }

    _attach() {
        const actor = this._widget.actor;
        this._tracker.connectSignal(actor, 'button-press-event', (_a, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY) {
                return Clutter.EVENT_PROPAGATE;
            }
            const locked = this._settingsManager.getBoolean('locked') || this._widget.record.locked;
            if (locked) {
                return Clutter.EVENT_PROPAGATE;
            }
            const editMode = this._settingsManager.getBoolean('edit-mode');
            const altHeld = (event.get_state() & Clutter.ModifierType.MOD1_MASK) !== 0;
            if (!editMode && !altHeld) {
                return Clutter.EVENT_PROPAGATE;
            }

            const [sx, sy] = event.get_coords();
            this._pointerDown = true;
            this._dragging = false;
            this._startStageX = sx;
            this._startStageY = sy;
            this._startActorX = actor.x;
            this._startActorY = actor.y;
            return Clutter.EVENT_STOP;
        });

        this._tracker.connectSignal(global.stage, 'motion-event', (_s, event) => {
            if (!this._pointerDown || isActorDestroyed(actor)) {
                return Clutter.EVENT_PROPAGATE;
            }
            const [sx, sy] = event.get_coords();
            const dx = sx - this._startStageX;
            const dy = sy - this._startStageY;

            if (!this._dragging) {
                if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
                    return Clutter.EVENT_PROPAGATE;
                }
                this._dragging = true;
                actor.add_style_class_name('nexus-widget-dragging');
                actor.get_parent()?.set_child_above_sibling(actor, null);
            }

            const workArea = this._monitorManager.getWorkArea(this._widget.record.monitor);
            const nextX = this._startActorX + dx;
            const nextY = this._startActorY + dy;

            const snapToGrid = this._settingsManager.getBoolean('snap-to-grid');
            const checkCollision = this._settingsManager.getBoolean('collision-detection');

            if (snapToGrid) {
                const { colSpan, rowSpan } = this._widget.record;
                const { col, row } = this._layoutEngine.pixelsToCell(nextX, nextY, colSpan, rowSpan, workArea);
                const snapped = this._layoutEngine.cellRectToPixels(col, row, colSpan, rowSpan, workArea);
                const collides = checkCollision && this._layoutEngine.hasCollision(
                    snapped,
                    this._getInstances().map(w => w.record),
                    this._widget.id
                );
                this._candidateRect = snapped;
                this._candidateValid = !collides;
                actor.set_position(Math.round(nextX), Math.round(nextY));
                this._desktopController.showDropPlaceholder(snapped, !collides);
            } else {
                const clamped = this._layoutEngine.clampFreeformRect(
                    nextX, nextY, actor.width, actor.height, workArea
                );
                this._candidateRect = { ...this._widget.record, ...clamped };
                this._candidateValid = true;
                actor.set_position(clamped.x, clamped.y);
            }
            return Clutter.EVENT_STOP;
        });

        this._tracker.connectSignal(global.stage, 'button-release-event', () => {
            if (!this._pointerDown) {
                return Clutter.EVENT_PROPAGATE;
            }
            this._pointerDown = false;
            if (!this._dragging) {
                return Clutter.EVENT_PROPAGATE;
            }

            this._dragging = false;
            if (!isActorDestroyed(actor)) {
                actor.remove_style_class_name('nexus-widget-dragging');
            }
            this._desktopController.hideDropPlaceholder();

            if (this._candidateRect && this._candidateValid) {
                this._onCommit(this._candidateRect);
            } else {
                // Revert to original position
                actor.set_position(this._startActorX, this._startActorY);
            }
            this._candidateRect = null;
            return Clutter.EVENT_STOP;
        });
    }

    destroy() {
        this._tracker.destroyAll();
    }
}
