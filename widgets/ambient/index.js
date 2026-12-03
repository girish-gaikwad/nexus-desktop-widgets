import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { mixHex, parseHexColor } from '../../themes/tokens.js';
import { WidgetHeader } from '../ui/components.js';

export const ambientDefinition = {
    id: 'ambient',
    name: 'Ambient Scene',
    description: 'High-craft Cairo ambient visuals (Visualizer, Lava, Particles, Waves).',
    category: 'media',
    icon: 'sparkles',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 1, rowSpan: 1 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        scene: 'visualizer',
    },
    configSchema: {
        scene: { type: 'enum', label: 'Scene', options: ['visualizer', 'lava', 'particles', 'waves'] },
    },
    create(ctx) {
        let timerId = 0;
        let canvas = null;
        let phase = 0;
        let lastParams = null;

        const particles = Array.from({ length: 22 }, (_, i) => ({
            x: (i * 0.173) % 1,
            y: (i * 0.291) % 1,
            vx: ((i % 3) - 1) * 0.0028 + 0.0014,
            vy: -0.0022 - (i % 4) * 0.0011,
            r: 2.0 + (i % 4) * 1.4,
            alpha: 0.28 + (i % 5) * 0.12,
        }));

        const roundedBar = (cr, x, y, w, h, rad) => {
            const r = Math.min(rad, w / 2, h / 2);
            const deg = Math.PI / 180;
            cr.newSubPath();
            cr.arc(x + w - r, y + r, r, -90 * deg, 0);
            cr.arc(x + w - r, y + h - r, r, 0, 90 * deg);
            cr.arc(x + r, y + h - r, r, 90 * deg, 180 * deg);
            cr.arc(x + r, y + r, r, 180 * deg, 270 * deg);
            cr.closePath();
        };

        const paintScene = (area) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            try {
                const tokens = ctx.getTokens();
                const [ar, ag, ab] = parseHexColor(tokens.accent);
                const [r2, g2, b2] = parseHexColor(mixHex(tokens.accent, '#FFFFFF', 0.32));
                const scene = ctx.getSettings().scene || 'visualizer';

                cr.setOperator(Cairo.Operator.CLEAR);
                cr.paint();
                cr.setOperator(Cairo.Operator.OVER);

                if (scene === 'visualizer') {
                    const bars = Math.max(10, Math.min(30, Math.floor(w / 11)));
                    const gap = 3.5;
                    const barW = Math.max(3, (w - (bars - 1) * gap) / bars);
                    const grad = new Cairo.LinearGradient(0, 0, 0, h);
                    grad.addColorStopRGBA(0, r2 / 255, g2 / 255, b2 / 255, 0.96);
                    grad.addColorStopRGBA(1, ar / 255, ag / 255, ab / 255, 0.24);

                    for (let i = 0; i < bars; i++) {
                        const centerDist = 1 - Math.abs((i - (bars - 1) / 2) / (bars / 2));
                        const wave = 0.36 + 0.64 * Math.abs(Math.sin(phase * 1.45 + i * 0.45));
                        const barH = Math.max(8, h * 0.86 * (0.14 + 0.86 * centerDist * wave));
                        const x = i * (barW + gap);
                        const y = h - barH;
                        roundedBar(cr, x, y, barW, barH, barW / 2);
                        cr.setSource(grad);
                        cr.fill();
                    }
                } else if (scene === 'lava') {
                    for (let i = 0; i < 4; i++) {
                        const bx = w * (0.24 + 0.52 * (0.5 + 0.42 * Math.sin(phase * (0.65 + i * 0.18) + i * 1.7)));
                        const by = h * (0.5 + 0.30 * Math.cos(phase * (0.48 + i * 0.14) + i * 2.1));
                        const br = Math.min(w, h) * (0.22 + (i % 2) * 0.08);
                        const pat = new Cairo.RadialGradient(bx, by, 0, bx, by, br);
                        pat.addColorStopRGBA(0, r2 / 255, g2 / 255, b2 / 255, 0.54);
                        pat.addColorStopRGBA(0.6, ar / 255, ag / 255, ab / 255, 0.28);
                        pat.addColorStopRGBA(1, ar / 255, ag / 255, ab / 255, 0);
                        cr.setSource(pat);
                        cr.arc(bx, by, br, 0, Math.PI * 2);
                        cr.fill();
                    }
                } else if (scene === 'particles') {
                    for (const p of particles) {
                        p.x = (p.x + p.vx + 1) % 1;
                        p.y = (p.y + p.vy + 1) % 1;
                        const px = p.x * w;
                        const py = p.y * h;
                        const pat = new Cairo.RadialGradient(px, py, 0, px, py, p.r * 2.4);
                        pat.addColorStopRGBA(0, r2 / 255, g2 / 255, b2 / 255, p.alpha);
                        pat.addColorStopRGBA(1, ar / 255, ag / 255, ab / 255, 0);
                        cr.setSource(pat);
                        cr.arc(px, py, p.r * 2.4, 0, Math.PI * 2);
                        cr.fill();
                    }
                } else {
                    for (let layer = 0; layer < 3; layer++) {
                        const alpha = 0.24 + layer * 0.18;
                        cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, alpha);
                        cr.setLineWidth(2.2 - layer * 0.3);
                        cr.setLineCap(Cairo.LineCap.ROUND);
                        cr.moveTo(0, h * 0.5);
                        for (let x = 0; x <= w; x += 6) {
                            const y = h * (0.52 + 0.18 * Math.sin((x / w) * 5.2 + phase + layer * 1.15));
                            cr.lineTo(x, y);
                        }
                        cr.stroke();
                    }
                }
            } finally {
                if (typeof cr.$dispose === 'function') cr.$dispose();
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            if (sizeMode === 'expanded') {
                const { row } = WidgetHeader('sparkles', 'AMBIENT', tokens, {
                    badge: (settings.scene || 'visualizer').toUpperCase(),
                });
                ctx.contentBox.add_child(row);
            }

            canvas = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: sizeMode === 'expanded' ? 'margin-top: 8px;' : '',
            });
            canvas.connect('repaint', paintScene);
            ctx.contentBox.add_child(canvas);
            canvas.queue_repaint();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            if (ctx.services.settingsManager.getBoolean('reduced-motion')) {
                return;
            }
            // Capped at ~30fps (33ms) for low idle CPU
            timerId = ctx.tracker.addTimeout(GLib.PRIORITY_LOW, 34, () => {
                phase += 0.055;
                if (canvas) canvas.queue_repaint();
                return GLib.SOURCE_CONTINUE;
            });
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => { render(p); startTimer(); },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
