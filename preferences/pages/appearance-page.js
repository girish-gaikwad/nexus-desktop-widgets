import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import { THEME_LIST, getThemePreset } from '../../themes/presets/index.js';
import { resolveThemeTokens } from '../../themes/tokens.js';

export function buildAppearancePage({ settings }) {
    const page = new Adw.PreferencesPage({
        title: 'Appearance',
        icon_name: 'applications-graphics-symbolic',
    });

    // Live Preview Group
    const previewGroup = new Adw.PreferencesGroup({
        title: 'Theme Preview',
    });

    const previewCard = new Gtk.Box({
        orientation: Gtk.Orientation.VERTICAL,
        spacing: 6,
        margin_top: 6,
        margin_bottom: 6,
    });
    const previewTitle = new Gtk.Label({
        label: 'Nexus Widgets — Sample Card',
        xalign: 0,
    });
    const previewSub = new Gtk.Label({
        label: 'System telemetry, typography, and accent preview',
        xalign: 0,
    });
    const previewAccent = new Gtk.Label({
        label: '● Accent Indicator',
        xalign: 0,
    });
    previewCard.append(previewTitle);
    previewCard.append(previewSub);
    previewCard.append(previewAccent);

    const cssProvider = new Gtk.CssProvider();
    previewCard.get_style_context().add_provider(cssProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    previewTitle.get_style_context().add_provider(cssProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    previewSub.get_style_context().add_provider(cssProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    previewAccent.get_style_context().add_provider(cssProvider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);

    const updatePreview = () => {
        const preset = getThemePreset(settings.get_string('active-theme'));
        const mode = settings.get_string('appearance-mode');
        const isDark = mode !== 'light';
        const tokens = resolveThemeTokens({
            preset,
            isDark,
            globalTokens: {
                opacity: settings.get_double('global-opacity'),
                radius: settings.get_int('global-radius'),
                accentColor: settings.get_string('accent-color'),
                fontFamily: settings.get_string('font-family'),
            },
            tintEnabled: settings.get_boolean('tint-enabled'),
            tintColor: settings.get_string('tint-color'),
            glassMode: settings.get_string('glass-mode'),
        });

        previewCard.set_name('nexus-preview-card');
        previewTitle.set_name('nexus-preview-title');
        previewSub.set_name('nexus-preview-sub');
        previewAccent.set_name('nexus-preview-accent');

        cssProvider.load_from_data(`
            #nexus-preview-card {
                background-color: ${tokens.surfaceBg};
                border: ${tokens.borderWidth}px solid ${tokens.borderColor};
                border-radius: ${tokens.radius}px;
                padding: 16px;
            }
            #nexus-preview-title {
                color: ${tokens.textPrimary};
                font-weight: 700;
                font-size: 14px;
            }
            #nexus-preview-sub {
                color: ${tokens.textMuted};
                font-size: 12px;
            }
            #nexus-preview-accent {
                color: ${tokens.accent};
                font-weight: 700;
                font-size: 12px;
            }
        `, -1);
    };

    previewGroup.add(previewCard);
    page.add(previewGroup);

    // Theme Selection Group
    const themeGroup = new Adw.PreferencesGroup({
        title: 'Theme & Appearance',
    });

    const themeNames = THEME_LIST.map(t => t.name);
    const themeIds = THEME_LIST.map(t => t.id);
    const themeCombo = new Adw.ComboRow({
        title: 'Global Theme',
        subtitle: 'Switch between Nexus Original, reference-inspired themes, and 5 visual flavors',
        model: Gtk.StringList.new(themeNames),
        selected: Math.max(0, themeIds.indexOf(settings.get_string('active-theme'))),
    });
    themeCombo.connect('notify::selected', () => {
        settings.set_string('active-theme', themeIds[themeCombo.selected]);
        updatePreview();
    });
    themeGroup.add(themeCombo);

    const modes = ['system', 'light', 'dark', 'auto'];
    const modeLabels = ['Follow System', 'Force Light', 'Force Dark', 'Automatic (Time-Based)'];
    const modeCombo = new Adw.ComboRow({
        title: 'Appearance Mode',
        model: Gtk.StringList.new(modeLabels),
        selected: Math.max(0, modes.indexOf(settings.get_string('appearance-mode'))),
    });
    modeCombo.connect('notify::selected', () => {
        settings.set_string('appearance-mode', modes[modeCombo.selected]);
        updatePreview();
    });
    themeGroup.add(modeCombo);

    const glassModes = ['clear', 'regular', 'frosted'];
    const glassLabels = ['Clear Glass', 'Regular Glass', 'Frosted Glass'];
    const glassCombo = new Adw.ComboRow({
        title: 'Liquid Glass Style',
        subtitle: 'Applies when a glass theme is active',
        model: Gtk.StringList.new(glassLabels),
        selected: Math.max(0, glassModes.indexOf(settings.get_string('glass-mode'))),
    });
    glassCombo.connect('notify::selected', () => {
        settings.set_string('glass-mode', glassModes[glassCombo.selected]);
        updatePreview();
    });
    themeGroup.add(glassCombo);

    page.add(themeGroup);

    // Tokens & Tint Group
    const tokenGroup = new Adw.PreferencesGroup({
        title: 'Global Tokens & Tint',
    });

    const opacityRow = new Adw.SpinRow({
        title: 'Surface Opacity',
        digits: 2,
        adjustment: new Gtk.Adjustment({
            value: settings.get_double('global-opacity'),
            lower: 0.2,
            upper: 1.0,
            step_increment: 0.05,
        }),
    });
    opacityRow.connect('notify::value', () => {
        settings.set_double('global-opacity', opacityRow.value);
        updatePreview();
    });
    tokenGroup.add(opacityRow);

    const radiusRow = new Adw.SpinRow({
        title: 'Corner Radius (px)',
        adjustment: new Gtk.Adjustment({
            value: settings.get_int('global-radius'),
            lower: 0,
            upper: 32,
            step_increment: 1,
        }),
    });
    radiusRow.connect('notify::value', () => {
        settings.set_int('global-radius', Math.round(radiusRow.value));
        updatePreview();
    });
    tokenGroup.add(radiusRow);

    const tintSwitch = new Adw.SwitchRow({
        title: 'Tint Mode',
        subtitle: 'Render widgets in a unified monochrome tint',
    });
    settings.bind('tint-enabled', tintSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
    tintSwitch.connect('notify::active', updatePreview);
    tokenGroup.add(tintSwitch);

    const tintColorRow = new Adw.ActionRow({
        title: 'Tint Color',
    });
    const rgba = new Gdk.RGBA();
    rgba.parse(settings.get_string('tint-color') || '#82B88A');
    const colorBtn = new Gtk.ColorButton({ rgba, valign: Gtk.Align.CENTER });
    colorBtn.connect('color-set', () => {
        const c = colorBtn.get_rgba();
        const hex = `#${[c.red, c.green, c.blue].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
        settings.set_string('tint-color', hex);
        updatePreview();
    });
    tintColorRow.add_suffix(colorBtn);
    tokenGroup.add(tintColorRow);

    page.add(tokenGroup);
    updatePreview();
    return page;
}
