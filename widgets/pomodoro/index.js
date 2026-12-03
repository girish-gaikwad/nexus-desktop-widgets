import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { pickContrastText } from '../../themes/tokens.js';
import { IconButton, SegmentedControl, ToggleDot, loadIcon } from '../ui/components.js';
import { RingGauge } from '../ui/charts.js';

export const pomodoroDefinition = {
    id: 'pomodoro',
    name: 'Pomodoro',
    description: 'Animated focus ring with work/break phase shifts and session dots.',
    category: 'time',
    icon: 'timer',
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
        let startBtnLbl = null;
        let startBtnIcon = null;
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

        const phaseAccent = (tokens) => {
            if (tokens.tintEnabled) return tokens.accent;
            if (mode === 'short') return tokens.semantic.success;
            if (mode === 'long') return tokens.semantic.info;
            return tokens.accent;
        };

        const phaseLabel = () => {
            if (mode === 'long') return 'LONG RECOVERY';
            if (mode === 'short') return 'SHORT BREAK';
            return 'DEEP WORK';
        };

        const syncDisplay = () => {
            if (timeLbl) timeLbl.text = formatSec(remainingSec);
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
            startBtnLbl = null;
            startBtnIcon = null;

            const activeColor = phaseAccent(tokens);
            const btnContrast = pickContrastText(activeColor);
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
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                const stack = new St.Widget({
                    width: 84,
                    height: 84,
                    layout_manager: new Clutter.BinLayout(),
                });
                ring = RingGauge(getFrac, tokens, { size: 84, lineWidth: 5, color: activeColor });
                timeLbl = new St.Label({
                    text: formatSec(remainingSec),
                    style: `font-family: "${tokens.monoFamily}"; font-size: 16px; font-weight: 800; color: ${tokens.textPrimary};`,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                });
                stack.add_child(ring);
                stack.add_child(timeLbl);
                box.add_child(stack);

                const ctrl = new St.BoxLayout(boxLayoutProps({ vertical: false, style: `spacing: ${tokens.spacing.md}px;` }));
                ctrl.add_child(IconButton(running ? 'pause' : 'play', tokens, () => {
                    running = !running;
                    render({ ...lastParams, tokens: ctx.getTokens() });
                }, { size: 14, accent: true, accentColor: activeColor, filled: true }));
                ctrl.add_child(IconButton('refresh', tokens, () => {
                    running = false;
                    remainingSec = durationFor(mode);
                    syncDisplay();
                }, { size: 13 }));
                box.add_child(ctrl);
                ctx.contentBox.add_child(box);
                return;
            }

            // Standard / Expanded layout
            const topRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));

            topRow.add_child(SegmentedControl(
                [{ id: 'work', label: 'Focus' }, { id: 'short', label: 'Break' }],
                mode === 'work' ? 'work' : 'short',
                tokens,
                (nextId) => {
                    running = false;
                    mode = nextId;
                    remainingSec = durationFor(mode);
                    render({ ...lastParams, tokens: ctx.getTokens() });
                }
            ));
            topRow.add_child(new St.Widget({ x_expand: true }));

            const dots = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));
            const completedInCycle = sessions % 4;
            for (let i = 0; i < 4; i++) {
                dots.add_child(ToggleDot(i < completedInCycle, tokens, {
                    size: 7,
                    color: activeColor,
                    pulse: i === completedInCycle - 1,
                }));
            }
            topRow.add_child(dots);
            ctx.contentBox.add_child(topRow);

            const body = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: isWide ? `spacing: ${tokens.spacing.xl}px; margin-top: 6px;` : `spacing: ${tokens.spacing.md}px; margin-top: 6px;`,
            }));

            const ringSize = sizeMode === 'expanded' ? 108 : 84;
            const ringStack = new St.Widget({
                width: ringSize,
                height: ringSize,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                layout_manager: new Clutter.BinLayout(),
            });
            ring = RingGauge(getFrac, tokens, { size: ringSize, lineWidth: 6, color: activeColor });

            const centerBox = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            timeLbl = new St.Label({
                text: formatSec(remainingSec),
                style: `font-family: "${tokens.monoFamily}"; font-size: ${sizeMode === 'expanded' ? 21 : 17}px; font-weight: 800; color: ${tokens.textPrimary};`,
            });
            centerBox.add_child(timeLbl);
            ringStack.add_child(ring);
            ringStack.add_child(centerBox);
            body.add_child(ringStack);

            const rightCol = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.md}px;`,
            }));

            rightCol.add_child(new St.Label({
                text: phaseLabel(),
                style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; letter-spacing: 1px; color: ${activeColor};`,
            }));

            const ctrlRadius = tokens.radii?.control ?? 10;
            const actions = new St.BoxLayout(boxLayoutProps({ vertical: false, style: `spacing: ${tokens.spacing.md}px;` }));

            const startContent = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));
            startBtnIcon = loadIcon(running ? 'pause' : 'play', 13, btnContrast);
            startBtnLbl = new St.Label({
                text: running ? 'Pause' : 'Start',
                style: `font-size: 12px; font-weight: 700; color: ${btnContrast};`,
            });
            startContent.add_child(startBtnIcon);
            startContent.add_child(startBtnLbl);

            const startBtn = new St.Button({
                x_expand: true,
                can_focus: true,
                style: `background-color: ${activeColor}; border-radius: ${ctrlRadius}px; padding: 8px 14px;`,
                child: startContent,
            });
            startBtn.connect('clicked', () => {
                running = !running;
                render({ ...lastParams, tokens: ctx.getTokens() });
            });

            const resetBtn = IconButton('refresh', tokens, () => {
                running = false;
                remainingSec = durationFor(mode);
                syncDisplay();
            }, { size: 14, filled: true, btnSize: 34 });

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
