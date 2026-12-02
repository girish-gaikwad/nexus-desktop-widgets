import GLib from 'gi://GLib';
import {
    getConfigDir,
    ensureDir,
    readJsonFile,
    writeJsonAtomic,
} from '../utils/filesystem.js';
import { logInfo, logWarn } from '../utils/logger.js';

export const CURRENT_LAYOUT_VERSION = 1;

/**
 * Pure migration function for versioned layout documents.
 * @param {object|null} doc
 * @returns {object}
 */
export function migrateLayoutDocument(doc) {
    if (!doc || typeof doc !== 'object') {
        return {
            version: CURRENT_LAYOUT_VERSION,
            nextId: 1,
            instances: [],
            metadata: { updatedAt: new Date().toISOString() },
        };
    }

    const migrated = { ...doc };
    const version = Number(migrated.version) || 0;

    if (version < 1) {
        migrated.version = 1;
        migrated.nextId = Number(migrated.nextId) || 1;
        migrated.instances = Array.isArray(migrated.instances) ? migrated.instances : [];
    }

    migrated.instances = migrated.instances.map((inst, idx) => normalizeInstanceRecord(inst, idx + 1));
    migrated.metadata = {
        ...(migrated.metadata || {}),
        updatedAt: new Date().toISOString(),
    };

    return migrated;
}

export function normalizeInstanceRecord(inst = {}, fallbackSeq = 1) {
    const widgetType = String(inst.widgetType || inst.type || 'clock');
    const id = String(inst.id || `${widgetType}-${fallbackSeq}`);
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
        themeOverride: inst.themeOverride && typeof inst.themeOverride === 'object'
            ? { ...inst.themeOverride }
            : null,
        settings: inst.settings && typeof inst.settings === 'object'
            ? { ...inst.settings }
            : {},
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

    load() {
        const raw = readJsonFile(this._layoutPath, null);
        this._doc = migrateLayoutDocument(raw);
        if (!raw) {
            logInfo('PersistenceManager', 'Initialized fresh layout document');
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
