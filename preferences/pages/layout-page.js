import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import { WIDGET_CATALOG } from '../../widgets/catalog.js';
import { LayoutEngine, layoutFor } from '../../core/layout-engine.js';
import { createGtkIcon } from '../components/ui-helpers.js';

const LAYOUT_SPAN_PRESETS = {
    strip: { colSpan: 4, rowSpan: 1, label: 'Strip' },
    compact: { colSpan: 2, rowSpan: 2, label: 'Compact' },
    wide: { colSpan: 4, rowSpan: 2, label: 'Wide' },
    tall: { colSpan: 3, rowSpan: 3, label: 'Tall' },
    large: { colSpan: 4, rowSpan: 3, label: 'Large' },
};

function openInstanceConfigDialog(parentWindow, instId, def, persistence, onChanged) {
    const liveInst = persistence.getInstance(instId);
    if (!liveInst) return;

    const engine = new LayoutEngine();
    const workArea = { x: 0, y: 32, width: 1920, height: 1048 };

    const win = new Adw.PreferencesWindow({
        title: `Configure ${def?.name || liveInst.widgetType}`,
        transient_for: parentWindow,
        modal: true,
        default_width: 500,
        default_height: 560,
    });

    const page = new Adw.PreferencesPage();

    // Size & Lock group
    const layoutGroup = new Adw.PreferencesGroup({
        title: 'Size & Placement',
    });

    const currentSettings = { ...(def?.defaultSettings || {}), ...(liveInst.settings || {}) };
    const allowedLayouts = engine.getEffectiveConstraints(def, currentSettings, workArea).allowedLayouts;

    const sizeRow = new Adw.ActionRow({
        title: 'Size Class',
        subtitle: `Current span: ${liveInst.colSpan}×${liveInst.rowSpan}`,
    });
    const sizeBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        valign: Gtk.Align.CENTER,
        css_classes: ['linked'],
    });

    const activeLayout = layoutFor(liveInst.colSpan, liveInst.rowSpan);
    const sizeBtns = new Map();
    for (const layoutId of allowedLayouts) {
        const preset = LAYOUT_SPAN_PRESETS[layoutId];
        if (!preset) continue;
        const clamped = engine.clampSpanToValid(preset.colSpan, preset.rowSpan, def, workArea, currentSettings);
        const btn = new Gtk.ToggleButton({
            label: preset.label,
            active: activeLayout === layoutId,
        });
        btn.connect('toggled', () => {
            if (!btn.active) {
                const cur = persistence.getInstance(instId);
                if (cur && layoutFor(cur.colSpan, cur.rowSpan) === layoutId) btn.active = true;
                return;
            }
            const cur = persistence.getInstance(instId);
            if (!cur) return;
            const targetSpan = engine.clampSpanToValid(preset.colSpan, preset.rowSpan, def, workArea, currentSettings);
            const others = persistence.getInstances();
            let col = cur.col;
            let row = cur.row;
            const candidate = { col, row, colSpan: targetSpan.colSpan, rowSpan: targetSpan.rowSpan, visible: true };
            if (engine.hasCollision(candidate, others, instId)) {
                const spot = engine.findEmptySpot(targetSpan.colSpan, targetSpan.rowSpan, others, workArea, instId);
                col = spot.col;
                row = spot.row;
            }
            const rect = engine.cellRectToPixels(col, row, targetSpan.colSpan, targetSpan.rowSpan, workArea);
            persistence.updateInstance(instId, {
                col: rect.col,
                row: rect.row,
                colSpan: rect.colSpan,
                rowSpan: rect.rowSpan,
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
            });
            persistence.save();
            sizeRow.set_subtitle(`Current span: ${rect.colSpan}×${rect.rowSpan}`);
            for (const [k, other] of sizeBtns.entries()) {
                if (k !== layoutId) other.active = false;
            }
            onChanged();
        });
        sizeBtns.set(layoutId, btn);
        sizeBox.append(btn);
        void clamped;
    }
    sizeRow.add_suffix(sizeBox);
    layoutGroup.add(sizeRow);

    const lockRow = new Adw.SwitchRow({
        title: 'Lock Position & Size',
        subtitle: 'Prevent dragging or resizing this widget',
        active: Boolean(liveInst.locked),
    });
    lockRow.connect('notify::active', () => {
        persistence.updateInstance(instId, { locked: lockRow.active });
        persistence.save();
        onChanged();
    });
    layoutGroup.add(lockRow);
    page.add(layoutGroup);

    // Settings Group
    const settingsGroup = new Adw.PreferencesGroup({
        title: 'Widget Settings',
    });

    const schema = def?.configSchema || {};
    if (Object.keys(schema).length === 0) {
        settingsGroup.add(new Adw.ActionRow({
            title: 'No additional settings',
            subtitle: 'This widget is configured directly on the desktop.',
        }));
    }

    const pendingFlushers = [];
    const bindDebouncedTextRow = (row, key) => {
        let timerId = 0;
        const commit = () => {
            if (timerId) {
                GLib.Source.remove(timerId);
                timerId = 0;
            }
            if (currentSettings[key] === row.text) return;
            currentSettings[key] = row.text;
            persistence.updateInstance(instId, { settings: { ...currentSettings } });
            persistence.save();
            onChanged();
        };
        row.connect('changed', () => {
            if (timerId) {
                GLib.Source.remove(timerId);
                timerId = 0;
            }
            timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 450, () => {
                timerId = 0;
                commit();
                return GLib.SOURCE_REMOVE;
            });
        });
        pendingFlushers.push(commit);
    };

    win.connect('close-request', () => {
        for (const flush of pendingFlushers) {
            flush();
        }
        return false;
    });

    for (const [key, field] of Object.entries(schema)) {
        if (field.type === 'segmented') {
            const row = new Adw.ActionRow({
                title: field.label,
                subtitle: 'Default surface, solid accent fill, or inverse contrast',
            });
            const box = new Gtk.Box({
                orientation: Gtk.Orientation.HORIZONTAL,
                valign: Gtk.Align.CENTER,
                css_classes: ['linked'],
            });
            const currentVal = currentSettings[key] || field.options[0];
            const btns = new Map();
            for (const opt of field.options) {
                const label = opt.charAt(0).toUpperCase() + opt.slice(1);
                const btn = new Gtk.ToggleButton({
                    label,
                    active: currentVal === opt,
                });
                btn.connect('toggled', () => {
                    if (!btn.active) {
                        if (currentSettings[key] === opt) btn.active = true;
                        return;
                    }
                    currentSettings[key] = opt;
                    for (const [k, other] of btns.entries()) {
                        if (k !== opt) other.active = false;
                    }
                    persistence.updateInstance(instId, { settings: { ...currentSettings } });
                    persistence.save();
                    onChanged();
                });
                btns.set(opt, btn);
                box.append(btn);
            }
            row.add_suffix(box);
            settingsGroup.add(row);
        } else if (field.type === 'boolean') {
            const row = new Adw.SwitchRow({
                title: field.label,
                active: Boolean(currentSettings[key]),
            });
            row.connect('notify::active', () => {
                currentSettings[key] = row.active;
                persistence.updateInstance(instId, { settings: { ...currentSettings } });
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
                persistence.updateInstance(instId, { settings: { ...currentSettings } });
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
                persistence.updateInstance(instId, { settings: { ...currentSettings } });
                persistence.save();
                onChanged();
            });
            settingsGroup.add(row);
        } else if (field.type === 'secret') {
            const row = new Adw.PasswordEntryRow({
                title: field.label,
                text: String(currentSettings[key] || ''),
            });
            bindDebouncedTextRow(row, key);
            settingsGroup.add(row);
        } else if (field.type === 'folder') {
            const row = new Adw.EntryRow({
                title: field.label,
                text: String(currentSettings[key] || ''),
            });
            const pickBtn = new Gtk.Button({
                child: createGtkIcon('folder', 15),
                valign: Gtk.Align.CENTER,
                css_classes: ['flat'],
                tooltip_text: 'Choose folder',
            });
            pickBtn.connect('clicked', () => {
                if (typeof Gtk.FileDialog === 'function') {
                    const dialog = new Gtk.FileDialog({ title: field.label });
                    dialog.select_folder(win, null, (dlg, res) => {
                        try {
                            const folder = dlg.select_folder_finish(res);
                            const path = folder?.get_path?.();
                            if (path) row.set_text(path);
                        } catch (_e) {
                            // Cancelled
                        }
                    });
                }
            });
            row.add_suffix(pickBtn);
            bindDebouncedTextRow(row, key);
            settingsGroup.add(row);
        } else if (field.type === 'string') {
            const row = new Adw.EntryRow({
                title: field.label,
                text: String(currentSettings[key] || ''),
            });
            bindDebouncedTextRow(row, key);
            settingsGroup.add(row);
        }
    }

    page.add(settingsGroup);
    win.add(page);
    win.present();
}

