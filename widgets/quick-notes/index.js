import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    Badge,
    ToggleDot,
    WidgetHeader,
} from '../ui/components.js';

export const quickNotesDefinition = {
    id: 'quick-notes',
    name: 'Quick Notes',
    description: 'Multi-note scratchpad with note chips, auto-save status, and clean paper/glass.',
    category: 'workspace',
    icon: 'note',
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
            const ctrlRadius = tokens.radii?.control ?? 10;
            const chipRadius = tokens.radii?.chip ?? 6;

            const actions = sizeMode === 'compact' ? [] : [
                {
                    icon: 'plus',
                    accent: true,
                    onClick: () => {
                        data.notes.push({ title: `Note ${data.notes.length + 1}`, body: '', updated: '' });
                        data.activeIndex = data.notes.length - 1;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                },
                ...(data.notes.length > 1 ? [{
                    icon: 'trash',
                    onClick: () => {
                        data.notes.splice(idx, 1);
                        data.activeIndex = Math.max(0, idx - 1);
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                }] : []),
            ];

            const { row } = WidgetHeader('note', 'NOTES', tokens, {
                actions,
                compact: sizeMode === 'compact',
            });
            ctx.contentBox.add_child(row);

            if (data.notes.length > 1 && sizeMode !== 'compact') {
                const tabs = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: `spacing: ${tokens.spacing.xs}px; margin-top: 6px;`,
                }));
                data.notes.forEach((n, i) => {
                    const active = i === idx;
                    const tab = new St.Button({
                        can_focus: true,
                        style: active
                            ? `background-color: ${tokens.accentSoft}; border: 1px solid ${tokens.accentBorder}; border-radius: ${chipRadius}px; padding: 2px 8px;`
                            : `background-color: ${tokens.surfaceInset}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${chipRadius}px; padding: 2px 8px;`,
                        child: new St.Label({
                            text: `#${i + 1}`,
                            style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; color: ${active ? tokens.accent : tokens.textMuted};`,
                        }),
                    });
                    tab.connect('clicked', () => {
                        data.activeIndex = i;
                        save();
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    });
                    tabs.add_child(tab);
                });
                ctx.contentBox.add_child(tabs);
            }

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
                style: 'margin-top: 6px;',
            });

            const entry = new St.Entry({
                text: note.body || '',
                hint_text: 'Jot down thoughts, snippets, or links...',
                can_focus: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: ${tokens.surfaceInset}; color: ${tokens.textPrimary}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${ctrlRadius}px; padding: 10px; font-size: 12px;`,
            });
            entry.clutter_text.single_line_mode = false;
            entry.clutter_text.activatable = false;
            entry.clutter_text.line_wrap = true;

            let statusLbl = null;
            let charBadge = null;

            entry.clutter_text.connect('text-changed', () => {
                note.body = entry.get_text();
                note.updated = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                save();
                if (statusLbl) statusLbl.text = `Saved ${note.updated}`;
                if (charBadge) charBadge.text = `${note.body.length} chars`;
            });

            scroll.set_child(entry);
            ctx.contentBox.add_child(scroll);

            if (sizeMode !== 'compact') {
                const footer = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px; margin-top: 6px;`,
                }));
                footer.add_child(ToggleDot(Boolean(note.updated), tokens, { size: 5 }));
                statusLbl = new St.Label({
                    text: note.updated ? `Saved ${note.updated}` : 'Auto-save active',
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                });
                footer.add_child(statusLbl);
                charBadge = Badge(`${(note.body || '').length} chars`, tokens);
                footer.add_child(charBadge);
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
