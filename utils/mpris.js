import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gst from 'gi://Gst';
import { logWarn } from './logger.js';

const AUDIO_EXTENSIONS = new Set(['.mp3', '.flac', '.ogg', '.opus', '.wav', '.m4a', '.aac']);
let _gstInitialized = false;

function ensureGst() {
    if (!_gstInitialized) {
        Gst.init(null);
        _gstInitialized = true;
    }
}

/**
 * Discovers active MPRIS2 players on the session D-Bus and provides
 * transport, shuffle, repeat, and metadata controls.
 */
export class MprisController {
    async listPlayers() {
        return new Promise((resolve) => {
            Gio.DBus.session.call(
                'org.freedesktop.DBus',
                '/org/freedesktop/DBus',
                'org.freedesktop.DBus',
                'ListNames',
                null,
                new GLib.VariantType('(as)'),
                Gio.DBusCallFlags.NONE,
                1500,
                null,
                (conn, res) => {
                    try {
                        const ret = conn.call_finish(res);
                        const [names] = ret.deepUnpack();
                        resolve(names.filter(n => n.startsWith('org.mpris.MediaPlayer2.')));
                    } catch (_e) {
                        resolve([]);
                    }
                }
            );
        });
    }

    async getPlayerState(busName) {
        return new Promise((resolve) => {
            Gio.DBus.session.call(
                busName,
                '/org/mpris/MediaPlayer2',
                'org.freedesktop.DBus.Properties',
                'GetAll',
                new GLib.Variant('(s)', ['org.mpris.MediaPlayer2.Player']),
                new GLib.VariantType('(a{sv})'),
                Gio.DBusCallFlags.NONE,
                1500,
                null,
                (conn, res) => {
                    try {
                        const ret = conn.call_finish(res);
                        const [props] = ret.deepUnpack();
                        const unpack = (v) => (v && typeof v.deepUnpack === 'function' ? v.deepUnpack() : v);
                        const meta = unpack(props.Metadata) || {};
                        const title = unpack(meta['xesam:title']) || 'Unknown Track';
                        const artistRaw = unpack(meta['xesam:artist']);
                        const artist = Array.isArray(artistRaw) ? artistRaw.join(', ') : (artistRaw || 'Unknown Artist');
                        const artUrl = unpack(meta['xesam:artUrl']) || '';
                        const lengthUs = Number(unpack(meta['mpris:length']) || 0);
                        const positionUs = Number(unpack(props.Position) || 0);
                        const status = unpack(props.PlaybackStatus) || 'Stopped';
                        const shuffle = Boolean(unpack(props.Shuffle));
                        const loopStatus = unpack(props.LoopStatus) || 'None';
                        const volume = Number(unpack(props.Volume) ?? 1.0);

                        resolve({
                            busName,
                            playerName: busName.replace('org.mpris.MediaPlayer2.', '').split('.')[0],
                            title,
                            artist,
                            artUrl,
                            lengthSec: Math.floor(lengthUs / 1000000),
                            positionSec: Math.floor(positionUs / 1000000),
                            status,
                            shuffle,
                            loopStatus,
                            volume,
                        });
                    } catch (_e) {
                        resolve(null);
                    }
                }
            );
        });
    }

    callMethod(busName, method) {
        if (!busName) return;
        Gio.DBus.session.call(
            busName,
            '/org/mpris/MediaPlayer2',
            'org.mpris.MediaPlayer2.Player',
            method,
            null,
            null,
            Gio.DBusCallFlags.NONE,
            1500,
            null,
            null
        );
    }

    setProperty(busName, propName, variant) {
        if (!busName) return;
        Gio.DBus.session.call(
            busName,
            '/org/mpris/MediaPlayer2',
            'org.freedesktop.DBus.Properties',
            'Set',
            new GLib.Variant('(ssv)', ['org.mpris.MediaPlayer2.Player', propName, variant]),
            null,
            Gio.DBusCallFlags.NONE,
            1500,
            null,
            null
        );
    }
}

/**
 * Local folder audio player backed by GStreamer playbin.
 */
export class LocalFolderPlayer {
    constructor() {
        ensureGst();
        this._playbin = Gst.ElementFactory.make('playbin', 'nexus-local-player');
        this._tracks = [];
        this._index = 0;
        this._playing = false;
        this._shuffle = false;
        this._repeat = 'None'; // 'None' | 'Playlist' | 'Track'
        this._onStateChanged = null;

        if (this._playbin) {
            const bus = this._playbin.get_bus();
            bus.add_signal_watch();
            this._busSignalId = bus.connect('message', (_bus, msg) => {
                if (msg.type === Gst.MessageType.EOS) {
                    this._handleEos();
                } else if (msg.type === Gst.MessageType.ERROR) {
                    logWarn('LocalFolderPlayer', 'GStreamer playback error');
                    this._playing = false;
                    if (this._onStateChanged) this._onStateChanged();
                }
            });
        }
    }

