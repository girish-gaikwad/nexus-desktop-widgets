import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { resolveCustomGIcon } from '../../utils/icons.js';
import { hexToRgba, parseHexColor } from '../../themes/tokens.js';

export function setEllipsize(label, mode = Pango.EllipsizeMode.END) {
    if (label?.clutter_text) {
        label.clutter_text.ellipsize = mode;
    }
    return label;
}

/**
 * Loads a custom SVG icon from `icons/` with graceful themed-icon fallback.
 */
export function loadIcon(name, size = 16, color = null) {
    const gicon = resolveCustomGIcon(name);
    const props = {
        icon_size: size,
    };
    if (gicon) {
        props.gicon = gicon;
    } else {
        props.icon_name = name;
    }
    if (color) {
        props.style = `color: ${color};`;
    }
    return new St.Icon(props);
}

export function setIconSource(iconActor, name) {
    if (!iconActor) return;
    const gicon = resolveCustomGIcon(name);
    if (gicon) {
        iconActor.gicon = gicon;
    } else {
        iconActor.icon_name = name;
    }
}

/**
 * Rounded tinted square or pill chip containing a weighted SVG glyph.
 */
export function IconChip(iconName, tokens, {
    size = 24,
    iconSize = null,
    color = null,
    bgColor = null,
    borderColor = null,
    circle = false,
} = {}) {
    const accent = color || tokens.accent;
    const glyphSize = iconSize || Math.max(11, Math.round(size * 0.56));
    const radius = circle ? 999 : (tokens.radii?.chip ?? 6);
    const bg = bgColor || hexToRgba(accent, tokens.isDark ? 0.16 : 0.13);
    const border = borderColor || hexToRgba(accent, tokens.isDark ? 0.26 : 0.22);

    return new St.Bin({
        width: size,
        height: size,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        style: `background-color: ${bg}; border: 1px solid ${border}; border-radius: ${radius}px;`,
        child: loadIcon(iconName, glyphSize, accent),
    });
}

/**
 * Standard widget header: IconChip + overline title + optional badge/actions.
 */
export function WidgetHeader(iconName, title, tokens, {
    actions = [],
    badge = null,
    badgeColor = null,
    accent = null,
    compact = false,
} = {}) {
    const sp = tokens.spacing || { sm: 6, xs: 4 };
    const overline = tokens.type?.overline || { size: 10, weight: 700, letterSpacing: 0.9, fontFamily: tokens.monoFamily };
    const accentHex = accent || tokens.accent;

    const row = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        style_class: 'nexus-w-header',
        y_align: Clutter.ActorAlign.CENTER,
        style: `spacing: ${sp.sm}px;`,
    }));

    let chip = null;
    if (iconName) {
        chip = IconChip(iconName, tokens, {
            size: compact ? 20 : 22,
            iconSize: compact ? 11 : 12,
            color: accentHex,
        });
        row.add_child(chip);
    }

    const titleLbl = setEllipsize(new St.Label({
        text: String(title || '').toUpperCase(),
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
        style: `font-family: "${overline.fontFamily}"; font-size: ${overline.size}px; font-weight: ${overline.weight}; letter-spacing: ${overline.letterSpacing}px; color: ${tokens.textSecondary};`,
    }));
    row.add_child(titleLbl);

    let badgeEl = null;
    if (badge) {
        badgeEl = Badge(badge, tokens, { color: badgeColor || accentHex });
        row.add_child(badgeEl);
    }

    for (const act of actions) {
        row.add_child(IconButton(act.icon, tokens, act.onClick, {
            size: 13,
            accent: Boolean(act.accent),
            accentColor: act.color || accentHex,
        }));
    }

    return { row, titleLbl, chip, badgeEl };
}

