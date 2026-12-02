import GLib from 'gi://GLib';
import { LayoutEngine } from '../core/layout-engine.js';
import { WidgetRegistry } from '../core/widget-registry.js';
import { EventBus } from '../core/event-bus.js';
import { WIDGET_CATALOG } from '../widgets/catalog.js';
import { THEME_LIST, getThemePreset } from '../themes/presets/index.js';
import { resolveThemeTokens, resolveEffectiveDarkMode } from '../themes/tokens.js';
import { migrateLayoutDocument, PersistenceManager } from '../managers/persistence-manager.js';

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

// 1. LayoutEngine tests
{
    const engine = new LayoutEngine({ cellWidth: 88, cellHeight: 88, spacing: 14, margin: 24 });
    const workArea = { x: 0, y: 32, width: 1920, height: 1048 };
    const grid = engine.getGridDimensions(workArea);
    assert(grid.cols >= 15 && grid.rows >= 8, 'Grid fits 1080p workarea');

    const rect = engine.cellRectToPixels(2, 1, 3, 2, workArea);
    const back = engine.pixelsToCell(rect.x, rect.y, 3, 2, workArea);
    assertEqual(back.col, 2, 'pixelsToCell roundtrips col');
    assertEqual(back.row, 1, 'pixelsToCell roundtrips row');

    const clamped = engine.cellRectToPixels(99, 99, 2, 2, workArea);
    assert(clamped.col + clamped.colSpan <= grid.cols, 'Clamps col within grid');
    assert(clamped.row + clamped.rowSpan <= grid.rows, 'Clamps row within grid');

    const instances = [{ id: 'a', col: 0, row: 0, colSpan: 2, rowSpan: 2, visible: true }];
    assert(engine.hasCollision({ col: 1, row: 1, colSpan: 2, rowSpan: 2 }, instances), 'Detects overlap');
    assert(!engine.hasCollision({ col: 2, row: 0, colSpan: 2, rowSpan: 2 }, instances), 'Allows adjacent non-overlapping');
    assert(!engine.hasCollision({ col: 0, row: 0, colSpan: 2, rowSpan: 2 }, instances, 'a'), 'Ignores self');

    const spot = engine.findEmptySpot(2, 2, instances, workArea);
    assert(!engine.hasCollision(spot, instances), 'findEmptySpot finds non-colliding cell');

    assertEqual(engine.classifySize(1, 1, 88, 88), 'compact', 'Classifies 88x88 as compact');
    assertEqual(engine.classifySize(2, 2, 260, 180), 'standard', 'Classifies 260x180 as standard');
    assertEqual(engine.classifySize(3, 2, 360, 230), 'expanded', 'Classifies 360x230 as expanded');

    const mCompact = engine.computeResponsiveMetrics(160, 130);
    assertEqual(mCompact.sizeMode, 'compact', 'computeResponsiveMetrics detects compact');
    const mWide = engine.computeResponsiveMetrics(380, 190);
    assert(mWide.isWide, 'computeResponsiveMetrics detects wide aspect ratio');
}

// 2. Widget Catalog & Registry tests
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
}

// 3. Theme Engine & Inheritance tests
{
    assertEqual(THEME_LIST.length, 8, '8 distinct theme presets defined');
    const surfaceSet = new Set(THEME_LIST.map(t => t.dark.surfaceHex));
    assertEqual(surfaceSet.size, 8, 'All 8 themes have distinct dark surface colors');

    const preset = getThemePreset('nexus-original');
    const calendarTokens = resolveThemeTokens({ preset, widgetType: 'calendar', isDark: true });
    const pomodoroTokens = resolveThemeTokens({ preset, widgetType: 'pomodoro', isDark: true });
    assert(calendarTokens.accent !== pomodoroTokens.accent, 'Per-widget identity accents are distinct');

    const base = resolveThemeTokens({
        preset,
        isDark: true,
        globalTokens: { opacity: 0.85, radius: 16 },
    });
    assertEqual(base.radius, 16, 'Global token radius applies');

    const overridden = resolveThemeTokens({
        preset,
        isDark: true,
        globalTokens: { opacity: 0.85, radius: 16 },
        instanceOverride: { radius: 6, accentColor: '#FF2A85' },
    });
    assertEqual(overridden.radius, 6, 'Per-widget override supersedes global token');
    assertEqual(overridden.accent, '#FF2A85', 'Per-widget accent override applies');

    const tinted = resolveThemeTokens({
        preset,
        isDark: true,
        tintEnabled: true,
        tintColor: '#00F0FF',
    });
    assertEqual(tinted.textPrimary, '#00F0FF', 'Tint mode applies monochrome text color');

    assertEqual(resolveEffectiveDarkMode('light', true), false, 'Force light overrides system dark');
    assertEqual(resolveEffectiveDarkMode('dark', false), true, 'Force dark overrides system light');
}

// 4. Persistence & Migration tests
{
    const migrated = migrateLayoutDocument({ version: 0, instances: [{ type: 'clock', col: 1, row: 2 }] });
    assertEqual(migrated.version, 1, 'Migrates v0 layout to v1');
    assertEqual(migrated.instances[0].widgetType, 'clock', 'Normalizes legacy type -> widgetType');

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

// 5. EventBus tests
{
    const bus = new EventBus();
    let count = 0;
    const unsub = bus.on('ping', () => { count += 1; });
    bus.emit('ping');
    unsub();
    bus.emit('ping');
    assertEqual(count, 1, 'EventBus delivers and unsubscribes cleanly');
}

print(`\nTests completed: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
    throw new Error(`${failed} test(s) failed`);
}
