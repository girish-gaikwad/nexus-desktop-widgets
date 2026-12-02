import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';

export const clockDefinition = {
    id: 'clock',
    name: 'Clock',
    description: 'Digital clock with 60-tick perimeter ring or analog dial.',
    category: 'time',
    icon: 'preferences-system-time-symbolic',
    defaultSpan: { colSpan: 2, rowSpan: 2 },
    minSpan: { colSpan: 1, rowSpan: 1 },
    maxSpan: { colSpan: 4, rowSpan: 4 },
    defaultSettings: {
        mode: 'digital', // 'digital' | 'analog'
        is24Hour: true,
        showSeconds: true,
        showDate: false,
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

        const paintPerimeterTicks = (cr, w, h, sec, tokens) => {
            const [tr, tg, tb] = parseHexColor(tokens.textPrimary);
            const [ar, ag, ab] = parseHexColor(tokens.accent);
            const pad = 6;
            const rw = Math.max(20, w - pad * 2);
            const rh = Math.max(20, h - pad * 2);
            const r = Math.min(16, rw * 0.2, rh * 0.2);

            const sampleRoundedRect = (t) => {
                // Parameterize perimeter [0, 1) clockwise starting at top-center
                const straightW = Math.max(0, rw - 2 * r);
                const straightH = Math.max(0, rh - 2 * r);
                const arcLen = 0.5 * Math.PI * r;
                const perim = 2 * straightW + 2 * straightH + 4 * arcLen;
                let d = ((t % 1) + 1) % 1 * perim;

                const halfW = straightW / 2;
                if (d < halfW) return [pad + rw / 2 + d, pad, 0, -1];
                d -= halfW;
                if (d < arcLen) {
                    const a = -Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
                    return [pad + rw - r + Math.cos(a) * r, pad + r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
                }
                d -= arcLen;
                if (d < straightH) return [pad + rw, pad + r + d, 1, 0];
                d -= straightH;
                if (d < arcLen) {
                    const a = (d / arcLen) * (Math.PI / 2);
                    return [pad + rw - r + Math.cos(a) * r, pad + rh - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
                }
                d -= arcLen;
                if (d < straightW) return [pad + rw - r - d, pad + rh, 0, 1];
                d -= straightW;
                if (d < arcLen) {
                    const a = Math.PI / 2 + (d / arcLen) * (Math.PI / 2);
                    return [pad + r + Math.cos(a) * r, pad + rh - r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
                }
                d -= arcLen;
                if (d < straightH) return [pad, pad + rh - r - d, -1, 0];
                d -= straightH;
                if (d < arcLen) {
                    const a = Math.PI + (d / arcLen) * (Math.PI / 2);
                    return [pad + r + Math.cos(a) * r, pad + r + Math.sin(a) * r, Math.cos(a), Math.sin(a)];
                }
                d -= arcLen;
                return [pad + r + d, pad, 0, -1];
            };

            cr.setLineCap(Cairo.LineCap.ROUND);
            for (let i = 0; i < 60; i++) {
                const [px, py, nx, ny] = sampleRoundedRect(i / 60);
                const isMajor = i % 5 === 0;
                const len = isMajor ? 7 : 4.5;
                const dist = (sec - i + 60) % 60;
                if (i === sec) {
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 1.0);
                    cr.setLineWidth(2.2);
                } else if (dist > 0 && dist <= 18) {
                    const alpha = 0.72 * (1 - dist / 19);
                    cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, Math.max(0.18, alpha));
                    cr.setLineWidth(1.5);
                } else {
                    cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, isMajor ? 0.30 : 0.16);
                    cr.setLineWidth(isMajor ? 1.5 : 1.1);
                }
                cr.moveTo(px, py);
                cr.lineTo(px - nx * len, py - ny * len);
                cr.stroke();
            }
        };

        const update = () => {
            const settings = ctx.getSettings();
            const now = GLib.DateTime.new_now_local();
            if (canvas) canvas.queue_repaint();
            if (settings.mode !== 'analog' && timeLbl) {
                const fmt = settings.is24Hour ? '%H:%M' : '%I:%M';
                timeLbl.text = now.format(fmt).replace(/^0/, '');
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

            const root = new St.Widget({
                x_expand: true,
                y_expand: true,
                layout_manager: new Clutter.BinLayout(),
            });

            if (settings.mode === 'analog') {
                canvas = new St.DrawingArea({ x_expand: true, y_expand: true });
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
                    const r = Math.min(cx, cy) - 6;
                    const [ar, ag, ab] = parseHexColor(tokens.accent);
                    const [tr, tg, tb] = parseHexColor(tokens.textPrimary);

                    cr.setOperator(Cairo.Operator.CLEAR);
                    cr.paint();
                    cr.setOperator(Cairo.Operator.OVER);

                    for (let i = 0; i < 60; i++) {
                        const ang = (i * Math.PI) / 30 - Math.PI / 2;
                        const isHour = i % 5 === 0;
                        const inner = isHour ? r - 9 : r - 5;
                        cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, isHour ? 0.65 : 0.22);
                        cr.setLineWidth(isHour ? 1.8 : 1.0);
                        cr.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
                        cr.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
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

                    drawHand(((hr + min / 60) * Math.PI) / 6 - Math.PI / 2, r * 0.50, 3.2, [tr / 255, tg / 255, tb / 255, 0.96]);
                    drawHand(((min + sec / 60) * Math.PI) / 30 - Math.PI / 2, r * 0.74, 2.2, [tr / 255, tg / 255, tb / 255, 0.88]);
                    if (settings.showSeconds) {
                        drawHand((sec * Math.PI) / 30 - Math.PI / 2, r * 0.84, 1.4, [ar / 255, ag / 255, ab / 255, 1.0]);
                    }
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 1.0);
                    cr.arc(cx, cy, 3.2, 0, Math.PI * 2);
                    cr.fill();
                });
                root.add_child(canvas);
            } else {
                canvas = new St.DrawingArea({ x_expand: true, y_expand: true });
                canvas.connect('repaint', (area) => {
                    const [w, h] = area.get_surface_size();
                    if (w <= 0 || h <= 0) return;
                    const cr = area.get_context();
                    if (!cr) return;
                    cr.setOperator(Cairo.Operator.CLEAR);
                    cr.paint();
                    cr.setOperator(Cairo.Operator.OVER);
                    if (settings.showSeconds) {
                        const now = GLib.DateTime.new_now_local();
                        paintPerimeterTicks(cr, w, h, now.get_second(), tokens);
                    }
                });
                root.add_child(canvas);

                const centerBox = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_expand: true,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 2px;',
                }));
                const fontSize = sizeMode === 'compact' ? 28 : sizeMode === 'expanded' ? 54 : 42;
                timeLbl = new St.Label({
                    text: '9:49',
                    style: `font-size: ${fontSize}px; font-weight: 800; letter-spacing: -1px; color: ${tokens.textPrimary};`,
                    x_align: Clutter.ActorAlign.CENTER,
                });
                dateLbl = new St.Label({
                    text: '',
                    style: `font-size: 11px; font-weight: 600; color: ${tokens.textMuted};`,
                    x_align: Clutter.ActorAlign.CENTER,
                });
                centerBox.add_child(timeLbl);
                centerBox.add_child(dateLbl);
                root.add_child(centerBox);
            }

            ctx.contentBox.add_child(root);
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
