import GLib from 'gi://GLib';
import { LayoutEngine } from '../core/layout-engine.js';
import { WIDGET_CATALOG } from '../widgets/catalog.js';
import {
    getConfigDir,
    ensureDir,
    readJsonFile,
    writeJsonAtomic,
} from '../utils/filesystem.js';
import { logInfo, logWarn } from '../utils/logger.js';

export const CURRENT_LAYOUT_VERSION = 3;

const VALID_CARD_STYLES = new Set(['default', 'accent', 'inverse']);
const CATALOG_MAP = new Map(WIDGET_CATALOG.map(entry => [entry.id, entry]));

/**
 * Maps legacy v1 `active-theme` to v2 `appearance-mode` once,
 * only if the user has not explicitly chosen 'light' or 'dark'.
 */
export function migrateLegacyAppearance(oldActiveTheme, currentAppearanceMode) {
    if (currentAppearanceMode === 'light' || currentAppearanceMode === 'dark') {
        return currentAppearanceMode;
    }
    if (!oldActiveTheme) {
        return currentAppearanceMode || 'system';
    }
    return oldActiveTheme === 'paper' ? 'light' : 'dark';
}

function migrateInstancesToAdaptiveGrid(instances, workArea = { x: 0, y: 32, width: 1920, height: 1048 }) {
    const engine = new LayoutEngine();
    const grid = engine.getGridDimensions(workArea);
    const legacyCell = 110;
    const legacyGap = 14;
    const legacyStep = legacyCell + legacyGap;

    const placed = [];
    return instances.map((inst) => {
        const def = CATALOG_MAP.get(inst.widgetType) || {
            id: inst.widgetType,
            minSpan: { colSpan: 2, rowSpan: 2 },
            defaultSpan: { colSpan: 2, rowSpan: 2 },
            maxSpan: { colSpan: 6, rowSpan: 4 },
            layouts: ['compact', 'wide', 'tall', 'large'],
        };

        const oldCols = Math.max(1, Number(inst.colSpan) || def.defaultSpan.colSpan);
        const oldRows = Math.max(1, Number(inst.rowSpan) || def.defaultSpan.rowSpan);
        const oldW = Number.isFinite(inst.width) && inst.width > 0
            ? inst.width
            : oldCols * legacyCell + Math.max(0, oldCols - 1) * legacyGap;
        const oldH = Number.isFinite(inst.height) && inst.height > 0
            ? inst.height
            : oldRows * legacyCell + Math.max(0, oldRows - 1) * legacyGap;
        const oldX = Number.isFinite(inst.x)
            ? inst.x
            : (workArea.x || 0) + 24 + (Number(inst.col) || 0) * legacyStep;
        const oldY = Number.isFinite(inst.y)
            ? inst.y
            : (workArea.y || 32) + 24 + (Number(inst.row) || 0) * legacyStep;

        const rawCols = Math.round((oldW + grid.gap) / (grid.cell + grid.gap));
        const rawRows = Math.round((oldH + grid.gap) / (grid.cell + grid.gap));
        const span = engine.clampSpanToValid(rawCols, rawRows, def, workArea, inst.settings);

        const newW = span.colSpan * grid.cell + (span.colSpan - 1) * grid.gap;
        const newH = span.rowSpan * grid.cell + (span.rowSpan - 1) * grid.gap;
        const cx = oldX + oldW / 2;
        const cy = oldY + oldH / 2;
        let target = engine.pixelsToCell(cx - newW / 2, cy - newH / 2, span.colSpan, span.rowSpan, workArea);

        const candidate = {
            col: target.col,
            row: target.row,
            colSpan: span.colSpan,
            rowSpan: span.rowSpan,
            visible: inst.visible !== false,
        };
        if (candidate.visible && engine.hasCollision(candidate, placed)) {
            const spot = engine.findEmptySpot(span.colSpan, span.rowSpan, placed, workArea);
            target = { col: spot.col, row: spot.row };
        }

        const snapped = engine.cellRectToPixels(target.col, target.row, span.colSpan, span.rowSpan, workArea);
        const migratedInst = {
            ...inst,
            col: snapped.col,
            row: snapped.row,
            colSpan: snapped.colSpan,
            rowSpan: snapped.rowSpan,
            x: snapped.x,
            y: snapped.y,
            width: snapped.width,
            height: snapped.height,
        };
        if (migratedInst.visible !== false) {
            placed.push(migratedInst);
        }
        return migratedInst;
    });
}

