import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { ResourceTracker, isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';
import { GEOMETRY, hexToRgba, parseHexColor, resolveAccentSwatch } from '../themes/tokens.js';
import { logDebug } from '../utils/logger.js';

/**
 * Manages the desktop wallpaper-layer container, restacking below windows,
 * edit-mode grid overlay, and drag/resize drop placeholders.
 */
export class DesktopController {
    constructor(monitorManager, layoutEngine, settingsManager) {
        this._monitorManager = monitorManager;
        this._layoutEngine = layoutEngine;
        this._settingsManager = settingsManager;
        this._tracker = new ResourceTracker();
        this._restacking = false;
        this._gridCanvas = null;
        this._dropPlaceholder = null;
        this._editMode = false;

        this.layer = new St.Widget({
            name: 'nexus-desktop-layer',
            reactive: false,
            x: 0,
            y: 0,
        });
        watchActorLifecycle(this.layer);

        this.widgetContainer = new St.Widget({
            name: 'nexus-widget-container',
            reactive: false,
            x: 0,
            y: 0,
        });
        watchActorLifecycle(this.widgetContainer);
        this.layer.add_child(this.widgetContainer);

        global.window_group.add_child(this.layer);
        this._ensureBelowWindows();

        this._tracker.connectSignal(global.display, 'restacked', () => this._ensureBelowWindows());
        this._tracker.connectSignal(global.window_group, 'child-added', () => this._ensureBelowWindows());
        this._tracker.addDisposer(
            this._monitorManager.onChanged(() => {
                if (this._editMode) {
                    this._rebuildGridOverlay();
                }
            })
        );
    }

    _ensureBelowWindows() {
        if (this._restacking || isActorDestroyed(this.layer) || !global.window_group) {
            return;
        }
        this._restacking = true;
        try {
            const children = global.window_group.get_children();
            let bgActor = null;
            for (const child of children) {
                if (child instanceof Meta.BackgroundGroup ||
                    child.constructor?.name?.includes('Background')) {
                    bgActor = child;
                }
            }
            if (bgActor && this.layer.get_parent() === global.window_group) {
                global.window_group.set_child_above_sibling(this.layer, bgActor);
            } else if (this.layer.get_parent() === global.window_group) {
                global.window_group.set_child_at_index(this.layer, 0);
            }
        } catch (e) {
            logDebug('DesktopController', 'Restack skipped:', e.message);
        } finally {
            this._restacking = false;
        }
    }

    setEditMode(enabled) {
        this._editMode = Boolean(enabled);
        if (this._editMode) {
            this._rebuildGridOverlay();
        } else {
            this._destroyGridOverlay();
            this.hideDropPlaceholder();
        }
    }

    refreshGridOverlay() {
        if (this._editMode) {
            this._rebuildGridOverlay();
        }
    }

    _destroyGridOverlay() {
        if (this._gridCanvas && !isActorDestroyed(this._gridCanvas)) {
            this._gridCanvas.destroy();
        }
        this._gridCanvas = null;
    }

    _rebuildGridOverlay() {
        this._destroyGridOverlay();
        if (isActorDestroyed(this.layer)) return;

        const workArea = this._monitorManager.getWorkArea('primary');
        const grid = this._layoutEngine.getGridDimensions(workArea);
        const cw = grid.cell;
        const ch = grid.cell;

        const canvas = new St.DrawingArea({
            name: 'nexus-grid-overlay',
            reactive: false,
            x: grid.offsetX,
            y: grid.offsetY,
            width: Math.max(1, grid.totalGridW),
            height: Math.max(1, grid.totalGridH),
        });
        watchActorLifecycle(canvas);

        canvas.connect('repaint', area => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const ctx = area.get_context();
            if (!ctx) return;

            try {
                const swatch = resolveAccentSwatch(this._settingsManager.getString('accent-color'));
                const [ar, ag, ab] = parseHexColor(swatch.dark);

                ctx.setOperator(Cairo.Operator.CLEAR);
                ctx.paint();
                ctx.setOperator(Cairo.Operator.OVER);

                // Refined cell boundary hints (very subtle corners) + dot intersections
                ctx.setSourceRGBA(1, 1, 1, 0.06);
                ctx.setLineWidth(1);

                for (let r = 0; r < grid.rows; r++) {
                    for (let c = 0; c < grid.cols; c++) {
                        const cx = Math.round(c * grid.stepX) + 0.5;
                        const cy = Math.round(r * grid.stepY) + 0.5;
                        this._drawRoundedRect(ctx, cx, cy, cw - 1, ch - 1, 14);
                        ctx.stroke();
                    }
                }

                ctx.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.34);
                for (let r = 0; r <= grid.rows; r++) {
                    const y = r === grid.rows
                        ? grid.totalGridH - 2
                        : Math.max(2, Math.round(r * grid.stepY - grid.gap / 2));
                    for (let c = 0; c <= grid.cols; c++) {
                        const x = c === grid.cols
                            ? grid.totalGridW - 2
                            : Math.max(2, Math.round(c * grid.stepX - grid.gap / 2));
                        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            } finally {
                if (typeof ctx.$dispose === 'function') ctx.$dispose();
            }
        });

        this.layer.insert_child_at_index(canvas, 0);
        canvas.queue_repaint();
        this._gridCanvas = canvas;
    }

    _drawRoundedRect(ctx, x, y, w, h, r) {
        const rad = Math.min(r, w / 2, h / 2);
        const deg = Math.PI / 180;
        ctx.newSubPath();
        ctx.arc(x + w - rad, y + rad, rad, -90 * deg, 0);
        ctx.arc(x + w - rad, y + h - rad, rad, 0, 90 * deg);
        ctx.arc(x + rad, y + h - rad, rad, 90 * deg, 180 * deg);
        ctx.arc(x + rad, y + rad, rad, 180 * deg, 270 * deg);
        ctx.closePath();
    }

    showDropPlaceholder(rect, isValid = true) {
        if (isActorDestroyed(this.layer)) return;
        if (!this._dropPlaceholder || isActorDestroyed(this._dropPlaceholder)) {
            this._dropPlaceholder = new St.Widget({
                name: 'nexus-drop-placeholder',
                reactive: false,
            });
            watchActorLifecycle(this._dropPlaceholder);
            this.layer.insert_child_below(this._dropPlaceholder, this.widgetContainer);
        }

        const swatch = resolveAccentSwatch(this._settingsManager.getString('accent-color'));
        const accent = swatch.dark;
        const radius = GEOMETRY.cardRadius;
        this._dropPlaceholder.set_position(rect.x, rect.y);
        this._dropPlaceholder.set_size(rect.width, rect.height);
        this._dropPlaceholder.set_style(isValid
            ? `background-color: ${hexToRgba(accent, 0.16)}; border: 1.5px solid ${hexToRgba(accent, 0.78)}; border-radius: ${radius}px; box-shadow: 0 0 22px ${hexToRgba(accent, 0.24)};`
            : `background-color: rgba(242, 107, 107, 0.16); border: 1.5px solid rgba(242, 107, 107, 0.80); border-radius: ${radius}px; box-shadow: 0 0 22px rgba(242, 107, 107, 0.24);`
        );
        this._dropPlaceholder.show();
    }

    hideDropPlaceholder() {
        if (this._dropPlaceholder && !isActorDestroyed(this._dropPlaceholder)) {
            this._dropPlaceholder.hide();
        }
    }

    addWidgetActor(actor) {
        if (!isActorDestroyed(this.widgetContainer)) {
            this.widgetContainer.add_child(actor);
        }
    }

    addOverlayActor(actor) {
        if (!isActorDestroyed(this.layer)) {
            this.layer.add_child(actor);
        }
    }

    destroy() {
        this._tracker.destroyAll();
        this._destroyGridOverlay();
        if (this._dropPlaceholder && !isActorDestroyed(this._dropPlaceholder)) {
            this._dropPlaceholder.destroy();
        }
        this._dropPlaceholder = null;
        if (this.layer && !isActorDestroyed(this.layer)) {
            this.layer.destroy();
        }
        this.layer = null;
        this.widgetContainer = null;
    }
}
