import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createIconButton, createProgressBar, createStatusPill, setEllipsize } from '../common.js';

export const todoDefinition = {
    id: 'todo',
    name: 'Todo',
    description: 'Responsive task manager with completion progress and multi-instance persistence.',
    category: 'time',
    icon: 'view-list-bullet-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 6 },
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
            const { tokens, settings, sizeMode, isWide } = params;
            ctx.contentBox.destroy_all_children();

            const total = data.tasks.length;
            const doneCount = data.tasks.filter(t => t.done).length;
            const pendingCount = total - doneCount;
            const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

            if (sizeMode === 'compact') {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_expand: true,
                    style: 'spacing: 6px;',
                }));
                const top = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.CENTER }));
                top.add_child(new St.Label({
                    text: 'TASKS',
                    x_expand: true,
                    style: `font-size: 10px; font-weight: 700; letter-spacing: 0.6px; color: ${tokens.accent};`,
                }));
                top.add_child(createStatusPill(`${doneCount}/${total}`, tokens));
                box.add_child(top);

                box.add_child(new St.Label({
                    text: `${pendingCount} pending`,
                    style: `font-size: 20px; font-weight: 800; color: ${tokens.textPrimary};`,
                }));
                const bar = createProgressBar(pct, tokens, 5);
                bar.update(pct);
                box.add_child(bar.track);

                const nextTask = data.tasks.find(t => !t.done);
                box.add_child(setEllipsize(new St.Label({
                    text: nextTask ? `Next: ${nextTask.text}` : 'All caught up',
                    style: `font-size: 11px; color: ${tokens.textMuted};`,
                })));
                ctx.contentBox.add_child(box);
                return;
            }

            const showLeftCol = isWide;
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !showLeftCol,
                x_expand: true,
                y_expand: true,
                style: showLeftCol ? 'spacing: 14px;' : 'spacing: 8px;',
            }));

            const left = new St.BoxLayout(boxLayoutProps({
                vertical: showLeftCol,
                y_expand: showLeftCol,
                y_align: showLeftCol ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.CENTER,
                style: showLeftCol ? 'min-width: 96px; spacing: 4px;' : 'spacing: 8px;',
            }));

            left.add_child(new St.Label({
                text: 'TASKS',
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.7px; color: ${tokens.accent};`,
            }));
            left.add_child(new St.Label({
                text: String(pendingCount),
                style: `font-size: ${showLeftCol ? 28 : 18}px; font-weight: 800; color: ${tokens.textPrimary};`,
            }));
            if (showLeftCol) {
                const bar = createProgressBar(pct, tokens, 4);
                bar.update(pct);
                left.add_child(bar.track);
                left.add_child(new St.Label({
                    text: `${pct}% done`,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
                }));
                left.add_child(new St.Widget({ y_expand: true }));
            } else {
                left.add_child(new St.Widget({ x_expand: true }));
            }

            const addBtn = new St.Button({
                style: `background-color: ${tokens.accentSoft}; color: ${tokens.accent}; border: 1px solid ${tokens.accentBorder}; border-radius: 10px; padding: 6px 14px;`,
                child: new St.Icon({ icon_name: 'list-add-symbolic', icon_size: 14 }),
            });
            addBtn.connect('clicked', () => {
                addingMode = !addingMode;
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            left.add_child(addBtn);
            root.add_child(left);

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
                    style: `background-color: ${tokens.elevatedBg}; color: ${tokens.textPrimary}; border: 1px solid ${tokens.accentBorder}; border-radius: 10px; padding: 6px 10px; font-size: 12px;`,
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
                    style: `background-color: ${tokens.elevatedBg}; border: 1px solid ${tokens.borderSubtle}; border-radius: 10px; padding: 6px 10px; spacing: 8px;`,
                }));

                pill.add_child(createIconButton(
                    task.done ? 'emblem-ok-symbolic' : 'radio-symbolic',
                    tokens,
                    () => {
                        task.done = !task.done;
                        persist();
                        render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    },
                    { size: 14, accent: task.done }
                ));

                pill.add_child(setEllipsize(new St.Label({
                    text: task.text,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: task.done
                        ? `font-size: 12px; color: ${tokens.textMuted}; text-decoration: line-through;`
                        : `font-size: 12px; color: ${tokens.textPrimary};`,
                })));

                pill.add_child(createIconButton('user-trash-symbolic', tokens, () => {
                    data.tasks = data.tasks.filter(t => t.id !== task.id);
                    persist();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }, { size: 12 }));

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