export function buildLayoutPage({ window, persistence, onLayoutChanged }) {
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
                title: 'No widgets placed on desktop',
                subtitle: 'Add widgets from the Widget Library tab or the desktop Control Pill.',
            });
            empty.add_prefix(createGtkIcon('grid', 18));
            group.add(empty);
            rows.push(empty);
            return;
        }

        for (const inst of instances) {
            const def = WIDGET_CATALOG.find(w => w.id === inst.widgetType);
            const cardStyle = inst.settings?.cardStyle || 'default';
            const row = new Adw.ActionRow({
                title: def?.name || inst.widgetType,
                subtitle: `${inst.id} · Grid (${inst.col}, ${inst.row}) · Span ${inst.colSpan}×${inst.rowSpan} · ${cardStyle}`,
            });
            row.add_prefix(createGtkIcon(def?.icon || 'grid', 18));

            const lockBtn = new Gtk.ToggleButton({
                child: createGtkIcon(inst.locked ? 'lock' : 'unlock', 15),
                active: Boolean(inst.locked),
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Lock widget',
            });
            lockBtn.connect('toggled', () => {
                persistence.updateInstance(inst.id, { locked: lockBtn.active });
                persistence.save();
                lockBtn.set_child(createGtkIcon(lockBtn.active ? 'lock' : 'unlock', 15));
                if (onLayoutChanged) onLayoutChanged();
            });

            const configBtn = new Gtk.Button({
                child: createGtkIcon('settings', 15),
                valign: Gtk.Align.CENTER,
                tooltip_text: 'Configure widget',
            });
            configBtn.connect('clicked', () => {
                openInstanceConfigDialog(window, inst.id, def, persistence, () => {
                    rebuild();
                    if (onLayoutChanged) onLayoutChanged();
                });
            });

            const delBtn = new Gtk.Button({
                child: createGtkIcon('trash', 15),
                valign: Gtk.Align.CENTER,
                css_classes: ['destructive-action'],
                tooltip_text: 'Remove widget',
            });
            delBtn.connect('clicked', () => {
                persistence.removeInstance(inst.id);
                rebuild();
                if (onLayoutChanged) onLayoutChanged();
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
