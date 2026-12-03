import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import { ACCENT_SWATCHES, resolveAccentSwatch } from '../../themes/presets/index.js';
import { applyScopedCss, attachDisplayCss } from '../components/ui-helpers.js';

export function buildAppearancePage({ settings }) {
    const page = new Adw.PreferencesPage({
        title: 'Appearance',
        icon_name: 'applications-graphics-symbolic',
    });

    const cssProvider = new Gtk.CssProvider();
    attachDisplayCss(cssProvider);

    const swatchCss = ACCENT_SWATCHES.map((s) => `
        .nexus-accent-swatch-${s.id} {
            background-color: ${s.light};
            border-radius: 999px;
            min-width: 26px;
            min-height: 26px;
            border: 2px solid transparent;
        }
        .nexus-accent-swatch-active-${s.id} {
            box-shadow: 0 0 0 2px @window_bg_color, 0 0 0 4px @window_fg_color;
        }
    `).join('\n');
    applyScopedCss(cssProvider, swatchCss);

    const modeGroup = new Adw.PreferencesGroup({
        title: 'Theme',
        description: 'Choose Light, Dark, or follow the system color scheme.',
    });

    const modeRow = new Adw.ActionRow({
        title: 'Appearance',
        subtitle: 'Applies to all desktop widget cards and controls',
    });

    const modeBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        valign: Gtk.Align.CENTER,
        css_classes: ['linked'],
    });

    const modes = [
        { id: 'light', label: 'Light' },
        { id: 'dark', label: 'Dark' },
        { id: 'system', label: 'System' },
    ];
    const modeBtns = new Map();

    const syncModes = () => {
        const currentMode = settings.get_string('appearance-mode');
        const effective = ['light', 'dark'].includes(currentMode) ? currentMode : 'system';
        for (const [id, btn] of modeBtns.entries()) {
            if (btn.active !== (id === effective)) {
                btn.active = id === effective;
            }
        }
    };

    for (const m of modes) {
        const btn = new Gtk.ToggleButton({ label: m.label });
        btn.connect('toggled', () => {
            if (!btn.active) {
                const cur = settings.get_string('appearance-mode');
                const eff = ['light', 'dark'].includes(cur) ? cur : 'system';
                if (eff === m.id) btn.active = true;
                return;
            }
            settings.set_string('appearance-mode', m.id);
            for (const [id, other] of modeBtns.entries()) {
                if (id !== m.id) other.active = false;
            }
        });
        modeBtns.set(m.id, btn);
        modeBox.append(btn);
    }

    syncModes();
    modeRow.add_suffix(modeBox);
    modeGroup.add(modeRow);
    page.add(modeGroup);

    const accentGroup = new Adw.PreferencesGroup({
        title: 'Accent Color',
        description: 'Curated highlight palette used across accent cards and active states.',
    });

    const accentRow = new Adw.ActionRow({
        title: 'Accent Swatch',
    });

    const swatchBox = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 8,
        valign: Gtk.Align.CENTER,
    });

    const swatchButtons = new Map();

    const syncSwatches = () => {
        const activeSwatch = resolveAccentSwatch(settings.get_string('accent-color'));
        for (const s of ACCENT_SWATCHES) {
            const b = swatchButtons.get(s.id);
            if (!b) continue;
            if (s.id === activeSwatch.id) {
                b.add_css_class(`nexus-accent-swatch-active-${s.id}`);
            } else {
                b.remove_css_class(`nexus-accent-swatch-active-${s.id}`);
            }
        }
    };

    for (const s of ACCENT_SWATCHES) {
        const dot = new Gtk.Box();
        dot.add_css_class(`nexus-accent-swatch-${s.id}`);

        const btn = new Gtk.Button({
            child: dot,
            tooltip_text: s.name,
            css_classes: ['flat', 'circular'],
        });
        btn.connect('clicked', () => {
            settings.set_string('accent-color', s.id);
            syncSwatches();
        });
        swatchButtons.set(s.id, dot);
        swatchBox.append(btn);
    }

    syncSwatches();
    accentRow.add_suffix(swatchBox);
    accentGroup.add(accentRow);
    page.add(accentGroup);

    const modeSig = settings.connect('changed::appearance-mode', syncModes);
    const accentSig = settings.connect('changed::accent-color', syncSwatches);

    return {
        page,
        destroy: () => {
            if (modeSig) settings.disconnect(modeSig);
            if (accentSig) settings.disconnect(accentSig);
        },
    };
}
