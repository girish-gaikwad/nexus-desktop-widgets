import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import { readTextFile } from './filesystem.js';

let _prevCpu = null;
let _prevNet = null;

export function readCpuUsage() {
    const raw = readTextFile('/proc/stat', '');
    const firstLine = raw.split('\n')[0] || '';
    const parts = firstLine.trim().split(/\s+/).slice(1).map(Number);
    if (parts.length < 4 || parts.some(n => !Number.isFinite(n))) {
        return 0;
    }
    const idle = parts[3] + (parts[4] || 0);
    const total = parts.reduce((a, b) => a + b, 0);

    if (!_prevCpu) {
        _prevCpu = { idle, total };
        return 0;
    }
    const dTotal = total - _prevCpu.total;
    const dIdle = idle - _prevCpu.idle;
    _prevCpu = { idle, total };
    if (dTotal <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
}

export function readMemoryUsage() {
    const raw = readTextFile('/proc/meminfo', '');
    let totalKb = 0;
    let availKb = 0;
    for (const line of raw.split('\n')) {
        if (line.startsWith('MemTotal:')) {
            totalKb = parseInt(line.replace(/\D+/g, ''), 10) || 0;
        } else if (line.startsWith('MemAvailable:')) {
            availKb = parseInt(line.replace(/\D+/g, ''), 10) || 0;
        }
        if (totalKb > 0 && availKb > 0) break;
    }
    if (totalKb <= 0) {
        return { usedGb: 0, totalGb: 0, percent: 0 };
    }
    const usedKb = Math.max(0, totalKb - availKb);
    return {
        usedGb: Number((usedKb / 1048576).toFixed(1)),
        totalGb: Number((totalKb / 1048576).toFixed(1)),
        percent: Math.round((usedKb / totalKb) * 100),
    };
}

export function readDiskUsage(path = '/') {
    try {
        const file = Gio.File.new_for_path(path);
        const info = file.query_filesystem_info('filesystem::size,filesystem::free', null);
        const total = info.get_attribute_uint64('filesystem::size');
        const free = info.get_attribute_uint64('filesystem::free');
        if (total <= 0) return { usedGb: 0, totalGb: 0, percent: 0 };
        const used = Math.max(0, total - free);
        return {
            usedGb: Math.round(used / 1073741824),
            totalGb: Math.round(total / 1073741824),
            percent: Math.round((used / total) * 100),
        };
    } catch (_e) {
        return { usedGb: 0, totalGb: 0, percent: 0 };
    }
}

export function readNetworkSpeed() {
    const raw = readTextFile('/proc/net/dev', '');
    let rxBytes = 0;
    let txBytes = 0;
    for (const line of raw.split('\n').slice(2)) {
        const colon = line.indexOf(':');
        if (colon === -1) continue;
        const iface = line.slice(0, colon).trim();
        if (!iface || iface === 'lo') continue;
        const nums = line.slice(colon + 1).trim().split(/\s+/).map(Number);
        if (nums.length >= 9) {
            rxBytes += nums[0] || 0;
            txBytes += nums[8] || 0;
        }
    }
    const nowUs = GLib.get_monotonic_time();
    if (!_prevNet) {
        _prevNet = { rxBytes, txBytes, nowUs };
        return { downKbps: 0, upKbps: 0 };
    }
    const dtSec = Math.max(0.1, (nowUs - _prevNet.nowUs) / 1000000);
    const downKbps = Math.max(0, Math.round((rxBytes - _prevNet.rxBytes) / 1024 / dtSec));
    const upKbps = Math.max(0, Math.round((txBytes - _prevNet.txBytes) / 1024 / dtSec));
    _prevNet = { rxBytes, txBytes, nowUs };
    return { downKbps, upKbps };
}

export function readCpuTempC() {
    for (let i = 0; i < 8; i++) {
        const type = readTextFile(`/sys/class/thermal/thermal_zone${i}/type`, '').trim().toLowerCase();
        const tempRaw = readTextFile(`/sys/class/thermal/thermal_zone${i}/temp`, '').trim();
        if (!tempRaw) continue;
        const val = parseInt(tempRaw, 10);
        if (!Number.isFinite(val) || val <= 0) continue;
        if (type.includes('x86_pkg') || type.includes('tctl') || type.includes('cpu') || i === 0) {
            return Math.round(val / 1000);
        }
    }
    return null;
}

export function readUptimeFormatted() {
    const raw = readTextFile('/proc/uptime', '0');
    const sec = Math.floor(parseFloat(raw.split(/\s+/)[0]) || 0);
    const days = Math.floor(sec / 86400);
    const hrs = Math.floor((sec % 86400) / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    if (days > 0) return `${days}d ${hrs}h ${mins}m`;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
}

export function formatSpeed(kbps) {
    const val = Number.isFinite(Number(kbps)) ? Math.max(0, Number(kbps)) : 0;
    if (val >= 1024) return `${(val / 1024).toFixed(1)} MB/s`;
    return `${Math.round(val)} KB/s`;
}
