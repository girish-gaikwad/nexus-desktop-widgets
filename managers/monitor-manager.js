import * as Main from 'resource:///org/gnome/shell/ui/main.js';

/**
 * Tracks connected monitors and usable desktop work areas.
 */
export class MonitorManager {
    constructor() {
        this._listeners = new Set();
        this._signalId = Main.layoutManager.connect('monitors-changed', () => {
            for (const cb of [...this._listeners]) {
                cb();
            }
        });
    }

    getMonitors() {
        return Main.layoutManager.monitors || [];
    }

    getPrimaryIndex() {
        return Main.layoutManager.primaryIndex ?? 0;
    }

    resolveMonitorIndex(monitorKey = 'primary') {
        const monitors = this.getMonitors();
        if (monitors.length === 0) return 0;
        if (monitorKey === 'primary' || monitorKey === null || monitorKey === undefined) {
            return Math.min(this.getPrimaryIndex(), monitors.length - 1);
        }
        const parsed = parseInt(String(monitorKey), 10);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed < monitors.length) {
            return parsed;
        }
        return this.getPrimaryIndex();
    }

    getWorkArea(monitorKey = 'primary') {
        const index = this.resolveMonitorIndex(monitorKey);
        try {
            const area = Main.layoutManager.getWorkAreaForMonitor(index);
            if (area && area.width > 0 && area.height > 0) {
                return { x: area.x, y: area.y, width: area.width, height: area.height, index };
            }
        } catch (_e) {
            // Fallback to monitor geometry
        }
        const mon = this.getMonitors()[index] || { x: 0, y: 0, width: 1920, height: 1080 };
        return { x: mon.x, y: mon.y + 32, width: mon.width, height: Math.max(200, mon.height - 32), index };
    }

    onChanged(cb) {
        this._listeners.add(cb);
        return () => this._listeners.delete(cb);
    }

    destroy() {
        if (this._signalId) {
            try {
                Main.layoutManager.disconnect(this._signalId);
            } catch (_e) {
                // Ignore
            }
            this._signalId = 0;
        }
        this._listeners.clear();
    }
}
