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
        window.set_default_size(760, 620);
        window.set_search_enabled(true);

        const settings = this.getSettings();
        const persistence = new PersistenceManager();
        persistence.load();

        const layoutResult = buildLayoutPage({ window, persistence });

        window.add(buildOverviewPage({ settings, persistence }));
        window.add(buildLibraryPage({
            settings,
            persistence,
            onLayoutChanged: () => layoutResult.rebuild(),
        }));
        window.add(layoutResult.page);
        window.add(buildAppearancePage({ settings }));
        window.add(buildSettingsPage({ settings }));
        window.add(buildAboutPage({ metadata: this.metadata }));

        window.connect('close-request', () => {
            persistence.destroy();
            return false;
        });
    }
}
