import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

export function buildSettingsPage({ settings }) {
    const page = new Adw.PreferencesPage({
        title: 'Preferences',
        icon_name: 'preferences-system-symbolic',
    });

    const gridGroup = new Adw.PreferencesGroup({
        title: 'Desktop Grid',
        description: 'Configure cell dimensions, spacing, snapping, and collision behavior.',
    });

    const addSpin = (title, key, lower, upper, step = 2) => {
        const row = new Adw.SpinRow({
            title,
            adjustment: new Gtk.Adjustment({
                value: settings.get_int(key),
                lower,
                upper,
                step_increment: step,
            }),
        });
        row.connect('notify::value', () => settings.set_int(key, Math.round(row.value)));
        gridGroup.add(row);
    };

    addSpin('Cell Width (px)', 'grid-cell-width', 56, 160);
    addSpin('Cell Height (px)', 'grid-cell-height', 56, 160);
    addSpin('Grid Spacing (px)', 'grid-spacing', 0, 40);
    addSpin('Outer Margin (px)', 'grid-margin', 0, 64);

    const snapRow = new Adw.SwitchRow({
        title: 'Snap to Grid',
        subtitle: 'Align widgets cleanly to desktop grid cells',
    });
    settings.bind('snap-to-grid', snapRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    gridGroup.add(snapRow);

    const collisionRow = new Adw.SwitchRow({
        title: 'Collision Detection',
        subtitle: 'Prevent widgets from overlapping on the grid',
    });
    settings.bind('collision-detection', collisionRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    gridGroup.add(collisionRow);

    page.add(gridGroup);

    const behaviorGroup = new Adw.PreferencesGroup({
        title: 'Behavior & Performance',
    });

    const motionRow = new Adw.SwitchRow({
        title: 'Reduced Motion',
        subtitle: 'Disable ambient animations and UI transitions',
    });
    settings.bind('reduced-motion', motionRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    behaviorGroup.add(motionRow);

    const debugRow = new Adw.SwitchRow({
        title: 'Debug Logging',
        subtitle: 'Emit detailed diagnostic logs to journalctl',
    });
    settings.bind('debug-logging', debugRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    behaviorGroup.add(debugRow);

    const resetPillRow = new Adw.ActionRow({
        title: 'Reset Control Pill Position',
        subtitle: 'Re-center the floating Control Pill at the bottom of the primary monitor',
    });
    const resetPillBtn = new Gtk.Button({ label: 'Reset', valign: Gtk.Align.CENTER });
    resetPillBtn.connect('clicked', () => {
        settings.set_int('control-pill-x', -1);
        settings.set_int('control-pill-y', -1);
    });
    resetPillRow.add_suffix(resetPillBtn);
    behaviorGroup.add(resetPillRow);

    page.add(behaviorGroup);
    return page;
}
