import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createProgressBar } from '../common.js';

export const pomodoroDefinition = {
    id: 'pomodoro',
    name: 'Pomodoro',
    description: 'Focus timer with work sessions, short/long breaks, and session counter.',
    category: 'time',
    icon: 'alarm-symbolic',
    defaultSpan: { colSpan: 2, rowSpan: 2 },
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
        let modeLbl = null;
        let progress = null;
        let playBtnIcon = null;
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
            const total = Math.max(1, durationFor(mode));
            if (timeLbl) timeLbl.text = formatSec(remainingSec);
            if (modeLbl) {
                const label = mode === 'work' ? 'Focus' : mode === 'short' ? 'Short Break' : 'Long Break';
                modeLbl.text = `${label} • ${sessions} done`;
            }
            if (progress) {
                const pct = ((total - remainingSec) / total) * 100;
                progress.update(pct);
            }
            if (playBtnIcon) {
                playBtnIcon.icon_name = running ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
            }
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
            syncDisplay();
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('alarm-symbolic', 'POMODORO', tokens);
            ctx.contentBox.add_child(row);

            timeLbl = new St.Label({
                text: formatSec(remainingSec),
                style: `font-size: ${sizeMode === 'compact' ? 24 : 32}px; font-weight: 700; color: ${tokens.textPrimary}; margin-top: 6px;`,
                x_align: Clutter.ActorAlign.CENTER,
            });
            modeLbl = new St.Label({
                text: '',
                style: `font-size: 11px; color: ${tokens.textMuted}; margin-bottom: 6px;`,
                x_align: Clutter.ActorAlign.CENTER,
            });

            progress = createProgressBar(0, tokens, 5);

            const controls = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 8px; margin-top: 8px;',
            }));

            playBtnIcon = new St.Icon({
                icon_name: running ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
                icon_size: 15,
            });
            const playBtn = new St.Button({
                style_class: 'nexus-w-pill-btn',
                style: `background-color: ${tokens.accentSoft}; color: ${tokens.accent}; border-radius: 999px; padding: 6px 14px;`,
                child: playBtnIcon,
            });
            playBtn.connect('clicked', () => {
                running = !running;
                syncDisplay();
            });

            const resetBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'view-refresh-symbolic', icon_size: 14 }),
            });
            resetBtn.connect('clicked', () => {
                running = false;
                remainingSec = durationFor(mode);
                syncDisplay();
            });

            const skipBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-skip-forward-symbolic', icon_size: 14 }),
            });
            skipBtn.connect('clicked', () => {
                running = false;
                mode = mode === 'work' ? 'short' : 'work';
                remainingSec = durationFor(mode);
                syncDisplay();
            });

            controls.add_child(playBtn);
            controls.add_child(resetBtn);
            controls.add_child(skipBtn);

            ctx.contentBox.add_child(timeLbl);
            ctx.contentBox.add_child(modeLbl);
            ctx.contentBox.add_child(progress.track);
            ctx.contentBox.add_child(controls);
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
