import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import {
    readCpuUsage,
    readMemoryUsage,
    readCpuTempC,
} from '../../utils/system-info.js';

const MAX_SAMPLES = 30;

export const systemHudDefinition = {
    id: 'system-hud',
    name: 'System HUD',
    description: 'Live CPU & RAM sub-cards with sparkline graphs and temperature.',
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
        const cpuSamples = Array(MAX_SAMPLES).fill(0);
        const ramSamples = Array(MAX_SAMPLES).fill(0);
        let cpuVal = null;
        let tempLbl = null;
        let ramVal = null;
        let cpuGraph = null;
        let ramGraph = null;
        let lastParams = null;

        const paintSparkline = (area, samples, tokens) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            const [ar, ag, ab] = parseHexColor(tokens.accent);
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            const step = w / Math.max(1, samples.length - 1);
            cr.moveTo(0, h);
            samples.forEach((val, idx) => {
                const x = idx * step;
                const y = h - (Math.max(0, Math.min(100, val)) / 100) * (h - 4) - 2;
                cr.lineTo(x, y);
            });
            cr.lineTo(w, h);
            cr.closePath();
            cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.16);
            cr.fill();

            cr.setLineWidth(1.8);
            cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.90);
            samples.forEach((val, idx) => {
                const x = idx * step;
                const y = h - (Math.max(0, Math.min(100, val)) / 100) * (h - 4) - 2;
                if (idx === 0) cr.moveTo(x, y);
                else cr.lineTo(x, y);
            });
            cr.stroke();
        };

        const update = () => {
            const cpu = readCpuUsage();
            const mem = readMemoryUsage();
            const temp = readCpuTempC();

            cpuSamples.push(cpu);
            if (cpuSamples.length > MAX_SAMPLES) cpuSamples.shift();
            ramSamples.push(mem.percent);
            if (ramSamples.length > MAX_SAMPLES) ramSamples.shift();

            if (cpuVal) cpuVal.text = `${cpu}%`;
            if (tempLbl) tempLbl.text = temp !== null ? `${temp}°C` : '';
            if (ramVal) ramVal.text = `${mem.percent}%`;
            if (cpuGraph) cpuGraph.queue_repaint();
            if (ramGraph) ramGraph.queue_repaint();
            return GLib.SOURCE_CONTINUE;
        };

        const buildTile = (iconName, title, tokens, samples, showTemp = false) => {
            const tile = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                style: `background-color: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 10px;`,
            }));

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 5px;',
            }));
            top.add_child(new St.Icon({
                icon_name: iconName,
                icon_size: 13,
                style: `color: ${tokens.textMuted};`,
            }));
            top.add_child(new St.Label({
                text: title,
                x_expand: true,
                style: `font-size: 11px; font-weight: 600; color: ${tokens.textMuted};`,
            }));
            let extraLbl = null;
            if (showTemp) {
                extraLbl = new St.Label({
                    text: '',
                    style: `font-size: 11px; font-weight: 600; color: ${tokens.textMuted};`,
                });
                top.add_child(extraLbl);
            }
            tile.add_child(top);

            const valLbl = new St.Label({
                text: '0%',
                style: `font-size: 22px; font-weight: 700; color: ${tokens.textPrimary}; margin-top: 2px;`,
            });
            tile.add_child(valLbl);

            const graph = new St.DrawingArea({
                x_expand: true,
                y_expand: true,
                style: 'min-height: 44px; margin-top: 6px;',
            });
            graph.connect('repaint', (area) => paintSparkline(area, samples, tokens));
            tile.add_child(graph);

            return { tile, valLbl, extraLbl, graph };
        };

        const render = (params) => {
            lastParams = params;
            const { tokens } = params;
            ctx.contentBox.destroy_all_children();

            const row = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 10px;',
            }));

            const cpuTile = buildTile('utilities-system-monitor-symbolic', 'CPU', tokens, cpuSamples, true);
            cpuVal = cpuTile.valLbl;
            tempLbl = cpuTile.extraLbl;
            cpuGraph = cpuTile.graph;

            const ramTile = buildTile('drive-harddisk-symbolic', 'RAM', tokens, ramSamples, false);
            ramVal = ramTile.valLbl;
            ramGraph = ramTile.graph;

            row.add_child(cpuTile.tile);
            row.add_child(ramTile.tile);
            ctx.contentBox.add_child(row);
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
