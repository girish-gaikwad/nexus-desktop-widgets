import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';

export const todoDefinition = {
    id: 'todo',
    name: 'Todo',
    description: 'Two-column task list with task counter, quick add, and rounded task cards.',
    category: 'time',
    icon: 'view-list-bullet-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 5 },
    defaultSettings: {
        showCompleted: true,
    },
    configSchema: {
        showCompleted: { type: 'boolean', label: 'Show Completed Tasks' },
    },
    create(ctx) {
        let data = ctx.readData({ tasks: [] });
        if (!Array.isArray(data.tasks)) data.tasks = [];
        let addingMode = false;
        let lastParams = null;

        const persist = () => ctx.writeData(data);

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const isWide = sizeMode !== 'compact';
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                style: isWide ? 'spacing: 14px;' : 'spacing: 6px;',
            }));

            // Left column: Title + Big Count + Add button
            const left = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                y_expand: isWide,
                style: isWide ? 'min-width: 84px;' : '',
            }));
            left.add_child(new St.Label({
                text: 'Tasks',
                style: `font-size: 13px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            const pendingCount = data.tasks.filter(t => !t.done).length;
            left.add_child(new St.Label({
                text: String(pendingCount),
                style: `font-size: 26px; font-weight: 800; color: ${tokens.textPrimary}; margin-top: 2px;`,
            }));
            if (isWide) left.add_child(new St.Widget({ y_expand: true }));

            const addBtn = new St.Button({
                style: `background-color: rgba(255,255,255,0.08); border-radius: 10px; padding: 6px 14px;`,
                child: new St.Icon({ icon_name: 'list-add-symbolic', icon_size: 15, style: `color: ${tokens.textPrimary};` }),
            });
            addBtn.connect('clicked', () => {
                addingMode = !addingMode;
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            left.add_child(addBtn);
            root.add_child(left);

            // Right column: Optional entry + task cards
            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 6px;',
            }));

            if (addingMode) {
                const entry = new St.Entry({
                    hint_text: 'New task (Enter)...',
                    can_focus: true,
                    style: `background-color: rgba(255,255,255,0.08); color: ${tokens.textPrimary}; border-radius: 10px; padding: 6px 10px; font-size: 12px;`,
                });
                entry.clutter_text.connect('activate', () => {
                    const text = entry.get_text().trim();
                    if (text) {
                        data.tasks.unshift({ id: Date.now(), text, done: false });
                        persist();
                    }
                    addingMode = false;
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });
                right.add_child(entry);
            }

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
            });
            const list = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 5px;' }));

            const visibleTasks = settings.showCompleted ? data.tasks : data.tasks.filter(t => !t.done);
            if (visibleTasks.length === 0) {
                list.add_child(new St.Label({
                    text: 'Click + to add a task',
                    style: `font-size: 12px; color: ${tokens.textMuted}; padding: 8px 4px;`,
                }));
            }

            for (const task of visibleTasks) {
                const pill = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `background-color: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 7px 10px; spacing: 8px;`,
                }));

                const checkBtn = new St.Button({
                    style_class: 'nexus-w-icon-btn',
                    child: new St.Icon({
                        icon_name: task.done ? 'emblem-ok-symbolic' : 'radio-symbolic',
                        icon_size: 14,
                        style: task.done ? `color: ${tokens.accent};` : `color: ${tokens.textMuted};`,
                    }),
                });
                checkBtn.connect('clicked', () => {
                    task.done = !task.done;
                    persist();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });

                pill.add_child(checkBtn);
                pill.add_child(new St.Label({
                    text: task.text,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: task.done
                        ? `font-size: 12px; color: ${tokens.textMuted}; text-decoration: line-through;`
                        : `font-size: 12px; color: ${tokens.textPrimary};`,
                }));

                const delBtn = new St.Button({
                    style_class: 'nexus-w-icon-btn',
                    child: new St.Icon({ icon_name: 'user-trash-symbolic', icon_size: 13, style: `color: ${tokens.textMuted};` }),
                });
                delBtn.connect('clicked', () => {
                    data.tasks = data.tasks.filter(t => t.id !== task.id);
                    persist();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });
                pill.add_child(delBtn);
                list.add_child(pill);
            }

            scroll.set_child(list);
            right.add_child(scroll);
            root.add_child(right);
            ctx.contentBox.add_child(root);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
