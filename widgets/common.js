import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../utils/compatibility.js';
import { parseHexColor } from '../themes/tokens.js';

export function setEllipsize(label, mode = Pango.EllipsizeMode.END) {
    if (label?.clutter_text) {
        label.clutter_text.ellipsize = mode;
    }
    return label;
}

export function createHeader(iconName, title, tokens, rightActions = [], badgeText = null) {
    const row = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        style_class: 'nexus-w-header',
        y_align: Clutter.ActorAlign.CENTER,
        style: 'spacing: 6px;',
    }));

    if (iconName) {
        row.add_child(new St.Icon({
            icon_name: iconName,
            icon_size: 14,
            style: `color: ${tokens.accent};`,
        }));
    }

    const titleLbl = setEllipsize(new St.Label({
        text: title,
        style: `font-size: 11px; font-weight: 700; letter-spacing: 0.6px; color: ${tokens.textSecondary};`,
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
    }));
    row.add_child(titleLbl);

    if (badgeText) {
        row.add_child(createStatusPill(badgeText, tokens));
    }

    for (const act of rightActions) {
        row.add_child(createIconButton(act.icon, tokens, act.onClick, { size: 13 }));
    }

    return { row, titleLbl };
}

export function createStatusPill(text, tokens, color = null) {
    const c = color || tokens.accent;
    return new St.Label({
        text,
        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${c}; background-color: ${tokens.elevatedBg}; border: 1px solid ${tokens.borderSubtle}; border-radius: 6px; padding: 2px 6px;`,
        y_align: Clutter.ActorAlign.CENTER,
    });
}

export function createMonoMeta(text, tokens, size = 10) {
    return setEllipsize(new St.Label({
        text,
        style: `font-family: "${tokens.monoFamily}"; font-size: ${size}px; color: ${tokens.textMuted};`,
    }));
}

export function createIconButton(iconName, tokens, onClick, { size = 14, accent = false } = {}) {
    const btn = new St.Button({
        style_class: 'nexus-w-icon-btn',
        can_focus: true,
        child: new St.Icon({
            icon_name: iconName,
            icon_size: size,
            style: `color: ${accent ? tokens.accent : tokens.textSecondary};`,
        }),
    });
    btn.connect('clicked', onClick);
    return btn;
}

export function createProgressBar(percent, tokens, height = 5, color = null) {
    const barColor = color || tokens.accent;
    const track = new St.Widget({
        style: `background-color: rgba(255,255,255,0.09); border-radius: ${height}px; height: ${height}px;`,
        x_expand: true,
        layout_manager: new Clutter.BinLayout(),
    });
    const fill = new St.Widget({
        style: `background-color: ${barColor}; border-radius: ${height}px; height: ${height}px;`,
        x_align: Clutter.ActorAlign.START,
    });
    track.add_child(fill);

    const setPercent = (pct) => {
        const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
        const w = Math.max(0, Math.round((track.width || 160) * (clamped / 100)));
        fill.set_width(w);
    };

    track.connect('notify::width', () => {
        if (track._lastPct !== undefined) {
            setPercent(track._lastPct);
        }
    });

    return {
        track,
        fill,
        update(pct, nextColor = null) {
            track._lastPct = pct;
            if (nextColor) {
                fill.set_style(`background-color: ${nextColor}; border-radius: ${height}px; height: ${height}px;`);
            }
            setPercent(pct);
        },
    };
}

export function createSparkline(samples, tokens, { color = null, fillAlpha = 0.16, height = 42 } = {}) {
    const hex = color || tokens.accent;
    const area = new St.DrawingArea({
        x_expand: true,
        y_expand: true,
        style: `min-height: ${height}px;`,
    });

    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0) return;
        const cr = widget.get_context();
        if (!cr) return;

        const [r, g, b] = parseHexColor(hex);
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.setOperator(Cairo.Operator.OVER);

        const step = w / Math.max(1, samples.length - 1);
        cr.moveTo(0, h);
        samples.forEach((val, idx) => {
            const x = idx * step;
            const y = h - (Math.max(0, Math.min(100, val)) / 100) * (h - 4) - 2;
            cr.lineTo(x, y);
        });
        cr.lineTo(w, h);
        cr.closePath();
        cr.setSourceRGBA(r / 255, g / 255, b / 255, fillAlpha);
        cr.fill();

        cr.setLineWidth(1.8);
        cr.setSourceRGBA(r / 255, g / 255, b / 255, 0.92);
        samples.forEach((val, idx) => {
            const x = idx * step;
            const y = h - (Math.max(0, Math.min(100, val)) / 100) * (h - 4) - 2;
            if (idx === 0) cr.moveTo(x, y);
            else cr.lineTo(x, y);
        });
        cr.stroke();
    });

    return area;
}

export function createCircularProgress(getFraction, tokens, { size = 84, lineWidth = 5, color = null } = {}) {
    const hex = color || tokens.accent;
    const area = new St.DrawingArea({
        width: size,
        height: size,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });

    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0) return;
        const cr = widget.get_context();
        if (!cr) return;

        const [r, g, b] = parseHexColor(hex);
        const cx = w / 2;
        const cy = h / 2;
        const radius = Math.min(cx, cy) - lineWidth;
        const frac = Math.max(0, Math.min(1, Number(getFraction()) || 0));

        cr.setOperator(Cairo.Operator.CLEAR);
        cr.paint();
        cr.setOperator(Cairo.Operator.OVER);

        cr.setLineWidth(lineWidth);
        cr.setLineCap(Cairo.LineCap.ROUND);

        cr.setSourceRGBA(1, 1, 1, 0.10);
        cr.arc(cx, cy, radius, 0, Math.PI * 2);
        cr.stroke();

        if (frac > 0.005) {
            cr.setSourceRGBA(r / 255, g / 255, b / 255, 0.95);
            cr.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
            cr.stroke();
        }
    });

    return area;
}

export function createEmptyState(iconName, title, subtitle, tokens) {
    const box = new St.BoxLayout(boxLayoutProps({
        vertical: true,
        x_expand: true,
        y_expand: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
        style: 'spacing: 4px;',
    }));
    box.add_child(new St.Icon({
        icon_name: iconName,
        icon_size: 24,
        style: `color: ${tokens.accent}; margin-bottom: 2px;`,
    }));
    box.add_child(setEllipsize(new St.Label({
        text: title,
        style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
        x_align: Clutter.ActorAlign.CENTER,
    })));
    if (subtitle) {
        box.add_child(setEllipsize(new St.Label({
            text: subtitle,
            style: `font-size: 11px; color: ${tokens.textMuted};`,
            x_align: Clutter.ActorAlign.CENTER,
        })));
    }
    return box;
}
