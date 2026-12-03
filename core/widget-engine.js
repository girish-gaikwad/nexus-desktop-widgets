import { WidgetInstance } from './widget-instance.js';
import { logInfo, logWarn } from '../utils/logger.js';

/**
 * Coordinates widget instance creation, mounting, layout commits,
 * edit/lock mode, and lifecycle synchronization.
 */
export class WidgetEngine {
    constructor(services) {
        this._services = services;
        this._instances = new Map();
        this._onOpenSettings = null;
    }

    setOpenSettingsHandler(handler) {
        this._onOpenSettings = handler;
    }

    getInstances() {
        return Array.from(this._instances.values());
    }

    getInstance(instanceId) {
        return this._instances.get(instanceId) || null;
    }

    syncFromPersistence() {
        const records = this._services.persistenceManager.getInstances();
        const liveIds = new Set();

        for (const rec of records) {
            if (!rec.visible) continue;
            liveIds.add(rec.id);

            const existing = this._instances.get(rec.id);
            if (existing) {
                existing.configure(rec);
                continue;
            }

            const def = this._services.registry.get(rec.widgetType);
            if (!def) {
                logWarn('WidgetEngine', `Unknown widget type: ${rec.widgetType}`);
                continue;
            }

            const instance = new WidgetInstance({
                record: rec,
                definition: def,
                services: this._services,
                getInstances: () => this.getInstances(),
                onCommitLayout: (newRect) => this._commitLayout(rec.id, newRect),
                onRemove: (id) => this.removeInstance(id),
                onOpenSettings: (id) => {
                    if (this._onOpenSettings) this._onOpenSettings(id);
                },
                onToggleLock: (id) => this.toggleInstanceLock(id),
            });

            this._instances.set(rec.id, instance);
            instance.mount();
        }

        for (const [id, inst] of [...this._instances.entries()]) {
            if (!liveIds.has(id)) {
                inst.destroy();
                this._instances.delete(id);
            }
        }
    }

    addWidget(widgetType, monitor = 'primary') {
        const def = this._services.registry.get(widgetType);
        if (!def) {
            logWarn('WidgetEngine', `Cannot add unknown widget "${widgetType}"`);
            return null;
        }

        const workArea = this._services.monitorManager.getWorkArea(monitor);
        const existingRecords = this._services.persistenceManager.getInstances();
        const defaultSpan = this._services.layoutEngine.clampSpanToValid(
            def.defaultSpan.colSpan,
            def.defaultSpan.rowSpan,
            def,
            workArea,
            def.defaultSettings
        );
        const spot = this._services.layoutEngine.findEmptySpot(
            defaultSpan.colSpan,
            defaultSpan.rowSpan,
            existingRecords,
            workArea
        );
        const pxRect = this._services.layoutEngine.cellRectToPixels(
            spot.col, spot.row, spot.colSpan, spot.rowSpan, workArea
        );

        const id = this._services.persistenceManager.generateInstanceId(widgetType);
        const record = this._services.persistenceManager.addInstance({
            id,
            widgetType,
            monitor,
            col: pxRect.col,
            row: pxRect.row,
            colSpan: pxRect.colSpan,
            rowSpan: pxRect.rowSpan,
            x: pxRect.x,
            y: pxRect.y,
            width: pxRect.width,
            height: pxRect.height,
            visible: true,
            locked: false,
            settings: { ...def.defaultSettings },
        });

        this.syncFromPersistence();
        logInfo('WidgetEngine', `Added widget instance ${id}`);
        return record;
    }

    removeInstance(instanceId) {
        const inst = this._instances.get(instanceId);
        if (inst) {
            inst.destroy();
            this._instances.delete(instanceId);
        }
        this._services.persistenceManager.removeInstance(instanceId);
    }

    toggleInstanceLock(instanceId) {
        const rec = this._services.persistenceManager.getInstance(instanceId);
        if (!rec) return;
        const updated = this._services.persistenceManager.updateInstance(instanceId, {
            locked: !rec.locked,
        });
        const inst = this._instances.get(instanceId);
        if (inst && updated) {
            inst.configure(updated);
        }
    }

    _commitLayout(instanceId, newRect) {
        const updated = this._services.persistenceManager.updateInstance(instanceId, {
            col: newRect.col,
            row: newRect.row,
            colSpan: newRect.colSpan,
            rowSpan: newRect.rowSpan,
            x: newRect.x,
            y: newRect.y,
            width: newRect.width,
            height: newRect.height,
        });
        const inst = this._instances.get(instanceId);
        if (inst && updated) {
            inst.record = updated;
            inst.updateGeometry();
        }
    }

    setEditMode(enabled) {
        for (const inst of this._instances.values()) {
            inst.setEditMode(enabled);
        }
    }

    applyThemeAll() {
        for (const inst of this._instances.values()) {
            inst.applyTheme();
        }
    }

    relayoutAll() {
        for (const inst of this._instances.values()) {
            inst.updateGeometry();
        }
    }

    suspendAll() {
        for (const inst of this._instances.values()) {
            inst.suspend();
        }
    }

    resumeAll() {
        for (const inst of this._instances.values()) {
            inst.resume();
        }
    }

    destroy() {
        for (const inst of this._instances.values()) {
            inst.destroy();
        }
        this._instances.clear();
    }
}
