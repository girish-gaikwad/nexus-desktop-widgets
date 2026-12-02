import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';

const DEFAULT_APPS = [
    'org.gnome.Terminal.desktop',
    'org.gnome.Nautilus.desktop',
    'firefox.desktop',
    'org.gnome.TextEditor.desktop',
    'org.gnome.Settings.desktop',
];

export const appLauncherDefinition = {
    id: 'app-launcher',
    name: 'App Launcher',
    description: 'Pin and launch installed desktop applications with icons and labels.',
    category: 'workspace',
    icon: 'view-app-grid-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 1 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        apps: DEFAULT_APPS,
        showLabels: true,
    },
    configSchema: {
        showLabels: { type: 'boolean', label: 'Show Application Labels' },
        apps: { type: 'app-list', label: 'Pinned Applications' },
    },
    create(ctx) {
        let lastParams = null;

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('view-app-grid-symbolic', 'APPS', tokens);
            ctx.contentBox.add_child(row);

            const appSys = Shell.AppSystem.get_default();
            const appIds = Array.isArray(settings.apps) && settings.apps.length > 0
                ? settings.apps
                : DEFAULT_APPS;

            const grid = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 8px; margin-top: 6px;',
            }));

            let count = 0;
            for (const appId of appIds) {
                const app = appSys.lookup_app(appId);
                if (!app) continue;
                count += 1;

                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 4px;',
                }));
                const iconSize = sizeMode === 'compact' ? 28 : 36;
                box.add_child(app.create_icon_texture(iconSize));

                if (settings.showLabels && sizeMode !== 'compact') {
                    box.add_child(new St.Label({
                        text: app.get_name(),
                        style: `font-size: 10px; color: ${tokens.textMuted}; max-width: 64px; text-align: center;`,
                    }));
                }

                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    can_focus: true,
                    x_expand: true,
                    child: box,
                });
                btn.connect('clicked', () => app.activate());
                grid.add_child(btn);
            }

            if (count === 0) {
                grid.add_child(new St.Label({
                    text: 'Configure pinned apps in Preferences.',
                    style: `font-size: 11px; color: ${tokens.textMuted};`,
                }));
            }

            ctx.contentBox.add_child(grid);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
