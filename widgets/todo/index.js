import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    EmptyState,
    IconButton,
    MetricBlock,
    WidgetHeader,
    loadIcon,
    setEllipsize,
} from '../ui/components.js';
import { BarMeter } from '../ui/charts.js';

export const todoDefinition = {
    id: 'todo',
    name: 'Todo',
    description: 'Persistent task list with progress meter, add/reorder, and completion states.',
    category: 'time',
    icon: 'check-circle',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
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
        let bar = null;

        const persist = () => ctx.writeData(data);

        const moveTask = (taskId, delta) => {
            const idx = data.tasks.findIndex(t => t.id === taskId);
            const target = idx + delta;
            if (idx < 0 || target < 0 || target >= data.tasks.length) return;
            const [item] = data.tasks.splice(idx, 1);
            data.tasks.splice(target, 0, item);
            persist();
            render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode, isWide } = params;
            ctx.contentBox.destroy_all_children();
            if (bar) { bar.destroy(); bar = null; }

            const total = data.tasks.length;
            const doneCount = data.tasks.filter(t => t.done).length;
            const pendingCount = total - doneCount;
            const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
            const ctrlRadius = tokens.radii?.control ?? 10;

            if (sizeMode === 'compact') {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_expand: true,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                const { row } = WidgetHeader('check-circle', 'TASKS', tokens, {
                    badge: `${doneCount}/${total}`,
                    compact: true,
                });
                box.add_child(row);

                const metric = MetricBlock({
                    value: pendingCount,
                    unit: 'left',
                    tokens,
                    size: 22,
                });
                box.add_child(metric.box);

                bar = BarMeter(pct, tokens, { height: 5 });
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
                style: showLeftCol ? `spacing: ${tokens.spacing.xl}px;` : `spacing: ${tokens.spacing.md}px;`,
            }));

            if (showLeftCol) {
                const left = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    style: `min-width: 112px; spacing: ${tokens.spacing.sm}px;`,
                }));
                const { row } = WidgetHeader('check-circle', 'TASKS', tokens, { compact: true });
                left.add_child(row);

                const metric = MetricBlock({
                    value: pendingCount,
                    unit: 'open',
                    caption: `${doneCount} of ${total} done`,
                    tokens,
                    size: 30,
                });
                left.add_child(metric.box);

                bar = BarMeter(pct, tokens, { height: 5 });
                left.add_child(bar.track);
                left.add_child(new St.Widget({ y_expand: true }));

                const addContent = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.xs}px;`,
                }));
                addContent.add_child(loadIcon('plus', 13, tokens.accentContrast));
                addContent.add_child(new St.Label({
                    text: 'New Task',
                    style: `font-size: 11.5px; font-weight: 700; color: ${tokens.accentContrast};`,
                }));
                const addBtn = new St.Button({
                    can_focus: true,
                    style: `background-color: ${tokens.accent}; border-radius: ${ctrlRadius}px; padding: 7px 12px;`,
                    child: addContent,
                });
                addBtn.connect('clicked', () => {
                    addingMode = !addingMode;
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                });
                left.add_child(addBtn);
                root.add_child(left);
            } else {
                const { row } = WidgetHeader('check-circle', 'TASKS', tokens, {
                    badge: `${doneCount} of ${total}`,
                    actions: [{
                        icon: 'plus',
                        accent: true,
                        onClick: () => {
                            addingMode = !addingMode;
                            render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                        },
                    }],
                });
                root.add_child(row);
                bar = BarMeter(pct, tokens, { height: 4 });
                root.add_child(bar.track);
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));

            if (addingMode) {
                const entry = new St.Entry({
                    hint_text: 'Add task and press Enter...',
                    can_focus: true,
                    style: `background-color: ${tokens.surfaceInset}; color: ${tokens.textPrimary}; border: 1px solid ${tokens.accentBorder}; border-radius: ${ctrlRadius}px; padding: 7px 10px; font-size: 12px;`,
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
            const list = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            const visibleTasks = settings.showCompleted ? data.tasks : data.tasks.filter(t => !t.done);
            if (visibleTasks.length === 0) {
                list.add_child(EmptyState('check-circle', 'Clear Slate', 'Tap + to add your next task', tokens));
            }

            for (let i = 0; i < visibleTasks.length; i++) {
                const task = visibleTasks[i];
                const pill = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `background-color: ${task.done ? tokens.surfaceInset : tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${ctrlRadius}px; padding: 6px 8px; spacing: ${tokens.spacing.md}px;`,
                }));

                pill.add_child(IconButton(
                    task.done ? 'check-circle' : 'circle',
                    tokens,
                    () => {
                        task.done = !task.done;
                        persist();
                        render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    },
                    { size: 15, accent: task.done }
                ));

                pill.add_child(setEllipsize(new St.Label({
                    text: task.text,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: task.done
                        ? `font-size: 12px; color: ${tokens.textMuted}; text-decoration: line-through;`
                        : `font-size: 12px; font-weight: 500; color: ${tokens.textPrimary};`,
                })));

                if (sizeMode === 'expanded' && i > 0) {
                    pill.add_child(IconButton('network-up', tokens, () => moveTask(task.id, -1), { size: 11 }));
                }
                pill.add_child(IconButton('trash', tokens, () => {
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
            destroy: () => { if (bar) { bar.destroy(); bar = null; } },
        };
    },
};
