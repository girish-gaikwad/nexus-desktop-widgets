import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';
import { PersistenceManager } from './managers/persistence-manager.js';
import { buildOverviewPage } from './preferences/pages/overview-page.js';
import { buildLibraryPage } from './preferences/pages/library-page.js';
import { buildLayoutPage } from './preferences/pages/layout-page.js';
import { buildAppearancePage } from './preferences/pages/appearance-page.js';
import { buildSettingsPage } from './preferences/pages/settings-page.js';
import { buildAboutPage } from './preferences/pages/about-page.js';

export default class NexusDesktopWidgetsPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        window.set_default_size(780, 640);
        window.set_search_enabled(true);

        const settings = this.getSettings();
        const persistence = new PersistenceManager();
        persistence.load({
            currentAppearanceMode: settings.get_string('appearance-mode'),
        });

        let overviewResult = null;
        let libraryResult = null;
        let layoutResult = null;

        overviewResult = buildOverviewPage({ settings, persistence });
        libraryResult = buildLibraryPage({
            persistence,
            onLayoutChanged: () => {
                overviewResult?.rebuild();
                layoutResult?.rebuild();
            },
        });
        layoutResult = buildLayoutPage({
            window,
            persistence,
            onLayoutChanged: () => {
                overviewResult?.rebuild();
                libraryResult?.rebuild();
            },
        });
        const appearanceResult = buildAppearancePage({ settings });

        window.add(overviewResult.page);
        window.add(libraryResult.page);
        window.add(layoutResult.page);
        window.add(appearanceResult.page);
        window.add(buildSettingsPage({ settings }));
        window.add(buildAboutPage({ metadata: this.metadata }));

        window.connect('close-request', () => {
            overviewResult?.destroy?.();
            appearanceResult?.destroy?.();
            persistence.destroy();
            return false;
        });
    }
}
