import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import { WIDGET_CATALOG } from '../../widgets/catalog.js';
import { applyScopedCss, attachDisplayCss, createGtkIcon } from '../components/ui-helpers.js';

export function buildOverviewPage({ settings, persistence }) {
    const page = new Adw.PreferencesPage({
        title: 'Overview',
        icon_name: 'go-home-symbolic',
    });

    const cssProvider = new Gtk.CssProvider();
    applyScopedCss(cssProvider, `
        .nexus-ov-stat {
            padding: 12px 14px;
            border-radius: 12px;
        }
        .nexus-ov-val {
            font-size: 17px;
            font-weight: 700;
        }
    `);
    attachDisplayCss(cssProvider);

    const heroGroup = new Adw.PreferencesGroup({
        title: 'Workspace Overview',
        description: 'Live summary of your desktop grid, appearance, and mounted widgets.',
    });

    const statsBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 12,
        homogeneous: true,
        margin_top: 4,
        margin_bottom: 6,
    });

    const makeStatCard = (iconName, label) => {
        const card = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 4,
        });
        card.add_css_class('card');
        card.add_css_class('nexus-ov-stat');

        const top = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 6 });
        top.append(createGtkIcon(iconName, 14));
        top.append(new Gtk.Label({
            label,
            xalign: 0,
            css_classes: ['caption', 'dim-label'],
        }));
        card.append(top);

        const valLbl = new Gtk.Label({
            label: '',
            xalign: 0,
            ellipsize: 3,
        });
        valLbl.add_css_class('nexus-ov-val');
        card.append(valLbl);
        return { card, valLbl };
    };

    const mountedStat = makeStatCard('grid', 'MOUNTED WIDGETS');
    const modeStat = makeStatCard('sun', 'APPEARANCE');
    const gridStat = makeStatCard('resize', 'ADAPTIVE GRID');

    statsBox.append(mountedStat.card);
    statsBox.append(modeStat.card);
    statsBox.append(gridStat.card);
    heroGroup.add(statsBox);
    page.add(heroGroup);

    const controlsGroup = new Adw.PreferencesGroup({
        title: 'Desktop Controls',
        description: 'Toggle interactive grid editing, layout locking, and the floating pill.',
    });

    const editRow = new Adw.SwitchRow({
        title: 'Edit Mode',
        subtitle: 'Display dot-grid overlay, resize grips, and widget actions (Super+Shift+W)',
    });
    settings.bind('edit-mode', editRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    controlsGroup.add(editRow);

    const lockRow = new Adw.SwitchRow({
        title: 'Lock Layout',
        subtitle: 'Prevent accidental dragging or resizing of placed widgets',
    });
    settings.bind('locked', lockRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    controlsGroup.add(lockRow);

    const pillRow = new Adw.SwitchRow({
        title: 'Show Control Pill',
        subtitle: 'Display the floating quick-action bar on the desktop',
    });
    settings.bind('show-control-pill', pillRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    controlsGroup.add(pillRow);

    page.add(controlsGroup);

    const activeGroup = new Adw.PreferencesGroup({
        title: 'Active Desktop Strip',
        description: 'Currently mounted widget instances.',
    });
    page.add(activeGroup);

    const activeRows = [];

    const rebuild = () => {
        const instances = persistence.getInstances();
        const appearance = settings.get_string('appearance-mode');
        const modeLabel = appearance === 'light' ? 'Light' : appearance === 'dark' ? 'Dark' : 'System';

        mountedStat.valLbl.set_label(`${instances.length} active`);
        modeStat.valLbl.set_label(modeLabel);
        gridStat.valLbl.set_label('140px · 16px gap');

        for (const r of activeRows) {
            activeGroup.remove(r);
        }
        activeRows.length = 0;

        if (instances.length === 0) {
            const emptyRow = new Adw.ActionRow({
                title: 'No widgets mounted',
                subtitle: 'Open Widget Library to add widgets to your desktop.',
            });
            activeGroup.add(emptyRow);
            activeRows.push(emptyRow);
            return;
        }

        for (const inst of instances.slice(0, 8)) {
            const def = WIDGET_CATALOG.find(w => w.id === inst.widgetType);
            const cardStyle = inst.settings?.cardStyle || 'default';
            const row = new Adw.ActionRow({
                title: def?.name || inst.widgetType,
                subtitle: `${inst.id} · Span ${inst.colSpan}×${inst.rowSpan} · ${cardStyle}`,
            });
            row.add_prefix(createGtkIcon(def?.icon || 'grid', 18));
            activeGroup.add(row);
            activeRows.push(row);
        }
    };

    const sigId = settings.connect('changed::appearance-mode', rebuild);
    rebuild();

    return {
        page,
        rebuild,
        destroy: () => {
            if (sigId) settings.disconnect(sigId);
        },
    };
}
