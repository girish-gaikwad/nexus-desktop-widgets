import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import { createMonoMeta, createStatusPill, setEllipsize } from '../common.js';
import { fetchJson } from '../../utils/http.js';
import { getCacheDir, readJsonFile, writeJsonAtomic } from '../../utils/filesystem.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const githubActivityDefinition = {
    id: 'github-activity',
    name: 'GitHub Activity',
    description: 'Contribution heatmap, commit count, and recent repository activity.',
    category: 'workspace',
    icon: 'system-users-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 1 },
    maxSpan: { colSpan: 12, rowSpan: 8 },
    defaultSettings: {
        username: 'torvalds',
        refreshMinutes: 30,
        useGitHubGreen: true,
        token: '',
    },
    configSchema: {
        username: { type: 'string', label: 'GitHub Username' },
        refreshMinutes: { type: 'int', label: 'Refresh Interval (min)', min: 10, max: 180 },
        useGitHubGreen: { type: 'boolean', label: 'Use GitHub Green Palette' },
        token: { type: 'secret', label: 'Personal Access Token (Optional)' },
    },
    create(ctx) {
        let timerId = 0;
        let contributions = [];
        let recentEvents = [];
        let totalCommits = 0;
        let syncedAt = '--:--';
        let lastParams = null;

        const cachePath = GLib.build_filenamev([getCacheDir(), `github-heatmap-${ctx.instanceId}.json`]);

        const loadCache = () => {
            const cached = readJsonFile(cachePath, null);
            if (cached?.contributions) {
                contributions = cached.contributions;
                recentEvents = cached.recentEvents || [];
                totalCommits = cached.totalCommits || 0;
                syncedAt = cached.syncedAt || '--:--';
            }
        };

        const fetchContributions = async () => {
            const s = ctx.getSettings();
            const username = (s.username || '').trim();
            if (!username) return;
            try {
                const data = await fetchJson(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`);
                if (Array.isArray(data?.contributions)) {
                    contributions = data.contributions.slice(-364);
                    totalCommits = contributions.reduce((acc, c) => acc + (c.count || 0), 0);
                    const now = GLib.DateTime.new_now_local();
                    syncedAt = now.format('%H:%M');
                }
            } catch (_e) {
                // Keep cached
            }
            try {
                const headers = s.token ? { Authorization: `Bearer ${s.token}` } : {};
                const evts = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=3`, headers);
                if (Array.isArray(evts)) {
                    recentEvents = evts.map(e => `${String(e.type || '').replace('Event', '')} • ${e.repo?.name || ''}`);
                }
            } catch (_e) {
                // Optional feed
            }
            writeJsonAtomic(cachePath, { contributions, recentEvents, totalCommits, syncedAt });
            if (lastParams) {
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }
        };

        const paintHeatmap = (area, tokens, useGreen) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            const [ar, ag, ab] = parseHexColor(tokens.accent);
            const [tr, tg, tb] = parseHexColor(tokens.textPrimary);

            const rows = 7;
            const showLabels = w >= 200;
            const labelW = showLabels ? 26 : 0;
            const headerH = showLabels ? 16 : 0;
            const gridW = Math.max(40, w - labelW);
            const gridH = Math.max(30, h - headerH);
            const gap = 3;
            const cellSize = Math.max(5, Math.floor((gridH - (rows - 1) * gap) / rows));
            const cols = Math.max(8, Math.min(52, Math.floor((gridW + gap) / (cellSize + gap))));
            const finalCell = Math.max(4, Math.min(
                cellSize,
                Math.floor((gridW - (cols - 1) * gap) / cols)
            ));
            const offsetX = labelW + Math.max(0, Math.floor((gridW - (cols * finalCell + (cols - 1) * gap)) / 2));
            const offsetY = headerH + Math.max(0, Math.floor((gridH - (rows * finalCell + (rows - 1) * gap)) / 2));

            if (showLabels) {
                cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, 0.55);
                cr.setFontSize(9.5);
                for (const [rIdx, label] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
                    cr.moveTo(0, offsetY + rIdx * (finalCell + gap) + finalCell - 1);
                    cr.showText(label);
                }

                const today = GLib.DateTime.new_now_local();
                let lastMonth = -1;
                for (let c = 0; c < cols; c++) {
                    const daysAgo = (cols - 1 - c) * 7;
                    const dt = today.add_days(-daysAgo);
                    const m = dt.get_month() - 1;
                    if (m !== lastMonth) {
                        lastMonth = m;
                        cr.moveTo(offsetX + c * (finalCell + gap), 11);
                        cr.showText(MONTHS[m] || '');
                    }
                }
            }

            const greenPalette = [
                [0.14, 0.27, 0.16],
                [0.00, 0.43, 0.20],
                [0.15, 0.65, 0.25],
                [0.22, 0.83, 0.33],
            ];

            const slice = contributions.slice(-(cols * 7));
            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    const idx = c * 7 + r;
                    const entry = slice[idx];
                    const level = entry ? Math.min(4, entry.level || 0) : 0;
                    const x = offsetX + c * (finalCell + gap);
                    const y = offsetY + r * (finalCell + gap);

                    if (level === 0) {
                        cr.setSourceRGBA(1, 1, 1, 0.09);
                    } else if (useGreen && !tokens.tintEnabled) {
                        const [gr, gg, gb] = greenPalette[level - 1];
                        cr.setSourceRGBA(gr, gg, gb, 0.96);
                    } else {
                        const alpha = 0.25 + level * 0.19;
                        cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, alpha);
                    }
                    cr.rectangle(x, y, finalCell, finalCell);
                    cr.fill();
                }
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'margin-bottom: 4px; spacing: 6px;',
            }));
            top.add_child(new St.Icon({
                icon_name: 'avatar-default-symbolic',
                icon_size: 15,
                style: `color: ${tokens.accent};`,
            }));
            top.add_child(setEllipsize(new St.Label({
                text: `@${settings.username || 'github'}`,
                x_expand: true,
                style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
            })));
            top.add_child(createStatusPill(`${totalCommits}`, tokens));
            ctx.contentBox.add_child(top);

            const canvas = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: `min-height: ${sizeMode === 'compact' ? 58 : 88}px;`,
            });
            canvas.connect('repaint', (area) => paintHeatmap(area, tokens, Boolean(settings.useGitHubGreen)));
            ctx.contentBox.add_child(canvas);

            if (sizeMode === 'expanded' && recentEvents.length > 0) {
                const feed = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `spacing: 2px; margin-top: 6px; padding-top: 6px; border-top: 1px solid ${tokens.borderSubtle};`,
                }));
                for (const ev of recentEvents.slice(0, 2)) {
                    feed.add_child(createMonoMeta(ev, tokens, 10));
                }
                ctx.contentBox.add_child(feed);
            }

            if (sizeMode !== 'compact') {
                const footer = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'margin-top: 4px;',
                }));
                footer.add_child(createMonoMeta(`Synced ${syncedAt}`, tokens, 10));
                footer.add_child(new St.Widget({ x_expand: true }));
                footer.add_child(createMonoMeta('Less ▪▪▪▪▪ More', tokens, 10));
                ctx.contentBox.add_child(footer);
            }
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            const mins = Math.max(10, ctx.getSettings().refreshMinutes || 30);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, mins * 60, () => {
                fetchContributions();
                return GLib.SOURCE_CONTINUE;
            });
        };

        return {
            mount: () => { loadCache(); fetchContributions(); startTimer(); },
            render,
            configure: (p) => { render(p); fetchContributions(); startTimer(); },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
