import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { boxLayoutProps } from '../../utils/compatibility.js';

export const pomodoroDefinition = {
    id: 'pomodoro',
    name: 'Pomodoro',
    description: 'Focus & break timer with segmented mode switch and session counter.',
    category: 'time',
    icon: 'alarm-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 4, rowSpan: 4 },
    defaultSettings: {
        workMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
    },
    configSchema: {
        workMinutes: { type: 'int', label: 'Work Duration (min)', min: 1, max: 90 },
        shortBreakMinutes: { type: 'int', label: 'Short Break (min)', min: 1, max: 30 },
        longBreakMinutes: { type: 'int', label: 'Long Break (min)', min: 5, max: 60 },
    },
    create(ctx) {
        let mode = 'work'; // 'work' | 'short' | 'long'
        let running = false;
        let sessions = 0;
        let remainingSec = (ctx.getSettings().workMinutes || 25) * 60;
        let timerId = 0;
        let timeLbl = null;
        let statusLbl = null;
        let startBtnLbl = null;
        let lastParams = null;

        const durationFor = (m) => {
            const s = ctx.getSettings();
            if (m === 'short') return (s.shortBreakMinutes || 5) * 60;
            if (m === 'long') return (s.longBreakMinutes || 15) * 60;
            return (s.workMinutes || 25) * 60;
        };

        const formatSec = (sec) => {
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        };

        const syncDisplay = () => {
            if (timeLbl) timeLbl.text = formatSec(remainingSec);
            if (statusLbl) statusLbl.text = `Completed: ${sessions} / 4`;
            if (startBtnLbl) startBtnLbl.text = running ? 'Pause' : 'Start';
        };

        const tick = () => {
            if (!running) return GLib.SOURCE_CONTINUE;
            if (remainingSec > 0) {
                remainingSec -= 1;
                syncDisplay();
                return GLib.SOURCE_CONTINUE;
            }
            running = false;
            if (mode === 'work') {
                sessions += 1;
                mode = sessions % 4 === 0 ? 'long' : 'short';
                Main.notify('Nexus Pomodoro', 'Focus session complete! Time for a break.');
            } else {
                mode = 'work';
                Main.notify('Nexus Pomodoro', 'Break finished! Ready for next focus session.');
            }
            remainingSec = durationFor(mode);
            if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() });
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens } = params;
            ctx.contentBox.destroy_all_children();

            // Segmented Focus | Break pill bar
            const segBar = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                style: 'background-color: rgba(255,255,255,0.06); border-radius: 10px; padding: 3px; spacing: 4px;',
            }));

            const focusBtn = new St.Button({
                style: mode === 'work'
                    ? `background-color: rgba(255,255,255,0.14); color: ${tokens.textPrimary}; border-radius: 8px; padding: 4px 16px; font-size: 11px; font-weight: 700;`
                    : `color: ${tokens.textMuted}; border-radius: 8px; padding: 4px 16px; font-size: 11px; font-weight: 600;`,
                child: new St.Label({ text: 'Focus' }),
            });
            focusBtn.connect('clicked', () => {
                running = false;
                mode = 'work';
                remainingSec = durationFor(mode);
                render({ ...lastParams, tokens: ctx.getTokens() });
            });

            const breakBtn = new St.Button({
                style: mode !== 'work'
                    ? `background-color: rgba(255,255,255,0.14); color: ${tokens.textPrimary}; border-radius: 8px; padding: 4px 16px; font-size: 11px; font-weight: 700;`
                    : `color: ${tokens.textMuted}; border-radius: 8px; padding: 4px 16px; font-size: 11px; font-weight: 600;`,
                child: new St.Label({ text: 'Break' }),
            });
            breakBtn.connect('clicked', () => {
                running = false;
                mode = 'short';
                remainingSec = durationFor(mode);
                render({ ...lastParams, tokens: ctx.getTokens() });
            });

            segBar.add_child(focusBtn);
            segBar.add_child(breakBtn);
            ctx.contentBox.add_child(segBar);

            const body = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 12px; margin-top: 6px;',
            }));

            const left = new St.BoxLayout(boxLayoutProps({ vertical: true, x_expand: true }));
            left.add_child(new St.Label({
                text: mode === 'work' ? 'Focus' : 'Break',
                style: `font-size: 11px; font-weight: 600; color: ${tokens.textMuted};`,
            }));
            timeLbl = new St.Label({
                text: formatSec(remainingSec),
                style: `font-size: 28px; font-weight: 800; color: ${tokens.textPrimary};`,
            });
            left.add_child(timeLbl);

            statusLbl = new St.Label({
                text: `Completed: ${sessions} / 4`,
                style: `font-size: 11px; color: ${tokens.textMuted};`,
                y_align: Clutter.ActorAlign.START,
            });

            body.add_child(left);
            body.add_child(statusLbl);
            ctx.contentBox.add_child(body);

            const actions = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 8px; margin-top: 4px;',
            }));

            startBtnLbl = new St.Label({ text: running ? 'Pause' : 'Start' });
            const startBtn = new St.Button({
                x_expand: true,
                style: `background-color: ${tokens.accent}; color: #111315; border-radius: 10px; padding: 7px 18px; font-size: 12px; font-weight: 700;`,
                child: startBtnLbl,
            });
            startBtn.connect('clicked', () => {
                running = !running;
                syncDisplay();
            });

            const resetBtn = new St.Button({
                x_expand: true,
                style: `background-color: rgba(255,255,255,0.08); color: ${tokens.textPrimary}; border-radius: 10px; padding: 7px 18px; font-size: 12px; font-weight: 600;`,
                child: new St.Label({ text: 'Reset' }),
            });
            resetBtn.connect('clicked', () => {
                running = false;
                remainingSec = durationFor(mode);
                syncDisplay();
            });

            actions.add_child(startBtn);
            actions.add_child(resetBtn);
            ctx.contentBox.add_child(actions);
            syncDisplay();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 1, tick);
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => {
                if (!running) remainingSec = durationFor(mode);
                render(p);
            },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
