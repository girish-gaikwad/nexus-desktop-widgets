import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import { WIDGET_CATEGORIES } from '../../core/widget-registry.js';
import { WIDGET_CATALOG } from '../../widgets/catalog.js';
import { LayoutEngine } from '../../core/layout-engine.js';
import { applyScopedCss, attachDisplayCss, createGtkIcon } from '../components/ui-helpers.js';

function getPrimaryWorkArea() {
    try {
        const display = Gdk.Display.get_default();
        const monitors = display?.get_monitors?.();
        const mon = monitors?.get_item?.(0);
        const geo = mon?.get_geometry?.();
        if (geo && geo.width > 0 && geo.height > 0) {
            return { x: geo.x, y: geo.y + 32, width: geo.width, height: Math.max(240, geo.height - 32) };
        }
    } catch (_e) {
        // Fallback
    }
    return { x: 0, y: 32, width: 1920, height: 1048 };
}

export function buildLibraryPage({ persistence, onLayoutChanged }) {
    const page = new Adw.PreferencesPage({
        title: 'Widget Library',
        icon_name: 'view-app-grid-symbolic',
    });

    const layoutEngine = new LayoutEngine();

    let activeCategory = 'all';
    let searchQuery = '';

    const cssProvider = new Gtk.CssProvider();
    applyScopedCss(cssProvider, `
        .nexus-lib-card {
            padding: 14px;
            border-radius: 14px;
        }
        .nexus-lib-chip {
            background-color: rgba(123, 92, 255, 0.14);
            border-radius: 10px;
            padding: 8px;
        }
        .nexus-lib-badge {
            font-size: 10px;
            font-weight: 700;
            padding: 2px 7px;
            border-radius: 99px;
            background-color: rgba(123, 92, 255, 0.18);
        }
    `);
    attachDisplayCss(cssProvider);

    const filterGroup = new Adw.PreferencesGroup({
        title: 'Browse Widgets',
        description: 'Add multi-instance widgets directly to your desktop grid.',
    });

    const searchEntry = new Gtk.SearchEntry({
        placeholder_text: 'Search 15 widgets by name or capability...',
        hexpand: true,
        margin_bottom: 8,
    });
    filterGroup.add(searchEntry);

    const catFlow = new Gtk.FlowBox({
        valign: Gtk.Align.START,
        halign: Gtk.Align.START,
        max_children_per_line: 5,
        min_children_per_line: 2,
        selection_mode: Gtk.SelectionMode.NONE,
        column_spacing: 6,
        row_spacing: 6,
        homogeneous: false,
        margin_bottom: 6,
    });
    const catButtons = new Map();
    const shortNames = {
        time: 'Time',
        system: 'System',
        media: 'Media',
        workspace: 'Workspace',
    };
    const cats = [{ id: 'all', name: 'All' }, ...WIDGET_CATEGORIES];
    for (const c of cats) {
        const btn = new Gtk.ToggleButton({
            label: shortNames[c.id] || c.name,
            active: c.id === 'all',
            css_classes: ['pill'],
        });
        btn.connect('toggled', () => {
            if (!btn.active) {
                if (activeCategory === c.id) btn.active = true;
                return;
            }
            activeCategory = c.id;
            for (const [id, other] of catButtons.entries()) {
                if (id !== c.id) other.active = false;
            }
            rebuild();
        });
        catButtons.set(c.id, btn);
        catFlow.append(btn);
    }
    filterGroup.add(catFlow);
    page.add(filterGroup);

    const galleryGroup = new Adw.PreferencesGroup();
    const flow = new Gtk.FlowBox({
        valign: Gtk.Align.START,
        max_children_per_line: 2,
        min_children_per_line: 1,
        selection_mode: Gtk.SelectionMode.NONE,
        column_spacing: 12,
        row_spacing: 12,
        homogeneous: true,
    });
    galleryGroup.add(flow);

    const emptyRow = new Adw.ActionRow({
        title: 'No matching widgets',
        subtitle: 'Try clearing your search filter or choosing another category.',
        visible: false,
    });
    galleryGroup.add(emptyRow);
    page.add(galleryGroup);

    const addWidgetInstance = (def) => {
        const existing = persistence.getInstances();
        const workArea = getPrimaryWorkArea();
        const validSpan = layoutEngine.clampSpanToValid(
            def.defaultSpan.colSpan,
            def.defaultSpan.rowSpan,
            def,
            workArea,
            def.defaultSettings
        );
        const spot = layoutEngine.findEmptySpot(
            validSpan.colSpan,
            validSpan.rowSpan,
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
            settings: { ...def.defaultSettings },
        });
        if (onLayoutChanged) onLayoutChanged();
        rebuild();
    };

    const rebuild = () => {
        let child = flow.get_first_child();
        while (child) {
            const next = child.get_next_sibling();
            flow.remove(child);
            child = next;
        }

        const q = searchQuery.trim().toLowerCase();
        const filtered = WIDGET_CATALOG.filter((def) => {
            if (activeCategory !== 'all' && def.category !== activeCategory) return false;
            if (!q) return true;
            return def.name.toLowerCase().includes(q)
                || def.description.toLowerCase().includes(q)
                || def.category.toLowerCase().includes(q);
        });

        emptyRow.visible = filtered.length === 0;
        flow.visible = filtered.length > 0;

        const instances = persistence.getInstances();
        for (const def of filtered) {
            const count = instances.filter(i => i.widgetType === def.id).length;

            const card = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                spacing: 8,
            });
            card.add_css_class('card');
            card.add_css_class('nexus-lib-card');

            const top = new Gtk.Box({
                orientation: Gtk.Orientation.HORIZONTAL,
                spacing: 10,
            });
            const chip = new Gtk.Box({
                valign: Gtk.Align.CENTER,
                halign: Gtk.Align.CENTER,
            });
            chip.add_css_class('nexus-lib-chip');
            chip.append(createGtkIcon(def.icon, 18));
            top.append(chip);

            const titleCol = new Gtk.Box({
                orientation: Gtk.Orientation.VERTICAL,
                spacing: 2,
                hexpand: true,
            });
            titleCol.append(new Gtk.Label({
                label: def.name,
                xalign: 0,
                css_classes: ['heading'],
            }));
            titleCol.append(new Gtk.Label({
                label: `${def.defaultSpan.colSpan}×${def.defaultSpan.rowSpan} grid · ${def.category}`,
                xalign: 0,
                css_classes: ['caption', 'dim-label'],
            }));
            top.append(titleCol);

            if (count > 0) {
                const badge = new Gtk.Label({
                    label: `${count} active`,
                    valign: Gtk.Align.START,
                });
                badge.add_css_class('nexus-lib-badge');
                top.append(badge);
            }
            card.append(top);

            const descLbl = new Gtk.Label({
                label: def.description,
                xalign: 0,
                wrap: true,
                wrap_mode: 2, // Pango.WrapMode.WORD_CHAR
                lines: 2,
                ellipsize: 3,
                vexpand: true,
                css_classes: ['dim-label'],
            });
            card.append(descLbl);

            const addBtn = new Gtk.Button({
                label: 'Add to Desktop',
                css_classes: ['suggested-action', 'pill'],
                halign: Gtk.Align.END,
            });
            addBtn.connect('clicked', () => addWidgetInstance(def));
            card.append(addBtn);

            flow.append(card);
        }
    };

    searchEntry.connect('search-changed', () => {
        searchQuery = searchEntry.get_text() || '';
        rebuild();
    });

    rebuild();
    return { page, rebuild };
}
