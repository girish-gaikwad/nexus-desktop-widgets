/**
 * Central widget registry. Pure data + factory registration so both
 * the GNOME Shell extension and GTK4 Preferences can inspect widget metadata.
 */
export const WIDGET_CATEGORIES = [
    { id: 'time', name: 'Time & Productivity', icon: 'preferences-system-time-symbolic' },
    { id: 'system', name: 'System & Hardware', icon: 'utilities-system-monitor-symbolic' },
    { id: 'media', name: 'Media & Environment', icon: 'applications-multimedia-symbolic' },
    { id: 'workspace', name: 'Personal Workspace', icon: 'folder-symbolic' },
];

export class WidgetRegistry {
    constructor() {
        this._definitions = new Map();
    }

    register(def) {
        if (!def || !def.id) {
            throw new Error('Widget definition must include a unique "id"');
        }
        const normalized = {
            id: def.id,
            name: def.name || def.id,
            description: def.description || '',
            category: def.category || 'workspace',
            icon: def.icon || 'view-grid-symbolic',
            defaultSpan: def.defaultSpan || { colSpan: 2, rowSpan: 2 },
            minSpan: def.minSpan || { colSpan: 1, rowSpan: 1 },
            maxSpan: def.maxSpan || { colSpan: 6, rowSpan: 6 },
            supportedSizes: def.supportedSizes || ['compact', 'standard', 'expanded'],
            defaultTheme: def.defaultTheme || null,
            dependencies: def.dependencies || [],
            permissions: def.permissions || [],
            configSchema: def.configSchema || {},
            defaultSettings: def.defaultSettings || {},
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
