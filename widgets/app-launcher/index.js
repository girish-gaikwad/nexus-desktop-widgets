import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { EmptyState, ToggleDot, WidgetHeader, setEllipsize } from '../ui/components.js';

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
    description: 'Tactile desktop app grid with hover glow and adaptive tile density.',
    category: 'workspace',
    icon: 'app',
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
            const { tokens, settings, sizeMode, isTall } = params;
            ctx.contentBox.destroy_all_children();

            if (sizeMode !== 'compact') {
                const { row } = WidgetHeader('app', 'APPS', tokens, { compact: true });
                ctx.contentBox.add_child(row);
            }

            const appSys = Shell.AppSystem.get_default();
            const appIds = Array.isArray(settings.apps) && settings.apps.length > 0
                ? settings.apps
                : DEFAULT_APPS;

            const container = new St.BoxLayout(boxLayoutProps({
                vertical: Boolean(isTall),
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.md}px; margin-top: 6px;`,
            }));

            const maxItems = sizeMode === 'compact' ? 3 : sizeMode === 'expanded' ? 6 : 4;
            const ctrlRadius = tokens.radii?.control ?? 10;
            let count = 0;

            for (const appId of appIds) {
                if (count >= maxItems) break;
                const app = appSys.lookup_app(appId);
                if (!app) continue;
                count += 1;

                const isRunning = app.get_state() === Shell.AppState.RUNNING;
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: !isTall,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: isTall ? `spacing: ${tokens.spacing.md}px;` : `spacing: ${tokens.spacing.xs}px;`,
                }));
                const iconSize = sizeMode === 'compact' ? 28 : sizeMode === 'expanded' ? 40 : 34;
                box.add_child(app.create_icon_texture(iconSize));

                if (settings.showLabels && sizeMode !== 'compact') {
                    box.add_child(setEllipsize(new St.Label({
                        text: app.get_name(),
                        style: `font-size: 11px; font-weight: 600; color: ${tokens.textSecondary}; max-width: ${isTall ? 150 : 68}px;`,
                    })));
                }

                if (!isTall) {
                    box.add_child(ToggleDot(isRunning, tokens, { size: 4, pulse: isRunning }));
                }

                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${isRunning ? tokens.accentBorder : tokens.borderSubtle}; border-radius: ${ctrlRadius}px; padding: 8px;`,
                    can_focus: true,
                    x_expand: true,
                    child: box,
                });
                btn.connect('clicked', () => app.activate());
                container.add_child(btn);
            }

            if (count === 0) {
                ctx.contentBox.add_child(EmptyState('app', 'No Pinned Apps', 'Configure apps in Preferences', tokens));
                return;
            }

            ctx.contentBox.add_child(container);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
