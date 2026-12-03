import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import { LayoutEngine, layoutFor } from '../core/layout-engine.js';
import { WidgetRegistry } from '../core/widget-registry.js';
import { EventBus } from '../core/event-bus.js';
import { WIDGET_CATALOG } from '../widgets/catalog.js';
import {
    ACCENT_SWATCHES,
    DARK_TOKENS,
    GEOMETRY,
    LIGHT_TOKENS,
    resolveAccentSwatch,
} from '../themes/presets/index.js';
import {
    contrastRatio,
    resolveThemeTokens,
    resolveEffectiveDarkMode,
} from '../themes/tokens.js';
import { listCustomIconNames, resolveCustomGIcon } from '../utils/icons.js';
import {
    CURRENT_LAYOUT_VERSION,
    migrateLayoutDocument,
    migrateLegacyAppearance,
    PersistenceManager,
} from '../managers/persistence-manager.js';
import {
    buildGitHubHeaders,
    createEmptyGitHubState,
    formatGitHubApiError,
    formatGitHubEvent,
    formatRepoFallback,
    isCacheValidForUser,
    sameUsername,
} from '../widgets/github-activity/helpers.js';

let passed = 0;
let failed = 0;

function assert(cond, msg) {
    if (cond) {
        passed += 1;
    } else {
        failed += 1;
        print(`FAIL: ${msg}`);
    }
}

