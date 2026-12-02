import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import { createHeader } from '../common.js';

export const ambientDefinition = {
    id: 'ambient',
    name: 'Ambient Scene',
    description: 'Efficiency-tuned Cairo ambient scenes (Visualizer, Lava Lamp, Particles, Waves).',
    category: 'media',
    icon: 'starred-symbolic',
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

        const particles = Array.from({ length: 18 }, (_, i) => ({
            x: (i * 0.17) % 1,
            y: (i * 0.29) % 1,
            vx: ((i % 3) - 1) * 0.004 + 0.002,
            vy: -0.003 - (i % 4) * 0.0015,
            r: 2.5 + (i % 4) * 1.5,
        }));

        const paintScene = (area) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            const tokens = ctx.getTokens();
            const [ar, ag, ab] = parseHexColor(tokens.accent);
            const scene = ctx.getSettings().scene || 'visualizer';

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            if (scene === 'visualizer') {
                const bars = Math.max(10, Math.min(32, Math.floor(w / 10)));
                const gap = 3;
                const barW = Math.max(3, (w - (bars - 1) * gap) / bars);
                for (let i = 0; i < bars; i++) {
                    const centerDist = 1 - Math.abs((i - (bars - 1) / 2) / (bars / 2));
                    const wave = 0.42 + 0.58 * Math.abs(Math.sin(phase * 1.6 + i * 0.48));
                    const barH = Math.max(8, h * 0.84 * (0.16 + 0.84 * centerDist * wave));
                    const x = i * (barW + gap);
                    const y = h - barH;
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.28 + 0.56 * centerDist);
                    cr.rectangle(x, y, barW, barH);
                    cr.fill();
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.92);
                    cr.setLineWidth(1);
                    cr.rectangle(x, y, barW, barH);
                    cr.stroke();
                }
            } else if (scene === 'lava') {
                for (let i = 0; i < 4; i++) {
                    const bx = w * (0.25 + 0.5 * (0.5 + 0.4 * Math.sin(phase * (0.7 + i * 0.2) + i * 1.8)));
                    const by = h * (0.5 + 0.32 * Math.cos(phase * (0.5 + i * 0.15) + i * 2.1));
                    const br = Math.min(w, h) * (0.18 + (i % 2) * 0.07);
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.28 + i * 0.10);
                    cr.arc(bx, by, br, 0, Math.PI * 2);
                    cr.fill();
                }
            } else if (scene === 'particles') {
                for (const p of particles) {
                    p.x = (p.x + p.vx + 1) % 1;
                    p.y = (p.y + p.vy + 1) % 1;
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.55);
                    cr.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
                    cr.fill();
                }
            } else {
                for (let layer = 0; layer < 3; layer++) {
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.22 + layer * 0.14);
                    cr.setLineWidth(2);
                    cr.moveTo(0, h * 0.5);
                    for (let x = 0; x <= w; x += 6) {
                        const y = h * (0.5 + 0.18 * Math.sin((x / w) * 5 + phase + layer * 1.2));
                        cr.lineTo(x, y);
                    }
                    cr.stroke();
                }
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            if (sizeMode === 'expanded') {
                const { row } = createHeader('starred-symbolic', 'AMBIENT', tokens, [], (settings.scene || 'visualizer').toUpperCase());
                ctx.contentBox.add_child(row);
            }

            canvas = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: sizeMode === 'expanded' ? 'margin-top: 6px;' : '',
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
            timerId = ctx.tracker.addTimeout(GLib.PRIORITY_LOW, 50, () => {
                phase += 0.06;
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
