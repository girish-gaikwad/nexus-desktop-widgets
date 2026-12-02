import Adw from 'gi://Adw';

export function buildAboutPage({ metadata }) {
    const page = new Adw.PreferencesPage({
        title: 'About',
        icon_name: 'help-about-symbolic',
    });

    const infoGroup = new Adw.PreferencesGroup({
        title: metadata.name || 'Nexus Widgets',
        description: metadata.description || '',
    });

    infoGroup.add(new Adw.ActionRow({
        title: 'Version',
        subtitle: `${metadata['version-name'] || '1.0.0'} (GNOME Shell ${(metadata['shell-version'] || []).join(', ')})`,
    }));
    infoGroup.add(new Adw.ActionRow({
        title: 'Extension UUID',
        subtitle: metadata.uuid,
    }));
    infoGroup.add(new Adw.ActionRow({
        title: 'License',
        subtitle: 'GNU General Public License v3.0 (GPL-3.0)',
    }));
    page.add(infoGroup);

    const creditsGroup = new Adw.PreferencesGroup({
        title: 'Open-Source Credits & References',
        description: 'Built with architectural and visual inspiration from:',
    });
    creditsGroup.add(new Adw.ActionRow({
        title: 'Grid Desktop',
        subtitle: 'github.com/pelach/grid-desktop (GPL-3.0) — Grid architecture & layout concepts',
    }));
    creditsGroup.add(new Adw.ActionRow({
        title: 'Desktop Widgets',
        subtitle: 'github.com/r3nhick/desktop-widgets (GPL-3.0) — Modular lifecycle, Liquid Glass & Tint concepts',
    }));
    page.add(creditsGroup);

    return page;
}
