import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { IconChip, WidgetHeader, setEllipsize } from '../ui/components.js';

function defaultFolders() {
    const home = GLib.get_home_dir();
    return [
        { label: 'Home', path: home },
        { label: 'Documents', path: GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOCUMENTS) || `${home}/Documents` },
        { label: 'Downloads', path: GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD) || `${home}/Downloads` },
        { label: 'Projects', path: `${home}/projects` },
    ];
}

export const folderLauncherDefinition = {
    id: 'folder-launcher',
    name: 'Folder Launcher',
    description: 'Quick-access directory tiles opened in your default file manager.',
    category: 'workspace',
    icon: 'folder',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 1 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        folders: defaultFolders(),
        showLabels: true,
    },
    configSchema: {
        showLabels: { type: 'boolean', label: 'Show Folder Labels' },
        folders: { type: 'folder-list', label: 'Pinned Folders' },
    },
    create(ctx) {
        let lastParams = null;

        const openFolder = (path) => {
            try {
                const file = Gio.File.new_for_path(path);
                if (file.query_exists(null)) {
                    Gio.AppInfo.launch_default_for_uri(file.get_uri(), null);
                }
            } catch (_e) {
                // Ignore
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode, isWide } = params;
            ctx.contentBox.destroy_all_children();

            if (sizeMode !== 'compact') {
                const { row } = WidgetHeader('folder', 'FOLDERS', tokens, { compact: true });
                ctx.contentBox.add_child(row);
            }

            const folders = Array.isArray(settings.folders) && settings.folders.length > 0
                ? settings.folders
                : defaultFolders();

            const list = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px; margin-top: 6px;`,
            }));

            const maxItems = sizeMode === 'compact' ? 3 : 4;
            const ctrlRadius = tokens.radii?.control ?? 10;

            for (const f of folders.slice(0, maxItems)) {
                const item = new St.BoxLayout(boxLayoutProps({
                    vertical: Boolean(isWide),
                    x_align: isWide ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.md}px;`,
                }));
                item.add_child(IconChip('folder', tokens, {
                    size: isWide ? 32 : 24,
                    iconSize: isWide ? 16 : 13,
                }));

                if (settings.showLabels) {
                    const textCol = new St.BoxLayout(boxLayoutProps({
                        vertical: true,
                        x_expand: !isWide,
                        style: 'spacing: 1px;',
                    }));
                    textCol.add_child(setEllipsize(new St.Label({
                        text: f.label || GLib.path_get_basename(f.path),
                        style: `font-size: 11.5px; font-weight: 700; color: ${tokens.textPrimary};`,
                    })));
                    if (sizeMode === 'expanded' && !isWide) {
                        textCol.add_child(setEllipsize(new St.Label({
                            text: f.path.replace(GLib.get_home_dir(), '~'),
                            style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                        })));
                    }
                    item.add_child(textCol);
                }

                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${ctrlRadius}px; padding: 7px 9px;`,
                    can_focus: true,
                    x_expand: true,
                    child: item,
                });
                btn.connect('clicked', () => openFolder(f.path));
                list.add_child(btn);
            }

            ctx.contentBox.add_child(list);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
