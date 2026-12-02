import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

let _cachedGpu = null;
let _lastFetchUs = 0;
let _inFlight = false;

/**
 * Queries NVIDIA GPU metrics asynchronously using nvidia-smi with caching
 * and graceful fallback on unsupported hardware.
 */
export function queryNvidiaGpuAsync(minIntervalMs = 2500) {
    const nowUs = GLib.get_monotonic_time();
    if (_cachedGpu && (nowUs - _lastFetchUs) < minIntervalMs * 1000) {
        return Promise.resolve(_cachedGpu);
    }
    if (_inFlight) {
        return Promise.resolve(_cachedGpu || { available: false, reason: 'Querying...' });
    }

    const nvidiaSmi = GLib.find_program_in_path('nvidia-smi');
    if (!nvidiaSmi) {
        _cachedGpu = { available: false, reason: 'nvidia-smi not installed' };
        return Promise.resolve(_cachedGpu);
    }

    _inFlight = true;
    return new Promise((resolve) => {
        try {
            const proc = Gio.Subprocess.new(
                [
                    nvidiaSmi,
                    '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw,fan.speed',
                    '--format=csv,noheader,nounits',
                ],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );

            proc.communicate_utf8_async(null, null, (p, res) => {
                _inFlight = false;
                try {
                    const [ok, stdout, stderr] = p.communicate_utf8_finish(res);
                    if (!ok || p.get_exit_status() !== 0 || !stdout?.trim()) {
                        _cachedGpu = {
                            available: false,
                            reason: stderr?.trim() || 'No NVIDIA GPU detected',
                        };
                        _lastFetchUs = GLib.get_monotonic_time();
                        resolve(_cachedGpu);
                        return;
                    }

                    const line = stdout.trim().split('\n')[0];
                    const cols = line.split(',').map(s => s.trim());
                    const parseNum = (v) => {
                        const n = parseFloat(v);
                        return Number.isFinite(n) ? n : null;
                    };

                    _cachedGpu = {
                        available: true,
                        name: cols[0] || 'NVIDIA GPU',
                        utilization: parseNum(cols[1]) ?? 0,
                        vramUsedMb: parseNum(cols[2]) ?? 0,
                        vramTotalMb: parseNum(cols[3]) ?? 0,
                        temperature: parseNum(cols[4]),
                        powerDrawW: parseNum(cols[5]),
                        fanSpeedPct: parseNum(cols[6]),
                    };
                    _lastFetchUs = GLib.get_monotonic_time();
                    resolve(_cachedGpu);
                } catch (e) {
                    _cachedGpu = { available: false, reason: e.message };
                    resolve(_cachedGpu);
                }
            });
        } catch (e) {
            _inFlight = false;
            _cachedGpu = { available: false, reason: e.message };
            resolve(_cachedGpu);
        }
    });
}