export function MetricBlock({
    value,
    unit = '',
    caption = '',
    tokens,
    accent = null,
    size = null,
    align = Clutter.ActorAlign.START,
} = {}) {
    const metricType = tokens.type?.metric || { size: 26, weight: 800, letterSpacing: -0.6, fontFamily: tokens.fontFamily };
    const fontSize = size || metricType.size;
    const sp = tokens.spacing || { xxs: 2, xs: 4 };

    const box = new St.BoxLayout(boxLayoutProps({
        vertical: true,
        x_align: align,
        style: `spacing: ${sp.xxs}px;`,
    }));

    const valRow = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        y_align: Clutter.ActorAlign.END,
        style: `spacing: ${sp.xs}px;`,
    }));

    const valueLbl = new St.Label({
        text: String(value ?? ''),
        style: `font-family: "${metricType.fontFamily}"; font-size: ${fontSize}px; font-weight: ${metricType.weight}; letter-spacing: ${metricType.letterSpacing}px; color: ${tokens.textPrimary};`,
    });
    valRow.add_child(valueLbl);

    let unitLbl = null;
    if (unit) {
        unitLbl = new St.Label({
            text: String(unit),
            style: `font-family: "${tokens.monoFamily}"; font-size: ${Math.max(10, Math.round(fontSize * 0.42))}px; font-weight: 700; color: ${accent || tokens.accent}; margin-bottom: ${Math.max(2, Math.round(fontSize * 0.12))}px;`,
        });
        valRow.add_child(unitLbl);
    }
    box.add_child(valRow);

    let captionLbl = null;
    if (caption) {
        captionLbl = setEllipsize(new St.Label({
            text: String(caption),
            style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
        }));
        box.add_child(captionLbl);
    }

    return { box, valueLbl, unitLbl, captionLbl };
}

export function StatPill(text, tokens, { icon = null, color = null, subtle = false } = {}) {
    const c = color || tokens.accent;
    const radius = tokens.radii?.chip ?? 6;
    const bg = subtle ? tokens.surfaceInset : hexToRgba(c, tokens.isDark ? 0.14 : 0.11);
    const border = subtle ? tokens.borderSubtle : hexToRgba(c, tokens.isDark ? 0.28 : 0.22);

    const row = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        y_align: Clutter.ActorAlign.CENTER,
        style: `background-color: ${bg}; border: 1px solid ${border}; border-radius: ${radius}px; padding: 2px 7px; spacing: 4px;`,
    }));

    if (icon) {
        row.add_child(loadIcon(icon, 11, c));
    }

    const label = new St.Label({
        text: String(text),
        y_align: Clutter.ActorAlign.CENTER,
        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${subtle ? tokens.textSecondary : c};`,
    });
    row.add_child(label);
    row._label = label;
    return row;
}

export function Badge(text, tokens, { color = null } = {}) {
    const c = color || tokens.accent;
    const radius = tokens.radii?.chip ?? 6;
    return new St.Label({
        text: String(text),
        y_align: Clutter.ActorAlign.CENTER,
        style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; letter-spacing: 0.4px; color: ${c}; background-color: ${hexToRgba(c, tokens.isDark ? 0.14 : 0.11)}; border: 1px solid ${hexToRgba(c, tokens.isDark ? 0.26 : 0.20)}; border-radius: ${radius}px; padding: 2px 6px;`,
    });
}

export function Divider(tokens, { vertical = false, margin = 4 } = {}) {
    const props = {
        x_expand: !vertical,
        y_expand: vertical,
        style: `background-color: ${tokens.borderSubtle}; margin: ${vertical ? `0 ${margin}px` : `${margin}px 0`};`,
    };
    if (vertical) {
        props.width = 1;
    } else {
        props.height = 1;
    }
    return new St.Widget(props);
}

export function SegmentedControl(items, activeId, tokens, onSelect) {
    const radius = tokens.radii?.control ?? 10;
    const bar = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        style: `background-color: ${tokens.surfaceInset}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${radius}px; padding: 2px; spacing: 2px;`,
    }));

    for (const item of items) {
        const isActive = item.id === activeId;
        const btn = new St.Button({
            can_focus: true,
            style: isActive
                ? `background-color: ${tokens.accentSoft}; border: 1px solid ${tokens.accentBorder}; border-radius: ${Math.max(4, radius - 2)}px; padding: 3px 10px;`
                : `background-color: transparent; border: 1px solid transparent; border-radius: ${Math.max(4, radius - 2)}px; padding: 3px 10px;`,
            child: new St.Label({
                text: item.label,
                style: `font-size: 10.5px; font-weight: ${isActive ? 700 : 600}; color: ${isActive ? tokens.accent : tokens.textMuted};`,
            }),
        });
        btn.connect('clicked', () => onSelect(item.id));
        bar.add_child(btn);
    }
    return bar;
}

export function ToggleDot(active, tokens, { size = 7, color = null, pulse = false } = {}) {
    const c = active ? (color || tokens.accent) : tokens.textMuted;
    const glow = active && pulse ? `box-shadow: 0 0 8px ${hexToRgba(c, 0.55)};` : '';
    return new St.Widget({
        width: size,
        height: size,
        y_align: Clutter.ActorAlign.CENTER,
        style: `background-color: ${c}; border-radius: 999px; ${glow}`,
    });
}

