import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';
import { ResourceTracker, isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';
import { easeActor } from '../utils/animations.js';
import { GEOMETRY } from '../themes/tokens.js';
import { DragController } from './drag-controller.js';
import { ResizeController } from './resize-controller.js';
import { EditController } from './edit-controller.js';
import { logError } from '../utils/logger.js';

/**
 * Wraps a single mounted widget instance with opaque bento card styling,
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
        this._impl = null;
        this._suspended = false;
        this._editMode = false;
        this._unavailable = false;
        this._clampedSpan = null;
        this._sizeMode = 'standard';
        this._tokens = null;
        this._lastMetrics = null;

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
            name: `nexus-card-${this.id}`,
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
                this._renderErrorState();
            }
        }
        this.setEditMode(this.services.settingsManager.getBoolean('edit-mode'));

        const reducedMotion = this.services.settingsManager.getBoolean('reduced-motion');
        if (!reducedMotion && !isActorDestroyed(this.actor)) {
            this.actor.opacity = 0;
            this.actor.translation_y = 6;
            easeActor(this.actor, { opacity: 255, translation_y: 0 }, {
                duration: 200,
                reducedMotion,
            });
        }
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
            getTokens: () => this._resolveTokens(),
            getSizeMode: () => this._sizeMode,
            isReducedMotion: () => this.services.settingsManager.getBoolean('reduced-motion'),
            setUnavailable: (unavailable) => this.setUnavailable(unavailable),
        };
    }

    setUnavailable(unavailable) {
        const next = Boolean(unavailable);
        if (next === this._unavailable) return;
        this._unavailable = next;
        if (next) {
            const workArea = this.services.monitorManager.getWorkArea(this.record.monitor);
            this._clampedSpan = this.services.layoutEngine.clampSpanToValid(
                1,
                1,
                this.definition,
                workArea,
                this.record.settings
            );
        } else {
            this._clampedSpan = null;
        }
        this.updateGeometry();
    }

    _resolveTokens() {
        const metrics = this._lastMetrics || { scale: 1.0, sizeMode: this._sizeMode };
        return this.services.themeManager.resolveForInstance(this.record, {
            scale: metrics.scale,
            sizeMode: metrics.sizeMode,
        });
    }

    _getRenderParams() {
        const w = this.actor.width || 296;
        const h = this.actor.height || 296;
        const span = this._clampedSpan || this.record;
        const metrics = this.services.layoutEngine.computeResponsiveMetrics(w, h, span.colSpan, span.rowSpan);
        this._sizeMode = metrics.sizeMode;
        this._lastMetrics = metrics;
        if (!this._tokens) {
            this._tokens = this._resolveTokens();
        }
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
            || Math.abs(prev.width - width) >= 24
            || Math.abs(prev.height - height) >= 24;

        this._sizeMode = metrics.sizeMode;
        if (changedBreakpoint && this._impl && typeof this._impl.render === 'function') {
            this._lastMetrics = metrics;
            this.applyTheme({ notifyImpl: false });
            this._impl.render(this._getRenderParams());
        }
    }

    updateGeometry() {
        if (isActorDestroyed(this.actor)) return;
        const workArea = this.services.monitorManager.getWorkArea(this.record.monitor);
        const snap = this.services.settingsManager.getBoolean('snap-to-grid');

        const effectiveColSpan = this._clampedSpan?.colSpan || this.record.colSpan;
        const effectiveRowSpan = this._clampedSpan?.rowSpan || this.record.rowSpan;

        let rect;
        if (snap || this._clampedSpan || this.record.x === null || this.record.y === null) {
            rect = this.services.layoutEngine.cellRectToPixels(
                this.record.col,
                this.record.row,
                effectiveColSpan,
                effectiveRowSpan,
                workArea
            );
        } else {
            rect = this.services.layoutEngine.clampFreeformRect(
                this.record.x,
                this.record.y,
                this.record.width || 296,
                this.record.height || 296,
                workArea
            );
            rect = { ...this.record, ...rect };
        }

        this.actor.set_position(rect.x, rect.y);
        this.actor.set_size(rect.width, rect.height);

        const metrics = this.services.layoutEngine.computeResponsiveMetrics(
            rect.width,
            rect.height,
            rect.colSpan || effectiveColSpan,
            rect.rowSpan || effectiveRowSpan
        );
        const prev = this._lastMetrics;
        const shouldReflow = !prev
            || prev.sizeMode !== metrics.sizeMode
            || prev.isWide !== metrics.isWide
            || prev.isTall !== metrics.isTall
            || Math.abs(prev.width - rect.width) >= 8
            || Math.abs(prev.height - rect.height) >= 8;

        this._sizeMode = metrics.sizeMode;
        this._lastMetrics = metrics;

        if (shouldReflow && this._impl && typeof this._impl.render === 'function') {
            this.applyTheme({ notifyImpl: false });
            this._impl.render(this._getRenderParams());
        }
    }

    applyTheme({ notifyImpl = true } = {}) {
        if (isActorDestroyed(this.card)) return;
        const tokens = this._resolveTokens();
        this._tokens = tokens;
        const pad = GEOMETRY.cardPadding;

        const shadowParts = [];
        if (tokens.topHighlight && tokens.topHighlight !== 'none') {
            shadowParts.push(`inset 0 1px 0 ${tokens.topHighlight}`);
        }
        if (this._editMode) {
            shadowParts.push(`0 0 0 2px ${tokens.baseAccent}`);
        }
        if (tokens.shadow && tokens.shadow !== 'none') {
            shadowParts.push(tokens.shadow);
        }

        this.card.set_style([
            `background-color: ${tokens.surfaceBg}`,
            `color: ${tokens.text}`,
            `border: none`,
            `border-radius: ${GEOMETRY.cardRadius}px`,
            `font-family: "${tokens.fontFamily}"`,
            `padding: ${pad}px`,
            shadowParts.length > 0 ? `box-shadow: ${shadowParts.join(', ')}` : 'box-shadow: none',
        ].join('; ') + ';');

        if (notifyImpl && this._impl && typeof this._impl.onThemeChanged === 'function') {
            try {
                this._impl.onThemeChanged(tokens);
            } catch (e) {
                logError('WidgetInstance', `onThemeChanged failed for ${this.id}:`, e);
            }
        }
    }

    configure(updatedRecord) {
        this.record = updatedRecord;
        this.updateGeometry();
        this.applyTheme({ notifyImpl: false });
        this._editController.syncLockState();
        if (this._impl && typeof this._impl.configure === 'function') {
            try {
                this._impl.configure(this._getRenderParams());
            } catch (e) {
                logError('WidgetInstance', `configure failed for ${this.id}:`, e);
                this._renderErrorState();
            }
        }
    }

    setEditMode(enabled) {
        this._editMode = Boolean(enabled);
        this._editController.setEditMode(this._editMode);
        this._resizeController.setVisible(this._editMode);
        this.applyTheme({ notifyImpl: false });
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

    _renderErrorState() {
        this.contentBox.destroy_all_children();
        this.contentBox.add_child(new St.Label({
            text: 'Unavailable',
            style: `font-size: 13px; font-weight: 500; color: ${this._tokens?.textSecondary || '#9A9EA7'};`,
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

        if (this.actor && !isActorDestroyed(this.actor)) {
            this.actor.destroy();
        }
        this.actor = null;
        this.card = null;
        this.contentBox = null;
        this.overlayLayer = null;
    }
}
