/**
 * Pure state, cache, and API formatting helpers for the GitHub Activity widget.
 * Kept free of GNOME Shell / GTK UI imports so it can be unit-tested directly.
 */

/**
 * Normalizes a GitHub handle for consistent comparison and requests.
 *
 * @param {string} username Raw username setting value.
 * @returns {string}
 */
export function normalizeUsername(username) {
    return String(username || '').trim();
}

/**
 * Compares two GitHub usernames case-insensitively after trimming.
 *
 * @param {string} a First handle.
 * @param {string} b Second handle.
 * @returns {boolean}
 */
export function sameUsername(a, b) {
    const na = normalizeUsername(a).toLowerCase();
    const nb = normalizeUsername(b).toLowerCase();
    return Boolean(na) && na === nb;
}

/**
 * Returns a clean empty state object scoped to a single GitHub username.
 *
 * @param {string} username Target GitHub handle.
 * @returns {object}
 */
export function createEmptyGitHubState(username = '') {
    return {
        username: normalizeUsername(username),
        contributions: [],
        recentEvents: [],
        totalCommits: 0,
        reposCount: null,
        followersCount: null,
        syncedAt: '--:--',
        statusNote: '',
    };
}

/**
 * Validates that cached disk payload belongs to the requested username.
 *
 * @param {object|null} cached Parsed JSON payload from disk.
 * @param {string} username Current configured username.
 * @returns {boolean}
 */
export function isCacheValidForUser(cached, username) {
    if (!cached || typeof cached !== 'object') return false;
    if (!Array.isArray(cached.contributions)) return false;
    return sameUsername(cached.username, username);
}

/**
 * Builds REST headers for GitHub API requests.
 *
 * @param {string} token Optional Personal Access Token.
 * @returns {object}
 */
export function buildGitHubHeaders(token) {
    const headers = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
    };
    const trimmed = String(token || '').trim();
    if (trimmed) {
        headers.Authorization = `Bearer ${trimmed}`;
    }
    return headers;
}

/**
 * Formats a public GitHub event item into a compact feed line.
 *
 * @param {object} ev Event payload from `/events/public`.
 * @returns {string}
 */
export function formatGitHubEvent(ev) {
    const kind = String(ev?.type || '').replace('Event', '') || 'Activity';
    const repoName = ev?.repo?.name || '';
    return repoName ? `${kind} · ${repoName}` : kind;
}

/**
 * Formats a recently pushed repository item when public events are empty.
 *
 * @param {object} repo Repository payload from `/repos?sort=pushed`.
 * @returns {string}
 */
export function formatRepoFallback(repo) {
    const name = repo?.full_name || repo?.name || '';
    return name ? `Updated · ${name}` : '';
}

/**
 * Maps HTTP/network errors from api.github.com to concise, user-safe status notes.
 *
 * @param {Error|unknown} err Thrown error.
 * @param {boolean} hasToken Whether a PAT is configured.
 * @returns {string}
 */
export function formatGitHubApiError(err, hasToken = false) {
    const msg = String(err?.message || '');
    if (msg.includes('403') || msg.includes('429')) {
        return hasToken ? 'API rate limit reached' : 'Rate limited · add token';
    }
    if (msg.includes('404')) {
        return 'GitHub user not found';
    }
    if (msg.includes('401')) {
        return 'Invalid GitHub token';
    }
    return 'Profile stats unavailable';
}
