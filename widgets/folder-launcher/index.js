import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createMonoMeta, setEllipsize } from '../common.js';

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
    description: 'Quick-access directory tiles opened in your preferred file manager.',
    category: 'workspace',
    icon: 'folder-symbolic',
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
                const { row } = createHeader('folder-symbolic', 'FOLDERS', tokens);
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
                style: 'spacing: 6px; margin-top: 6px;',
            }));

            const maxItems = sizeMode === 'compact' ? 3 : 4;
            for (const f of folders.slice(0, maxItems)) {
                const item = new St.BoxLayout(boxLayoutProps({
                    vertical: Boolean(isWide),
                    x_align: isWide ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.START,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 6px;',
                }));
                item.add_child(new St.Icon({
                    icon_name: 'folder-symbolic',
                    icon_size: isWide ? 24 : 16,
                    style: `color: ${tokens.accent};`,
                }));
                if (settings.showLabels) {
                    item.add_child(setEllipsize(new St.Label({
                        text: f.label || GLib.path_get_basename(f.path),
                        x_expand: !isWide,
                        style: `font-size: 11px; font-weight: 600; color: ${tokens.textPrimary};`,
                    })));
                }
                if (sizeMode === 'expanded' && !isWide) {
                    item.add_child(createMonoMeta(f.path.replace(GLib.get_home_dir(), '~'), tokens, 10));
                }

                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    style: `background-color: ${tokens.elevatedBg}; border: 1px solid ${tokens.borderSubtle}; border-radius: 10px; padding: 8px;`,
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
