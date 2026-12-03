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
        description: 'Adaptive square grid computed from monitor work area (140px target cell, 16px gap).',
    });

    gridGroup.add(new Adw.ActionRow({
        title: 'Adaptive Grid',
        subtitle: '12×6 on 1920×1080 · scales automatically across monitors and HiDPI',
    }));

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
        subtitle: 'Disable ambient animations, value tweening, and UI transitions',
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
        subtitle: 'Re-center the floating Control Pill on the primary monitor',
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
