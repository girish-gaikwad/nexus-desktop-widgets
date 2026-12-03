import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    Divider,
    ToggleDot,
    WidgetHeader,
    setEllipsize,
} from '../ui/components.js';
import { BarMeter, Sparkline } from '../ui/charts.js';
import {
    readUptimeFormatted,
    readNetworkSpeed,
    readDiskUsage,
    readCpuUsage,
    formatSpeed,
} from '../../utils/system-info.js';

const MAX_NET_SAMPLES = 24;

export const terminalMonitorDefinition = {
    id: 'terminal-monitor',
    name: 'Terminal Monitor',
    description: 'Clean mono telemetry readout with uptime hero and live network sparklines.',
    category: 'system',
    icon: 'terminal',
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
        const netSamples = Array(MAX_NET_SAMPLES).fill(0);
        let uptimeLbl = null;
        let downVal = null;
        let upVal = null;
        let cpuVal = null;
        let diskVal = null;
        let diskBar = null;
        let netSpark = null;
        let lastParams = null;

        const update = () => {
            try {
                const net = readNetworkSpeed() || { downKbps: 0, upKbps: 0 };
                const disk = readDiskUsage('/') || { usedGb: 0, totalGb: 0, percent: 0 };
                const cpu = readCpuUsage() ?? 0;

                const norm = Math.min(100, Math.round((((net.downKbps || 0) + (net.upKbps || 0)) / 2048) * 100));
                netSamples.push(norm);
                if (netSamples.length > MAX_NET_SAMPLES) netSamples.shift();

                if (uptimeLbl) uptimeLbl.text = readUptimeFormatted() || '0m';
                if (downVal) downVal.text = formatSpeed(net.downKbps || 0);
                if (upVal) upVal.text = formatSpeed(net.upKbps || 0);
                if (cpuVal) cpuVal.text = `${cpu}%`;
                if (diskVal) diskVal.text = `${disk.usedGb ?? 0}/${disk.totalGb ?? 0}G`;
                if (diskBar) diskBar.update(disk.percent || 0);
                if (netSpark) netSpark.queue_repaint();
            } catch (_e) {
                // Keep last valid telemetry
            }
            return GLib.SOURCE_CONTINUE;
        };

        const makeRow = (key, tokens, accent = false) => {
            const row = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'spacing: 8px;' }));
            row.add_child(new St.Label({
                text: `› ${key}`,
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
            }));
            const val = setEllipsize(new St.Label({
                text: '--',
                style: `font-family: "${tokens.monoFamily}"; font-size: 10.5px; font-weight: 700; color: ${accent ? tokens.accent : tokens.textPrimary};`,
            }));
            row.add_child(val);
            return { row, val };
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            if (diskBar) { diskBar.destroy(); diskBar = null; }
            netSpark = null;

            const { row } = WidgetHeader('terminal', 'SYS // TELEMETRY', tokens, { compact: sizeMode === 'compact' });
            row.add_child(ToggleDot(true, tokens, { size: 6, pulse: true }));
            ctx.contentBox.add_child(row);

            const body = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: ${tokens.surfaceInset}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tokens.radii?.control ?? 10}px; padding: ${sizeMode === 'compact' ? 8 : 10}px; margin-top: 6px; spacing: 5px;`,
            }));

            const hostLine = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.END,
                style: 'spacing: 6px;',
            }));
            hostLine.add_child(new St.Label({
                text: `${GLib.get_user_name() || 'user'}@${GLib.get_host_name() || 'localhost'}`,
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.accent};`,
            }));
            uptimeLbl = new St.Label({
                text: readUptimeFormatted(),
                style: `font-family: "${tokens.monoFamily}"; font-size: ${sizeMode === 'compact' ? 12 : 14}px; font-weight: 800; color: ${tokens.textPrimary};`,
            });
            hostLine.add_child(uptimeLbl);
            body.add_child(hostLine);

            if (sizeMode !== 'compact') {
                netSpark = Sparkline(netSamples, tokens, {
                    color: tokens.accent,
                    fillAlpha: 0.18,
                    height: sizeMode === 'expanded' ? 36 : 26,
                });
                body.add_child(netSpark);
            }

            body.add_child(Divider(tokens, { margin: 2 }));

            const rDown = makeRow('RX', tokens, true);
            downVal = rDown.val;
            body.add_child(rDown.row);

            const rUp = makeRow('TX', tokens);
            upVal = rUp.val;
            body.add_child(rUp.row);

            if (sizeMode === 'expanded') {
                const rCpu = makeRow('CPU', tokens, true);
                cpuVal = rCpu.val;
                body.add_child(rCpu.row);
            } else {
                cpuVal = null;
            }

            const rDisk = makeRow('DISK /', tokens);
            diskVal = rDisk.val;
            body.add_child(rDisk.row);

            diskBar = BarMeter(0, tokens, {
                height: 4,
                tracker: ctx.tracker,
                reducedMotion: ctx.isReducedMotion?.(),
            });
            body.add_child(diskBar.track);

            ctx.contentBox.add_child(body);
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
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                timerId = 0;
                if (diskBar) { diskBar.destroy(); diskBar = null; }
            },
        };
    },
};
