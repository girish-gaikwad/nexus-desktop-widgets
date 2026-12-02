import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createProgressBar, setEllipsize } from '../common.js';
import {
    readUptimeFormatted,
    readNetworkSpeed,
    readDiskUsage,
    readCpuUsage,
    formatSpeed,
} from '../../utils/system-info.js';

export const terminalMonitorDefinition = {
    id: 'terminal-monitor',
    name: 'Terminal Monitor',
    description: 'Developer telemetry readout: uptime, network throughput, and storage.',
    category: 'system',
    icon: 'utilities-terminal-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        refreshSeconds: 2,
    },
    configSchema: {
        refreshSeconds: { type: 'int', label: 'Refresh Interval (s)', min: 1, max: 30 },
    },
    create(ctx) {
        let timerId = 0;
        let linesBox = null;
        let diskBar = null;
        let lastParams = null;

        const addLine = (key, val, tokens, accent = false) => {
            const row = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'spacing: 8px;' }));
            row.add_child(new St.Label({
                text: key,
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
            }));
            row.add_child(setEllipsize(new St.Label({
                text: val,
                style: `font-family: "${tokens.monoFamily}"; font-size: 11px; font-weight: 700; color: ${accent ? tokens.accent : tokens.textPrimary};`,
            })));
            linesBox.add_child(row);
        };

        const update = () => {
            if (!linesBox || !lastParams) return GLib.SOURCE_CONTINUE;
            const { tokens, sizeMode } = lastParams;
            linesBox.destroy_all_children();

            const net = readNetworkSpeed();
            const disk = readDiskUsage('/');
            if (sizeMode !== 'compact') {
                addLine('HOST', GLib.get_host_name(), tokens, true);
            }
            addLine('UPTIME', readUptimeFormatted(), tokens);
            addLine('NET ↓', formatSpeed(net.downKbps), tokens);
            addLine('NET ↑', formatSpeed(net.upKbps), tokens);
            addLine('DISK /', `${disk.usedGb}/${disk.totalGb}G`, tokens);
            if (diskBar) diskBar.update(disk.percent);
            if (sizeMode === 'expanded') {
                addLine('CPU', `${readCpuUsage()}%`, tokens, true);
                addLine('USER', GLib.get_user_name(), tokens);
            }
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            diskBar = null;

            const { row } = createHeader('utilities-terminal-symbolic', 'TELEMETRY', tokens, [], 'LIVE');
            ctx.contentBox.add_child(row);

            linesBox = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                y_expand: true,
                style: 'spacing: 4px; margin-top: 6px;',
            }));
            ctx.contentBox.add_child(linesBox);

            if (sizeMode !== 'compact') {
                diskBar = createProgressBar(0, tokens, 4);
                ctx.contentBox.add_child(diskBar.track);
            }
            update();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            const interval = Math.max(1, ctx.getSettings().refreshSeconds || 2);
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
