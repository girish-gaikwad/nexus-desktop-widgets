import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';
import { fetchJson } from '../../utils/http.js';
import { getCacheDir, readJsonFile, writeJsonAtomic } from '../../utils/filesystem.js';

export const githubActivityDefinition = {
    id: 'github-activity',
    name: 'GitHub Activity',
    description: 'GitHub profile stats, repository count, and recent activity feed.',
    category: 'workspace',
    icon: 'system-users-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        username: 'torvalds',
        refreshMinutes: 30,
        token: '',
    },
    configSchema: {
        username: { type: 'string', label: 'GitHub Username' },
        refreshMinutes: { type: 'int', label: 'Refresh Interval (min)', min: 10, max: 180 },
        token: { type: 'secret', label: 'Personal Access Token (Optional)' },
    },
    create(ctx) {
        let timerId = 0;
        let profile = null;
        let events = [];
        let errorMsg = null;
        let lastParams = null;

        const cachePath = GLib.build_filenamev([getCacheDir(), `github-${ctx.instanceId}.json`]);

        const loadCache = () => {
            const cached = readJsonFile(cachePath, null);
            if (cached?.profile) {
                profile = cached.profile;
                events = cached.events || [];
            }
        };

        const fetchGitHub = async () => {
            const s = ctx.getSettings();
            const username = (s.username || '').trim();
            if (!username) {
                errorMsg = 'Set a GitHub username in settings';
                return;
            }
            const headers = {};
            if (s.token) {
                headers.Authorization = `Bearer ${s.token}`;
            }
            try {
                const user = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`, headers);
                const evts = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=4`, headers);
                profile = user;
                events = Array.isArray(evts) ? evts : [];
                errorMsg = null;
                writeJsonAtomic(cachePath, { profile, events, fetchedAt: Date.now() });
            } catch (e) {
                errorMsg = `GitHub API: ${e.message}`;
            }
            if (lastParams) {
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('system-users-symbolic', `GITHUB • @${settings.username}`, tokens, [
                { icon: 'view-refresh-symbolic', onClick: () => fetchGitHub() },
            ]);
            ctx.contentBox.add_child(row);

            if (!profile && errorMsg) {
                ctx.contentBox.add_child(new St.Label({
                    text: errorMsg,
                    style: `font-size: 11px; color: ${tokens.textMuted}; margin-top: 8px;`,
                }));
                return;
            }

            if (!profile) {
                ctx.contentBox.add_child(new St.Label({
                    text: 'Loading profile...',
                    style: `font-size: 11px; color: ${tokens.textMuted}; margin-top: 8px;`,
                }));
                return;
            }

            const stats = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                style: 'spacing: 12px; margin-top: 6px;',
            }));
            const addStat = (label, val) => {
                const col = new St.BoxLayout(boxLayoutProps({ vertical: true, x_expand: true }));
                col.add_child(new St.Label({
                    text: String(val),
                    style: `font-size: 16px; font-weight: 700; color: ${tokens.accent};`,
                }));
                col.add_child(new St.Label({
                    text: label,
                    style: `font-size: 10px; color: ${tokens.textMuted};`,
                }));
                stats.add_child(col);
            };
            addStat('Repos', profile.public_repos ?? 0);
            addStat('Followers', profile.followers ?? 0);
            addStat('Following', profile.following ?? 0);
            ctx.contentBox.add_child(stats);

            if (sizeMode !== 'compact' && events.length > 0) {
                const feed = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: 'spacing: 3px; margin-top: 8px;',
                }));
                for (const ev of events.slice(0, 3)) {
                    const type = String(ev.type || '').replace('Event', '');
                    const repo = ev.repo?.name || '';
                    feed.add_child(new St.Label({
                        text: `${type} • ${repo}`,
                        style: `font-size: 11px; color: ${tokens.textPrimary};`,
                    }));
                }
                ctx.contentBox.add_child(feed);
            }
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            const mins = Math.max(10, ctx.getSettings().refreshMinutes || 30);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, mins * 60, () => {
                fetchGitHub();
                return GLib.SOURCE_CONTINUE;
            });
        };

        return {
            mount: () => {
                loadCache();
                fetchGitHub();
                startTimer();
            },
            render,
            configure: (p) => {
                render(p);
                fetchGitHub();
                startTimer();
            },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
