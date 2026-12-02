import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createMonoMeta, createSparkline, createStatusPill } from '../common.js';
import {
    readCpuUsage,
    readMemoryUsage,
    readDiskUsage,
    readNetworkSpeed,
    readCpuTempC,
    formatSpeed,
} from '../../utils/system-info.js';

const MAX_SAMPLES = 30;

export const systemHudDefinition = {
    id: 'system-hud',
    name: 'System HUD',
    description: 'Multi-accent hardware telemetry with CPU, RAM graphs, disk, and network.',
    category: 'system',
    icon: 'utilities-system-monitor-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 5 },
    defaultSettings: {
        refreshSeconds: 2,
    },
    configSchema: {
        refreshSeconds: { type: 'int', label: 'Refresh Interval (s)', min: 1, max: 30 },
    },
    create(ctx) {
        let timerId = 0;
        const cpuSamples = Array(MAX_SAMPLES).fill(0);
        const ramSamples = Array(MAX_SAMPLES).fill(0);
        let cpuVal = null;
        let tempPill = null;
        let ramVal = null;
        let ramSub = null;
        let cpuGraph = null;
        let ramGraph = null;
        let footerMeta = null;
        let lastParams = null;

        const update = () => {
            const cpu = readCpuUsage();
            const mem = readMemoryUsage();
            const disk = readDiskUsage('/');
            const net = readNetworkSpeed();
            const temp = readCpuTempC();

            cpuSamples.push(cpu);
            if (cpuSamples.length > MAX_SAMPLES) cpuSamples.shift();
            ramSamples.push(mem.percent);
            if (ramSamples.length > MAX_SAMPLES) ramSamples.shift();

            if (cpuVal) cpuVal.text = `${cpu}%`;
            if (tempPill) tempPill.text = temp !== null ? `${temp}°C` : 'CPU';
            if (ramVal) ramVal.text = `${mem.percent}%`;
            if (ramSub) ramSub.text = `${mem.usedGb}/${mem.totalGb}G`;
            if (cpuGraph) cpuGraph.queue_repaint();
            if (ramGraph) ramGraph.queue_repaint();
            if (footerMeta) {
                footerMeta.text = `NET ↓${formatSpeed(net.downKbps)} ↑${formatSpeed(net.upKbps)}  •  DISK ${disk.usedGb}/${disk.totalGb}G (${disk.percent}%)`;
            }
            return GLib.SOURCE_CONTINUE;
        };

        const buildTile = (iconName, title, accentHex, tokens, samples, badgeText, compact) => {
            const tile = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: ${tokens.elevatedBg}; border: 1px solid ${tokens.borderSubtle}; border-radius: 12px; padding: ${compact ? 8 : 10}px;`,
            }));

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 5px;',
            }));
            top.add_child(new St.Icon({
                icon_name: iconName,
                icon_size: 13,
                style: `color: ${accentHex};`,
            }));
            top.add_child(new St.Label({
                text: title,
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.5px; color: ${tokens.textSecondary};`,
            }));
            const pill = badgeText ? createStatusPill(badgeText, tokens, accentHex) : null;
            if (pill) top.add_child(pill);
            tile.add_child(top);

            const valLbl = new St.Label({
                text: '0%',
                style: `font-size: ${compact ? 18 : 24}px; font-weight: 800; color: ${tokens.textPrimary}; margin-top: 2px;`,
            });
            tile.add_child(valLbl);

            const graph = createSparkline(samples, tokens, {
                color: accentHex,
                fillAlpha: 0.16,
                height: compact ? 28 : 42,
            });
            tile.add_child(graph);

            return { tile, valLbl, pill, graph };
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            footerMeta = null;

            const cpuAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.green;
            const ramAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.violet;
            const isCompact = sizeMode === 'compact';

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 8px;',
            }));

            const row = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 8px;',
            }));

            const cpuTile = buildTile('utilities-system-monitor-symbolic', 'CPU', cpuAccent, tokens, cpuSamples, isCompact ? null : '--°C', isCompact);
            cpuVal = cpuTile.valLbl;
            tempPill = cpuTile.pill;
            cpuGraph = cpuTile.graph;

            const ramTile = buildTile('drive-harddisk-symbolic', 'RAM', ramAccent, tokens, ramSamples, isCompact ? null : '0/0G', isCompact);
            ramVal = ramTile.valLbl;
            ramSub = ramTile.pill;
            ramGraph = ramTile.graph;

            row.add_child(cpuTile.tile);
            row.add_child(ramTile.tile);
            root.add_child(row);

            if (sizeMode === 'expanded') {
                footerMeta = createMonoMeta('NET 0 KB/s  •  DISK 0%', tokens, 10);
                root.add_child(footerMeta);
            }

            ctx.contentBox.add_child(root);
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
