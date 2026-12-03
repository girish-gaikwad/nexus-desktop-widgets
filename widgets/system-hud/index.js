import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    IconChip,
    MetricBlock,
    StatPill,
    setEllipsize,
} from '../ui/components.js';
import { BarMeter, Sparkline } from '../ui/charts.js';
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
    description: 'Live CPU & RAM sparklines, disk meter, network throughput, and temperature.',
    category: 'system',
    icon: 'cpu',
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
        const netSamples = Array(MAX_SAMPLES).fill(0);

        let cpuVal = null;
        let tempPill = null;
        let ramVal = null;
        let ramSub = null;
        let cpuGraph = null;
        let ramGraph = null;
        let diskBar = null;
        let diskLbl = null;
        let netDownPill = null;
        let netUpPill = null;
        let netGraph = null;
        let lastParams = null;

        const tempColor = (temp, tokens) => {
            if (tokens.tintEnabled || temp === null) return tokens.accent;
            if (temp >= 82) return tokens.semantic.danger;
            if (temp >= 68) return tokens.semantic.warning;
            return tokens.semantic.info;
        };

        const update = () => {
            const cpu = readCpuUsage();
            const mem = readMemoryUsage();
            const disk = readDiskUsage('/');
            const net = readNetworkSpeed();
            const temp = readCpuTempC();
            const tokens = ctx.getTokens();

            cpuSamples.push(cpu);
            if (cpuSamples.length > MAX_SAMPLES) cpuSamples.shift();
            ramSamples.push(mem.percent);
            if (ramSamples.length > MAX_SAMPLES) ramSamples.shift();

            const netNorm = Math.min(100, Math.round(((net.downKbps + net.upKbps) / 2048) * 100));
            netSamples.push(netNorm);
            if (netSamples.length > MAX_SAMPLES) netSamples.shift();

            if (cpuVal) cpuVal.text = `${cpu}%`;
            if (tempPill && tempPill._label) {
                tempPill._label.text = temp !== null ? `${temp}°C` : 'COOL';
                const tc = tempColor(temp, tokens);
                tempPill._label.set_style(`font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tc};`);
            }
            if (ramVal) ramVal.text = `${mem.percent}%`;
            if (ramSub && ramSub._label) ramSub._label.text = `${mem.usedGb}/${mem.totalGb}G`;
            if (cpuGraph) cpuGraph.queue_repaint();
            if (ramGraph) ramGraph.queue_repaint();
            if (netGraph) netGraph.queue_repaint();
            if (diskBar) diskBar.update(disk.percent);
            if (diskLbl) diskLbl.text = `DISK ${disk.usedGb}/${disk.totalGb}G (${disk.percent}%)`;
            if (netDownPill && netDownPill._label) netDownPill._label.text = formatSpeed(net.downKbps);
            if (netUpPill && netUpPill._label) netUpPill._label.text = formatSpeed(net.upKbps);
            return GLib.SOURCE_CONTINUE;
        };

        const buildTile = (iconName, title, accentHex, tokens, samples, badgeText, compact) => {
            const tileRadius = tokens.radii?.control ?? 10;
            const tile = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tileRadius}px; padding: ${compact ? 8 : 10}px; spacing: 4px;`,
            }));

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));
            top.add_child(IconChip(iconName, tokens, { size: 20, iconSize: 11, color: accentHex }));
            top.add_child(new St.Label({
                text: title,
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; letter-spacing: 0.7px; color: ${tokens.textSecondary};`,
            }));
            const pill = badgeText ? StatPill(badgeText, tokens, { color: accentHex, subtle: true }) : null;
            if (pill) top.add_child(pill);
            tile.add_child(top);

            const metric = MetricBlock({
                value: '0%',
                tokens,
                accent: accentHex,
                size: compact ? 19 : 25,
            });
            tile.add_child(metric.box);

            const graph = Sparkline(samples, tokens, {
                color: accentHex,
                fillAlpha: 0.22,
                height: compact ? 26 : 38,
            });
            tile.add_child(graph);

            return { tile, valLbl: metric.valueLbl, pill, graph };
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode } = params;
            ctx.contentBox.destroy_all_children();
            if (diskBar) { diskBar.destroy(); diskBar = null; }
            cpuGraph = null;
            ramGraph = null;
            diskLbl = null;
            netDownPill = null;
            netUpPill = null;
            netGraph = null;

            const cpuAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.green;
            const ramAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.violet;
            const netAccent = tokens.tintEnabled ? tokens.accent : tokens.palette.cyan;
            const isCompact = sizeMode === 'compact';

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.md}px;`,
            }));

            const row = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_expand: true,
                style: `spacing: ${tokens.spacing.md}px;`,
            }));

            const cpuTile = buildTile('cpu', 'CPU', cpuAccent, tokens, cpuSamples, isCompact ? null : '--°C', isCompact);
            cpuVal = cpuTile.valLbl;
            tempPill = cpuTile.pill;
            cpuGraph = cpuTile.graph;

            const ramTile = buildTile('memory', 'RAM', ramAccent, tokens, ramSamples, isCompact ? null : '0/0G', isCompact);
            ramVal = ramTile.valLbl;
            ramSub = ramTile.pill;
            ramGraph = ramTile.graph;

            row.add_child(cpuTile.tile);
            row.add_child(ramTile.tile);
            root.add_child(row);

            if (sizeMode === 'expanded') {
                const footerCard = new St.BoxLayout(boxLayoutProps({
                    vertical: true,
                    style: `background-color: ${tokens.surfaceInset}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tokens.radii?.control ?? 10}px; padding: 8px 10px; spacing: 6px;`,
                }));

                const netRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                netDownPill = StatPill('0 KB/s', tokens, { icon: 'network-down', color: netAccent });
                netUpPill = StatPill('0 KB/s', tokens, { icon: 'network-up', color: tokens.accent });
                netRow.add_child(netDownPill);
                netRow.add_child(netUpPill);
                netRow.add_child(new St.Widget({ x_expand: true }));
                diskLbl = setEllipsize(new St.Label({
                    text: 'DISK 0%',
                    style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
                }));
                netRow.add_child(diskLbl);
                footerCard.add_child(netRow);

                diskBar = BarMeter(0, tokens, {
                    height: 5,
                    color: cpuAccent,
                    tracker: ctx.tracker,
                    reducedMotion: ctx.isReducedMotion?.(),
                });
                footerCard.add_child(diskBar.track);
                root.add_child(footerCard);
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
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                timerId = 0;
                if (diskBar) { diskBar.destroy(); diskBar = null; }
            },
        };
    },
};
