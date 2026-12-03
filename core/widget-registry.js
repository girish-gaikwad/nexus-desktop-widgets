import { WIDGET_CATALOG } from '../widgets/catalog.js';

/**
 * Central widget registry. Pure data + factory registration so both
 * the GNOME Shell extension and GTK4 Preferences can inspect widget metadata.
 */
export const WIDGET_CATEGORIES = [
    { id: 'time', name: 'Time & Productivity', icon: 'clock' },
    { id: 'system', name: 'System & Hardware', icon: 'cpu' },
    { id: 'media', name: 'Media & Environment', icon: 'music-note' },
    { id: 'workspace', name: 'Personal Workspace', icon: 'folder' },
];

const CATALOG_MAP = new Map(WIDGET_CATALOG.map(entry => [entry.id, entry]));

export class WidgetRegistry {
    constructor() {
        this._definitions = new Map();
    }

    register(def) {
        if (!def || !def.id) {
            throw new Error('Widget definition must include a unique "id"');
        }
        const meta = CATALOG_MAP.get(def.id);
        const normalized = {
            id: def.id,
            name: meta?.name || def.name || def.id,
            description: meta?.description || def.description || '',
            category: meta?.category || def.category || 'workspace',
            icon: meta?.icon || def.icon || 'grid',
            defaultSpan: meta?.defaultSpan || def.defaultSpan || { colSpan: 2, rowSpan: 2 },
            minSpan: meta?.minSpan || def.minSpan || { colSpan: 2, rowSpan: 2 },
            maxSpan: meta?.maxSpan || def.maxSpan || { colSpan: 6, rowSpan: 4 },
            layouts: meta?.layouts || def.layouts || ['compact', 'wide', 'tall', 'large'],
            aspect: meta?.aspect || def.aspect || null,
            supportedSizes: def.supportedSizes || ['compact', 'standard', 'expanded'],
            dependencies: def.dependencies || [],
            permissions: def.permissions || [],
            configSchema: {
                ...(meta?.configSchema || {}),
                ...(def.configSchema || {}),
            },
            defaultSettings: {
                ...(meta?.defaultSettings || {}),
                ...(def.defaultSettings || {}),
            },
            create: def.create || null,
        };
        this._definitions.set(normalized.id, normalized);
        return normalized;
    }

    get(id) {
        return this._definitions.get(id) || null;
    }

    has(id) {
        return this._definitions.has(id);
    }

    getAll() {
        return Array.from(this._definitions.values());
    }

    getByCategory(category) {
        return this.getAll().filter(d => d.category === category);
    }
}
