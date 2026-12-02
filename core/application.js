import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { EventBus } from './event-bus.js';
import { WidgetRegistry } from './widget-registry.js';
import { LayoutEngine } from './layout-engine.js';
import { DesktopController } from './desktop-controller.js';
import { WidgetEngine } from './widget-engine.js';
import { ControlPill } from './control-pill.js';
import { NexusPanelIndicator } from './panel-indicator.js';
import { SettingsManager } from '../managers/settings-manager.js';
import { PersistenceManager } from '../managers/persistence-manager.js';
import { ThemeManager } from '../themes/theme-manager.js';
import { MonitorManager } from '../managers/monitor-manager.js';
import { ShortcutManager } from '../managers/shortcut-manager.js';
import { registerAllWidgets } from '../widgets/index.js';
import { setDebugLogging, logInfo } from '../utils/logger.js';

/**
 * Top-level Nexus Widgets runtime application inside GNOME Shell.
 */
export class NexusApplication {
    constructor(extension) {
        this._extension = extension;
        this._unwatchers = [];
        this._layoutFileMonitor = null;
    }

    start() {
        this.eventBus = new EventBus();
        this.settingsManager = new SettingsManager(this._extension.getSettings());
        setDebugLogging(this.settingsManager.getBoolean('debug-logging'));

        this.persistenceManager = new PersistenceManager();
        this.persistenceManager.load();

        this.registry = new WidgetRegistry();
        registerAllWidgets(this.registry);

        this.monitorManager = new MonitorManager();
        this.layoutEngine = new LayoutEngine({
            cellWidth: this.settingsManager.getInt('grid-cell-width'),
            cellHeight: this.settingsManager.getInt('grid-cell-height'),
            spacing: this.settingsManager.getInt('grid-spacing'),
            margin: this.settingsManager.getInt('grid-margin'),
        });

        this.themeManager = new ThemeManager(this.settingsManager);
        this.desktopController = new DesktopController(
            this.monitorManager,
            this.layoutEngine,
            this.settingsManager
        );

        const services = {
            eventBus: this.eventBus,
            settingsManager: this.settingsManager,
            persistenceManager: this.persistenceManager,
            registry: this.registry,
            monitorManager: this.monitorManager,
            layoutEngine: this.layoutEngine,
            themeManager: this.themeManager,
            desktopController: this.desktopController,
        };

        this.widgetEngine = new WidgetEngine(services);
        this.widgetEngine.setOpenSettingsHandler(() => {
            this._extension.openPreferences();
        });

        // Seed default widgets on very first launch
        if (this.persistenceManager.getInstances().length === 0) {
            this.widgetEngine.addWidget('clock');
            this.widgetEngine.addWidget('weather');
            this.widgetEngine.addWidget('system-hud');
        } else {
            this.widgetEngine.syncFromPersistence();
        }

        this.controlPill = new ControlPill({
            settingsManager: this.settingsManager,
            monitorManager: this.monitorManager,
            themeManager: this.themeManager,
            registry: this.registry,
            onToggleEditMode: () => {
                const next = !this.settingsManager.getBoolean('edit-mode');
                this.settingsManager.setBoolean('edit-mode', next);
            },
            onToggleLock: () => {
                const next = !this.settingsManager.getBoolean('locked');
                this.settingsManager.setBoolean('locked', next);
            },
            onAddWidget: (widgetType) => {
                this.widgetEngine.addWidget(widgetType);
            },
            onCycleTheme: () => {
                this.themeManager.cycleTheme();
            },
            onOpenPreferences: () => {
                this._extension.openPreferences();
            },
        });
        this.desktopController.addOverlayActor(this.controlPill.actor);

        this.panelIndicator = new NexusPanelIndicator({
            settingsManager: this.settingsManager,
            themeManager: this.themeManager,
            onOpenPreferences: () => this._extension.openPreferences(),
        });

        this.shortcutManager = new ShortcutManager(this.settingsManager, () => {
            const next = !this.settingsManager.getBoolean('edit-mode');
            this.settingsManager.setBoolean('edit-mode', next);
        });

        this._bindReactiveSettings();
        this._watchLayoutFile();
        logInfo('NexusApplication', 'Started Nexus Widgets');
    }

    _bindReactiveSettings() {
        this._unwatchers.push(
            this.settingsManager.watch('edit-mode', () => {
                const edit = this.settingsManager.getBoolean('edit-mode');
                this.desktopController.setEditMode(edit);
                this.widgetEngine.setEditMode(edit);
                this.controlPill.updateState();
            }),
            this.settingsManager.watch('locked', () => {
                this.controlPill.updateState();
            }),
            this.settingsManager.watch('show-control-pill', () => {
                this.controlPill.updateState();
            }),
            this.settingsManager.watch('debug-logging', () => {
                setDebugLogging(this.settingsManager.getBoolean('debug-logging'));
            }),
            this.themeManager.onChanged(() => {
                this.widgetEngine.applyThemeAll();
                this.controlPill.updateTheme();
            }),
            this.monitorManager.onChanged(() => {
                this.widgetEngine.relayoutAll();
                this.controlPill.updatePosition();
            })
        );

        const relayout = () => {
            this.layoutEngine.updateConfig({
                cellWidth: this.settingsManager.getInt('grid-cell-width'),
                cellHeight: this.settingsManager.getInt('grid-cell-height'),
                spacing: this.settingsManager.getInt('grid-spacing'),
                margin: this.settingsManager.getInt('grid-margin'),
            });
            this.desktopController.refreshGridOverlay();
            this.widgetEngine.relayoutAll();
        };

        for (const key of ['grid-cell-width', 'grid-cell-height', 'grid-spacing', 'grid-margin', 'snap-to-grid']) {
            this._unwatchers.push(this.settingsManager.watch(key, relayout));
        }
    }

    _watchLayoutFile() {
        try {
            const layoutPath = GLib.build_filenamev([
                GLib.get_user_config_dir(),
                'nexus-desktop-widgets',
                'layout.json',
            ]);
            const file = Gio.File.new_for_path(layoutPath);
            this._layoutFileMonitor = file.monitor_file(Gio.FileMonitorFlags.NONE, null);
            this._layoutFileMonitorId = this._layoutFileMonitor.connect('changed', (_m, _f, _o, eventType) => {
                if (eventType === Gio.FileMonitorEvent.CHANGES_DONE_HINT) {
                    this.persistenceManager.load();
                    this.widgetEngine.syncFromPersistence();
                }
            });
        } catch (_e) {
            this._layoutFileMonitor = null;
        }
    }

    stop() {
        if (this._layoutFileMonitor) {
            try {
                if (this._layoutFileMonitorId) {
                    this._layoutFileMonitor.disconnect(this._layoutFileMonitorId);
                }
                this._layoutFileMonitor.cancel();
            } catch (_e) {
                // Ignore
            }
            this._layoutFileMonitor = null;
        }

        for (const unwatch of this._unwatchers) {
            unwatch();
        }
        this._unwatchers = [];

        this.shortcutManager?.destroy();
        this.panelIndicator?.destroy();
        this.controlPill?.destroy();
        this.widgetEngine?.destroy();
        this.desktopController?.destroy();
        this.themeManager?.destroy();
        this.monitorManager?.destroy();
        this.persistenceManager?.destroy();
        this.settingsManager?.destroy();
        this.eventBus?.clear();

        logInfo('NexusApplication', 'Stopped Nexus Widgets');
    }
}
