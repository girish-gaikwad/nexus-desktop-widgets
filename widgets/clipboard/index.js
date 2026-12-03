import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    Badge,
    EmptyState,
    WidgetHeader,
    loadIcon,
    setEllipsize,
} from '../ui/components.js';

function classifyEntry(text) {
    if (/^https?:\/\//i.test(text)) return 'URL';
    if (text.includes('\n')) return 'MULTI';
    return 'TEXT';
}

function relativeTime(tsMs) {
    const sec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
    if (sec < 60) return 'now';
    if (sec < 3600) return `${Math.floor(sec / 60)}m`;
    return `${Math.floor(sec / 3600)}h`;
}

export const clipboardDefinition = {
    id: 'clipboard',
    name: 'Clipboard',
    description: 'Privacy-first clipboard history with explicit consent and copy feedback.',
    category: 'workspace',
    icon: 'clipboard',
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
        let toastTimerId = 0;
        let entries = []; // { text, ts }
        let lastSeen = '';
        let copiedIdx = -1;
        let lastParams = null;

        const pollClipboard = () => {
            const s = ctx.getSettings();
            if (!s.consentGranted) return GLib.SOURCE_CONTINUE;

            const clipboard = St.Clipboard.get_default();
            clipboard.get_text(St.ClipboardType.CLIPBOARD, (_cb, text) => {
                if (!text || text === lastSeen) return;
                lastSeen = text;
                const entry = { text, ts: Date.now() };
                entries = [entry, ...entries.filter(e => e.text !== text)].slice(0, s.maxEntries || 15);
                if (lastParams) {
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }
            });
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const actions = settings.consentGranted && entries.length > 0 ? [{
                icon: 'trash',
                onClick: () => {
                    entries = [];
                    copiedIdx = -1;
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                },
            }] : [];

            const { row } = WidgetHeader('clipboard', 'CLIPBOARD', tokens, {
                actions,
                badge: settings.consentGranted ? `${entries.length}` : 'PAUSED',
                compact: sizeMode === 'compact',
            });
            ctx.contentBox.add_child(row);

            if (!settings.consentGranted) {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.md}px; margin-top: 6px;`,
                }));
                box.add_child(EmptyState('shield', 'Privacy Lock', 'Clipboard stays unmonitored until enabled', tokens));
                const enableBtn = new St.Button({
                    x_align: Clutter.ActorAlign.CENTER,
                    can_focus: true,
                    style: `background-color: ${tokens.accent}; color: ${tokens.accentContrast}; border-radius: ${tokens.radii?.control ?? 10}px; padding: 7px 14px; font-size: 11.5px; font-weight: 700;`,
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

            if (entries.length === 0) {
                ctx.contentBox.add_child(EmptyState('clipboard', 'Clipboard Ready', 'Copy text anywhere to capture', tokens));
                return;
            }

            const scroll = new St.ScrollView({
                x_expand: true,
                y_expand: true,
                hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.AUTOMATIC,
                style: 'margin-top: 6px;',
            });
            const list = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));
            const limit = sizeMode === 'compact' ? 3 : entries.length;
            const ctrlRadius = tokens.radii?.control ?? 10;

            for (let i = 0; i < Math.min(limit, entries.length); i++) {
                const item = entries[i];
                const preview = item.text.replace(/\s+/g, ' ').trim();
                const isCopied = copiedIdx === i;

                const rowBox = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                rowBox.add_child(loadIcon(isCopied ? 'check-circle' : 'clipboard', 12, isCopied ? tokens.semantic.success : tokens.accent));
                rowBox.add_child(setEllipsize(new St.Label({
                    text: preview,
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 11px; color: ${tokens.textPrimary}; text-align: left;`,
                })));
                if (sizeMode !== 'compact') {
                    rowBox.add_child(Badge(isCopied ? 'COPIED' : classifyEntry(item.text), tokens, {
                        color: isCopied ? tokens.semantic.success : tokens.textMuted,
                    }));
                    rowBox.add_child(new St.Label({
                        text: relativeTime(item.ts),
                        style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                    }));
                }

                const btn = new St.Button({
                    style_class: 'nexus-w-tile-btn',
                    style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${isCopied ? tokens.semantic.success : tokens.borderSubtle}; border-radius: ${ctrlRadius}px; padding: 6px 9px;`,
                    can_focus: true,
                    x_expand: true,
                    child: rowBox,
                });
                btn.connect('clicked', () => {
                    St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, item.text);
                    lastSeen = item.text;
                    copiedIdx = i;
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    ctx.tracker.removeTimer(toastTimerId);
                    toastTimerId = ctx.tracker.addTimeout(GLib.PRIORITY_DEFAULT, 1400, () => {
                        copiedIdx = -1;
                        toastTimerId = 0;
                        if (lastParams) render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                        return GLib.SOURCE_REMOVE;
                    });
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
            suspend: () => {
                ctx.tracker.removeTimer(timerId);
                ctx.tracker.removeTimer(toastTimerId);
                timerId = 0;
                toastTimerId = 0;
            },
            resume: startTimer,
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                ctx.tracker.removeTimer(toastTimerId);
                timerId = 0;
                toastTimerId = 0;
            },
        };
    },
};
