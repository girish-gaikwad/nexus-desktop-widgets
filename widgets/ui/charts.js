import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { mixHex, parseHexColor } from '../../themes/tokens.js';

function easeOutCubic(t) {
    const inv = 1 - Math.max(0, Math.min(1, t));
    return 1 - inv * inv * inv;
}

/**
 * Creates a smooth numeric tween controller backed by a widget's ResourceTracker.
 */
export function createValueTween({
    initial = 0,
    tracker = null,
    reducedMotion = false,
    durationMs = 220,
    onUpdate,
}) {
    let current = Number(initial) || 0;
    let target = current;
    let timerId = 0;

    const stop = () => {
        if (timerId && tracker) {
            tracker.removeTimer(timerId);
            timerId = 0;
        }
    };

    const set = (nextValue) => {
        const next = Number(nextValue) || 0;
        if (reducedMotion || !tracker || Math.abs(next - current) < 0.002) {
            stop();
            current = next;
            target = next;
            if (onUpdate) onUpdate(current);
            return;
        }
        stop();
        const startVal = current;
        target = next;
        const startUs = GLib.get_monotonic_time();
        const durUs = durationMs * 1000;

        timerId = tracker.addTimeout(GLib.PRIORITY_DEFAULT_IDLE, 16, () => {
            const elapsed = GLib.get_monotonic_time() - startUs;
            const progress = Math.min(1, elapsed / durUs);
            current = startVal + (target - startVal) * easeOutCubic(progress);
            if (onUpdate) onUpdate(current);
            if (progress >= 1) {
                timerId = 0;
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        });
    };

    return {
        get value() { return current; },
        set,
        stop,
    };
}

/**
 * Cairo RingGauge with track, gradient stroke, rounded caps, and soft head glow.
 */
export function RingGauge(getFraction, tokens, {
    size = 84,
    lineWidth = 5.5,
    color = null,
    secondaryColor = null,
    trackAlpha = null,
} = {}) {
    const primaryHex = color || tokens.accent;
    const endHex = secondaryColor || mixHex(primaryHex, '#FFFFFF', tokens.isDark ? 0.24 : 0.08);
    const [r1, g1, b1] = parseHexColor(primaryHex);
    const [r2, g2, b2] = parseHexColor(endHex);
    const tAlpha = trackAlpha ?? (tokens.isDark ? 0.10 : 0.11);
    const trackRgb = tokens.isDark ? 1 : 0.1;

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

        try {
            const cx = w / 2;
            const cy = h / 2;
            const radius = Math.max(4, Math.min(cx, cy) - lineWidth - 1);
            const frac = Math.max(0, Math.min(1, Number(getFraction()) || 0));

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            cr.setLineWidth(lineWidth);
            cr.setLineCap(Cairo.LineCap.ROUND);

            cr.setSourceRGBA(trackRgb, trackRgb, trackRgb, tAlpha);
            cr.arc(cx, cy, radius, 0, Math.PI * 2);
            cr.stroke();

            if (frac > 0.004) {
                const startAng = -Math.PI / 2;
                const endAng = startAng + frac * Math.PI * 2;

                // Subtle ambient glow under stroke
                cr.setLineWidth(lineWidth + 3);
                cr.setSourceRGBA(r1 / 255, g1 / 255, b1 / 255, 0.18);
                cr.arc(cx, cy, radius, startAng, endAng);
                cr.stroke();

                const grad = new Cairo.LinearGradient(0, 0, w, h);
                grad.addColorStopRGBA(0, r1 / 255, g1 / 255, b1 / 255, 0.96);
                grad.addColorStopRGBA(1, r2 / 255, g2 / 255, b2 / 255, 0.98);
                cr.setLineWidth(lineWidth);
                cr.setSource(grad);
                cr.arc(cx, cy, radius, startAng, endAng);
                cr.stroke();
            }
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });

    return area;
}

/**
 * Cairo 240-degree ArcGauge (ideal for GPU/CPU/RPM style telemetry).
 */
