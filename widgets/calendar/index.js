import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { hexToRgba } from '../../themes/tokens.js';
import { IconButton, IconChip, setEllipsize } from '../ui/components.js';

export const calendarDefinition = {
    id: 'calendar',
    name: 'Calendar',
    description: 'Monthly calendar with today spotlight, weekend dimming, and week numbers.',
    category: 'time',
    icon: 'calendar',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 5 },
    defaultSettings: {
        firstDayOfWeek: 'sunday',
        showWeekNumbers: false,
    },
    configSchema: {
        firstDayOfWeek: { type: 'enum', label: 'First Day of Week', options: ['sunday', 'monday'] },
        showWeekNumbers: { type: 'boolean', label: 'Show Week Numbers' },
    },
    create(ctx) {
        const now = GLib.DateTime.new_now_local();
        let viewYear = now.get_year();
        let viewMonth = now.get_month();
        let selectedDay = now.get_day_of_month();
        let lastDateKey = `${viewYear}-${viewMonth}-${selectedDay}`;
        let timerId = 0;
        let lastParams = null;

        const checkDateRollover = () => {
            const t = GLib.DateTime.new_now_local();
            const key = `${t.get_year()}-${t.get_month()}-${t.get_day_of_month()}`;
            if (key !== lastDateKey) {
                lastDateKey = key;
                viewYear = t.get_year();
                viewMonth = t.get_month();
                selectedDay = t.get_day_of_month();
                if (lastParams) {
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }
            }
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { sizeMode, isWide, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const today = GLib.DateTime.new_now_local();
            const firstOfMonth = GLib.DateTime.new_local(viewYear, viewMonth, 1, 0, 0, 0);
            const showLeftPane = isWide && sizeMode !== 'compact';
            const cellRadius = tokens.radii?.chip ?? 6;

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !showLeftPane,
                x_expand: true,
                y_expand: true,
                style: showLeftPane ? `spacing: ${tokens.spacing.xl}px;` : `spacing: ${tokens.spacing.sm}px;`,
            }));

            if (showLeftPane) {
                const left = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    style: 'min-width: 112px;',
                }));
                const activeDay = Math.min(selectedDay, GLib.Date.get_days_in_month(viewMonth, viewYear));
                const selDt = GLib.DateTime.new_local(viewYear, viewMonth, activeDay, 12, 0, 0);

                const dayHeader = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                dayHeader.add_child(IconChip('calendar', tokens, { size: 20, iconSize: 11 }));
                dayHeader.add_child(setEllipsize(new St.Label({
                    text: selDt.format('%A').toUpperCase(),
                    x_expand: true,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.9px; color: ${tokens.accent};`,
                })));
                left.add_child(dayHeader);

                left.add_child(new St.Label({
                    text: String(activeDay),
                    style: `font-family: "${tokens.displayFontFamily}"; font-size: ${sizeMode === 'expanded' ? 46 : 38}px; font-weight: 800; letter-spacing: -1.5px; color: ${tokens.textPrimary}; margin-top: 2px;`,
                }));
                left.add_child(new St.Widget({ y_expand: true }));

                const meta = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `background-color: ${tokens.surfaceInset}; border-left: 2.5px solid ${tokens.accent}; border-radius: 0 ${cellRadius}px ${cellRadius}px 0; padding: 6px 8px;`,
                }));
                meta.add_child(setEllipsize(new St.Label({
                    text: selDt.format('%b %e, %Y'),
                    style: `font-size: 11px; font-weight: 700; color: ${tokens.textPrimary};`,
                })));
                meta.add_child(new St.Label({
                    text: `W${selDt.get_week_of_year()} · Day ${selDt.get_day_of_year()}`,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
                }));
                left.add_child(meta);
                root.add_child(left);
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            const header = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));
            header.add_child(setEllipsize(new St.Label({
                text: firstOfMonth.format(sizeMode === 'compact' ? '%b %Y' : '%B %Y').toUpperCase(),
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10.5px; font-weight: 700; letter-spacing: 0.8px; color: ${tokens.textPrimary};`,
            })));

            header.add_child(IconButton('chevron-left', tokens, () => {
                viewMonth -= 1;
                if (viewMonth < 1) { viewMonth = 12; viewYear -= 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));

            if (sizeMode !== 'compact') {
                header.add_child(IconButton('calendar', tokens, () => {
                    const t = GLib.DateTime.new_now_local();
                    viewYear = t.get_year();
                    viewMonth = t.get_month();
                    selectedDay = t.get_day_of_month();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }, { size: 12, accent: true }));
            }

            header.add_child(IconButton('chevron-right', tokens, () => {
                viewMonth += 1;
                if (viewMonth > 12) { viewMonth = 1; viewYear += 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));
            right.add_child(header);

            const startMonday = settings.firstDayOfWeek === 'monday';
            const showWk = Boolean(settings.showWeekNumbers) && sizeMode === 'expanded';
            const gridLayout = new Clutter.GridLayout({
                column_homogeneous: true,
                row_homogeneous: true,
                column_spacing: 2,
                row_spacing: 2,
            });
            const gridWidget = new St.Widget({
                x_expand: true,
                y_expand: true,
                layout_manager: gridLayout,
            });

            let weekColBox = null;
            if (showWk) {
                weekColBox = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    style: 'width: 22px; spacing: 2px;',
                }));
                weekColBox.add_child(new St.Label({
                    text: 'W',
                    y_expand: true,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted}; text-align: center;`,
                }));
            }
            for (let i = 0; i < 7; i++) {
                const dayOffset = startMonday ? i : (i + 6) % 7;
                const refDt = GLib.DateTime.new_local(2024, 1, 1 + dayOffset, 12, 0, 0);
                gridLayout.attach(new St.Label({
                    text: refDt.format('%a').slice(0, sizeMode === 'expanded' ? 2 : 1).toUpperCase(),
                    x_expand: true,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; color: ${tokens.textMuted}; text-align: center;`,
                }), i, 0, 1, 1);
            }

            const daysInMonth = GLib.Date.get_days_in_month(viewMonth, viewYear);
            const firstDow = firstOfMonth.get_day_of_week();
            const leadingBlanks = startMonday ? (firstDow - 1) : (firstDow % 7);

            let day = 1 - leadingBlanks;

            for (let r = 0; r < 6; r++) {
                if (day > daysInMonth) break;
                const gridRow = r + 1;
                if (showWk && weekColBox) {
                    const sampleDay = Math.max(1, Math.min(daysInMonth, day));
                    const wkDt = GLib.DateTime.new_local(viewYear, viewMonth, sampleDay, 12, 0, 0);
                    weekColBox.add_child(new St.Label({
                        text: String(wkDt.get_week_of_year()),
                        y_expand: true,
                        x_align: Clutter.ActorAlign.CENTER,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted}; text-align: center;`,
                    }));
                }

                for (let c = 0; c < 7; c++) {
                    const currentDay = day;
                    const isValid = currentDay >= 1 && currentDay <= daysInMonth;
                    const dowIndex = startMonday ? (c + 1) : (c === 0 ? 7 : c);
                    const isWeekend = dowIndex === 6 || dowIndex === 7;
                    const isToday = isValid &&
                        viewYear === today.get_year() &&
                        viewMonth === today.get_month() &&
                        currentDay === today.get_day_of_month();
                    const isSelected = isValid && currentDay === selectedDay && !isToday;

                    const cellCol = new St.BoxLayout(boxLayoutProps({
                        vertical: true,
                        x_align: Clutter.ActorAlign.CENTER,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: isToday
                            ? `background-color: ${tokens.accent}; border-radius: ${cellRadius}px; min-width: 24px; padding: 2px 4px; box-shadow: 0 3px 10px ${hexToRgba(tokens.accent, 0.36)};`
                            : isSelected
                                ? `background-color: ${tokens.accentSoft}; border: 1px solid ${tokens.accentBorder}; border-radius: ${cellRadius}px; min-width: 24px; padding: 1px 3px;`
                                : `border: 1px solid transparent; border-radius: ${cellRadius}px; min-width: 24px; padding: 2px 4px;`,
                    }));

                    cellCol.add_child(new St.Label({
                        text: isValid ? String(currentDay) : '',
                        x_align: Clutter.ActorAlign.CENTER,
                        style: isToday
                            ? `font-size: 11px; font-weight: 800; color: ${tokens.accentContrast}; text-align: center;`
                            : isSelected
                                ? `font-size: 11px; font-weight: 700; color: ${tokens.accent}; text-align: center;`
                                : `font-size: 11px; font-weight: ${isWeekend ? 400 : 600}; color: ${isWeekend ? tokens.textMuted : tokens.textPrimary}; text-align: center;`,
                    }));

                    if (isToday || isSelected) {
                        cellCol.add_child(new St.Widget({
                            width: 3,
                            height: 3,
                            x_align: Clutter.ActorAlign.CENTER,
                            style: `background-color: ${isToday ? tokens.accentContrast : tokens.accent}; border-radius: 999px;`,
                        }));
                    }

                    const btn = new St.Button({
                        x_expand: true,
                        y_expand: true,
                        y_align: Clutter.ActorAlign.CENTER,
                        x_align: Clutter.ActorAlign.CENTER,
                        reactive: isValid,
                        child: cellCol,
                    });
                    if (isValid) {
                        btn.connect('clicked', () => {
                            selectedDay = currentDay;
                            render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                        });
                    }
                    gridLayout.attach(btn, c, gridRow, 1, 1);
                    day += 1;
                }
            }

            if (showWk && weekColBox) {
                const wrap = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    x_expand: true,
                    y_expand: true,
                    style: 'spacing: 4px;',
                }));
                wrap.add_child(weekColBox);
                wrap.add_child(gridWidget);
                right.add_child(wrap);
            } else {
                right.add_child(gridWidget);
            }
            root.add_child(right);
            ctx.contentBox.add_child(root);
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 60, checkDateRollover);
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
