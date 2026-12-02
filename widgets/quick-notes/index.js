import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createMonoMeta, createStatusPill } from '../common.js';

export const quickNotesDefinition = {
    id: 'quick-notes',
    name: 'Quick Notes',
    description: 'Clean writing surface with multiple notes and automatic saving.',
    category: 'workspace',
    icon: 'accessories-text-editor-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 6 },
    defaultSettings: {},
    create(ctx) {
        let data = ctx.readData({ activeIndex: 0, notes: [{ title: 'Note 1', body: '', updated: '' }] });
        if (!Array.isArray(data.notes) || data.notes.length === 0) {
            data = { activeIndex: 0, notes: [{ title: 'Note 1', body: '', updated: '' }] };
        }
        let lastParams = null;

        const save = () => ctx.writeData(data);

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const idx = Math.max(0, Math.min(data.activeIndex || 0, data.notes.length - 1));
            data.activeIndex = idx;
            const note = data.notes[idx];

            const actions = sizeMode === 'compact' ? [] : [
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
                        data.notes.push({ title: `Note ${data.notes.length + 1}`, body: '', updated: '' });
                        data.activeIndex = data.notes.length - 1;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                },
            ];

            const { row } = createHeader('accessories-text-editor-symbolic', 'NOTES', tokens, actions, `${idx + 1}/${data.notes.length}`);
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
                style: `background-color: ${tokens.elevatedBg}; color: ${tokens.textPrimary}; border: 1px solid ${tokens.borderSubtle}; border-radius: 10px; padding: 10px; font-size: 12px;`,
            });
            entry.clutter_text.single_line_mode = false;
            entry.clutter_text.activatable = false;
            entry.clutter_text.line_wrap = true;
            entry.clutter_text.connect('text-changed', () => {
                note.body = entry.get_text();
                note.updated = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                save();
            });

            scroll.set_child(entry);
            ctx.contentBox.add_child(scroll);

            if (sizeMode === 'expanded') {
                const footer = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-top: 6px;' }));
                footer.add_child(createMonoMeta(note.updated ? `Saved ${note.updated}` : 'Auto-save ready', tokens, 10));
                footer.add_child(new St.Widget({ x_expand: true }));
                footer.add_child(createStatusPill(`${(note.body || '').length} chars`, tokens));
                ctx.contentBox.add_child(footer);
            }
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => save(),
        };
    },
};