export function ArcGauge(getFraction, tokens, {
    size = 86,
    lineWidth = 6,
    color = null,
} = {}) {
    const primaryHex = color || tokens.accent;
    const endHex = mixHex(primaryHex, '#FFFFFF', tokens.isDark ? 0.22 : 0.1);
    const [r1, g1, b1] = parseHexColor(primaryHex);
    const [r2, g2, b2] = parseHexColor(endHex);
    const trackRgb = tokens.isDark ? 1 : 0.1;

    const area = new St.DrawingArea({
        width: size,
        height: size,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });

    const startAng = (150 * Math.PI) / 180;
    const sweepTotal = (240 * Math.PI) / 180;

    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0) return;
        const cr = widget.get_context();
        if (!cr) return;

        try {
            const cx = w / 2;
            const cy = h / 2 + 2;
            const radius = Math.max(4, Math.min(cx, cy) - lineWidth);
            const frac = Math.max(0, Math.min(1, Number(getFraction()) || 0));

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineWidth(lineWidth);
            cr.setSourceRGBA(trackRgb, trackRgb, trackRgb, tokens.isDark ? 0.11 : 0.12);
            cr.arc(cx, cy, radius, startAng, startAng + sweepTotal);
            cr.stroke();

            if (frac > 0.004) {
                const endAng = startAng + frac * sweepTotal;
                cr.setLineWidth(lineWidth + 3);
                cr.setSourceRGBA(r1 / 255, g1 / 255, b1 / 255, 0.18);
                cr.arc(cx, cy, radius, startAng, endAng);
                cr.stroke();

                const grad = new Cairo.LinearGradient(0, h, w, 0);
                grad.addColorStopRGBA(0, r1 / 255, g1 / 255, b1 / 255, 0.94);
                grad.addColorStopRGBA(1, r2 / 255, g2 / 255, b2 / 255, 0.98);
                cr.setLineWidth(lineWidth);
                cr.setSource(grad);
                cr.arc(cx, cy, radius, startAng, endAng);
                cr.stroke();
            }
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });

    return area;
}

/**
 * Cairo Sparkline with smooth Catmull-Rom-like quadratic curve, gradient area fill,
 * and glowing live endpoint dot.
 */
export function Sparkline(samples, tokens, {
    color = null,
    fillAlpha = 0.24,
    height = 42,
    showDot = true,
} = {}) {
    const hex = color || tokens.accent;
    const [r, g, b] = parseHexColor(hex);
    const area = new St.DrawingArea({
        x_expand: true,
        y_expand: true,
        style: `min-height: ${height}px;`,
    });

    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0 || !samples || samples.length < 2) return;
        const cr = widget.get_context();
        if (!cr) return;

        try {
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            const padY = 4;
            const usableH = Math.max(4, h - padY * 2);
            const step = w / Math.max(1, samples.length - 1);

            const yFor = (val) => h - padY - (Math.max(0, Math.min(100, val)) / 100) * usableH;

            // Area path
            cr.moveTo(0, h);
            cr.lineTo(0, yFor(samples[0]));
            for (let i = 1; i < samples.length; i++) {
                const px = (i - 1) * step;
                const py = yFor(samples[i - 1]);
                const nx = i * step;
                const ny = yFor(samples[i]);
                const mx = (px + nx) / 2;
                cr.curveTo(mx, py, mx, ny, nx, ny);
            }
            cr.lineTo(w, h);
            cr.closePath();

            const fillGrad = new Cairo.LinearGradient(0, 0, 0, h);
            fillGrad.addColorStopRGBA(0, r / 255, g / 255, b / 255, fillAlpha);
            fillGrad.addColorStopRGBA(1, r / 255, g / 255, b / 255, 0.01);
            cr.setSource(fillGrad);
            cr.fill();

            // Stroke path
            cr.setLineWidth(1.85);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineJoin(Cairo.LineJoin.ROUND);
            cr.setSourceRGBA(r / 255, g / 255, b / 255, 0.94);
            cr.moveTo(0, yFor(samples[0]));
            for (let i = 1; i < samples.length; i++) {
                const px = (i - 1) * step;
                const py = yFor(samples[i - 1]);
                const nx = i * step;
                const ny = yFor(samples[i]);
                const mx = (px + nx) / 2;
                cr.curveTo(mx, py, mx, ny, nx, ny);
            }
            cr.stroke();

            if (showDot) {
                const lastY = yFor(samples[samples.length - 1]);
                const lastX = Math.max(3, w - 3);
                cr.setSourceRGBA(r / 255, g / 255, b / 255, 0.28);
                cr.arc(lastX, lastY, 4.5, 0, Math.PI * 2);
                cr.fill();
                cr.setSourceRGBA(r / 255, g / 255, b / 255, 1.0);
                cr.arc(lastX, lastY, 2.2, 0, Math.PI * 2);
                cr.fill();
            }
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });

    return area;
}

/**
 * Cairo BarMeter with gradient fill, rounded ends, and optional tweening.
 */
