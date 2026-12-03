import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    StatPill,
    UnavailableState,
    WidgetHeader,
    setEllipsize,
} from '../ui/components.js';
import { ArcGauge, BarMeter, RingGauge } from '../ui/charts.js';
import { queryNvidiaGpuAsync } from '../../utils/gpu-info.js';

export const nvidiaMonitorDefinition = {
    id: 'nvidia-monitor',
    name: 'NVIDIA Monitor',
    description: 'GPU utilization arc, VRAM meter, temperature, power draw, and fan radial.',
    category: 'system',
    icon: 'gpu',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        refreshSeconds: 3,
    },
    configSchema: {
        refreshSeconds: { type: 'int', label: 'Refresh Interval (s)', min: 2, max: 30 },
    },
    create(ctx) {
        let timerId = 0;
        let currentUtil = 0;
        let currentFan = 0;
        let nameLbl = null;
        let utilVal = null;
        let tempPill = null;
        let gpuArc = null;
        let fanRing = null;
        let fanVal = null;
        let vramVal = null;
        let vramBar = null;
        let powerPill = null;
        let fallbackBox = null;
        let metricsBox = null;
        let lastParams = null;

        const tempColor = (temp, tokens) => {
            if (tokens.tintEnabled || temp === null) return tokens.accent;
            if (temp >= 83) return tokens.semantic.danger;
            if (temp >= 70) return tokens.semantic.warning;
            return tokens.accent;
        };

        const update = () => {
            const intervalMs = Math.max(2000, (ctx.getSettings().refreshSeconds || 3) * 1000);
            queryNvidiaGpuAsync(intervalMs - 200).then((gpu) => {
                if (!metricsBox || !fallbackBox) return;
                if (!gpu.available) {
                    metricsBox.hide();
                    fallbackBox.show();
                    ctx.setUnavailable?.(true);
                    return;
                }
                ctx.setUnavailable?.(false);
                fallbackBox.hide();
                metricsBox.show();

                const tokens = ctx.getTokens();
                currentUtil = Math.max(0, Math.min(100, gpu.utilization || 0));
                currentFan = Math.max(0, Math.min(100, gpu.fanSpeedPct ?? 0));

                if (nameLbl) nameLbl.text = gpu.name.replace('NVIDIA GeForce ', '');
                if (utilVal) utilVal.text = `${currentUtil}%`;
                if (tempPill && tempPill._label) {
                    tempPill._label.text = gpu.temperature !== null ? `${gpu.temperature}°C` : 'GPU';
                    tempPill._label.set_style(`font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tempColor(gpu.temperature, tokens)};`);
                }
                if (gpuArc) gpuArc.queue_repaint();
                if (fanRing) fanRing.queue_repaint();
                if (fanVal) fanVal.text = gpu.fanSpeedPct !== null ? `${gpu.fanSpeedPct}%` : '--';

                const vramPct = gpu.vramTotalMb > 0 ? Math.round((gpu.vramUsedMb / gpu.vramTotalMb) * 100) : 0;
                if (vramVal) vramVal.text = `${(gpu.vramUsedMb / 1024).toFixed(1)}/${(gpu.vramTotalMb / 1024).toFixed(1)} GB`;
                if (vramBar) vramBar.update(vramPct);

                if (powerPill && powerPill._label) {
                    powerPill._label.text = gpu.powerDrawW !== null ? `${gpu.powerDrawW.toFixed(0)}W` : '--W';
                }
            }).catch(() => {});
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            if (vramBar) { vramBar.destroy(); vramBar = null; }
            gpuArc = null;
            fanRing = null;
            fanVal = null;
            powerPill = null;

            const nvGreen = tokens.tintEnabled ? tokens.accent : tokens.palette.nvidiaGreen;

            const { row } = WidgetHeader('gpu', 'NVIDIA GPU', tokens, { accent: nvGreen });
            tempPill = StatPill('--°C', tokens, { icon: 'thermometer', color: nvGreen });
            row.add_child(tempPill);
            ctx.contentBox.add_child(row);

            fallbackBox = UnavailableState({
                icon: 'gpu',
                title: 'GPU Unavailable',
                reason: 'NVIDIA driver tools not found',
                actionLabel: 'Retry',
                onAction: () => update(),
            }, tokens);
            fallbackBox.hide();
            ctx.contentBox.add_child(fallbackBox);

            metricsBox = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.sm}px; margin-top: 6px;`,
            }));

            const heroRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.lg}px;`,
            }));

            const arcSize = sizeMode === 'compact' ? 68 : sizeMode === 'expanded' ? 92 : 78;
            const arcStack = new St.Widget({
                width: arcSize,
                height: arcSize,
                layout_manager: new Clutter.BinLayout(),
            });
            gpuArc = ArcGauge(() => currentUtil / 100, tokens, { size: arcSize, lineWidth: 5.5, color: nvGreen });
            utilVal = new St.Label({
                text: '0%',
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: `font-family: "${tokens.monoFamily}"; font-size: ${sizeMode === 'compact' ? 14 : 18}px; font-weight: 800; color: ${tokens.textPrimary};`,
            });
            arcStack.add_child(gpuArc);
            arcStack.add_child(utilVal);
            heroRow.add_child(arcStack);

            const infoCol = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));

            nameLbl = setEllipsize(new St.Label({
                text: 'GeForce GPU',
                style: `font-size: 12.5px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            infoCol.add_child(nameLbl);

            const vRow = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            vRow.add_child(new St.Label({
                text: 'VRAM',
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; font-weight: 700; color: ${tokens.textMuted};`,
            }));
            vramVal = new St.Label({
                text: '0/0 GB',
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            vRow.add_child(vramVal);
            infoCol.add_child(vRow);

            vramBar = BarMeter(0, tokens, {
                height: 5,
                color: nvGreen,
                tracker: ctx.tracker,
                reducedMotion: ctx.isReducedMotion?.(),
            });
            infoCol.add_child(vramBar.track);

            if (sizeMode !== 'compact') {
                const pills = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px; margin-top: 2px;`,
                }));
                powerPill = StatPill('--W', tokens, { icon: 'bolt', color: nvGreen, subtle: true });
                pills.add_child(powerPill);

                const fanBox = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `background-color: ${tokens.surfaceInset}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tokens.radii?.chip ?? 6}px; padding: 2px 7px; spacing: 5px;`,
                }));
                fanRing = RingGauge(() => currentFan / 100, tokens, { size: 16, lineWidth: 2.2, color: nvGreen });
                fanVal = new St.Label({
                    text: '--',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.textSecondary};`,
                });
                fanBox.add_child(fanRing);
                fanBox.add_child(fanVal);
                pills.add_child(fanBox);

                infoCol.add_child(pills);
            }

            heroRow.add_child(infoCol);
            metricsBox.add_child(heroRow);
            ctx.contentBox.add_child(metricsBox);
            update();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            const interval = Math.max(2, ctx.getSettings().refreshSeconds || 3);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, interval, update);
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => { render(p); startTimer(); },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                timerId = 0;
                if (vramBar) { vramBar.destroy(); vramBar = null; }
            },
        };
    },
};
