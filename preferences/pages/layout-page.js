import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import { WIDGET_CATALOG } from '../../widgets/catalog.js';
import { THEME_LIST } from '../../themes/presets/index.js';

function openInstanceConfigDialog(parentWindow, inst, def, persistence, onChanged) {
    const win = new Adw.PreferencesWindow({
        title: `Configure ${def?.name || inst.widgetType}`,
        transient_for: parentWindow,
        modal: true,
        default_width: 480,
        default_height: 540,
    });

    const page = new Adw.PreferencesPage();
    const settingsGroup = new Adw.PreferencesGroup({
        title: 'Widget Settings',
    });

    const currentSettings = { ...(def?.defaultSettings || {}), ...(inst.settings || {}) };
    const schema = def?.configSchema || {};

    if (Object.keys(schema).length === 0) {
        settingsGroup.add(new Adw.ActionRow({
            title: 'No additional settings',
            subtitle: 'This widget is configured directly on the desktop.',
        }));
    }

    for (const [key, field] of Object.entries(schema)) {
        if (field.type === 'boolean') {
            const row = new Adw.SwitchRow({
                title: field.label,
                active: Boolean(currentSettings[key]),
            });
            row.connect('notify::active', () => {
                currentSettings[key] = row.active;
                persistence.updateInstance(inst.id, { settings: currentSettings });
                persistence.save();
                onChanged();
            });
            settingsGroup.add(row);
        } else if (field.type === 'int') {
            const row = new Adw.SpinRow({
                title: field.label,
                adjustment: new Gtk.Adjustment({
                    value: Number(currentSettings[key] ?? field.min ?? 1),
                    lower: field.min ?? 1,
                    upper: field.max ?? 120,
                    step_increment: 1,
                }),
            });
            row.connect('notify::value', () => {
                currentSettings[key] = Math.round(row.value);
                persistence.updateInstance(inst.id, { settings: currentSettings });
                persistence.save();
                onChanged();
            });
            settingsGroup.add(row);
        } else if (field.type === 'enum') {
            const list = Gtk.StringList.new(field.options);
            const idx = Math.max(0, field.options.indexOf(currentSettings[key]));
            const row = new Adw.ComboRow({
                title: field.label,
                model: list,
                selected: idx,
            });
            row.connect('notify::selected', () => {
                currentSettings[key] = field.options[row.selected];
                persistence.updateInstance(inst.id, { settings: currentSettings });
                persistence.save();
                onChanged();
            });
            settingsGroup.add(row);
        } else if (field.type === 'secret') {
            const row = new Adw.PasswordEntryRow({
                title: field.label,
                text: String(currentSettings[key] || ''),
            });
            row.connect('changed', () => {
                currentSettings[key] = row.text;
                persistence.updateInstance(inst.id, { settings: currentSettings });
                persistence.save();
            });
            settingsGroup.add(row);
        } else if (field.type === 'string' || field.type === 'folder') {
            const row = new Adw.EntryRow({
                title: field.label,
                text: String(currentSettings[key] || ''),
            });
            row.connect('changed', () => {
                currentSettings[key] = row.text;
                persistence.updateInstance(inst.id, { settings: currentSettings });
                persistence.save();
                onChanged();
            });
            settingsGroup.add(row);
        }
    }

    page.add(settingsGroup);

    // Per-widget theme override group
    const themeGroup = new Adw.PreferencesGroup({
        title: 'Per-Widget Theme Override',
        description: 'Override the global theme for this widget instance only.',
    });

    const themeNames = ['Use Global Theme', ...THEME_LIST.map(t => t.name)];
    const themeIds = ['', ...THEME_LIST.map(t => t.id)];
    const curOverrideId = inst.themeOverride?.themeId || '';
    const themeCombo = new Adw.ComboRow({
        title: 'Theme Preset',
        model: Gtk.StringList.new(themeNames),
        selected: Math.max(0, themeIds.indexOf(curOverrideId)),
    });
    themeCombo.connect('notify::selected', () => {
        const chosen = themeIds[themeCombo.selected];
        const nextOverride = chosen ? { ...(inst.themeOverride || {}), themeId: chosen } : null;
        persistence.updateInstance(inst.id, { themeOverride: nextOverride });
        persistence.save();
        onChanged();
    });
    themeGroup.add(themeCombo);

    const resetRow = new Adw.ActionRow({
        title: 'Reset to Theme Default',
        subtitle: 'Clear all per-widget visual overrides',
    });
    const resetBtn = new Gtk.Button({
        label: 'Reset',
        valign: Gtk.Align.CENTER,
    });
    resetBtn.connect('clicked', () => {
        persistence.updateInstance(inst.id, { themeOverride: null });
        persistence.save();
        themeCombo.selected = 0;
        onChanged();
    });
    resetRow.add_suffix(resetBtn);
    themeGroup.add(resetRow);

    page.add(themeGroup);
    win.add(page);
    win.present();
}

export function buildLayoutPage({ window, persistence }) {
    const page = new Adw.PreferencesPage({
        title: 'Desktop Layout',
        icon_name: 'view-grid-symbolic',
    });

    const group = new Adw.PreferencesGroup({
        title: 'Active Widget Instances',
        description: 'Manage positions, grid spans, locks, and per-widget settings.',
    });
    page.add(group);

    const rows = [];

    const rebuild = () => {
        for (const r of rows) {
            group.remove(r);
        }
        rows.length = 0;

        const instances = persistence.getInstances();
        if (instances.length === 0) {
            const empty = new Adw.ActionRow({
                title: 'No widgets on desktop',
                subtitle: 'Add widgets from the Widget Library tab.',
            });
            group.add(empty);
            rows.push(empty);
            return;
        }

        for (const inst of instances) {
            const def = WIDGET_CATALOG.find(w => w.id === inst.widgetType);
            const row = new Adw.ActionRow({
                title: def?.name || inst.widgetType,
                subtitle: `${inst.id}  •  Grid (${inst.col}, ${inst.row})  •  Span ${inst.colSpan}×${inst.rowSpan}`,
                icon_name: def?.icon || 'view-grid-symbolic',
            });

            const lockBtn = new Gtk.ToggleButton({
                icon_name: inst.locked ? 'changes-prevent-symbolic' : 'changes-allow-symbolic',
                active: Boolean(inst.locked),
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Lock widget',
            });
            lockBtn.connect('toggled', () => {
                persistence.updateInstance(inst.id, { locked: lockBtn.active });
                persistence.save();
                lockBtn.icon_name = lockBtn.active ? 'changes-prevent-symbolic' : 'changes-allow-symbolic';
            });

            const configBtn = new Gtk.Button({
                icon_name: 'emblem-system-symbolic',
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Configure widget',
            });
            configBtn.connect('clicked', () => {
                openInstanceConfigDialog(window, inst, def, persistence, rebuild);
            });

            const delBtn = new Gtk.Button({
                icon_name: 'user-trash-symbolic',
                valign: Gtk.Align.CENTER,
                css_classes: ['destructive-action'],
                tooltip_text: 'Remove widget',
            });
            delBtn.connect('clicked', () => {
                persistence.removeInstance(inst.id);
                rebuild();
            });

            row.add_suffix(lockBtn);
            row.add_suffix(configBtn);
            row.add_suffix(delBtn);
            group.add(row);
            rows.push(row);
        }
    };

    rebuild();
    return { page, rebuild };
}
