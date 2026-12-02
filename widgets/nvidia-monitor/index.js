import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createProgressBar } from '../common.js';
import { queryNvidiaGpuAsync } from '../../utils/gpu-info.js';

export const nvidiaMonitorDefinition = {
    id: 'nvidia-monitor',
    name: 'NVIDIA Monitor',
    description: 'GPU utilization, VRAM usage, temperature, power draw, and fan speed.',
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
        let nameLbl = null;
        let utilVal = null;
        let utilBar = null;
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
                if (nameLbl) nameLbl.text = gpu.name;
                if (utilVal) utilVal.text = `${gpu.utilization}%`;
                if (utilBar) utilBar.update(gpu.utilization);
                const vramPct = gpu.vramTotalMb > 0 ? Math.round((gpu.vramUsedMb / gpu.vramTotalMb) * 100) : 0;
                if (vramVal) vramVal.text = `${Math.round(gpu.vramUsedMb)} / ${Math.round(gpu.vramTotalMb)} MB`;
                if (vramBar) vramBar.update(vramPct);

                if (metaLbl) {
                    const parts = [];
                    if (gpu.temperature !== null) parts.push(`${gpu.temperature}°C`);
                    if (gpu.powerDrawW !== null) parts.push(`${gpu.powerDrawW.toFixed(0)}W`);
                    if (gpu.fanSpeedPct !== null) parts.push(`Fan ${gpu.fanSpeedPct}%`);
                    metaLbl.text = parts.join('  •  ');
                }
            }).catch(() => {});
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('video-display-symbolic', 'NVIDIA GPU', tokens);
            ctx.contentBox.add_child(row);

            fallbackLbl = new St.Label({
                text: 'Querying GPU...',
                style: `font-size: 12px; color: ${tokens.textMuted}; margin-top: 8px;`,
                visible: false,
            });
            ctx.contentBox.add_child(fallbackLbl);

            metricsBox = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 5px; margin-top: 4px;' }));
            nameLbl = new St.Label({
                text: 'NVIDIA GPU',
                style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            metricsBox.add_child(nameLbl);

            const uTop = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            uTop.add_child(new St.Label({ text: 'GPU Load', x_expand: true, style: `font-size: 11px; color: ${tokens.textMuted};` }));
            utilVal = new St.Label({ text: '0%', style: `font-size: 11px; font-weight: 700; color: ${tokens.textPrimary};` });
            uTop.add_child(utilVal);
            utilBar = createProgressBar(0, tokens, 5);
            metricsBox.add_child(uTop);
            metricsBox.add_child(utilBar.track);

            const vTop = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-top: 3px;' }));
            vTop.add_child(new St.Label({ text: 'VRAM', x_expand: true, style: `font-size: 11px; color: ${tokens.textMuted};` }));
            vramVal = new St.Label({ text: '0 MB', style: `font-size: 11px; font-weight: 700; color: ${tokens.textPrimary};` });
            vTop.add_child(vramVal);
            vramBar = createProgressBar(0, tokens, 5);
            metricsBox.add_child(vTop);
            metricsBox.add_child(vramBar.track);

            metaLbl = new St.Label({
                text: '',
                style: `font-size: 11px; color: ${tokens.accent}; margin-top: 4px;`,
            });
            metricsBox.add_child(metaLbl);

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
