import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createIconButton, setEllipsize } from '../common.js';

export const calendarDefinition = {
    id: 'calendar',
    name: 'Calendar',
    description: 'Responsive calendar with selected date, today indicator, and adaptive grid.',
    category: 'time',
    icon: 'x-office-calendar-symbolic',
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
        let lastParams = null;

        const render = (params) => {
            lastParams = params;
            const { sizeMode, isWide, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const today = GLib.DateTime.new_now_local();
            const firstOfMonth = GLib.DateTime.new_local(viewYear, viewMonth, 1, 0, 0, 0);
            const showLeftPane = isWide && sizeMode !== 'compact';

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !showLeftPane,
                x_expand: true,
                y_expand: true,
                style: showLeftPane ? 'spacing: 16px;' : 'spacing: 6px;',
            }));

            if (showLeftPane) {
                const left = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    style: 'min-width: 108px;',
                }));
                const activeDay = Math.min(selectedDay, GLib.Date.get_days_in_month(viewMonth, viewYear));
                const selDt = GLib.DateTime.new_local(viewYear, viewMonth, activeDay, 12, 0, 0);

                left.add_child(setEllipsize(new St.Label({
                    text: selDt.format('%A').toUpperCase(),
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.9px; color: ${tokens.accent};`,
                })));
                left.add_child(new St.Label({
                    text: String(activeDay),
                    style: `font-size: ${sizeMode === 'expanded' ? 42 : 36}px; font-weight: 800; color: ${tokens.textPrimary}; margin-top: -2px;`,
                }));
                left.add_child(new St.Widget({ y_expand: true }));

                const meta = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `border-left: 2.5px solid ${tokens.accent}; padding-left: 8px;`,
                }));
                meta.add_child(setEllipsize(new St.Label({
                    text: selDt.format('%b %e, %Y'),
                    style: `font-size: 11px; font-weight: 600; color: ${tokens.textPrimary};`,
                })));
                meta.add_child(new St.Label({
                    text: `W${selDt.get_week_of_year()} • Day ${selDt.get_day_of_year()}`,
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
                }));
                left.add_child(meta);
                root.add_child(left);
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 4px;',
            }));

            const header = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));
            header.add_child(setEllipsize(new St.Label({
                text: firstOfMonth.format(sizeMode === 'compact' ? '%b %Y' : '%B %Y').toUpperCase(),
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 11px; font-weight: 700; letter-spacing: 0.7px; color: ${tokens.accent};`,
            })));

            header.add_child(createIconButton('go-previous-symbolic', tokens, () => {
                viewMonth -= 1;
                if (viewMonth < 1) { viewMonth = 12; viewYear -= 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));

            if (sizeMode !== 'compact') {
                header.add_child(createIconButton('go-home-symbolic', tokens, () => {
                    const t = GLib.DateTime.new_now_local();
                    viewYear = t.get_year();
                    viewMonth = t.get_month();
                    selectedDay = t.get_day_of_month();
                    render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                }, { size: 12 }));
            }

            header.add_child(createIconButton('go-next-symbolic', tokens, () => {
                viewMonth += 1;
                if (viewMonth > 12) { viewMonth = 1; viewYear += 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));
            right.add_child(header);

            const startMonday = settings.firstDayOfWeek === 'monday';
            const showWk = Boolean(settings.showWeekNumbers) && sizeMode === 'expanded';
            const weekdayRow = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            if (showWk) {
                weekdayRow.add_child(new St.Label({
                    text: 'W',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted}; width: 20px; text-align: center;`,
                }));
            }
            for (let i = 0; i < 7; i++) {
                const dayOffset = startMonday ? i : (i + 6) % 7;
                const refDt = GLib.DateTime.new_local(2024, 1, 1 + dayOffset, 12, 0, 0);
                weekdayRow.add_child(new St.Label({
                    text: refDt.format('%a').slice(0, sizeMode === 'expanded' ? 2 : 1).toUpperCase(),
                    x_expand: true,
                    style: `font-size: 10px; font-weight: 700; color: ${tokens.textMuted}; text-align: center;`,
                }));
            }
            right.add_child(weekdayRow);

            const daysInMonth = GLib.Date.get_days_in_month(viewMonth, viewYear);
            const firstDow = firstOfMonth.get_day_of_week();
            const leadingBlanks = startMonday ? (firstDow - 1) : (firstDow % 7);

            const gridBox = new St.BoxLayout(boxLayoutProps({ vertical: true, y_expand: true, style: 'spacing: 2px;' }));
            let day = 1 - leadingBlanks;

            for (let r = 0; r < 6; r++) {
                if (day > daysInMonth) break;
                const rowBox = new St.BoxLayout(boxLayoutProps({ vertical: false, y_expand: true }));
                if (showWk) {
                    const sampleDay = Math.max(1, Math.min(daysInMonth, day));
                    const wkDt = GLib.DateTime.new_local(viewYear, viewMonth, sampleDay, 12, 0, 0);
                    rowBox.add_child(new St.Label({
                        text: String(wkDt.get_week_of_year()),
                        style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted}; width: 20px; text-align: center;`,
                        y_align: Clutter.ActorAlign.CENTER,
                    }));
                }

                for (let c = 0; c < 7; c++) {
                    const currentDay = day;
                    const isValid = currentDay >= 1 && currentDay <= daysInMonth;
                    const isToday = isValid &&
                        viewYear === today.get_year() &&
                        viewMonth === today.get_month() &&
                        currentDay === today.get_day_of_month();
                    const isSelected = isValid && currentDay === selectedDay && !isToday;

                    const lbl = new St.Label({
                        text: isValid ? String(currentDay) : '',
                        style: isToday
                            ? `font-size: 11px; font-weight: 800; color: #101114; background-color: ${tokens.accent}; border-radius: 999px; min-width: 22px; padding: 2px 4px; text-align: center;`
                            : isSelected
                                ? `font-size: 11px; font-weight: 700; color: ${tokens.accent}; border: 1px solid ${tokens.accentBorder}; border-radius: 999px; min-width: 22px; padding: 1px 3px; text-align: center;`
                                : `font-size: 11px; font-weight: 500; color: ${tokens.textPrimary}; min-width: 22px; padding: 2px 4px; text-align: center;`,
                    });

                    const btn = new St.Button({
                        x_expand: true,
                        y_align: Clutter.ActorAlign.CENTER,
                        x_align: Clutter.ActorAlign.CENTER,
                        reactive: isValid,
                        child: lbl,
                    });
                    if (isValid) {
                        btn.connect('clicked', () => {
                            selectedDay = currentDay;
                            render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                        });
                    }
                    rowBox.add_child(btn);
                    day += 1;
                }
                gridBox.add_child(rowBox);
            }

            right.add_child(gridBox);
            root.add_child(right);
            ctx.contentBox.add_child(root);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
