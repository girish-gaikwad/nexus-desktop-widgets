import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';

export const clockDefinition = {
    id: 'clock',
    name: 'Clock',
    description: 'Digital or analog timepiece with date and optional seconds.',
    category: 'time',
    icon: 'preferences-system-time-symbolic',
    defaultSpan: { colSpan: 2, rowSpan: 2 },
    minSpan: { colSpan: 1, rowSpan: 1 },
    maxSpan: { colSpan: 4, rowSpan: 4 },
    defaultSettings: {
        mode: 'digital', // 'digital' | 'analog'
        is24Hour: true,
        showSeconds: true,
        showDate: true,
    },
    configSchema: {
        mode: { type: 'enum', label: 'Style', options: ['digital', 'analog'] },
        is24Hour: { type: 'boolean', label: '24-Hour Format' },
        showSeconds: { type: 'boolean', label: 'Show Seconds' },
        showDate: { type: 'boolean', label: 'Show Date' },
    },
    create(ctx) {
        let timerId = 0;
        let timeLbl = null;
        let dateLbl = null;
        let canvas = null;
        let lastParams = null;

        const update = () => {
            const settings = ctx.getSettings();
            const now = GLib.DateTime.new_now_local();
            if (settings.mode === 'analog' && canvas) {
                canvas.queue_repaint();
            } else if (timeLbl) {
                const fmt = settings.is24Hour
                    ? (settings.showSeconds ? '%H:%M:%S' : '%H:%M')
                    : (settings.showSeconds ? '%I:%M:%S %p' : '%I:%M %p');
                timeLbl.text = now.format(fmt);
            }
            if (dateLbl) {
                dateLbl.visible = Boolean(settings.showDate);
                dateLbl.text = now.format('%a, %b %e');
            }
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { sizeMode, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();
            timeLbl = null;
            dateLbl = null;
            canvas = null;

            const container = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));

            if (settings.mode === 'analog') {
                const dialSize = sizeMode === 'compact' ? 74 : sizeMode === 'expanded' ? 160 : 116;
                canvas = new St.DrawingArea({
                    width: dialSize,
                    height: dialSize,
                    x_align: Clutter.ActorAlign.CENTER,
                });
                canvas.connect('repaint', (area) => {
                    const [w, h] = area.get_surface_size();
                    if (w <= 0 || h <= 0) return;
                    const cr = area.get_context();
                    if (!cr) return;
                    const now = GLib.DateTime.new_now_local();
                    const hr = now.get_hour() % 12;
                    const min = now.get_minute();
                    const sec = now.get_second();
                    const cx = w / 2;
                    const cy = h / 2;
                    const r = Math.min(cx, cy) - 4;
                    const [ar, ag, ab] = parseHexColor(tokens.accent);
                    const [tr, tg, tb] = parseHexColor(tokens.textPrimary);

                    cr.setOperator(Cairo.Operator.CLEAR);
                    cr.paint();
                    cr.setOperator(Cairo.Operator.OVER);

                    cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, 0.22);
                    cr.setLineWidth(2);
                    cr.arc(cx, cy, r, 0, Math.PI * 2);
                    cr.stroke();

                    for (let i = 0; i < 12; i++) {
                        const ang = (i * Math.PI) / 6 - Math.PI / 2;
                        const inner = i % 3 === 0 ? r - 8 : r - 4;
                        cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, i % 3 === 0 ? 0.75 : 0.35);
                        cr.setLineWidth(i % 3 === 0 ? 2 : 1);
                        cr.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
                        cr.lineTo(cx + Math.cos(ang) * (r - 1), cy + Math.sin(ang) * (r - 1));
                        cr.stroke();
                    }

                    const drawHand = (angle, len, width, rgba) => {
                        cr.setSourceRGBA(...rgba);
                        cr.setLineWidth(width);
                        cr.setLineCap(Cairo.LineCap.ROUND);
                        cr.moveTo(cx, cy);
                        cr.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
                        cr.stroke();
                    };

                    const hrAng = ((hr + min / 60) * Math.PI) / 6 - Math.PI / 2;
                    const minAng = ((min + sec / 60) * Math.PI) / 30 - Math.PI / 2;
                    const secAng = (sec * Math.PI) / 30 - Math.PI / 2;

                    drawHand(hrAng, r * 0.52, 3.2, [tr / 255, tg / 255, tb / 255, 0.95]);
                    drawHand(minAng, r * 0.76, 2.2, [tr / 255, tg / 255, tb / 255, 0.85]);
                    if (settings.showSeconds) {
                        drawHand(secAng, r * 0.84, 1.4, [ar / 255, ag / 255, ab / 255, 1.0]);
                    }
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 1.0);
                    cr.arc(cx, cy, 3, 0, Math.PI * 2);
                    cr.fill();
                });
                container.add_child(canvas);
            } else {
                const fontSize = sizeMode === 'compact' ? 22 : sizeMode === 'expanded' ? 44 : 32;
                timeLbl = new St.Label({
                    text: '--:--',
                    style: `font-size: ${fontSize}px; font-weight: 700; color: ${tokens.textPrimary};`,
                    x_align: Clutter.ActorAlign.CENTER,
                });
                container.add_child(timeLbl);
            }

            dateLbl = new St.Label({
                text: '',
                style: `font-size: ${sizeMode === 'compact' ? 10 : 12}px; font-weight: 500; color: ${tokens.textMuted};`,
                x_align: Clutter.ActorAlign.CENTER,
            });
            container.add_child(dateLbl);

            ctx.contentBox.add_child(container);
            update();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 1, update);
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