    setOnStateChanged(cb) {
        this._onStateChanged = cb;
    }

    scanFolder(folderPath) {
        this._tracks = [];
        this._index = 0;
        if (!folderPath) return [];
        try {
            const dir = Gio.File.new_for_path(folderPath);
            if (!dir.query_exists(null)) return [];
            const enumerator = dir.enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NONE, null);
            let info;
            while ((info = enumerator.next_file(null)) !== null) {
                const name = info.get_name();
                const dot = name.lastIndexOf('.');
                const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
                if (AUDIO_EXTENSIONS.has(ext)) {
                    const child = dir.get_child(name);
                    this._tracks.push({
                        path: child.get_path(),
                        uri: child.get_uri(),
                        title: name.slice(0, dot >= 0 ? dot : name.length),
                        artist: GLib.path_get_basename(folderPath),
                    });
                }
            }
            this._tracks.sort((a, b) => a.title.localeCompare(b.title));
        } catch (e) {
            logWarn('LocalFolderPlayer', 'Scan failed:', e.message);
        }
        return this._tracks;
    }

    getTracks() {
        return this._tracks;
    }

    getState() {
        const track = this._tracks[this._index] || null;
        let positionSec = 0;
        let lengthSec = 0;
        if (this._playbin) {
            const [okPos, posNs] = this._playbin.query_position(Gst.Format.TIME);
            const [okDur, durNs] = this._playbin.query_duration(Gst.Format.TIME);
            if (okPos && posNs >= 0) positionSec = Math.floor(posNs / Gst.SECOND);
            if (okDur && durNs >= 0) lengthSec = Math.floor(durNs / Gst.SECOND);
        }
        return {
            hasTracks: this._tracks.length > 0,
            trackCount: this._tracks.length,
            index: this._index,
            title: track ? track.title : 'No audio files',
            artist: track ? track.artist : 'Select a music folder',
            status: this._playing ? 'Playing' : 'Paused',
            shuffle: this._shuffle,
            loopStatus: this._repeat,
            positionSec,
            lengthSec,
        };
    }

    playIndex(idx) {
        if (!this._playbin || this._tracks.length === 0) return;
        this._index = ((idx % this._tracks.length) + this._tracks.length) % this._tracks.length;
        const track = this._tracks[this._index];
        if (!Gio.File.new_for_path(track.path).query_exists(null)) {
            this.next();
            return;
        }
        this._playbin.set_state(Gst.State.NULL);
        this._playbin.set_property('uri', track.uri);
        this._playbin.set_state(Gst.State.PLAYING);
        this._playing = true;
        if (this._onStateChanged) this._onStateChanged();
    }

    togglePlayPause() {
        if (!this._playbin || this._tracks.length === 0) return;
        if (this._playing) {
            this._playbin.set_state(Gst.State.PAUSED);
            this._playing = false;
        } else {
            const [, state] = this._playbin.get_state(0);
            if (state === Gst.State.NULL || state === Gst.State.READY) {
                this.playIndex(this._index);
                return;
            }
            this._playbin.set_state(Gst.State.PLAYING);
            this._playing = true;
        }
        if (this._onStateChanged) this._onStateChanged();
    }

    next() {
        if (this._tracks.length === 0) return;
        const nextIdx = this._shuffle
            ? Math.floor(Math.random() * this._tracks.length)
            : (this._index + 1) % this._tracks.length;
        this.playIndex(nextIdx);
    }

    previous() {
        if (this._tracks.length === 0) return;
        this.playIndex((this._index - 1 + this._tracks.length) % this._tracks.length);
    }

    toggleShuffle() {
        this._shuffle = !this._shuffle;
        if (this._onStateChanged) this._onStateChanged();
    }

    cycleRepeat() {
        const order = ['None', 'Playlist', 'Track'];
        this._repeat = order[(order.indexOf(this._repeat) + 1) % order.length];
        if (this._onStateChanged) this._onStateChanged();
    }

    _handleEos() {
        if (this._repeat === 'Track') {
            this.playIndex(this._index);
        } else if (this._repeat === 'Playlist' || this._index + 1 < this._tracks.length || this._shuffle) {
            this.next();
        } else {
            this._playing = false;
            this._playbin.set_state(Gst.State.NULL);
            if (this._onStateChanged) this._onStateChanged();
        }
    }

    destroy() {
        if (this._playbin) {
            try {
                const bus = this._playbin.get_bus();
                if (this._busSignalId) {
                    bus.disconnect(this._busSignalId);
                    this._busSignalId = 0;
                }
                bus.remove_signal_watch();
                this._playbin.set_state(Gst.State.NULL);
            } catch (_e) {
                // Ignore
            }
            this._playbin = null;
        }
    }
}
