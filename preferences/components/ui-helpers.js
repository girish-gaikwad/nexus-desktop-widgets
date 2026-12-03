import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import { resolveCustomGIcon } from '../../utils/icons.js';

export function applyScopedCss(cssProvider, css) {
    if (typeof cssProvider.load_from_string === 'function') {
        cssProvider.load_from_string(css);
    } else {
        cssProvider.load_from_data(css, -1);
    }
}

export function attachDisplayCss(cssProvider) {
    const display = Gdk.Display.get_default();
    if (display) {
        Gtk.StyleContext.add_provider_for_display(
            display,
            cssProvider,
            Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
        );
    }
}

export function createGtkIcon(name, pixelSize = 18) {
    const gicon = resolveCustomGIcon(name);
    if (gicon) {
        return new Gtk.Image({ gicon, pixel_size: pixelSize });
    }
    return new Gtk.Image({ icon_name: name, pixel_size: pixelSize });
}

export function createValueSliderRow({
    title,
    subtitle = '',
    value,
    lower,
    upper,
    step = 1,
    digits = 0,
    suffix = '',
    onChanged,
}) {
    const row = new Adw.ActionRow({ title, subtitle });

    const box = new Gtk.Box({
        orientation: Gtk.Orientation.HORIZONTAL,
        spacing: 10,
        valign: Gtk.Align.CENTER,
    });

    const formatVal = (v) => (digits > 0 ? `${v.toFixed(digits)}${suffix}` : `${Math.round(v)}${suffix}`);

    const valLbl = new Gtk.Label({
        label: formatVal(value),
        width_chars: 6,
        xalign: 1,
        css_classes: ['monospace', 'dim-label'],
    });

    const scale = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, lower, upper, step);
    scale.set_value(value);
    scale.set_draw_value(false);
    scale.set_size_request(160, -1);
    scale.set_valign(Gtk.Align.CENTER);

    scale.connect('value-changed', () => {
        const v = scale.get_value();
        valLbl.set_label(formatVal(v));
        if (onChanged) onChanged(digits > 0 ? Number(v.toFixed(digits)) : Math.round(v));
    });

    box.append(scale);
    box.append(valLbl);
    row.add_suffix(box);
    return { row, scale, valLbl };
}

export function createEmptyStatusPage(iconName, title, description) {
    const gicon = resolveCustomGIcon(iconName);
    const props = {
        title,
        description,
        vexpand: true,
    };
    if (gicon) {
        props.paintable = null;
        props.icon_name = 'view-grid-symbolic';
    } else {
        props.icon_name = iconName;
    }
    return new Adw.StatusPage(props);
}
