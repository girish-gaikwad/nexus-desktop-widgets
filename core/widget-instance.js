import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';
import { ResourceTracker, isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';
import { GlassBackdrop } from '../themes/glass-effect.js';
import { DragController } from './drag-controller.js';
import { ResizeController } from './resize-controller.js';
import { EditController } from './edit-controller.js';
import { logError } from '../utils/logger.js';

/**
 * Wraps a single mounted widget instance with standardized lifecycle,
 * responsive size classification, theme application, drag/resize/edit
 * controllers, and deterministic resource cleanup.
 */
export class WidgetInstance {
    constructor({
        record,
        definition,
        services,
        getInstances,
        onCommitLayout,
        onRemove,
        onOpenSettings,
        onToggleLock,
    }) {
        this.id = record.id;
        this.record = record;
        this.definition = definition;
        this.services = services;
        this._tracker = new ResourceTracker();
        this._glassBackdrop = null;
        this._impl = null;
        this._suspended = false;
        this._sizeMode = 'standard';
        this._tokens = null;

        this.actor = new St.Widget({
            name: `nexus-instance-${this.id}`,
            style_class: 'nexus-widget-root',
            reactive: true,
            can_focus: true,
            track_hover: true,
            layout_manager: new Clutter.BinLayout(),
        });
        watchActorLifecycle(this.actor);

        this.card = new St.BoxLayout(boxLayoutProps({
            vertical: true,
            style_class: 'nexus-widget-card',
            x_expand: true,
            y_expand: true,
            clip_to_allocation: true,
        }));
        watchActorLifecycle(this.card);
        this.actor.add_child(this.card);

        this.contentBox = new St.BoxLayout(boxLayoutProps({
            vertical: true,
            style_class: 'nexus-widget-content',
            x_expand: true,
            y_expand: true,
        }));
        watchActorLifecycle(this.contentBox);
        this.card.add_child(this.contentBox);

        this.overlayLayer = new St.Widget({
            name: `nexus-overlay-${this.id}`,
            reactive: false,
            x_expand: true,
            y_expand: true,
            layout_manager: new Clutter.BinLayout(),
        });
        watchActorLifecycle(this.overlayLayer);
        this.actor.add_child(this.overlayLayer);

        this._dragController = new DragController(this, {
            layoutEngine: services.layoutEngine,
            monitorManager: services.monitorManager,
            desktopController: services.desktopController,
            settingsManager: services.settingsManager,
            getInstances,
            onCommit: onCommitLayout,
        });

        this._resizeController = new ResizeController(this, {
            layoutEngine: services.layoutEngine,
            monitorManager: services.monitorManager,
            desktopController: services.desktopController,
            settingsManager: services.settingsManager,
            getInstances,
            onCommit: onCommitLayout,
        });

        this._editController = new EditController(this, {
            onRemove,
            onOpenSettings,
            onToggleLock,
        });
    }

    mount() {
        this.services.desktopController.addWidgetActor(this.actor);
        this.updateGeometry();
        this.applyTheme();

        if (typeof this.definition.create === 'function') {
            try {
                this._impl = this.definition.create(this._buildContext());
                if (this._impl && typeof this._impl.mount === 'function') {
                    this._impl.mount();
                }
                if (this._impl && typeof this._impl.render === 'function') {
                    this._impl.render(this._getRenderParams());
                }
            } catch (e) {
                logError('WidgetInstance', `Failed to mount ${this.id}:`, e);
                this._renderErrorState(e.message);
            }
        }
        this.setEditMode(this.services.settingsManager.getBoolean('edit-mode'));
    }

    _buildContext() {
        return {
            instanceId: this.id,
            widgetType: this.definition.id,
            definition: this.definition,
            contentBox: this.contentBox,
            tracker: this._tracker,
            services: this.services,
            getSettings: () => ({
                ...this.definition.defaultSettings,
                ...(this.record.settings || {}),
            }),
            updateSettings: (patch) => {
                const nextSettings = { ...(this.record.settings || {}), ...patch };
                this.record.settings = nextSettings;
                this.services.persistenceManager.updateInstance(this.id, { settings: nextSettings });
            },
            readData: (fallback = {}) => this.services.persistenceManager.readWidgetData(this.id, fallback),
            writeData: (data) => this.services.persistenceManager.writeWidgetData(this.id, data),
            getTokens: () => this._tokens || this.services.themeManager.resolveForInstance(this.record),
            getSizeMode: () => this._sizeMode,
        };
    }

    _getRenderParams() {
        const w = this.actor.width || 200;
        const h = this.actor.height || 200;
        const metrics = this.services.layoutEngine.computeResponsiveMetrics(w, h);
        this._sizeMode = metrics.sizeMode;
        return {
            width: w,
            height: h,
            sizeMode: metrics.sizeMode,
            isWide: metrics.isWide,
            isTall: metrics.isTall,
            metrics,
            tokens: this._tokens,
            settings: {
                ...this.definition.defaultSettings,
                ...(this.record.settings || {}),
            },
        };
    }

    handleLiveResize(width, height) {
        if (isActorDestroyed(this.actor)) return;
        const metrics = this.services.layoutEngine.computeResponsiveMetrics(width, height);
        const prev = this._lastMetrics;
        const changedBreakpoint = !prev
            || prev.sizeMode !== metrics.sizeMode
            || prev.isWide !== metrics.isWide
            || prev.isTall !== metrics.isTall
            || Math.abs(prev.width - width) >= 28
            || Math.abs(prev.height - height) >= 28;

        this._sizeMode = metrics.sizeMode;
        if (changedBreakpoint && this._impl && typeof this._impl.render === 'function') {
            this._lastMetrics = metrics;
            this.applyTheme();
            this._impl.render(this._getRenderParams());
        }
    }

    updateGeometry() {
        if (isActorDestroyed(this.actor)) return;
        const workArea = this.services.monitorManager.getWorkArea(this.record.monitor);
        const snap = this.services.settingsManager.getBoolean('snap-to-grid');

        let rect;
        if (snap || this.record.x === null || this.record.y === null) {
            rect = this.services.layoutEngine.cellRectToPixels(
                this.record.col,
                this.record.row,
                this.record.colSpan,
                this.record.rowSpan,
                workArea
            );
        } else {
            rect = this.services.layoutEngine.clampFreeformRect(
                this.record.x,
                this.record.y,
                this.record.width || 200,
                this.record.height || 200,
                workArea
            );
            rect = { ...this.record, ...rect };
        }

        this.actor.set_position(rect.x, rect.y);
        this.actor.set_size(rect.width, rect.height);

        const metrics = this.services.layoutEngine.computeResponsiveMetrics(rect.width, rect.height);
        const prev = this._lastMetrics;
        const shouldReflow = !prev
            || prev.sizeMode !== metrics.sizeMode
            || prev.isWide !== metrics.isWide
            || prev.isTall !== metrics.isTall
            || Math.abs(prev.width - rect.width) >= 8
            || Math.abs(prev.height - rect.height) >= 8;

        this._sizeMode = metrics.sizeMode;
        this._lastMetrics = metrics;

        if (this._glassBackdrop) {
            const tokens = this._tokens || this.services.themeManager.resolveForInstance(this.record);
            this._glassBackdrop.update(rect.x, rect.y, rect.width, rect.height, tokens.radius, tokens.glassMode);
        }

        if (shouldReflow && this._impl && typeof this._impl.render === 'function') {
            this.applyTheme();
            this._impl.render(this._getRenderParams());
        }
    }

    applyTheme() {
        if (isActorDestroyed(this.card)) return;
        const tokens = this.services.themeManager.resolveForInstance(this.record);
        this._tokens = tokens;
        const pad = this._sizeMode === 'compact' ? 10 : this._sizeMode === 'expanded' ? 18 : 14;

        this.card.set_style([
            `background-color: ${tokens.surfaceBg}`,
            `color: ${tokens.textPrimary}`,
            `border: ${tokens.borderWidth}px solid ${tokens.borderColor}`,
            `border-radius: ${tokens.radius}px`,
            `font-family: "${tokens.fontFamily}"`,
            `box-shadow: ${tokens.shadow}`,
            `padding: ${pad}px`,
        ].join('; ') + ';');

        this._syncGlassBackdrop(tokens);

        if (this._impl && typeof this._impl.onThemeChanged === 'function') {
            this._impl.onThemeChanged(tokens);
        }
    }

    _syncGlassBackdrop(tokens) {
        if (tokens.glassEnabled) {
            if (!this._glassBackdrop) {
                const monIdx = this.services.monitorManager.resolveMonitorIndex(this.record.monitor);
                this._glassBackdrop = new GlassBackdrop(monIdx);
                const parent = this.actor.get_parent();
                if (parent) {
                    parent.insert_child_below(this._glassBackdrop.actor, this.actor);
                }
            }
            this._glassBackdrop.update(
                this.actor.x,
                this.actor.y,
                this.actor.width,
                this.actor.height,
                tokens.radius,
                tokens.glassMode
            );
        } else if (this._glassBackdrop) {
            this._glassBackdrop.destroy();
            this._glassBackdrop = null;
        }
    }

    configure(updatedRecord) {
        this.record = updatedRecord;
        this.updateGeometry();
        this.applyTheme();
        this._editController.syncLockState();
        if (this._impl && typeof this._impl.configure === 'function') {
            this._impl.configure(this._getRenderParams());
        }
    }

    setEditMode(enabled) {
        this._editController.setEditMode(enabled);
        this._resizeController.setVisible(enabled);
    }

    suspend() {
        if (this._suspended) return;
        this._suspended = true;
        if (this._impl && typeof this._impl.suspend === 'function') {
            this._impl.suspend();
        }
    }

    resume() {
        if (!this._suspended) return;
        this._suspended = false;
        if (this._impl && typeof this._impl.resume === 'function') {
            this._impl.resume();
        }
    }

    _renderErrorState(message) {
        this.contentBox.destroy_all_children();
        this.contentBox.add_child(new St.Label({
            text: `${this.definition.name}\n${message}`,
            style_class: 'nexus-muted-label',
        }));
    }

    destroy() {
        if (this._impl && typeof this._impl.destroy === 'function') {
            try {
                this._impl.destroy();
            } catch (_e) {
                // Ignore
            }
        }
        this._impl = null;

        this._dragController.destroy();
        this._resizeController.destroy();
        this._editController.destroy();
        this._tracker.destroyAll();

        if (this._glassBackdrop) {
            this._glassBackdrop.destroy();
            this._glassBackdrop = null;
        }
        if (this.actor && !isActorDestroyed(this.actor)) {
            this.actor.destroy();
        }
        this.actor = null;
        this.card = null;
        this.contentBox = null;
        this.overlayLayer = null;
    }
}
