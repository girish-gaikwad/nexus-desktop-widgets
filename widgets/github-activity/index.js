import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import {
    Divider,
    StatPill,
    WidgetHeader,
    loadIcon,
    setEllipsize,
} from '../ui/components.js';
import { fetchJson } from '../../utils/http.js';
import { getCacheDir, readJsonFile, writeJsonAtomic } from '../../utils/filesystem.js';
import {
    buildGitHubHeaders,
    createEmptyGitHubState,
    formatGitHubApiError,
    formatGitHubEvent,
    formatRepoFallback,
    isCacheValidForUser,
    normalizeUsername,
    sameUsername,
} from './helpers.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function computeStreak(contributions) {
    if (!Array.isArray(contributions) || contributions.length === 0) return 0;
    let streak = 0;
    for (let i = contributions.length - 1; i >= 0; i--) {
        if ((contributions[i]?.count || 0) > 0) {
            streak += 1;
        } else if (i < contributions.length - 1) {
            break;
        }
    }
    return streak;
}

export const githubActivityDefinition = {
    id: 'github-activity',
    name: 'GitHub Activity',
    description: '5-step contribution heatmap, repo stats, and typed recent event feed.',
    category: 'workspace',
    icon: 'github',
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
        let debounceId = 0;
        let fetchSeq = 0;
        let destroyed = false;
        let lastToken = '';
        let state = createEmptyGitHubState();
        let lastParams = null;

        const cachePath = GLib.build_filenamev([getCacheDir(), `github-heatmap-${ctx.instanceId}.json`]);

        const resetForUsername = (username) => {
            state = createEmptyGitHubState(username);
        };

        const loadCache = (expectedUser = ctx.getSettings().username) => {
            const username = normalizeUsername(expectedUser);
            const cached = readJsonFile(cachePath, null);
            if (isCacheValidForUser(cached, username)) {
                state = {
                    username,
                    contributions: cached.contributions,
                    recentEvents: Array.isArray(cached.recentEvents) ? cached.recentEvents : [],
                    totalCommits: cached.totalCommits || 0,
                    reposCount: cached.reposCount ?? null,
                    followersCount: cached.followersCount ?? null,
                    syncedAt: cached.syncedAt || '--:--',
                    statusNote: '',
                };
            } else {
                resetForUsername(username);
            }
        };

        const safeRender = () => {
            if (!destroyed && lastParams) {
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }
        };

        const fetchContributions = async () => {
            if (destroyed) return;
            const s = ctx.getSettings();
            const username = normalizeUsername(s.username);
            const token = String(s.token || '').trim();
            lastToken = token;

            if (!username) {
                resetForUsername('');
                safeRender();
                return;
            }
            if (!sameUsername(state.username, username)) {
                resetForUsername(username);
                safeRender();
            } else {
                state.username = username;
            }

            const seq = ++fetchSeq;
            const headers = buildGitHubHeaders(token);

            try {
                const data = await fetchJson(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(username)}?y=last`);
                if (destroyed || seq !== fetchSeq) return;
                if (Array.isArray(data?.contributions)) {
                    state.contributions = data.contributions.slice(-364);
                    state.totalCommits = state.contributions.reduce((acc, c) => acc + (c.count || 0), 0);
                    state.syncedAt = GLib.DateTime.new_now_local().format('%H:%M');
                }
            } catch (_e) {
                if (destroyed || seq !== fetchSeq) return;
            }

            let profileOk = false;
            try {
                const profile = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`, headers);
                if (destroyed || seq !== fetchSeq) return;
                if (profile && typeof profile.public_repos === 'number') {
                    state.reposCount = profile.public_repos;
                    state.followersCount = typeof profile.followers === 'number' ? profile.followers : null;
                    state.statusNote = '';
                    profileOk = true;
                }
            } catch (e) {
                if (destroyed || seq !== fetchSeq) return;
                state.statusNote = formatGitHubApiError(e, Boolean(token));
            }

            try {
                const evts = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=3`, headers);
                if (destroyed || seq !== fetchSeq) return;
                if (Array.isArray(evts)) {
                    if (evts.length > 0) {
                        state.recentEvents = evts.map(formatGitHubEvent);
                    } else {
                        const repos = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=pushed&per_page=2`, headers);
                        if (destroyed || seq !== fetchSeq) return;
                        state.recentEvents = Array.isArray(repos)
                            ? repos.map(formatRepoFallback).filter(Boolean)
                            : [];
                    }
                    if (!profileOk && state.statusNote === 'Rate limited · add token') {
                        state.statusNote = '';
                    }
                }
            } catch (e) {
                if (destroyed || seq !== fetchSeq) return;
                if (!profileOk && !state.statusNote) {
                    state.statusNote = formatGitHubApiError(e, Boolean(token));
                }
            }

            if (destroyed || seq !== fetchSeq) return;
            writeJsonAtomic(cachePath, {
                username: state.username,
                contributions: state.contributions,
                recentEvents: state.recentEvents,
                totalCommits: state.totalCommits,
                reposCount: state.reposCount,
                followersCount: state.followersCount,
                syncedAt: state.syncedAt,
            });
            safeRender();
        };

        const scheduleFetch = (delayMs = 1200) => {
            if (debounceId) {
                ctx.tracker.removeTimer(debounceId);
                debounceId = 0;
            }
            debounceId = ctx.tracker.addTimeout(GLib.PRIORITY_DEFAULT, delayMs, () => {
                debounceId = 0;
                fetchContributions();
                return GLib.SOURCE_REMOVE;
            });
        };

        const roundedCell = (cr, x, y, size, rad) => {
            const r = Math.min(rad, size / 2);
            const deg = Math.PI / 180;
            cr.newSubPath();
            cr.arc(x + size - r, y + r, r, -90 * deg, 0);
            cr.arc(x + size - r, y + size - r, r, 0, 90 * deg);
            cr.arc(x + r, y + size - r, r, 90 * deg, 180 * deg);
            cr.arc(x + r, y + r, r, 180 * deg, 270 * deg);
            cr.closePath();
        };

        const paintHeatmap = (area, tokens, useGreen) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            try {
                cr.setOperator(Cairo.Operator.CLEAR);
                cr.paint();
                cr.setOperator(Cairo.Operator.OVER);

                const [ar, ag, ab] = parseHexColor(tokens.accent);
                const [tr, tg, tb] = parseHexColor(tokens.textPrimary);

                const rows = 7;
                const showLabels = w >= 210;
                const labelW = showLabels ? 26 : 0;
                const headerH = showLabels ? 15 : 0;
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
                            cr.moveTo(offsetX + c * (finalCell + gap), 10);
                            cr.showText(MONTHS[m] || '');
                        }
                    }
                }

                const greenPalette = [
                    [0.055, 0.267, 0.161],
                    [0.000, 0.427, 0.196],
                    [0.149, 0.651, 0.255],
                    [0.224, 0.827, 0.325],
                ];

                const slice = state.contributions.slice(-(cols * 7));
                const cellRad = Math.max(1.5, Math.min(3.5, finalCell * 0.26));
                for (let c = 0; c < cols; c++) {
                    for (let r = 0; r < rows; r++) {
                        const idx = c * 7 + r;
                        const entry = slice[idx];
                        const level = entry ? Math.min(4, entry.level || 0) : 0;
                        const x = offsetX + c * (finalCell + gap);
                        const y = offsetY + r * (finalCell + gap);

                        if (level === 0) {
                            cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, tokens.isDark ? 0.08 : 0.09);
                        } else if (useGreen && !tokens.tintEnabled) {
                            const [gr, gg, gb] = greenPalette[level - 1];
                            cr.setSourceRGBA(gr, gg, gb, 0.96);
                        } else {
                            const alpha = 0.25 + level * 0.18;
                            cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, alpha);
                        }
                        roundedCell(cr, x, y, finalCell, cellRad);
                        cr.fill();
                    }
                }
            } finally {
                if (typeof cr.$dispose === 'function') cr.$dispose();
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, settings, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const ghAccent = (settings.useGitHubGreen && !tokens.tintEnabled) ? tokens.palette.githubGreen : tokens.accent;
            const streak = computeStreak(state.contributions);
            const displayUser = normalizeUsername(settings.username) || 'github';

            const { row } = WidgetHeader('github', `@${displayUser}`, tokens, {
                accent: ghAccent,
                badge: `${state.totalCommits} commits`,
                compact: sizeMode === 'compact',
            });
            ctx.contentBox.add_child(row);

            if (sizeMode === 'expanded') {
                const statsRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: `spacing: ${tokens.spacing.sm}px; margin-top: 6px;`,
                }));
                statsRow.add_child(StatPill(`${streak}d streak`, tokens, { color: ghAccent }));
                if (state.reposCount !== null) statsRow.add_child(StatPill(`${state.reposCount} repos`, tokens, { subtle: true }));
                if (state.followersCount !== null) statsRow.add_child(StatPill(`${state.followersCount} followers`, tokens, { subtle: true }));
                ctx.contentBox.add_child(statsRow);
            }

            const canvas = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: `min-height: ${sizeMode === 'compact' ? 56 : 86}px; margin-top: 6px;`,
            });
            canvas.connect('repaint', (area) => paintHeatmap(area, tokens, Boolean(settings.useGitHubGreen)));
            ctx.contentBox.add_child(canvas);

            if (sizeMode === 'expanded' && state.recentEvents.length > 0) {
                ctx.contentBox.add_child(Divider(tokens, { margin: 5 }));
                const feed = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `spacing: ${tokens.spacing.xs}px;`,
                }));
                for (const ev of state.recentEvents.slice(0, 2)) {
                    const evRow = new St.BoxLayout(boxLayoutProps({
                        vertical: false,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: `spacing: ${tokens.spacing.sm}px;`,
                    }));
                    evRow.add_child(loadIcon('commit', 11, ghAccent));
                    evRow.add_child(setEllipsize(new St.Label({
                        text: ev,
                        x_expand: true,
                        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textSecondary};`,
                    })));
                    feed.add_child(evRow);
                }
                ctx.contentBox.add_child(feed);
            }

            if (sizeMode !== 'compact') {
                const footer = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'margin-top: 4px;',
                }));
                const syncText = state.statusNote
                    ? `${state.statusNote} · Synced ${state.syncedAt}`
                    : `Synced ${state.syncedAt}`;
                footer.add_child(setEllipsize(new St.Label({
                    text: syncText,
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                })));
                footer.add_child(new St.Label({
                    text: 'Less ···· More',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                }));
                ctx.contentBox.add_child(footer);
            }
        };

        const clearTimers = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = 0;
            ctx.tracker.removeTimer(debounceId);
            debounceId = 0;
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
                lastToken = String(ctx.getSettings().token || '').trim();
                loadCache();
                fetchContributions();
                startTimer();
            },
            render,
            configure: (p) => {
                const nextUser = normalizeUsername(p.settings.username);
                const nextToken = String(p.settings.token || '').trim();
                const userChanged = !sameUsername(state.username, nextUser);
                const tokenChanged = nextToken !== lastToken;

                if (userChanged) {
                    fetchSeq += 1;
                    loadCache(nextUser);
                }
                lastToken = nextToken;
                render(p);
                if (userChanged || tokenChanged) {
                    scheduleFetch(1200);
                }
                startTimer();
            },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: clearTimers,
            resume: startTimer,
            destroy: () => {
                destroyed = true;
                clearTimers();
            },
        };
    },
};
