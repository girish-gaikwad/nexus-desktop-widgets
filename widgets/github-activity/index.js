import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import { fetchJson } from '../../utils/http.js';
import { getCacheDir, readJsonFile, writeJsonAtomic } from '../../utils/filesystem.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const githubActivityDefinition = {
    id: 'github-activity',
    name: 'GitHub Activity',
    description: 'GitHub contribution heatmap, commit count, and sync timestamp.',
    category: 'workspace',
    icon: 'system-users-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 3, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        username: 'torvalds',
        refreshMinutes: 30,
        useGitHubGreen: false,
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
        let totalCommits = 0;
        let syncedAt = '--:--';
        let lastParams = null;

        const cachePath = GLib.build_filenamev([getCacheDir(), `github-heatmap-${ctx.instanceId}.json`]);

        const loadCache = () => {
            const cached = readJsonFile(cachePath, null);
            if (cached?.contributions) {
                contributions = cached.contributions;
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
                    // Last 22 weeks (154 days)
                    contributions = data.contributions.slice(-154);
                    totalCommits = contributions.reduce((acc, c) => acc + (c.count || 0), 0);
                    const now = GLib.DateTime.new_now_local();
                    syncedAt = now.format('%H:%M');
                    writeJsonAtomic(cachePath, { contributions, totalCommits, syncedAt });
                }
            } catch (_e) {
                // Keep cached data on network failure
            }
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

            const cols = 22;
            const rows = 7;
            const labelW = 24;
            const headerH = 14;
            const gridW = Math.max(40, w - labelW);
            const gridH = Math.max(30, h - headerH);
            const gap = 3;
            const cellSize = Math.max(4, Math.min(
                Math.floor((gridW - (cols - 1) * gap) / cols),
                Math.floor((gridH - (rows - 1) * gap) / rows)
            ));

            // Day labels (Mon, Wed, Fri)
            cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, 0.55);
            cr.setFontSize(9);
            for (const [rIdx, label] of [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]) {
                cr.moveTo(0, headerH + rIdx * (cellSize + gap) + cellSize - 1);
                cr.showText(label);
            }

            // Month labels
            const today = GLib.DateTime.new_now_local();
            let lastMonth = -1;
            for (let c = 0; c < cols; c++) {
                const daysAgo = (cols - 1 - c) * 7;
                const dt = today.add_days(-daysAgo);
                const m = dt.get_month() - 1;
                if (m !== lastMonth) {
                    lastMonth = m;
                    cr.moveTo(labelW + c * (cellSize + gap), 10);
                    cr.showText(MONTHS[m] || '');
                }
            }

            const greenPalette = [
                [0.14, 0.27, 0.16],
                [0.00, 0.43, 0.20],
                [0.15, 0.65, 0.25],
                [0.22, 0.83, 0.33],
            ];

            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    const idx = c * 7 + r;
                    const entry = contributions[idx];
                    const level = entry ? Math.min(4, entry.level || 0) : 0;
                    const x = labelW + c * (cellSize + gap);
                    const y = headerH + r * (cellSize + gap);

                    if (level === 0) {
                        cr.setSourceRGBA(1, 1, 1, 0.10);
                    } else if (useGreen) {
                        const [gr, gg, gb] = greenPalette[level - 1];
                        cr.setSourceRGBA(gr, gg, gb, 0.95);
                    } else {
                        const alpha = 0.25 + level * 0.19;
                        cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, alpha);
                    }
                    cr.rectangle(x, y, cellSize, cellSize);
                    cr.fill();
                }
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'margin-bottom: 4px;',
            }));
            top.add_child(new St.Icon({
                icon_name: 'avatar-default-symbolic',
                icon_size: 16,
                style: `color: ${tokens.accent}; margin-right: 6px;`,
            }));
            top.add_child(new St.Label({
                text: settings.username || 'github',
                x_expand: true,
                style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            top.add_child(new St.Label({
                text: `${totalCommits} commits`,
                style: `font-size: 11px; font-weight: 600; color: ${tokens.textMuted};`,
            }));
            ctx.contentBox.add_child(top);

            const canvas = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: 'min-height: 92px;',
            });
            canvas.connect('repaint', (area) => paintHeatmap(area, tokens, Boolean(settings.useGitHubGreen)));
            ctx.contentBox.add_child(canvas);

            const footer = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'margin-top: 4px;',
            }));
            footer.add_child(new St.Label({
                text: `Synced ${syncedAt}`,
                x_expand: true,
                style: `font-size: 10px; color: ${tokens.textMuted};`,
            }));
            footer.add_child(new St.Label({
                text: 'Less  ▪ ▪ ▪ ▪ ▪  More',
                style: `font-size: 10px; color: ${tokens.textMuted};`,
            }));
            ctx.contentBox.add_child(footer);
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
            mount: () => {
                loadCache();
                fetchContributions();
                startTimer();
            },
            render,
            configure: (p) => {
                render(p);
                fetchContributions();
                startTimer();
            },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
