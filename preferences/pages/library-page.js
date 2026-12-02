import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import { WIDGET_CATEGORIES } from '../../core/widget-registry.js';
import { WIDGET_CATALOG } from '../../widgets/catalog.js';
import { LayoutEngine } from '../../core/layout-engine.js';

export function buildLibraryPage({ settings, persistence, onLayoutChanged }) {
    const page = new Adw.PreferencesPage({
        title: 'Widget Library',
        icon_name: 'view-app-grid-symbolic',
    });

    const layoutEngine = new LayoutEngine({
        cellWidth: settings.get_int('grid-cell-width'),
        cellHeight: settings.get_int('grid-cell-height'),
        spacing: settings.get_int('grid-spacing'),
        margin: settings.get_int('grid-margin'),
    });

    for (const cat of WIDGET_CATEGORIES) {
        const widgets = WIDGET_CATALOG.filter(w => w.category === cat.id);
        if (widgets.length === 0) continue;

        const group = new Adw.PreferencesGroup({
            title: cat.name,
        });

        for (const def of widgets) {
            const count = persistence.getInstances().filter(i => i.widgetType === def.id).length;
            const row = new Adw.ActionRow({
                title: def.name,
                subtitle: count > 0 ? `${def.description} (${count} active)` : def.description,
                icon_name: def.icon,
            });

            const addBtn = new Gtk.Button({
                label: 'Add',
                valign: Gtk.Align.CENTER,
                css_classes: ['suggested-action'],
            });
            addBtn.connect('clicked', () => {
                const existing = persistence.getInstances();
                const workArea = { x: 0, y: 32, width: 1920, height: 1048 };
                const spot = layoutEngine.findEmptySpot(
                    def.defaultSpan.colSpan,
                    def.defaultSpan.rowSpan,
                    existing,
                    workArea
                );
                const px = layoutEngine.cellRectToPixels(
                    spot.col, spot.row, spot.colSpan, spot.rowSpan, workArea
                );
                const id = persistence.generateInstanceId(def.id);
                persistence.addInstance({
                    id,
                    widgetType: def.id,
                    monitor: 'primary',
                    col: px.col,
                    row: px.row,
                    colSpan: px.colSpan,
                    rowSpan: px.rowSpan,
                    x: px.x,
                    y: px.y,
                    width: px.width,
                    height: px.height,
                    visible: true,
                    locked: false,
                    themeOverride: null,
                    settings: { ...def.defaultSettings },
                });
                const updatedCount = persistence.getInstances().filter(i => i.widgetType === def.id).length;
                row.subtitle = `${def.description} (${updatedCount} active)`;
                if (onLayoutChanged) onLayoutChanged();
            });

            row.add_suffix(addBtn);
            group.add(row);
        }

        page.add(group);
    }

    return page;
}