export function IconButton(iconName, tokens, onClick, {
    size = 14,
    accent = false,
    accentColor = null,
    filled = false,
    btnSize = 24,
} = {}) {
    const c = accent ? (accentColor || tokens.accent) : tokens.textSecondary;
    const radius = tokens.radii?.chip ?? 6;
    const bg = filled ? (accent ? tokens.accentSoft : tokens.surfaceRaised) : 'transparent';
    const border = filled ? `1px solid ${accent ? tokens.accentBorder : tokens.borderSubtle}` : '1px solid transparent';

    const btn = new St.Button({
        style_class: 'nexus-w-icon-btn',
        can_focus: true,
        width: btnSize,
        height: btnSize,
        style: `background-color: ${bg}; border: ${border}; border-radius: ${radius}px;`,
        child: loadIcon(iconName, size, c),
    });
    btn.connect('clicked', onClick);
    return btn;
}

/**
 * Soft radial accent glow orb placed in the background of a card via BinLayout.
 */
export function GlowOrb(accentHex, { size = 160, alpha = 0.14 } = {}) {
    const area = new St.DrawingArea({
        width: size,
        height: size,
        reactive: false,
    });
    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0) return;
        const cr = widget.get_context();
        if (!cr) return;
        try {
            const [r, g, b] = parseHexColor(accentHex);
            const cx = w / 2;
            const cy = h / 2;
            const rad = Math.min(cx, cy);
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);
            const pat = new Cairo.RadialGradient(cx, cy, 0, cx, cy, rad);
            pat.addColorStopRGBA(0, r / 255, g / 255, b / 255, alpha);
            pat.addColorStopRGBA(0.55, r / 255, g / 255, b / 255, alpha * 0.32);
            pat.addColorStopRGBA(1, r / 255, g / 255, b / 255, 0);
            cr.setSource(pat);
            cr.arc(cx, cy, rad, 0, Math.PI * 2);
            cr.fill();
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });
    return area;
}

export const AccentBlob = GlowOrb;

export function EmptyState(iconName, title, hint, tokens, { accent = null } = {}) {
    const c = accent || tokens.accent;
    const sp = tokens.spacing || { xs: 4, md: 8 };
    const box = new St.BoxLayout(boxLayoutProps({
        vertical: true,
        x_expand: true,
        y_expand: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        style: `spacing: ${sp.xs}px; padding: ${sp.md}px;`,
    }));

    box.add_child(IconChip(iconName, tokens, { size: 38, iconSize: 20, color: c }));
    box.add_child(setEllipsize(new St.Label({
        text: title,
        x_align: Clutter.ActorAlign.CENTER,
        style: `font-size: 12.5px; font-weight: 700; color: ${tokens.textPrimary}; margin-top: 4px;`,
    })));
    if (hint) {
        box.add_child(setEllipsize(new St.Label({
            text: hint,
            x_align: Clutter.ActorAlign.CENTER,
            style: `font-size: 11px; color: ${tokens.textMuted};`,
        })));
    }
    return box;
}

/**
 * Compact unavailable widget state (icon, title, explanation, single action).
 */
export function UnavailableState({
    icon = 'shield',
    title = 'Unavailable',
    reason = '',
    actionLabel = null,
    onAction = null,
}, tokens) {
    const box = new St.BoxLayout(boxLayoutProps({
        vertical: true,
        x_expand: true,
        y_expand: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        style: 'spacing: 6px; padding: 6px;',
    }));

    box.add_child(IconChip(icon, tokens, { size: 32, iconSize: 16, color: tokens.textSecondary }));
    box.add_child(setEllipsize(new St.Label({
        text: title,
        x_align: Clutter.ActorAlign.CENTER,
        style: `font-size: 13px; font-weight: 500; color: ${tokens.text};`,
    })));
    if (reason) {
        box.add_child(setEllipsize(new St.Label({
            text: reason,
            x_align: Clutter.ActorAlign.CENTER,
            style: `font-size: 12px; color: ${tokens.textSecondary};`,
        })));
    }
    if (actionLabel && typeof onAction === 'function') {
        const btn = new St.Button({
            can_focus: true,
            x_align: Clutter.ActorAlign.CENTER,
            style: `background-color: ${tokens.surfaceInset}; color: ${tokens.text}; border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 500; margin-top: 2px;`,
            child: new St.Label({ text: actionLabel }),
        });
        btn.connect('clicked', onAction);
        box.add_child(btn);
    }
    return box;
}
