/*
 * Actor lifecycle & cleanup tracker.
 * Actor destruction tracking pattern adapted from Desktop Widgets (GPL-3.0).
 */
import GLib from 'gi://GLib';

const DESTROYED_ACTORS = new WeakSet();
const WATCHED_ACTORS = new WeakSet();

export function watchActorLifecycle(actor) {
    if (!actor || WATCHED_ACTORS.has(actor)) {
        return actor;
    }
    WATCHED_ACTORS.add(actor);
    if (typeof actor.connect === 'function') {
        actor.connect('destroy', () => DESTROYED_ACTORS.add(actor));
    }
    return actor;
}

export function isActorDestroyed(actor) {
    if (!actor || DESTROYED_ACTORS.has(actor)) {
        return true;
    }
    const flag = actor.is_destroyed;
    return typeof flag === 'function' ? !!flag.call(actor) : Boolean(flag);
}

/**
 * Tracks GLib timers, GObject signal connections, file monitors, and custom
 * disposers for a widget or controller so everything is deterministically freed.
 */
export class ResourceTracker {
    constructor() {
        this._timers = new Set();
        this._signals = [];
        this._monitors = new Set();
        this._disposers = [];
    }

    addTimeout(priority, intervalMs, callback) {
        const id = GLib.timeout_add(priority, intervalMs, () => {
            const keep = callback();
            if (keep === GLib.SOURCE_REMOVE || keep === false) {
                this._timers.delete(id);
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        });
        this._timers.add(id);
        return id;
    }

    addSeconds(priority, intervalSec, callback) {
        const id = GLib.timeout_add_seconds(priority, intervalSec, () => {
            const keep = callback();
            if (keep === GLib.SOURCE_REMOVE || keep === false) {
                this._timers.delete(id);
                return GLib.SOURCE_REMOVE;
            }
            return GLib.SOURCE_CONTINUE;
        });
        this._timers.add(id);
        return id;
    }

    removeTimer(id) {
        if (id && this._timers.has(id)) {
            this._timers.delete(id);
            try {
                GLib.Source.remove(id);
            } catch (_e) {
                // Already removed
            }
        }
    }

    connectSignal(obj, signalName, handler) {
        if (!obj || typeof obj.connect !== 'function') return 0;
        const id = obj.connect(signalName, handler);
        this._signals.push({ obj, id });
        return id;
    }

    addMonitor(monitor) {
        if (monitor) {
            this._monitors.add(monitor);
        }
        return monitor;
    }

    addDisposer(fn) {
        if (typeof fn === 'function') {
            this._disposers.push(fn);
        }
    }

    destroyAll() {
        for (const id of [...this._timers]) {
            try {
                GLib.Source.remove(id);
            } catch (_e) {
                // Ignore
            }
        }
        this._timers.clear();

        for (const { obj, id } of this._signals) {
            try {
                if (obj && typeof obj.disconnect === 'function') {
                    obj.disconnect(id);
                }
            } catch (_e) {
                // Ignore
            }
        }
        this._signals = [];

        for (const monitor of this._monitors) {
            try {
                monitor.cancel();
            } catch (_e) {
                // Ignore
            }
        }
        this._monitors.clear();

        for (const fn of this._disposers) {
            try {
                fn();
            } catch (_e) {
                // Ignore
            }
        }
        this._disposers = [];
    }
}
