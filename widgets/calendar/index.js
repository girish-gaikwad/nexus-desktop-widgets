import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';

export const calendarDefinition = {
    id: 'calendar',
    name: 'Calendar',
    description: 'Two-column desktop calendar with today highlight and monthly grid.',
    category: 'time',
    icon: 'x-office-calendar-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        firstDayOfWeek: 'sunday', // 'sunday' | 'monday'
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
        let lastParams = null;

        const render = (params) => {
            lastParams = params;
            const { sizeMode, tokens, settings } = params;
            ctx.contentBox.destroy_all_children();

            const today = GLib.DateTime.new_now_local();
            const firstOfMonth = GLib.DateTime.new_local(viewYear, viewMonth, 1, 0, 0, 0);
            const isWide = sizeMode !== 'compact';

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                style: isWide ? 'spacing: 16px;' : 'spacing: 6px;',
            }));

            // Left Column: Day-of-week + Big Date (like reference screenshot)
            if (isWide) {
                const left = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    y_expand: true,
                    style: 'min-width: 110px;',
                }));
                left.add_child(new St.Label({
                    text: today.format('%A').toUpperCase(),
                    style: `font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: ${tokens.accent};`,
                }));
                left.add_child(new St.Label({
                    text: String(today.get_day_of_month()),
                    style: `font-size: 38px; font-weight: 800; color: ${tokens.textPrimary}; margin-top: -2px;`,
                }));

                const spacer = new St.Widget({ y_expand: true });
                left.add_child(spacer);

                const agenda = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `border-left: 2.5px solid ${tokens.accent}; padding-left: 8px;`,
                }));
                agenda.add_child(new St.Label({
                    text: today.format('%B %Y'),
                    style: `font-size: 11px; font-weight: 600; color: ${tokens.textPrimary};`,
                }));
                agenda.add_child(new St.Label({
                    text: `Week ${today.get_week_of_year()}`,
                    style: `font-size: 10px; color: ${tokens.textMuted};`,
                }));
                left.add_child(agenda);
                root.add_child(left);
            }

            // Right Column: Month header + 7-column grid
            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 4px;',
            }));

            const header = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            header.add_child(new St.Label({
                text: firstOfMonth.format('%B').toUpperCase(),
                x_expand: true,
                style: `font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: ${tokens.accent};`,
            }));

            const prevBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'go-previous-symbolic', icon_size: 12 }),
            });
            prevBtn.connect('clicked', () => {
                viewMonth -= 1;
                if (viewMonth < 1) { viewMonth = 12; viewYear -= 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            const nextBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'go-next-symbolic', icon_size: 12 }),
            });
            nextBtn.connect('clicked', () => {
                viewMonth += 1;
                if (viewMonth > 12) { viewMonth = 1; viewYear += 1; }
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            header.add_child(prevBtn);
            header.add_child(nextBtn);
            right.add_child(header);

            const startMonday = settings.firstDayOfWeek === 'monday';
            const weekdayRow = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            for (let i = 0; i < 7; i++) {
                const dayOffset = startMonday ? i : (i + 6) % 7;
                const refDt = GLib.DateTime.new_local(2024, 1, 1 + dayOffset, 12, 0, 0);
                weekdayRow.add_child(new St.Label({
                    text: refDt.format('%a').slice(0, 1).toUpperCase(),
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
                for (let c = 0; c < 7; c++) {
                    const isValid = day >= 1 && day <= daysInMonth;
                    const isToday = isValid &&
                        viewYear === today.get_year() &&
                        viewMonth === today.get_month() &&
                        day === today.get_day_of_month();

                    const cell = new St.Bin({
                        x_expand: true,
                        y_align: Clutter.ActorAlign.CENTER,
                        x_align: Clutter.ActorAlign.CENTER,
                        child: new St.Label({
                            text: isValid ? String(day) : '',
                            style: isToday
                                ? `font-size: 11px; font-weight: 800; color: #111315; background-color: ${tokens.accent}; border-radius: 999px; min-width: 22px; padding: 2px 4px; text-align: center;`
                                : `font-size: 11px; font-weight: 500; color: ${tokens.textPrimary}; min-width: 22px; padding: 2px 4px; text-align: center;`,
                        }),
                    });
                    rowBox.add_child(cell);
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
