import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    createHeader,
    createMonoMeta,
    createProgressBar,
    createSparkline,
    createStatusPill,
    setEllipsize,
} from '../common.js';
import { queryNvidiaGpuAsync } from '../../utils/gpu-info.js';

const MAX_SAMPLES = 28;

export const nvidiaMonitorDefinition = {
    id: 'nvidia-monitor',
    name: 'NVIDIA Monitor',
    description: 'Hardware GPU telemetry: utilization graph, VRAM bar, temp, power, and fan.',
    category: 'system',
    icon: 'video-display-symbolic',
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
        const gpuSamples = Array(MAX_SAMPLES).fill(0);
        let nameLbl = null;
        let utilVal = null;
        let tempPill = null;
        let gpuGraph = null;
        let vramVal = null;
        let vramBar = null;
        let metaLbl = null;
        let fallbackLbl = null;
        let metricsBox = null;
        let lastParams = null;

        const update = () => {
            const intervalMs = Math.max(2000, (ctx.getSettings().refreshSeconds || 3) * 1000);
            queryNvidiaGpuAsync(intervalMs - 200).then((gpu) => {
                if (!metricsBox || !fallbackLbl) return;
                if (!gpu.available) {
                    metricsBox.hide();
                    fallbackLbl.show();
                    fallbackLbl.text = gpu.reason || 'NVIDIA GPU unavailable';
                    return;
                }
                fallbackLbl.hide();
                metricsBox.show();

                gpuSamples.push(gpu.utilization);
                if (gpuSamples.length > MAX_SAMPLES) gpuSamples.shift();

                if (nameLbl) nameLbl.text = gpu.name.replace('NVIDIA GeForce ', '');
                if (utilVal) utilVal.text = `${gpu.utilization}%`;
                if (tempPill) tempPill.text = gpu.temperature !== null ? `${gpu.temperature}°C` : 'GPU';
                if (gpuGraph) gpuGraph.queue_repaint();

                const vramPct = gpu.vramTotalMb > 0 ? Math.round((gpu.vramUsedMb / gpu.vramTotalMb) * 100) : 0;
                if (vramVal) vramVal.text = `${Math.round(gpu.vramUsedMb)}/${Math.round(gpu.vramTotalMb)} MB`;
                if (vramBar) vramBar.update(vramPct);

                if (metaLbl) {
                    const parts = [];
                    if (gpu.powerDrawW !== null) parts.push(`${gpu.powerDrawW.toFixed(0)}W`);
                    if (gpu.fanSpeedPct !== null) parts.push(`FAN ${gpu.fanSpeedPct}%`);
                    metaLbl.text = parts.join('  •  ') || 'ACTIVE';
                }
            }).catch(() => {});
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            gpuGraph = null;
            vramBar = null;
            metaLbl = null;

            const vramAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.green;

            const { row } = createHeader('video-display-symbolic', 'NVIDIA GPU', tokens);
            tempPill = createStatusPill('--°C', tokens, tokens.accent);
            row.add_child(tempPill);
            ctx.contentBox.add_child(row);

            fallbackLbl = new St.Label({
                text: 'Querying GPU...',
                style: `font-size: 12px; color: ${tokens.textMuted}; margin-top: 8px;`,
                visible: false,
            });
            ctx.contentBox.add_child(fallbackLbl);

            metricsBox = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 5px; margin-top: 4px;',
            }));

            const topRow = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.END, style: 'spacing: 8px;' }));
            utilVal = new St.Label({
                text: '0%',
                style: `font-size: ${sizeMode === 'compact' ? 22 : 28}px; font-weight: 800; color: ${tokens.textPrimary};`,
            });
            nameLbl = setEllipsize(new St.Label({
                text: 'GPU',
                x_expand: true,
                style: `font-size: 11px; font-weight: 600; color: ${tokens.textSecondary}; margin-bottom: 4px;`,
            }));
            topRow.add_child(utilVal);
            topRow.add_child(nameLbl);
            metricsBox.add_child(topRow);

            if (sizeMode !== 'compact') {
                gpuGraph = createSparkline(gpuSamples, tokens, { color: tokens.accent, height: 34 });
                metricsBox.add_child(gpuGraph);
            }

            const vTop = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            vTop.add_child(new St.Label({
                text: 'VRAM',
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
            }));
            vramVal = new St.Label({
                text: '0 MB',
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            vTop.add_child(vramVal);
            vramBar = createProgressBar(0, tokens, 5, vramAccent);
            metricsBox.add_child(vTop);
            metricsBox.add_child(vramBar.track);

            if (sizeMode === 'expanded') {
                metaLbl = createMonoMeta('', tokens, 10);
                metricsBox.add_child(metaLbl);
            }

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
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
