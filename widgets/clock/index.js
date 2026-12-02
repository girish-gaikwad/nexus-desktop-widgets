import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import { createProgressBar, createStatusPill, setEllipsize } from '../common.js';

export const clockDefinition = {
    id: 'clock',
    name: 'Clock',
    description: 'Minimal modern timepiece with contrasting weights, editorial, analog, and technical styles.',
    category: 'time',
    icon: 'preferences-system-time-symbolic',
    defaultSpan: { colSpan: 2, rowSpan: 2 },
    minSpan: { colSpan: 1, rowSpan: 1 },
    maxSpan: { colSpan: 8, rowSpan: 6 },
    defaultSettings: {
        mode: 'minimal', // 'minimal' | 'analog' | 'editorial' | 'technical'
        is24Hour: true,
        showSeconds: true,
        showDate: true,
    },
    configSchema: {
        mode: { type: 'enum', label: 'Style', options: ['minimal', 'analog', 'editorial', 'technical'] },
        is24Hour: { type: 'boolean', label: '24-Hour Format' },
        showSeconds: { type: 'boolean', label: 'Show Seconds' },
        showDate: { type: 'boolean', label: 'Show Date' },
    },
    create(ctx) {
        let timerId = 0;
        let hourLbl = null;
        let minLbl = null;
        let timeLbl = null;
        let secLbl = null;
        let dateLbl = null;
        let secBar = null;
        let canvas = null;
        let lastParams = null;

        const update = () => {
            const settings = ctx.getSettings();
            const now = GLib.DateTime.new_now_local();
            if (canvas) canvas.queue_repaint();

            const hr = settings.is24Hour ? now.format('%H') : now.format('%I');
            const min = now.format('%M');
            const sec = now.get_second();

            if (hourLbl) hourLbl.text = hr;
            if (minLbl) minLbl.text = min;
            if (timeLbl) {
                const fmt = settings.is24Hour ? '%H:%M' : '%I:%M';
                timeLbl.text = now.format(fmt).replace(/^0/, '');
            }
            if (secLbl) secLbl.text = now.format('%S');
            if (secBar) secBar.update((sec / 59) * 100);
            if (dateLbl) {
                dateLbl.text = now.format('%a · %b %e').toUpperCase();
            }
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { sizeMode, isWide, metrics, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();
            hourLbl = null;
            minLbl = null;
            timeLbl = null;
            secLbl = null;
            dateLbl = null;
            secBar = null;
            canvas = null;

            const scale = metrics?.scale || 1.0;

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

                    for (let i = 0; i < 12; i++) {
                        const ang = (i * Math.PI) / 6 - Math.PI / 2;
                        const inner = r - 7;
                        cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, i % 3 === 0 ? 0.65 : 0.24);
                        cr.setLineWidth(i % 3 === 0 ? 2.0 : 1.1);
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

                    drawHand(((hr + min / 60) * Math.PI) / 6 - Math.PI / 2, r * 0.48, 3.2, [tr / 255, tg / 255, tb / 255, 0.96]);
                    drawHand(((min + sec / 60) * Math.PI) / 30 - Math.PI / 2, r * 0.74, 2.0, [tr / 255, tg / 255, tb / 255, 0.86]);
                    if (settings.showSeconds) {
                        drawHand((sec * Math.PI) / 30 - Math.PI / 2, r * 0.84, 1.4, [ar / 255, ag / 255, ab / 255, 1.0]);
                    }
                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 1.0);
                    cr.arc(cx, cy, 3.2, 0, Math.PI * 2);
                    cr.fill();
                });
                ctx.contentBox.add_child(canvas);
                return;
            }

            if (settings.mode === 'technical') {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_expand: true,
                    style: 'spacing: 6px;',
                }));
                const top = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.CENTER }));
                top.add_child(createStatusPill('LOCAL', tokens));
                top.add_child(new St.Widget({ x_expand: true }));
                const tz = GLib.DateTime.new_now_local().get_timezone_abbreviation();
                top.add_child(new St.Label({
                    text: tz,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
                }));
                box.add_child(top);
                box.add_child(new St.Widget({ y_expand: true }));

                const fSize = Math.round((sizeMode === 'compact' ? 24 : sizeMode === 'expanded' ? 44 : 34) * scale);
                const tRow = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.END, style: 'spacing: 4px;' }));
                timeLbl = new St.Label({
                    text: '08:22',
                    style: `font-family: "${tokens.monoFamily}"; font-size: ${fSize}px; font-weight: 700; color: ${tokens.textPrimary};`,
                });
                tRow.add_child(timeLbl);
                if (settings.showSeconds) {
                    secLbl = new St.Label({
                        text: '00',
                        style: `font-family: "${tokens.monoFamily}"; font-size: ${Math.round(fSize * 0.45)}px; color: ${tokens.accent}; margin-bottom: 4px;`,
                    });
                    tRow.add_child(secLbl);
                }
                box.add_child(tRow);
                if (settings.showDate && sizeMode !== 'compact') {
                    dateLbl = setEllipsize(new St.Label({
                        text: '',
                        style: `font-family: "${tokens.monoFamily}"; font-size: 11px; color: ${tokens.textSecondary};`,
                    }));
                    box.add_child(dateLbl);
                }
                ctx.contentBox.add_child(box);
                update();
                return;
            }

            // Default 'minimal' & 'editorial': clean typographic timepiece
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 4px;',
            }));

            if (settings.showDate && sizeMode !== 'compact') {
                const top = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.CENTER, style: 'spacing: 6px;' }));
                top.add_child(new St.Widget({
                    width: 6,
                    height: 6,
                    style: `background-color: ${tokens.accent}; border-radius: 999px;`,
                }));
                dateLbl = setEllipsize(new St.Label({
                    text: '',
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 1px; color: ${tokens.textMuted};`,
                }));
                top.add_child(dateLbl);
                if (settings.showSeconds && sizeMode === 'expanded') {
                    secLbl = new St.Label({
                        text: '00',
                        style: `font-family: "${tokens.monoFamily}"; font-size: 11px; font-weight: 700; color: ${tokens.accent};`,
                    });
                    top.add_child(secLbl);
                }
                root.add_child(top);
            }

            root.add_child(new St.Widget({ y_expand: true }));

            const fSize = Math.round((sizeMode === 'compact' ? 28 : sizeMode === 'expanded' ? 54 : 42) * scale);
            if (isWide || sizeMode === 'compact') {
                // Crisp horizontal time: light hours + accent colon + bold minutes
                const row = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    x_align: Clutter.ActorAlign.START,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 2px;',
                }));
                hourLbl = new St.Label({
                    text: '08',
                    style: `font-size: ${fSize}px; font-weight: 300; letter-spacing: -1.5px; color: ${tokens.textPrimary};`,
                });
                const colon = new St.Label({
                    text: ':',
                    style: `font-size: ${fSize}px; font-weight: 300; color: ${tokens.accent}; margin: 0 2px;`,
                });
                minLbl = new St.Label({
                    text: '22',
                    style: `font-size: ${fSize}px; font-weight: 700; letter-spacing: -1.5px; color: ${tokens.textPrimary};`,
                });
                row.add_child(hourLbl);
                row.add_child(colon);
                row.add_child(minLbl);
                root.add_child(row);
            } else {
                // Modern stacked editorial time: bold hours over accent-muted minutes
                const stackSize = Math.round(fSize * 0.92);
                hourLbl = new St.Label({
                    text: '08',
                    style: `font-size: ${stackSize}px; font-weight: 800; letter-spacing: -2px; line-height: 0.92; color: ${tokens.textPrimary};`,
                });
                minLbl = new St.Label({
                    text: '22',
                    style: `font-size: ${stackSize}px; font-weight: 300; letter-spacing: -2px; line-height: 0.92; color: ${tokens.accent}; margin-top: -6px;`,
                });
                root.add_child(hourLbl);
                root.add_child(minLbl);
            }

            root.add_child(new St.Widget({ y_expand: true }));

            if (settings.showSeconds && sizeMode !== 'compact') {
                secBar = createProgressBar(0, tokens, 2);
                root.add_child(secBar.track);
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
