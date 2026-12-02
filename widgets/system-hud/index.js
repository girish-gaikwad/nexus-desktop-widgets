import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createProgressBar } from '../common.js';
import {
    readCpuUsage,
    readMemoryUsage,
    readDiskUsage,
    readNetworkSpeed,
    readCpuTempC,
    formatSpeed,
} from '../../utils/system-info.js';

export const systemHudDefinition = {
    id: 'system-hud',
    name: 'System HUD',
    description: 'Live CPU, RAM, disk, network activity, and CPU temperature.',
    category: 'system',
    icon: 'utilities-system-monitor-symbolic',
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
        let cpuBar = null;
        let ramBar = null;
        let diskBar = null;
        let cpuVal = null;
        let ramVal = null;
        let diskVal = null;
        let netLbl = null;
        let tempLbl = null;
        let lastParams = null;

        const update = () => {
            const cpu = readCpuUsage();
            const mem = readMemoryUsage();
            const disk = readDiskUsage('/');
            const net = readNetworkSpeed();
            const temp = readCpuTempC();

            if (cpuVal) cpuVal.text = `${cpu}%`;
            if (cpuBar) cpuBar.update(cpu);
            if (ramVal) ramVal.text = `${mem.usedGb}/${mem.totalGb} GB`;
            if (ramBar) ramBar.update(mem.percent);
            if (diskVal) diskVal.text = `${disk.percent}%`;
            if (diskBar) diskBar.update(disk.percent);
            if (netLbl) netLbl.text = `↓ ${formatSpeed(net.downKbps)}  ↑ ${formatSpeed(net.upKbps)}`;
            if (tempLbl) tempLbl.text = temp !== null ? `${temp}°C` : '';
            return GLib.SOURCE_CONTINUE;
        };

        const addMetricRow = (parent, label, tokens) => {
            const box = new St.BoxLayout(boxLayoutProps({ vertical: true, style: 'spacing: 3px; margin-top: 5px;' }));
            const top = new St.BoxLayout(boxLayoutProps({ vertical: false }));
            top.add_child(new St.Label({
                text: label,
                x_expand: true,
                style: `font-size: 11px; color: ${tokens.textMuted};`,
            }));
            const val = new St.Label({
                text: '0%',
                style: `font-size: 11px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            top.add_child(val);
            const bar = createProgressBar(0, tokens, 5);
            box.add_child(top);
            box.add_child(bar.track);
            parent.add_child(box);
            return { val, bar };
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();

            const { row } = createHeader('utilities-system-monitor-symbolic', 'SYSTEM HUD', tokens);
            tempLbl = new St.Label({
                text: '',
                style: `font-size: 11px; font-weight: 700; color: ${tokens.accent};`,
                y_align: Clutter.ActorAlign.CENTER,
            });
            row.add_child(tempLbl);
            ctx.contentBox.add_child(row);

            const cpuR = addMetricRow(ctx.contentBox, 'CPU', tokens);
            cpuVal = cpuR.val;
            cpuBar = cpuR.bar;

            const ramR = addMetricRow(ctx.contentBox, 'Memory', tokens);
            ramVal = ramR.val;
            ramBar = ramR.bar;

            if (sizeMode !== 'compact') {
                const diskR = addMetricRow(ctx.contentBox, 'Disk (/)', tokens);
                diskVal = diskR.val;
                diskBar = diskR.bar;
            } else {
                diskVal = null;
                diskBar = null;
            }

            netLbl = new St.Label({
                text: '↓ 0 KB/s  ↑ 0 KB/s',
                style: `font-size: 11px; color: ${tokens.textMuted}; margin-top: 6px;`,
            });
            ctx.contentBox.add_child(netLbl);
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
