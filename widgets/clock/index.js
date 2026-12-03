import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { hexToRgba, parseHexColor } from '../../themes/tokens.js';
import { Badge, Divider, StatPill, ToggleDot, setEllipsize } from '../ui/components.js';
import { BarMeter } from '../ui/charts.js';

export const clockDefinition = {
    id: 'clock',
    name: 'Clock',
    description: 'Minimal, editorial serif, analog dial, or technical timepiece.',
    category: 'time',
    icon: 'clock',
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
        let ampmLbl = null;
        let secLbl = null;
        let dateLbl = null;
        let weekdayLbl = null;
        let dayNumLbl = null;
        let secBar = null;
        let canvas = null;
        let lastParams = null;

        const computeClockSize = (metrics, factor = 0.28, minPx = 22, maxPx = 112) => {
            const w = metrics?.innerW || 180;
            const h = metrics?.innerH || 180;
            const basis = Math.min(w * 0.42, h * 0.54);
            return Math.max(minPx, Math.min(maxPx, Math.round(basis * (factor / 0.28))));
        };

        const update = () => {
            const settings = ctx.getSettings();
            const now = GLib.DateTime.new_now_local();
            if (canvas) canvas.queue_repaint();

            const hr = settings.is24Hour ? now.format('%H') : now.format('%I');
            const min = now.format('%M');
            const sec = now.get_second();
            const ampm = settings.is24Hour ? '' : now.format('%p');

            if (hourLbl) hourLbl.text = hr;
            if (minLbl) minLbl.text = min;
            if (timeLbl) {
                const fmt = settings.is24Hour ? '%H:%M' : '%I:%M';
                timeLbl.text = now.format(fmt).replace(/^0/, '');
            }
            if (ampmLbl) {
                ampmLbl.text = ampm;
                ampmLbl.visible = !settings.is24Hour;
            }
            if (secLbl) secLbl.text = now.format('%S');
            if (secBar) secBar.update((sec / 59) * 100);
            if (dateLbl) {
                dateLbl.text = now.format('%a · %b %e').toUpperCase();
            }
            if (weekdayLbl) {
                weekdayLbl.text = now.format('%A').toUpperCase();
            }
            if (dayNumLbl) {
                dayNumLbl.text = now.format('%e').trim();
            }
            return GLib.SOURCE_CONTINUE;
        };

        const renderAnalog = ({ tokens, settings, metrics }) => {
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            canvas = new St.DrawingArea({ x_expand: true, y_expand: true });
            canvas.connect('repaint', (area) => {
                const [w, h] = area.get_surface_size();
                if (w <= 0 || h <= 0) return;
                const cr = area.get_context();
                if (!cr) return;

                try {
                    const now = GLib.DateTime.new_now_local();
                    const hr = now.get_hour() % 12;
                    const min = now.get_minute();
                    const sec = now.get_second();
                    const cx = w / 2;
                    const cy = h / 2;
                    const r = Math.max(16, Math.min(cx, cy) - 6);
                    const [ar, ag, ab] = parseHexColor(tokens.accent);
                    const [tr, tg, tb] = parseHexColor(tokens.textPrimary);

                    cr.setOperator(Cairo.Operator.CLEAR);
                    cr.paint();
                    cr.setOperator(Cairo.Operator.OVER);

                    // Subtle recessed dial face + rim
                    cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, tokens.isDark ? 0.04 : 0.05);
                    cr.arc(cx, cy, r, 0, Math.PI * 2);
                    cr.fill();

                    cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, tokens.isDark ? 0.12 : 0.14);
                    cr.setLineWidth(1.2);
                    cr.arc(cx, cy, r, 0, Math.PI * 2);
                    cr.stroke();

                    // Minute & hour tick hierarchy
                    const ticks = r > 52 ? 60 : 12;
                    for (let i = 0; i < ticks; i++) {
                        const isHour = ticks === 12 || i % 5 === 0;
                        const isQuarter = ticks === 12 ? i % 3 === 0 : i % 15 === 0;
                        const ang = (i * Math.PI * 2) / ticks - Math.PI / 2;
                        const tickLen = isQuarter ? 8 : isHour ? 5 : 2.5;
                        const inner = r - 3 - tickLen;
                        const outer = r - 3;
                        cr.setSourceRGBA(
                            tr / 255, tg / 255, tb / 255,
                            isQuarter ? 0.78 : isHour ? 0.42 : 0.16
                        );
                        cr.setLineWidth(isQuarter ? 2.0 : isHour ? 1.3 : 0.8);
                        cr.setLineCap(Cairo.LineCap.ROUND);
                        cr.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
                        cr.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
                        cr.stroke();
                    }

                    // Tiny date window inside dial (right of center) when space allows
                    if (settings.showDate && r >= 48) {
                        const dwW = 22;
                        const dwH = 16;
                        const dwX = cx + r * 0.32 - dwW / 2;
                        const dwY = cy - dwH / 2;
                        cr.setSourceRGBA(tr / 255, tg / 255, tb / 255, 0.08);
                        cr.rectangle(dwX, dwY, dwW, dwH);
                        cr.fill();
                        cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.90);
                        cr.setFontSize(9.5);
                        const dayStr = String(now.get_day_of_month());
                        const ext = cr.textExtents(dayStr);
                        cr.moveTo(dwX + (dwW - ext.width) / 2, dwY + (dwH + ext.height) / 2 - 1);
                        cr.showText(dayStr);
                    }

                    const drawHand = (angle, len, tail, width, rgba) => {
                        cr.setSourceRGBA(...rgba);
                        cr.setLineWidth(width);
                        cr.setLineCap(Cairo.LineCap.ROUND);
                        cr.moveTo(cx - Math.cos(angle) * tail, cy - Math.sin(angle) * tail);
                        cr.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
                        cr.stroke();
                    };

                    const hrAng = ((hr + min / 60) * Math.PI) / 6 - Math.PI / 2;
                    const minAng = ((min + sec / 60) * Math.PI) / 30 - Math.PI / 2;
                    drawHand(hrAng, r * 0.48, r * 0.08, Math.max(2.6, r * 0.055), [tr / 255, tg / 255, tb / 255, 0.96]);
                    drawHand(minAng, r * 0.74, r * 0.10, Math.max(1.8, r * 0.036), [tr / 255, tg / 255, tb / 255, 0.88]);

                    if (settings.showSeconds) {
                        const secAng = (sec * Math.PI) / 30 - Math.PI / 2;
                        drawHand(secAng, r * 0.84, r * 0.16, 1.4, [ar / 255, ag / 255, ab / 255, 1.0]);
                    }

                    cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 1.0);
                    cr.arc(cx, cy, Math.max(2.8, r * 0.055), 0, Math.PI * 2);
                    cr.fill();
                    cr.setSourceRGBA(tokens.isDark ? 0.08 : 0.96, tokens.isDark ? 0.09 : 0.96, tokens.isDark ? 0.11 : 0.96, 1.0);
                    cr.arc(cx, cy, Math.max(1.1, r * 0.022), 0, Math.PI * 2);
                    cr.fill();
                } finally {
                    if (typeof cr.$dispose === 'function') cr.$dispose();
                }
            });
            root.add_child(canvas);

            if (settings.showDate && (metrics?.innerH || 180) >= 150) {
                dateLbl = setEllipsize(new St.Label({
                    text: '',
                    x_align: Clutter.ActorAlign.CENTER,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.9px; color: ${tokens.textMuted};`,
                }));
                root.add_child(dateLbl);
            }
            ctx.contentBox.add_child(root);
            update();
        };

        const renderEditorial = ({ sizeMode, isWide, metrics, tokens, settings }) => {
            const serifStack = 'Georgia, "Liberation Serif", "Noto Serif", Serif';
            const heroSize = computeClockSize(metrics, 0.30, 24, 96);
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            if (settings.showDate && sizeMode !== 'compact') {
                const top = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                weekdayLbl = setEllipsize(new St.Label({
                    text: '',
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; letter-spacing: 1.4px; color: ${tokens.accent};`,
                }));
                top.add_child(weekdayLbl);
                if (!settings.is24Hour) {
                    ampmLbl = Badge('', tokens);
                    top.add_child(ampmLbl);
                }
                root.add_child(top);
                root.add_child(Divider(tokens, { margin: 2 }));
            }

            root.add_child(new St.Widget({ y_expand: true }));

            if (isWide && settings.showDate) {
                const row = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.END,
                    style: `spacing: ${tokens.spacing.lg}px;`,
                }));
                dayNumLbl = new St.Label({
                    text: '01',
                    style: `font-family: ${serifStack}; font-size: ${Math.round(heroSize * 1.15)}px; font-weight: 700; letter-spacing: -1.5px; color: ${tokens.accent};`,
                });
                row.add_child(dayNumLbl);
                row.add_child(Divider(tokens, { vertical: true, margin: 4 }));

                const rightCol = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 2px;',
                }));
                timeLbl = new St.Label({
                    text: '08:22',
                    style: `font-family: ${serifStack}; font-size: ${Math.round(heroSize * 0.72)}px; font-weight: 400; letter-spacing: -0.8px; color: ${tokens.textPrimary};`,
                });
                dateLbl = setEllipsize(new St.Label({
                    text: '',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; letter-spacing: 0.8px; color: ${tokens.textMuted};`,
                }));
                rightCol.add_child(timeLbl);
                rightCol.add_child(dateLbl);
                row.add_child(rightCol);
                root.add_child(row);
            } else {
                const tRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.END,
                    style: `spacing: ${tokens.spacing.xs}px;`,
                }));
                timeLbl = new St.Label({
                    text: '08:22',
                    style: `font-family: ${serifStack}; font-size: ${heroSize}px; font-weight: 400; letter-spacing: -1.2px; color: ${tokens.textPrimary};`,
                });
                tRow.add_child(timeLbl);
                if (settings.showSeconds && sizeMode !== 'compact') {
                    secLbl = new St.Label({
                        text: '00',
                        style: `font-family: "${tokens.monoFamily}"; font-size: ${Math.max(10, Math.round(heroSize * 0.30))}px; font-weight: 700; color: ${tokens.accent}; margin-bottom: 5px;`,
                    });
                    tRow.add_child(secLbl);
                }
                root.add_child(tRow);
                if (settings.showDate) {
                    dateLbl = setEllipsize(new St.Label({
                        text: '',
                        style: `font-family: ${serifStack}; font-style: italic; font-size: ${sizeMode === 'compact' ? 11 : 12.5}px; color: ${tokens.textSecondary};`,
                    }));
                    root.add_child(dateLbl);
                }
            }

            root.add_child(new St.Widget({ y_expand: true }));
            ctx.contentBox.add_child(root);
            update();
        };

        const renderTechnical = ({ sizeMode, metrics, tokens, settings }) => {
            const fSize = computeClockSize(metrics, 0.25, 22, 86);
            const box = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));
            const tz = GLib.DateTime.new_now_local().get_timezone_abbreviation();
            top.add_child(StatPill('LOCAL', tokens, { icon: 'clock' }));
            top.add_child(new St.Widget({ x_expand: true }));
            if (!settings.is24Hour) {
                ampmLbl = Badge('', tokens);
                top.add_child(ampmLbl);
            }
            top.add_child(new St.Label({
                text: tz,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.textMuted};`,
            }));
            box.add_child(top);

            box.add_child(new St.Widget({ y_expand: true }));

            const tRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.END,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));
            timeLbl = new St.Label({
                text: '08:22',
                style: `font-family: "${tokens.monoFamily}"; font-size: ${fSize}px; font-weight: 700; letter-spacing: -1px; color: ${tokens.textPrimary};`,
            });
            tRow.add_child(timeLbl);
            if (settings.showSeconds) {
                secLbl = new St.Label({
                    text: '00',
                    style: `font-family: "${tokens.monoFamily}"; font-size: ${Math.max(11, Math.round(fSize * 0.42))}px; font-weight: 700; color: ${tokens.accent}; margin-bottom: 4px;`,
                });
                tRow.add_child(secLbl);
            }
            box.add_child(tRow);

            if (settings.showDate && sizeMode !== 'compact') {
                dateLbl = setEllipsize(new St.Label({
                    text: '',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10.5px; color: ${tokens.textSecondary};`,
                }));
                box.add_child(dateLbl);
            }

            box.add_child(new St.Widget({ y_expand: true }));

            if (settings.showSeconds) {
                secBar = BarMeter(0, tokens, { height: 3 });
                box.add_child(secBar.track);
            }

            ctx.contentBox.add_child(box);
            update();
        };

        const renderMinimal = ({ sizeMode, isWide, metrics, tokens, settings }) => {
            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            if ((settings.showDate && sizeMode !== 'compact') || !settings.is24Hour) {
                const top = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                if (settings.showDate && sizeMode !== 'compact') {
                    top.add_child(ToggleDot(true, tokens, { size: 6, pulse: true }));
                    dateLbl = setEllipsize(new St.Label({
                        text: '',
                        x_expand: true,
                        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.9px; color: ${tokens.textMuted};`,
                    }));
                    top.add_child(dateLbl);
                } else {
                    top.add_child(new St.Widget({ x_expand: true }));
                }
                if (!settings.is24Hour) {
                    ampmLbl = Badge('', tokens);
                    top.add_child(ampmLbl);
                }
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

            const fSize = computeClockSize(metrics, 0.29, 26, 108);
            if (isWide || sizeMode === 'compact') {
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
                    style: `font-size: ${fSize}px; font-weight: 300; color: ${tokens.accent}; margin: 0 2px; text-shadow: 0 0 14px ${hexToRgba(tokens.accent, 0.35)};`,
                });
                minLbl = new St.Label({
                    text: '22',
                    style: `font-size: ${fSize}px; font-weight: 800; letter-spacing: -1.5px; color: ${tokens.textPrimary};`,
                });
                row.add_child(hourLbl);
                row.add_child(colon);
                row.add_child(minLbl);
                root.add_child(row);
            } else {
                const stackSize = Math.max(20, Math.min(Math.round(fSize * 0.82), Math.round((metrics?.innerH || 180) * 0.34)));
                hourLbl = new St.Label({
                    text: '08',
                    style: `font-size: ${stackSize}px; font-weight: 800; letter-spacing: -1.5px; color: ${tokens.textPrimary};`,
                });
                minLbl = new St.Label({
                    text: '22',
                    style: `font-size: ${stackSize}px; font-weight: 300; letter-spacing: -1.5px; color: ${tokens.accent};`,
                });
                root.add_child(hourLbl);
                root.add_child(minLbl);
            }

            root.add_child(new St.Widget({ y_expand: true }));

            if (settings.showSeconds && sizeMode !== 'compact') {
                secBar = BarMeter(0, tokens, { height: 2 });
                root.add_child(secBar.track);
            }

            ctx.contentBox.add_child(root);
            update();
        };

        const render = (params) => {
            lastParams = params;
            ctx.contentBox.destroy_all_children();
            hourLbl = null;
            minLbl = null;
            timeLbl = null;
            ampmLbl = null;
            secLbl = null;
            dateLbl = null;
            weekdayLbl = null;
            dayNumLbl = null;
            if (secBar) secBar.destroy();
            secBar = null;
            canvas = null;

            const mode = params.settings.mode || 'minimal';
            if (mode === 'analog') return renderAnalog(params);
            if (mode === 'editorial') return renderEditorial(params);
            if (mode === 'technical') return renderTechnical(params);
            return renderMinimal(params);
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
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                timerId = 0;
                if (secBar) { secBar.destroy(); secBar = null; }
            },
        };
    },
};