function assertEqual(actual, expected, msg) {
    if (actual === expected) {
        passed += 1;
    } else {
        failed += 1;
        print(`FAIL: ${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
    }
}

// 1. Adaptive Grid, Size Classes & Clamping tests
{
    const engine = new LayoutEngine();

    // 1920x1080 -> 12x6, cell 140px
    const wa1080 = { x: 0, y: 0, width: 1920, height: 1080 };
    const g1080 = engine.getGridDimensions(wa1080);
    assertEqual(g1080.cols, 12, '1920x1080 computes 12 columns');
    assertEqual(g1080.rows, 6, '1920x1080 computes 6 rows');
    assertEqual(g1080.cell, 140, '1920x1080 computes 140px square cell');
    assertEqual(g1080.gap, 16, 'Grid gap is 16px');
    assertEqual(g1080.margin, 32, '1920x1080 outer margin is 32px');

    // 1920x1048 (with 32px top bar) -> still 12x6, cell 140px
    const gWork1080 = engine.getGridDimensions({ x: 0, y: 32, width: 1920, height: 1048 });
    assertEqual(gWork1080.cols, 12, '1920x1048 workArea computes 12 columns');
    assertEqual(gWork1080.rows, 6, '1920x1048 workArea computes 6 rows');
    assertEqual(gWork1080.cell, 140, '1920x1048 workArea computes 140px cell');

    // 1366x768 -> margin 24px (<1600), cols >= 6
    const g1366 = engine.getGridDimensions({ x: 0, y: 0, width: 1366, height: 768 });
    assertEqual(g1366.margin, 24, '1366x768 outer margin is 24px');
    assert(g1366.cols >= 6 && g1366.rows >= 4, '1366x768 fits at least 6x4 grid');
    assert(g1366.totalGridW <= 1366 - 48, '1366x768 grid fits within horizontal margins');

    // 2560x1440 -> 16x8
    const g1440 = engine.getGridDimensions({ x: 0, y: 0, width: 2560, height: 1440 });
    assertEqual(g1440.cols, 16, '2560x1440 computes 16 columns');
    assertEqual(g1440.rows, 8, '2560x1440 computes 8 rows');
    assert(g1440.cell >= 135 && g1440.cell <= 145, '2560x1440 cell stays near 140px');

    // 3840x2160 at scale 1 (3840x2160 logical) & scale 2 (1920x1080 logical)
    const g4kScale1 = engine.getGridDimensions({ x: 0, y: 0, width: 3840, height: 2160 });
    assertEqual(g4kScale1.cols, 24, '3840x2160 @1x computes 24 columns');
    assertEqual(g4kScale1.rows, 13, '3840x2160 @1x computes 13 rows');
    const g4kScale2 = engine.getGridDimensions({ x: 0, y: 0, width: 3840 / 2, height: 2160 / 2 });
    assertEqual(g4kScale2.cols, 12, '3840x2160 @2x logical computes 12 columns');
    assertEqual(g4kScale2.rows, 6, '3840x2160 @2x logical computes 6 rows');

    // Size classes
    assertEqual(layoutFor(2, 1), 'strip', '2x1 is strip');
    assertEqual(layoutFor(3, 2), 'compact', '3x2 is compact');
    assertEqual(layoutFor(4, 2), 'wide', '4x2 is wide');
    assertEqual(layoutFor(3, 3), 'tall', '3x3 is tall');
    assertEqual(layoutFor(4, 3), 'large', '4x3 is large');

    // Span pixel sizes at 140/16: 1=140, 2=296, 3=452, 4=608
    assertEqual(engine.cellRectToPixels(0, 0, 1, 1, wa1080).width, 140, 'Span 1 width = 140px');
    assertEqual(engine.cellRectToPixels(0, 0, 2, 2, wa1080).width, 296, 'Span 2 width = 296px');
    assertEqual(engine.cellRectToPixels(0, 0, 3, 2, wa1080).width, 452, 'Span 3 width = 452px');
    assertEqual(engine.cellRectToPixels(0, 0, 4, 2, wa1080).width, 608, 'Span 4 width = 608px');

    const rect = engine.cellRectToPixels(2, 1, 3, 2, wa1080);
    const back = engine.pixelsToCell(rect.x, rect.y, 3, 2, wa1080);
    assertEqual(back.col, 2, 'pixelsToCell roundtrips col');
    assertEqual(back.row, 1, 'pixelsToCell roundtrips row');

    const clamped = engine.cellRectToPixels(99, 99, 2, 2, wa1080);
    assert(clamped.col + clamped.colSpan <= g1080.cols, 'Clamps col within grid');
    assert(clamped.row + clamped.rowSpan <= g1080.rows, 'Clamps row within grid');

    const instances = [{ id: 'a', col: 0, row: 0, colSpan: 2, rowSpan: 2, visible: true }];
    assert(engine.hasCollision({ col: 1, row: 1, colSpan: 2, rowSpan: 2 }, instances), 'Detects overlap');
    assert(!engine.hasCollision({ col: 2, row: 0, colSpan: 2, rowSpan: 2 }, instances), 'Allows adjacent non-overlapping');
    assert(!engine.hasCollision({ col: 0, row: 0, colSpan: 2, rowSpan: 2 }, instances, 'a'), 'Ignores self');

    const spot = engine.findEmptySpot(2, 2, instances, wa1080);
    assert(!engine.hasCollision(spot, instances), 'findEmptySpot finds non-colliding cell');

    // Valid span clamping against size matrix
    const clockDef = WIDGET_CATALOG.find(w => w.id === 'clock');
    assert(!engine.isValidSpan(1, 2, clockDef, wa1080), 'Clock disallows 1x2');
    assert(engine.isValidSpan(2, 1, clockDef, wa1080), 'Clock allows 2x1 strip');
    assert(engine.isValidSpan(3, 3, clockDef, wa1080, { mode: 'analog' }), 'Analog clock allows 3x3 square');
    assert(!engine.isValidSpan(4, 2, clockDef, wa1080, { mode: 'analog' }), 'Analog clock disallows non-square 4x2');
    const analogClamped = engine.clampSpanToValid(4, 2, clockDef, wa1080, { mode: 'analog' });
    assertEqual(analogClamped.colSpan, analogClamped.rowSpan, 'Analog clock clamps to square span');

    const calDef = WIDGET_CATALOG.find(w => w.id === 'calendar');
    assert(!engine.isValidSpan(3, 1, calDef, wa1080), 'Calendar disallows 1-row strip');
    const calClamped = engine.clampSpanToValid(1, 1, calDef, wa1080);
    assertEqual(calClamped.colSpan, 2, 'Calendar clamps min colSpan to 2');
    assertEqual(calClamped.rowSpan, 2, 'Calendar clamps min rowSpan to 2');

    const nvDef = WIDGET_CATALOG.find(w => w.id === 'nvidia-monitor');
    assert(!engine.isValidSpan(2, 3, nvDef, wa1080), 'NVIDIA monitor disallows tall 2x3 layout');
}

// 2. Widget Catalog, Purity & Registry tests
{
    assertEqual(WIDGET_CATALOG.length, 15, 'Catalog contains exactly 15 widgets');
    const registry = new WidgetRegistry();
    for (const def of WIDGET_CATALOG) {
        registry.register(def);
    }
    assertEqual(registry.getAll().length, 15, 'All 15 widgets register cleanly');
    assert(registry.has('nvidia-monitor'), 'NVIDIA Monitor registered');
    assert(registry.has('music'), 'Music Player registered');
    assert(registry.has('clipboard'), 'Clipboard registered');

    for (const def of WIDGET_CATALOG) {
        assert(Boolean(def.configSchema?.cardStyle), `Widget "${def.id}" exposes cardStyle in configSchema`);
        assert(['default', 'accent', 'inverse'].includes(def.defaultSettings?.cardStyle),
            `Widget "${def.id}" has valid default cardStyle`);
        assert(Array.isArray(def.layouts) && def.layouts.length > 0, `Widget "${def.id}" declares layouts`);
    }

    const catalogBytes = Gio.File.new_for_path('widgets/catalog.js').load_contents(null)[1];
    const catalogSource = new TextDecoder().decode(catalogBytes);
    assert(!catalogSource.includes('gi://St') && !catalogSource.includes('gi://Clutter') && !catalogSource.includes('gi://Shell'),
        'widgets/catalog.js remains pure metadata (no St/Clutter/Shell imports)');
}

// 3. Light & Dark Theme Tokens, Curated Swatches, Card Styles & Contrast tests
{
    assertEqual(ACCENT_SWATCHES.length, 6, 'Exactly 6 curated accent swatches defined');
    assertEqual(ACCENT_SWATCHES[0].id, 'violet', 'Default curated accent swatch is violet');
    assertEqual(GEOMETRY.cardRadius, 24, 'Card radius is 24px');
    assertEqual(GEOMETRY.tileRadius, 14, 'Inner tile radius is 14px');
    assertEqual(GEOMETRY.iconTileRadius, 12, 'Icon tile radius is 12px');
    assertEqual(GEOMETRY.cardPadding, 18, 'Card padding is 18px');

    assertEqual(LIGHT_TOKENS.surface, '#FFFFFF', 'Light surface is #FFFFFF');
    assertEqual(LIGHT_TOKENS.text, '#0B0C0E', 'Light text is #0B0C0E');
    assertEqual(DARK_TOKENS.surface, '#17181B', 'Dark surface is #17181B');
    assertEqual(DARK_TOKENS.text, '#F5F5F6', 'Dark text is #F5F5F6');

    for (const t of [LIGHT_TOKENS, DARK_TOKENS]) {
        assert(contrastRatio(t.text, t.surface) >= 7.0, `${t.id} primary text meets WCAG AAA`);
        assert(contrastRatio(t.textSecondary, t.surface) >= 4.5, `${t.id} secondary text meets WCAG AA`);
        assert(contrastRatio(t.accent, t.surface) >= 3.0, `${t.id} accent meets WCAG AA UI/large text (>=3.0)`);
    }

    const lightDefault = resolveThemeTokens({ isDark: false, accentId: 'violet', cardStyle: 'default' });
    assertEqual(lightDefault.surfaceBg, '#FFFFFF', 'Light default card uses #FFFFFF');
    assertEqual(lightDefault.accent, '#6B4EFF', 'Light violet accent is #6B4EFF');

    const darkDefault = resolveThemeTokens({ isDark: true, accentId: 'violet', cardStyle: 'default' });
    assertEqual(darkDefault.surfaceBg, '#17181B', 'Dark default card uses #17181B');
    assertEqual(darkDefault.accent, '#7B5CFF', 'Dark violet accent is #7B5CFF');

    const accentCard = resolveThemeTokens({ isDark: false, accentId: 'violet', cardStyle: 'accent' });
    assertEqual(accentCard.surfaceBg, '#6B4EFF', 'Accent card fills surface with accent');
    assertEqual(accentCard.text, '#FFFFFF', 'Accent card uses white primary text');

    const inverseLight = resolveThemeTokens({ isDark: false, cardStyle: 'inverse' });
    assertEqual(inverseLight.surfaceBg, '#0B0B0C', 'Inverse card in Light is #0B0B0C');
    assertEqual(inverseLight.text, '#FFFFFF', 'Inverse card in Light uses #FFFFFF text');

    const inverseDark = resolveThemeTokens({ isDark: true, cardStyle: 'inverse' });
    assertEqual(inverseDark.surfaceBg, '#F5F5F6', 'Inverse card in Dark is #F5F5F6');
    assertEqual(inverseDark.text, '#0B0C0E', 'Inverse card in Dark uses #0B0C0E text');

    assertEqual(resolveAccentSwatch('unknown').id, 'violet', 'Unknown accent falls back to violet');
    assertEqual(resolveEffectiveDarkMode('light', true), false, 'Force light overrides system dark');
    assertEqual(resolveEffectiveDarkMode('dark', false), true, 'Force dark overrides system light');
    assertEqual(resolveEffectiveDarkMode('system', true), true, 'System mode tracks dark');
    assertEqual(resolveEffectiveDarkMode('system', false), false, 'System mode tracks light');
}

// 4. Custom SVG Icon Set tests
{
    const iconNames = listCustomIconNames();
    assert(iconNames.length >= 45, `Custom SVG icon set contains >= 45 icons (found ${iconNames.length})`);
    for (const def of WIDGET_CATALOG) {
        assert(Boolean(resolveCustomGIcon(def.icon)), `Catalog widget "${def.id}" icon "${def.icon}" resolves to custom SVG`);
    }
    for (const reqIcon of ['clock', 'calendar', 'timer', 'cpu', 'gpu', 'play', 'pause', 'weather-clear-day', 'weather-rain']) {
        assert(Boolean(resolveCustomGIcon(reqIcon)), `Required custom icon "${reqIcon}" resolves`);
    }
}

// 5. Persistence & v1/v2 -> v3 Adaptive Grid Migration tests
{
    assertEqual(CURRENT_LAYOUT_VERSION, 3, 'Layout schema version bumped to 3');

    const wa1080 = { x: 0, y: 32, width: 1920, height: 1048 };
    const v0 = migrateLayoutDocument({
        version: 0,
        instances: [
            { type: 'clock', col: 0, row: 0, colSpan: 2, rowSpan: 2, x: 24, y: 56, width: 234, height: 234, themeOverride: { themeId: 'paper' } },
            { type: 'calendar', col: 0, row: 0, colSpan: 1, rowSpan: 2, x: 30, y: 60, width: 110, height: 234 },
        ],
    }, { oldActiveTheme: 'paper', currentAppearanceMode: 'system', workArea: wa1080 });
    assertEqual(v0.version, 3, 'Migrates v0 layout to v3');
    assertEqual(v0.instances[0].widgetType, 'clock', 'Normalizes legacy type -> widgetType');
    assert(!('themeOverride' in v0.instances[0]), 'Drops themeOverride during migration');
    assertEqual(v0.instances[0].settings.cardStyle, 'default', 'Sets default cardStyle on migrated instance');
    assertEqual(v0.migratedAppearanceMode, 'light', 'Maps legacy active-theme "paper" -> "light"');
    assertEqual(v0.instances[1].colSpan, 2, 'Clamps legacy 1-col calendar up to min 2 cols');
    assertEqual(v0.instances[1].rowSpan, 2, 'Clamps legacy calendar rowSpan to 2');

    // Verify no collision between migrated overlapping widgets
    const eng = new LayoutEngine();
    assert(!eng.rectsOverlap(v0.instances[0], v0.instances[1]), 'Resolves collision during v3 migration via findEmptySpot');

    const v2 = migrateLayoutDocument({
        version: 2,
        instances: [
            { id: 'sys-1', widgetType: 'system-hud', col: 2, row: 0, colSpan: 4, rowSpan: 2, x: 272, y: 56, width: 482, height: 234, settings: { cardStyle: 'accent' } },
        ],
    }, { workArea: wa1080 });
    assertEqual(v2.version, 3, 'Migrates v2 layout to v3');
    assertEqual(v2.instances[0].colSpan, 3, '482px old width converts to 3 cols on 140/16 grid');
    assertEqual(v2.instances[0].rowSpan, 2, '234px old height converts to 2 rows on 140/16 grid');
    assertEqual(v2.instances[0].width, 452, 'Snaps migrated width to 3-col adaptive pixel size (452px)');

    assertEqual(migrateLegacyAppearance('paper', 'dark'), 'dark', 'Preserves explicit dark appearance-mode');
    assertEqual(migrateLegacyAppearance('obsidian', 'light'), 'light', 'Preserves explicit light appearance-mode');
    assertEqual(migrateLegacyAppearance('paper', 'system'), 'light', 'Maps paper when system');
    assertEqual(migrateLegacyAppearance('cyberpunk', 'system'), 'dark', 'Maps cyberpunk when system');

    const tmpDir = GLib.build_filenamev([GLib.get_tmp_dir(), `nexus-test-${GLib.get_monotonic_time()}`]);
    const pm = new PersistenceManager(tmpDir);
    pm.load();
    const id1 = pm.generateInstanceId('todo');
    pm.addInstance({ id: id1, widgetType: 'todo', col: 0, row: 0, colSpan: 3, rowSpan: 3 });
    const id2 = pm.generateInstanceId('todo');
    pm.addInstance({ id: id2, widgetType: 'todo', col: 3, row: 0, colSpan: 3, rowSpan: 3 });
    assert(id1 !== id2, 'Multiple instances get unique IDs');

    const pm2 = new PersistenceManager(tmpDir);
    pm2.load();
    assertEqual(pm2.getInstances().length, 2, 'Reloads persisted instances from disk');
    pm2.removeInstance(id1);
    assertEqual(pm2.getInstances().length, 1, 'Removes instance cleanly');
    pm.destroy();
    pm2.destroy();
}

// 6. EventBus tests
{
    const bus = new EventBus();
    let count = 0;
    const unsub = bus.on('ping', () => { count += 1; });
    bus.emit('ping');
    unsub();
    bus.emit('ping');
    assertEqual(count, 1, 'EventBus delivers and unsubscribes cleanly');
}

// 7. GitHub Activity cache & state helpers tests
{
    assert(sameUsername('girish-gaikwad', ' Girish-Gaikwad '), 'Compares GitHub usernames case-insensitively and trimmed');
    assert(!sameUsername('torvalds', 'girish-gaikwad'), 'Distinguishes different GitHub usernames');

    const empty = createEmptyGitHubState(' girish-gaikwad ');
    assertEqual(empty.username, 'girish-gaikwad', 'Empty GitHub state normalizes username');
    assertEqual(empty.reposCount, null, 'Empty GitHub state resets reposCount');
    assertEqual(empty.followersCount, null, 'Empty GitHub state resets followersCount');
    assertEqual(empty.recentEvents.length, 0, 'Empty GitHub state clears recentEvents');

    const torvaldsCache = {
        username: 'torvalds',
        contributions: [{ date: '2026-12-01', count: 5, level: 2 }],
        reposCount: 13,
        followersCount: 333927,
    };
    assert(isCacheValidForUser(torvaldsCache, 'Torvalds'), 'Accepts cache matching current username');
    assert(!isCacheValidForUser(torvaldsCache, 'girish-gaikwad'), 'Rejects cache belonging to another username');
    assert(!isCacheValidForUser({ contributions: [] }, 'girish-gaikwad'), 'Rejects legacy cache without username field');

    const anonHeaders = buildGitHubHeaders('   ');
    assertEqual(anonHeaders.Accept, 'application/vnd.github+json', 'Includes GitHub JSON Accept header');
    assert(!('Authorization' in anonHeaders), 'Omits Authorization header when token is blank');
    const authHeaders = buildGitHubHeaders(' ghp_test123 ');
    assertEqual(authHeaders.Authorization, 'Bearer ghp_test123', 'Trims and sets Bearer token when provided');

    assertEqual(formatGitHubEvent({ type: 'PushEvent', repo: { name: 'girish-gaikwad/nexus-desktop-widgets' } }), 'Push · girish-gaikwad/nexus-desktop-widgets', 'Formats GitHub push event');
    assertEqual(formatRepoFallback({ full_name: 'girish-gaikwad/nexus-desktop-widgets' }), 'Updated · girish-gaikwad/nexus-desktop-widgets', 'Formats repo fallback item');
    assertEqual(formatGitHubApiError(new Error('HTTP 403'), false), 'Rate limited · add token', 'Maps 403 without token to helpful rate-limit message');
    assertEqual(formatGitHubApiError(new Error('HTTP 404'), false), 'GitHub user not found', 'Maps 404 to user-not-found message');
}

print(`\nTests completed: ${passed} passed, 0 failed.`);
if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
}
