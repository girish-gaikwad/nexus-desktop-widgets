import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';

export const todoDefinition = {
    id: 'todo',
    name: 'Todo',
    description: 'Persistent task list with add, complete, reorder, and delete actions.',
    category: 'time',
    icon: 'view-list-bullet-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 6 },
    defaultSettings: {
        showCompleted: true,
    },
    configSchema: {
        showCompleted: { type: 'boolean', label: 'Show Completed Tasks' },
    },
    create(ctx) {
        let data = ctx.readData({ tasks: [] });
        if (!Array.isArray(data.tasks)) data.tasks = [];
        let lastParams = null;

        const persist = () => ctx.writeData(data);

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('view-list-bullet-symbolic', 'TASKS', tokens);
            ctx.contentBox.add_child(row);

            // Add-task entry
            const entry = new St.Entry({
                hint_text: 'Add a task...',
                can_focus: true,
                style: `background-color: rgba(255,255,255,0.06); color: ${tokens.textPrimary}; border-radius: 8px; padding: 5px 8px; font-size: 12px; margin: 6px 0;`,
            });
            entry.clutter_text.connect('activate', () => {
                const text = entry.get_text().trim();
                if (!text) return;
                data.tasks.unshift({ id: Date.now(), text, done: false });
                persist();
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            ctx.contentBox.add_child(entry);

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
            });
            const list = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 4px;' }));

            const visibleTasks = settings.showCompleted
                ? data.tasks
                : data.tasks.filter(t => !t.done);

            if (visibleTasks.length === 0) {
                list.add_child(new St.Label({
                    text: 'No tasks yet.',
                    style: `font-size: 11px; color: ${tokens.textMuted}; padding: 8px 2px;`,
                }));
            }

            visibleTasks.forEach((task) => {
                const idx = data.tasks.indexOf(task);
                const item = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 6px; padding: 3px 2px;',
                }));

                const checkBtn = new St.Button({
                    style_class: 'nexus-w-icon-btn',
                    child: new St.Icon({
                        icon_name: task.done ? 'checkbox-checked-symbolic' : 'checkbox-symbolic',
                        icon_size: 14,
                        style: task.done ? `color: ${tokens.accent};` : `color: ${tokens.textMuted};`,
                    }),
                });
                checkBtn.connect('clicked', () => {
                    task.done = !task.done;
                    persist();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });

                const lbl = new St.Label({
                    text: task.text,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: task.done
                        ? `font-size: 12px; color: ${tokens.textMuted}; text-decoration: line-through;`
                        : `font-size: 12px; color: ${tokens.textPrimary};`,
                });

                item.add_child(checkBtn);
                item.add_child(lbl);

                if (sizeMode !== 'compact' && idx > 0) {
                    const upBtn = new St.Button({
                        style_class: 'nexus-w-icon-btn',
                        child: new St.Icon({ icon_name: 'go-up-symbolic', icon_size: 12 }),
                    });
                    upBtn.connect('clicked', () => {
                        [data.tasks[idx - 1], data.tasks[idx]] = [data.tasks[idx], data.tasks[idx - 1]];
                        persist();
                        render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    });
                    item.add_child(upBtn);
                }

                const delBtn = new St.Button({
                    style_class: 'nexus-w-icon-btn',
                    child: new St.Icon({ icon_name: 'edit-delete-symbolic', icon_size: 12 }),
                });
                delBtn.connect('clicked', () => {
                    data.tasks = data.tasks.filter(t => t.id !== task.id);
                    persist();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });
                item.add_child(delBtn);

                list.add_child(item);
            });

            scroll.set_child(list);
            ctx.contentBox.add_child(scroll);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
