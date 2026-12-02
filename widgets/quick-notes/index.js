import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';

export const quickNotesDefinition = {
    id: 'quick-notes',
    name: 'Quick Notes',
    description: 'Multi-note scratchpad with automatic saving and scrollable editor.',
    category: 'workspace',
    icon: 'accessories-text-editor-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 6 },
    defaultSettings: {},
    create(ctx) {
        let data = ctx.readData({ activeIndex: 0, notes: [{ title: 'Note 1', body: '' }] });
        if (!Array.isArray(data.notes) || data.notes.length === 0) {
            data = { activeIndex: 0, notes: [{ title: 'Note 1', body: '' }] };
        }
        let lastParams = null;

        const save = () => ctx.writeData(data);

        const render = (params) => {
            lastParams = params;
            const { tokens } = params;
            ctx.contentBox.destroy_all_children();

            const idx = Math.max(0, Math.min(data.activeIndex || 0, data.notes.length - 1));
            data.activeIndex = idx;
            const note = data.notes[idx];

            const { row } = createHeader('accessories-text-editor-symbolic', `NOTE ${idx + 1}/${data.notes.length}`, tokens, [
                {
                    icon: 'go-previous-symbolic',
                    onClick: () => {
                        data.activeIndex = (idx - 1 + data.notes.length) % data.notes.length;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                },
                {
                    icon: 'go-next-symbolic',
                    onClick: () => {
                        data.activeIndex = (idx + 1) % data.notes.length;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                },
                {
                    icon: 'list-add-symbolic',
                    onClick: () => {
                        data.notes.push({ title: `Note ${data.notes.length + 1}`, body: '' });
                        data.activeIndex = data.notes.length - 1;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                },
            ]);
            ctx.contentBox.add_child(row);

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
                style: 'margin-top: 6px;',
            });

            const entry = new St.Entry({
                text: note.body || '',
                hint_text: 'Write a quick note...',
                can_focus: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: rgba(255,255,255,0.04); color: ${tokens.textPrimary}; border-radius: 8px; padding: 8px; font-size: 12px;`,
            });
            entry.clutter_text.single_line_mode = false;
            entry.clutter_text.activatable = false;
            entry.clutter_text.line_wrap = true;
            entry.clutter_text.connect('text-changed', () => {
                note.body = entry.get_text();
                save();
            });

            scroll.set_child(entry);
            ctx.contentBox.add_child(scroll);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => save(),
        };
    },
};