/**
 * Pure migration function for versioned layout documents.
 * @param {object|null} doc
 * @param {object} [legacyContext]
 * @returns {object}
 */
export function migrateLayoutDocument(doc, legacyContext = null) {
    if (!doc || typeof doc !== 'object') {
        return {
            version: CURRENT_LAYOUT_VERSION,
            nextId: 1,
            instances: [],
            metadata: { themeMigrated: true, updatedAt: new Date().toISOString() },
        };
    }

    const migrated = { ...doc };
    const version = Number(migrated.version) || 0;

    if (version < 1) {
        migrated.nextId = Number(migrated.nextId) || 1;
        migrated.instances = Array.isArray(migrated.instances) ? migrated.instances : [];
    }

    if (version < 2) {
        migrated.nextId = Number(migrated.nextId) || 1;
        migrated.instances = Array.isArray(migrated.instances) ? migrated.instances : [];
        if (legacyContext && !migrated.metadata?.themeMigrated) {
            migrated.migratedAppearanceMode = migrateLegacyAppearance(
                legacyContext.oldActiveTheme,
                legacyContext.currentAppearanceMode
            );
        }
    }

    let normalized = (Array.isArray(migrated.instances) ? migrated.instances : [])
        .map((inst, idx) => normalizeInstanceRecord(inst, idx + 1));

    if (version < 3) {
        const workArea = legacyContext?.workArea || { x: 0, y: 32, width: 1920, height: 1048 };
        normalized = migrateInstancesToAdaptiveGrid(normalized, workArea);
    }

    migrated.version = CURRENT_LAYOUT_VERSION;
    migrated.instances = normalized;
    migrated.metadata = {
        ...(migrated.metadata || {}),
        themeMigrated: true,
        updatedAt: new Date().toISOString(),
    };

    return migrated;
}

export function normalizeInstanceRecord(inst = {}, fallbackSeq = 1) {
    const widgetType = String(inst.widgetType || inst.type || 'clock');
    const id = String(inst.id || `${widgetType}-${fallbackSeq}`);
    const rawSettings = inst.settings && typeof inst.settings === 'object' ? { ...inst.settings } : {};
    if (!VALID_CARD_STYLES.has(rawSettings.cardStyle)) {
        rawSettings.cardStyle = 'default';
    }

    return {
        id,
        widgetType,
        monitor: inst.monitor ?? 'primary',
        col: Number.isFinite(inst.col) ? Math.max(0, Math.round(inst.col)) : 0,
        row: Number.isFinite(inst.row) ? Math.max(0, Math.round(inst.row)) : 0,
        colSpan: Number.isFinite(inst.colSpan) ? Math.max(1, Math.round(inst.colSpan)) : 2,
        rowSpan: Number.isFinite(inst.rowSpan) ? Math.max(1, Math.round(inst.rowSpan)) : 2,
        x: Number.isFinite(inst.x) ? Math.round(inst.x) : null,
        y: Number.isFinite(inst.y) ? Math.round(inst.y) : null,
        width: Number.isFinite(inst.width) ? Math.round(inst.width) : null,
        height: Number.isFinite(inst.height) ? Math.round(inst.height) : null,
        visible: inst.visible !== false,
        locked: Boolean(inst.locked),
        settings: rawSettings,
    };
}

/**
 * Manages persistent widget instance layout and per-instance user data.
 */
