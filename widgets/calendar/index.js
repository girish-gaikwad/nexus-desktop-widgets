import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';

export const calendarDefinition = {
    id: 'calendar',
    name: 'Calendar',
    description: 'Monthly calendar with month navigation, week numbers, and today highlight.',
    category: 'time',
    icon: 'x-office-calendar-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 3 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 5 },
    defaultSettings: {
        firstDayOfWeek: 'monday', // 'monday' | 'sunday'
        showWeekNumbers: false,
    },
    configSchema: {
        firstDayOfWeek: { type: 'enum', label: 'First Day of Week', options: ['monday', 'sunday'] },
        showWeekNumbers: { type: 'boolean', label: 'Show Week Numbers' },
    },
    create(ctx) {
        const now = GLib.DateTime.new_now_local();
        let viewYear = now.get_year();
        let viewMonth = now.get_month();
        let lastParams = null;

        const render = (params) => {
            lastParams = params;
            const { sizeMode, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const today = GLib.DateTime.new_now_local();
            const firstOfMonth = GLib.DateTime.new_local(viewYear, viewMonth, 1, 0, 0, 0);
            const monthTitle = firstOfMonth.format('%B %Y');

            // Header with month navigation
            const header = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'margin-bottom: 6px;',
            }));
            const titleLbl = new St.Label({
                text: monthTitle,
                style: `font-size: ${sizeMode === 'compact' ? 12 : 14}px; font-weight: 700; color: ${tokens.textPrimary};`,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            const prevBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'go-previous-symbolic', icon_size: 13 }),
            });
            prevBtn.connect('clicked', () => {
                viewMonth -= 1;
                if (viewMonth < 1) { viewMonth = 12; viewYear -= 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            const todayBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'go-home-symbolic', icon_size: 12 }),
            });
            todayBtn.connect('clicked', () => {
                const t = GLib.DateTime.new_now_local();
                viewYear = t.get_year();
                viewMonth = t.get_month();
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            const nextBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'go-next-symbolic', icon_size: 13 }),
            });
            nextBtn.connect('clicked', () => {
                viewMonth += 1;
                if (viewMonth > 12) { viewMonth = 1; viewYear += 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });

            header.add_child(titleLbl);
            header.add_child(prevBtn);
            header.add_child(todayBtn);
            header.add_child(nextBtn);
            ctx.contentBox.add_child(header);

            // Weekday labels (localized via GLib)
            const startMonday = settings.firstDayOfWeek !== 'sunday';
            const showWk = Boolean(settings.showWeekNumbers) && sizeMode !== 'compact';
            const weekdayRow = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-bottom: 4px;' }));
            if (showWk) {
                weekdayRow.add_child(new St.Label({
                    text: 'Wk',
                    style: `font-size: 10px; color: ${tokens.textMuted}; width: 22px; text-align: center;`,
                }));
            }
            // 2024-01-01 was Monday
            for (let i = 0; i < 7; i++) {
                const dayOffset = startMonday ? i : (i + 6) % 7;
                const refDt = GLib.DateTime.new_local(2024, 1, 1 + dayOffset, 12, 0, 0);
                const lbl = new St.Label({
                    text: refDt.format('%a').slice(0, 2),
                    x_expand: true,
                    style: `font-size: 10px; font-weight: 700; color: ${tokens.textMuted}; text-align: center;`,
                });
                weekdayRow.add_child(lbl);
            }
            ctx.contentBox.add_child(weekdayRow);

            // Compute days in month
            const daysInMonth = GLib.Date.get_days_in_month(viewMonth, viewYear);
            const firstDow = firstOfMonth.get_day_of_week(); // 1=Mon..7=Sun
            const leadingBlanks = startMonday ? (firstDow - 1) : (firstDow % 7);

            const gridBox = new St.BoxLayout(boxLayoutProps({ vertical: true, y_expand: true, style: 'spacing: 2px;' }));
            let day = 1 - leadingBlanks;

            for (let row = 0; row < 6; row++) {
                if (day > daysInMonth) break;
                const rowBox = new St.BoxLayout(boxLayoutProps({ vertical: false, y_expand: true }));
                if (showWk) {
                    const sampleDay = Math.max(1, Math.min(daysInMonth, day));
                    const wkDt = GLib.DateTime.new_local(viewYear, viewMonth, sampleDay, 12, 0, 0);
                    rowBox.add_child(new St.Label({
                        text: String(wkDt.get_week_of_year()),
                        style: `font-size: 9px; color: ${tokens.textMuted}; width: 22px; text-align: center;`,
                        y_align: Clutter.ActorAlign.CENTER,
                    }));
                }

                for (let col = 0; col < 7; col++) {
                    const isValid = day >= 1 && day <= daysInMonth;
                    const isToday = isValid &&
                        viewYear === today.get_year() &&
                        viewMonth === today.get_month() &&
                        day === today.get_day_of_month();

                    const cell = new St.Label({
                        text: isValid ? String(day) : '',
                        x_expand: true,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: isToday
                            ? `font-size: 11px; font-weight: 700; color: #111315; background-color: ${tokens.accent}; border-radius: 6px; padding: 2px 0; text-align: center;`
                            : `font-size: 11px; color: ${tokens.textPrimary}; padding: 2px 0; text-align: center;`,
                    });
                    rowBox.add_child(cell);
                    day += 1;
                }
                gridBox.add_child(rowBox);
            }

            ctx.contentBox.add_child(gridBox);
        };

        return {
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            destroy: () => {},
        };
    },
};
