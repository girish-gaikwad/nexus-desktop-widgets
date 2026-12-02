import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';

export const clipboardDefinition = {
    id: 'clipboard',
    name: 'Clipboard',
    description: 'Privacy-first clipboard history with explicit user consent and Wayland safety.',
    category: 'workspace',
    icon: 'edit-paste-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 5 },
    defaultSettings: {
        consentGranted: false,
        maxEntries: 15,
    },
    configSchema: {
        consentGranted: { type: 'boolean', label: 'Enable Clipboard Monitoring' },
        maxEntries: { type: 'int', label: 'Max History Entries', min: 5, max: 50 },
    },
    create(ctx) {
        let timerId = 0;
        let entries = [];
        let lastSeen = '';
        let lastParams = null;

        const pollClipboard = () => {
            const s = ctx.getSettings();
            if (!s.consentGranted) return GLib.SOURCE_CONTINUE;

            const clipboard = St.Clipboard.get_default();
            clipboard.get_text(St.ClipboardType.CLIPBOARD, (_cb, text) => {
                if (!text || text === lastSeen) return;
                lastSeen = text;
                entries = [text, ...entries.filter(e => e !== text)].slice(0, s.maxEntries || 15);
                if (lastParams) {
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }
            });
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const actions = [];
            if (settings.consentGranted) {
                actions.push({
                    icon: 'edit-clear-all-symbolic',
                    onClick: () => {
                        entries = [];
                        render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    },
                });
            }

            const { row } = createHeader('edit-paste-symbolic', 'CLIPBOARD', tokens, actions);
            ctx.contentBox.add_child(row);

            if (!settings.consentGranted) {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 8px; margin-top: 8px;',
                }));
                box.add_child(new St.Label({
                    text: 'Clipboard monitoring is off for privacy.',
                    style: `font-size: 11px; color: ${tokens.textMuted};`,
                }));
                const enableBtn = new St.Button({
                    style_class: 'nexus-w-pill-btn',
                    style: `background-color: ${tokens.accentSoft}; color: ${tokens.accent}; border-radius: 8px; padding: 6px 10px;`,
                    child: new St.Label({ text: 'Enable History' }),
                });
                enableBtn.connect('clicked', () => {
                    ctx.updateSettings({ consentGranted: true });
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    pollClipboard();
                });
                box.add_child(enableBtn);
                ctx.contentBox.add_child(box);
                return;
            }

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
                style: 'margin-top: 6px;',
            });
            const list = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 4px;' }));

            if (entries.length === 0) {
                list.add_child(new St.Label({
                    text: 'Copy text to see history here.',
                    style: `font-size: 11px; color: ${tokens.textMuted};`,
                }));
            }

            for (const item of entries) {
                const preview = item.replace(/\s+/g, ' ').trim().slice(0, 64);
                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    can_focus: true,
                    x_expand: true,
                    child: new St.Label({
                        text: preview,
                        style: `font-size: 11px; color: ${tokens.textPrimary}; text-align: left;`,
                    }),
                });
                btn.connect('clicked', () => {
                    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, item);
                    lastSeen = item;
                });
                list.add_child(btn);
            }

            scroll.set_child(list);
            ctx.contentBox.add_child(scroll);
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 2, pollClipboard);
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