export function BarMeter(percent, tokens, {
    height = 6,
    color = null,
    tracker = null,
    reducedMotion = false,
} = {}) {
    let activeHex = color || tokens.accent;
    let currentPct = Math.max(0, Math.min(100, Number(percent) || 0));
    const trackRgb = tokens.isDark ? 1 : 0.1;
    const trackAlpha = tokens.isDark ? 0.10 : 0.11;

    const area = new St.DrawingArea({
        x_expand: true,
        height,
        style: `min-height: ${height}px;`,
    });

    const drawRoundedPill = (cr, x, y, w, h) => {
        const rad = Math.min(h / 2, w / 2);
        const deg = Math.PI / 180;
        cr.newSubPath();
        cr.arc(x + w - rad, y + rad, rad, -90 * deg, 0);
        cr.arc(x + w - rad, y + h - rad, rad, 0, 90 * deg);
        cr.arc(x + rad, y + h - rad, rad, 90 * deg, 180 * deg);
        cr.arc(x + rad, y + rad, rad, 180 * deg, 270 * deg);
        cr.closePath();
    };

    area.connect('repaint', (widget) => {
        const [w, h] = widget.get_surface_size();
        if (w <= 0 || h <= 0) return;
        const cr = widget.get_context();
        if (!cr) return;

        try {
            const [r, g, b] = parseHexColor(activeHex);
            const endHex = mixHex(activeHex, '#FFFFFF', tokens.isDark ? 0.22 : 0.08);
            const [r2, g2, b2] = parseHexColor(endHex);

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            drawRoundedPill(cr, 0, 0, w, h);
            cr.setSourceRGBA(trackRgb, trackRgb, trackRgb, trackAlpha);
            cr.fill();

            const fillW = Math.round((w * currentPct) / 100);
            if (fillW >= h) {
                drawRoundedPill(cr, 0, 0, fillW, h);
                const grad = new Cairo.LinearGradient(0, 0, fillW, 0);
                grad.addColorStopRGBA(0, r / 255, g / 255, b / 255, 0.92);
                grad.addColorStopRGBA(1, r2 / 255, g2 / 255, b2 / 255, 0.98);
                cr.setSource(grad);
                cr.fill();
            } else if (fillW > 0) {
                cr.setSourceRGBA(r / 255, g / 255, b / 255, 0.95);
                cr.arc(h / 2, h / 2, Math.max(1, fillW / 2), 0, Math.PI * 2);
                cr.fill();
            }
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });

    const tween = createValueTween({
        initial: currentPct,
        tracker,
        reducedMotion,
        durationMs: 200,
        onUpdate: (v) => {
            currentPct = Math.max(0, Math.min(100, v));
            area.queue_repaint();
        },
    });

    return {
        track: area,
        actor: area,
        update(nextPct, nextColor = null) {
            if (nextColor) activeHex = nextColor;
            tween.set(Math.max(0, Math.min(100, Number(nextPct) || 0)));
        },
        destroy: () => tween.stop(),
    };
}

/**
 * Cairo MiniBarChart (rounded vertical bars with gradient tops).
 */
export function MiniBarChart(getValues, tokens, {
    color = null,
    height = 44,
    gap = 3,
} = {}) {
    const hex = color || tokens.accent;
    const [r, g, b] = parseHexColor(hex);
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

        try {
            const values = getValues() || [];
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);
            if (values.length === 0) return;

            const n = values.length;
            const bw = Math.max(2, (w - (n - 1) * gap) / n);
            const grad = new Cairo.LinearGradient(0, 0, 0, h);
            grad.addColorStopRGBA(0, r / 255, g / 255, b / 255, 0.96);
            grad.addColorStopRGBA(1, r / 255, g / 255, b / 255, 0.34);

            for (let i = 0; i < n; i++) {
                const frac = Math.max(0.06, Math.min(1, Number(values[i]) || 0));
                const bh = Math.max(3, h * frac);
                const x = i * (bw + gap);
                const y = h - bh;
                const rad = Math.min(bw / 2, 3);
                const deg = Math.PI / 180;
                cr.newSubPath();
                cr.arc(x + bw - rad, y + rad, rad, -90 * deg, 0);
                cr.arc(x + bw - rad, y + bh - rad, rad, 0, 90 * deg);
                cr.arc(x + rad, y + bh - rad, rad, 90 * deg, 180 * deg);
                cr.arc(x + rad, y + rad, rad, 180 * deg, 270 * deg);
                cr.closePath();
                cr.setSource(grad);
                cr.fill();
            }
        } finally {
            if (typeof cr.$dispose === 'function') cr.$dispose();
        }
    });

    return area;
}