export class PersistenceManager {
    constructor(baseDir = null) {
        this._baseDir = baseDir || getConfigDir();
        this._layoutPath = GLib.build_filenamev([this._baseDir, 'layout.json']);
        this._dataDir = GLib.build_filenamev([this._baseDir, 'data']);
        this._doc = null;
        this._saveTimerId = 0;
        ensureDir(this._baseDir);
        ensureDir(this._dataDir);
    }

    load(legacyContext = null) {
        const raw = readJsonFile(this._layoutPath, null);
        const hadOldVersion = raw && (Number(raw.version) || 0) < CURRENT_LAYOUT_VERSION;
        this._doc = migrateLayoutDocument(raw, legacyContext);
        if (!raw) {
            logInfo('PersistenceManager', 'Initialized fresh layout document');
        } else if (hadOldVersion) {
            this.save();
            logInfo('PersistenceManager', `Migrated layout document to v${CURRENT_LAYOUT_VERSION}`);
        }
        return this._doc;
    }

    getDocument() {
        if (!this._doc) {
            return this.load();
        }
        return this._doc;
    }

    getInstances() {
        return this.getDocument().instances;
    }

    getInstance(instanceId) {
        return this.getInstances().find(i => i.id === instanceId) || null;
    }

    generateInstanceId(widgetType) {
        const doc = this.getDocument();
        let seq = doc.nextId || 1;
        let candidate = `${widgetType}-${seq}`;
        const existing = new Set(doc.instances.map(i => i.id));
        while (existing.has(candidate)) {
            seq += 1;
            candidate = `${widgetType}-${seq}`;
        }
        doc.nextId = seq + 1;
        return candidate;
    }

    addInstance(record) {
        const doc = this.getDocument();
        const normalized = normalizeInstanceRecord(record, doc.nextId || 1);
        doc.instances.push(normalized);
        this.save();
        return normalized;
    }

    updateInstance(instanceId, patch) {
        const doc = this.getDocument();
        const idx = doc.instances.findIndex(i => i.id === instanceId);
        if (idx === -1) return null;
        doc.instances[idx] = normalizeInstanceRecord({
            ...doc.instances[idx],
            ...patch,
            id: instanceId,
        });
        this.scheduleSave();
        return doc.instances[idx];
    }

    removeInstance(instanceId) {
        const doc = this.getDocument();
        const before = doc.instances.length;
        doc.instances = doc.instances.filter(i => i.id !== instanceId);
        if (doc.instances.length !== before) {
            this.save();
            return true;
        }
        return false;
    }

    replaceInstances(instances) {
        const doc = this.getDocument();
        doc.instances = instances.map((inst, idx) => normalizeInstanceRecord(inst, idx + 1));
        this.save();
    }

    readWidgetData(instanceId, fallback = {}) {
        const path = GLib.build_filenamev([this._dataDir, `${instanceId}.json`]);
        return readJsonFile(path, fallback);
    }

    writeWidgetData(instanceId, data) {
        const path = GLib.build_filenamev([this._dataDir, `${instanceId}.json`]);
        writeJsonAtomic(path, data);
    }

    scheduleSave(delayMs = 250) {
        if (this._saveTimerId) {
            GLib.Source.remove(this._saveTimerId);
            this._saveTimerId = 0;
        }
        this._saveTimerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delayMs, () => {
            this._saveTimerId = 0;
            this.save();
            return GLib.SOURCE_REMOVE;
        });
    }

    save() {
        if (!this._doc) return;
        try {
            this._doc.version = CURRENT_LAYOUT_VERSION;
            this._doc.metadata = {
                ...(this._doc.metadata || {}),
                updatedAt: new Date().toISOString(),
            };
            writeJsonAtomic(this._layoutPath, this._doc);
        } catch (e) {
            logWarn('PersistenceManager', 'Failed to save layout:', e.message);
        }
    }

    destroy() {
        if (this._saveTimerId) {
            GLib.Source.remove(this._saveTimerId);
            this._saveTimerId = 0;
            this.save();
        }
    }
}
