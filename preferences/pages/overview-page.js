import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import { THEME_LIST } from '../../themes/presets/index.js';

export function buildOverviewPage({ settings, persistence }) {
    const page = new Adw.PreferencesPage({
        title: 'Overview',
        icon_name: 'go-home-symbolic',
    });

    const statusGroup = new Adw.PreferencesGroup({
        title: 'Workspace Status',
        description: 'Quick overview and desktop controls for Nexus Widgets.',
    });

    const instances = persistence.getInstances();
    const activeTheme = settings.get_string('active-theme');
    const themeObj = THEME_LIST.find(t => t.id === activeTheme);

    const summaryRow = new Adw.ActionRow({
        title: 'Active Widgets',
        subtitle: `${instances.length} widget instance${instances.length === 1 ? '' : 's'} placed on desktop`,
    });
    statusGroup.add(summaryRow);

    const themeRow = new Adw.ActionRow({
        title: 'Active Theme',
        subtitle: themeObj ? themeObj.name : activeTheme,
    });
    statusGroup.add(themeRow);

    const editRow = new Adw.SwitchRow({
        title: 'Edit Mode',
        subtitle: 'Show desktop grid, resize handles, and widget actions',
    });
    settings.bind('edit-mode', editRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    statusGroup.add(editRow);

    const lockRow = new Adw.SwitchRow({
        title: 'Lock Layout',
        subtitle: 'Prevent accidental dragging or resizing of widgets',
    });
    settings.bind('locked', lockRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    statusGroup.add(lockRow);

    const pillRow = new Adw.SwitchRow({
        title: 'Show Control Pill',
        subtitle: 'Display floating quick-action bar on the desktop',
    });
    settings.bind('show-control-pill', pillRow, 'active', Gio.SettingsBindFlags.DEFAULT);
    statusGroup.add(pillRow);

    page.add(statusGroup);
    return page;
}
