import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createCircularProgress, createIconButton, createStatusPill } from '../common.js';

export const pomodoroDefinition = {
    id: 'pomodoro',
    name: 'Pomodoro',
    description: 'Focus timer with circular progress, segmented states, and session tracking.',
    category: 'time',
    icon: 'alarm-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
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
        let mode = 'work';
        let running = false;
        let sessions = 0;
        let remainingSec = (ctx.getSettings().workMinutes || 25) * 60;
        let timerId = 0;
        let timeLbl = null;
        let statusLbl = null;
        let startBtnLbl = null;
        let ring = null;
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
            if (statusLbl) statusLbl.text = `${sessions % 4}/4`;
            if (startBtnLbl) startBtnLbl.text = running ? 'Pause' : 'Start';
            if (ring) ring.queue_repaint();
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
            const { sizeMode, isWide, tokens } = params;
            ctx.contentBox.destroy_all_children();
            ring = null;
            timeLbl = null;
            statusLbl = null;
            startBtnLbl = null;

            const getFrac = () => {
                const total = Math.max(1, durationFor(mode));
                return (total - remainingSec) / total;
            };

            if (sizeMode === 'compact') {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    x_expand: true,
                    y_expand: true,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 6px;',
                }));
                const stack = new St.Widget({
                    width: 82,
                    height: 82,
                    layout_manager: new Clutter.BinLayout(),
                });
                ring = createCircularProgress(getFrac, tokens, { size: 82, lineWidth: 5 });
                timeLbl = new St.Label({
                    text: formatSec(remainingSec),
                    style: `font-family: "${tokens.monoFamily}"; font-size: 16px; font-weight: 800; color: ${tokens.textPrimary};`,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                stack.add_child(ring);
                stack.add_child(timeLbl);
                box.add_child(stack);

                const ctrl = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'spacing: 8px;' }));
                ctrl.add_child(createIconButton(
                    running ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
                    tokens,
                    () => {
                        running = !running;
                        render({ ...lastParams, tokens: ctx.getTokens() });
                    },
                    { size: 15, accent: true }
                ));
                ctrl.add_child(createIconButton('view-refresh-symbolic', tokens, () => {
                    running = false;
                    remainingSec = durationFor(mode);
                    syncDisplay();
                }, { size: 14 }));
                box.add_child(ctrl);
                ctx.contentBox.add_child(box);
                return;
            }

            // Standard / Expanded layout
            const topRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 6px;',
            }));

            const segBar = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                style: `background-color: ${tokens.elevatedBg}; border-radius: 9px; padding: 3px; spacing: 3px;`,
            }));
            const makeSeg = (label, active, onClick) => {
                const b = new St.Button({
                    style: active
                        ? `background-color: ${tokens.accentSoft}; color: ${tokens.accent}; border-radius: 7px; padding: 3px 12px; font-size: 11px; font-weight: 700;`
                        : `color: ${tokens.textMuted}; border-radius: 7px; padding: 3px 12px; font-size: 11px; font-weight: 600;`,
                    child: new St.Label({ text: label }),
                });
                b.connect('clicked', onClick);
                return b;
            };
            segBar.add_child(makeSeg('Focus', mode === 'work', () => {
                running = false; mode = 'work'; remainingSec = durationFor(mode);
                render({ ...lastParams, tokens: ctx.getTokens() });
            }));
            segBar.add_child(makeSeg('Break', mode !== 'work', () => {
                running = false; mode = 'short'; remainingSec = durationFor(mode);
                render({ ...lastParams, tokens: ctx.getTokens() });
            }));
            topRow.add_child(segBar);
            topRow.add_child(new St.Widget({ x_expand: true }));
            statusLbl = createStatusPill(`${sessions % 4}/4`, tokens);
            topRow.add_child(statusLbl);
            ctx.contentBox.add_child(topRow);

            const body = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: isWide ? 'spacing: 16px; margin-top: 6px;' : 'spacing: 8px; margin-top: 6px;',
            }));

            const ringSize = sizeMode === 'expanded' ? 100 : 78;
            const ringStack = new St.Widget({
                width: ringSize,
                height: ringSize,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                layout_manager: new Clutter.BinLayout(),
            });
            ring = createCircularProgress(getFrac, tokens, { size: ringSize, lineWidth: 5.5 });
            timeLbl = new St.Label({
                text: formatSec(remainingSec),
                style: `font-family: "${tokens.monoFamily}"; font-size: ${sizeMode === 'expanded' ? 20 : 16}px; font-weight: 800; color: ${tokens.textPrimary};`,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            ringStack.add_child(ring);
            ringStack.add_child(timeLbl);
            body.add_child(ringStack);

            const rightCol = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 8px;',
            }));

            if (sizeMode === 'expanded') {
                rightCol.add_child(new St.Label({
                    text: mode === 'work' ? 'Deep Work Session' : mode === 'long' ? 'Long Recovery' : 'Short Break',
                    style: `font-size: 12px; font-weight: 600; color: ${tokens.textSecondary};`,
                }));
            }

            const actions = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'spacing: 8px;' }));
            startBtnLbl = new St.Label({ text: running ? 'Pause' : 'Start' });
            const startBtn = new St.Button({
                x_expand: true,
                style: `background-color: ${tokens.accent}; color: #101114; border-radius: 10px; padding: 7px 14px; font-size: 12px; font-weight: 700;`,
                child: startBtnLbl,
            });
            startBtn.connect('clicked', () => {
                running = !running;
                syncDisplay();
            });
            const resetBtn = new St.Button({
                x_expand: true,
                style: `background-color: ${tokens.elevatedBg}; color: ${tokens.textPrimary}; border: 1px solid ${tokens.borderSubtle}; border-radius: 10px; padding: 7px 14px; font-size: 12px; font-weight: 600;`,
                child: new St.Label({ text: 'Reset' }),
            });
            resetBtn.connect('clicked', () => {
                running = false;
                remainingSec = durationFor(mode);
                syncDisplay();
            });
            actions.add_child(startBtn);
            actions.add_child(resetBtn);
            rightCol.add_child(actions);

            body.add_child(rightCol);
            ctx.contentBox.add_child(body);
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
