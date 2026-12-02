import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader, createProgressBar } from '../common.js';
import { MprisController, LocalFolderPlayer } from '../../utils/mpris.js';

function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
}

export const musicDefinition = {
    id: 'music',
    name: 'Music Player',
    description: 'MPRIS media controller with multi-player support and local folder GStreamer playback.',
    category: 'media',
    icon: 'audio-x-generic-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        sourceMode: 'mpris', // 'mpris' | 'local'
        localFolder: GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC) || GLib.get_home_dir(),
        preferredPlayer: '',
    },
    configSchema: {
        sourceMode: { type: 'enum', label: 'Source', options: ['mpris', 'local'] },
        localFolder: { type: 'folder', label: 'Local Music Folder' },
    },
    create(ctx) {
        const mpris = new MprisController();
        let localPlayer = null;
        let timerId = 0;
        let activeBusName = null;
        let players = [];
        let lastParams = null;

        let titleLbl = null;
        let artistLbl = null;
        let sourceLbl = null;
        let timeLbl = null;
        let progress = null;
        let playIcon = null;
        let shuffleBtn = null;
        let repeatBtn = null;
        let artBin = null;

        const ensureLocalPlayer = () => {
            if (!localPlayer) {
                localPlayer = new LocalFolderPlayer();
                localPlayer.setOnStateChanged(() => update());
            }
            const folder = ctx.getSettings().localFolder;
            if (localPlayer._scannedFolder !== folder) {
                localPlayer._scannedFolder = folder;
                localPlayer.scanFolder(folder);
            }
        };

        const applyState = (state) => {
            if (!titleLbl || !artistLbl) return;
            titleLbl.text = state.title || 'Nothing Playing';
            artistLbl.text = state.artist || '';
            if (sourceLbl) {
                sourceLbl.text = state.sourceLabel || '';
            }
            if (playIcon) {
                playIcon.icon_name = state.status === 'Playing'
                    ? 'media-playback-pause-symbolic'
                    : 'media-playback-start-symbolic';
            }
            if (progress && state.lengthSec > 0) {
                progress.update((state.positionSec / state.lengthSec) * 100);
            } else if (progress) {
                progress.update(0);
            }
            if (timeLbl) {
                timeLbl.text = state.lengthSec > 0
                    ? `${formatTime(state.positionSec)} / ${formatTime(state.lengthSec)}`
                    : '';
            }
            if (artBin) {
                if (state.artUrl && state.artUrl.startsWith('file://')) {
                    artBin.set_style(`background-image: url("${state.artUrl}"); background-size: cover; border-radius: 10px;`);
                    artBin.set_child(null);
                } else {
                    artBin.set_style('background-color: rgba(255,255,255,0.08); border-radius: 10px;');
                    artBin.set_child(new St.Icon({ icon_name: 'audio-x-generic-symbolic', icon_size: 24 }));
                }
            }
            const tokens = ctx.getTokens();
            if (shuffleBtn) {
                shuffleBtn.set_style(state.shuffle ? `color: ${tokens.accent};` : `color: ${tokens.textMuted};`);
            }
            if (repeatBtn) {
                repeatBtn.set_style(state.loopStatus !== 'None' ? `color: ${tokens.accent};` : `color: ${tokens.textMuted};`);
            }
        };

        const update = async () => {
            const settings = ctx.getSettings();
            if (settings.sourceMode === 'local') {
                ensureLocalPlayer();
                const st = localPlayer.getState();
                applyState({
                    ...st,
                    sourceLabel: `Local (${st.trackCount})`,
                });
                return GLib.SOURCE_CONTINUE;
            }

            players = await mpris.listPlayers();
            if (players.length === 0) {
                activeBusName = null;
                applyState({
                    title: 'No MPRIS Player',
                    artist: 'Start Spotify, Rhythmbox, or switch to Local Folder',
                    sourceLabel: 'MPRIS',
                    status: 'Stopped',
                    positionSec: 0,
                    lengthSec: 0,
                    shuffle: false,
                    loopStatus: 'None',
                });
                return GLib.SOURCE_CONTINUE;
            }

            if (!activeBusName || !players.includes(activeBusName)) {
                activeBusName = settings.preferredPlayer && players.includes(settings.preferredPlayer)
                    ? settings.preferredPlayer
                    : players[0];
            }
            const st = await mpris.getPlayerState(activeBusName);
            if (st) {
                applyState({
                    ...st,
                    sourceLabel: players.length > 1 ? `${st.playerName} (${players.indexOf(activeBusName) + 1}/${players.length})` : st.playerName,
                });
            }
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            const headerActions = [
                {
                    icon: settings.sourceMode === 'local' ? 'folder-music-symbolic' : 'multimedia-player-symbolic',
                    onClick: () => {
                        const nextMode = ctx.getSettings().sourceMode === 'local' ? 'mpris' : 'local';
                        ctx.updateSettings({ sourceMode: nextMode });
                        render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
                    },
                },
            ];

            const { row } = createHeader('audio-x-generic-symbolic', 'MUSIC', tokens, headerActions);
            sourceLbl = new St.Label({
                text: '',
                style: `font-size: 10px; color: ${tokens.accent}; margin-right: 6px;`,
                y_align: Clutter.ActorAlign.CENTER,
            });
            row.insert_child_at_index(sourceLbl, row.get_n_children() - 1);
            ctx.contentBox.add_child(row);

            const body = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_expand: true,
                style: 'spacing: 12px; margin-top: 6px;',
            }));

            if (sizeMode !== 'compact') {
                const artSize = sizeMode === 'expanded' ? 84 : 62;
                artBin = new St.Bin({
                    width: artSize,
                    height: artSize,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'background-color: rgba(255,255,255,0.08); border-radius: 10px;',
                    child: new St.Icon({ icon_name: 'audio-x-generic-symbolic', icon_size: 24 }),
                });
                body.add_child(artBin);
            } else {
                artBin = null;
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));

            titleLbl = new St.Label({
                text: 'Loading...',
                style: `font-size: 13px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            artistLbl = new St.Label({
                text: '',
                style: `font-size: 11px; color: ${tokens.textMuted};`,
            });
            progress = createProgressBar(0, tokens, 4);
            timeLbl = new St.Label({
                text: '',
                style: `font-size: 10px; color: ${tokens.textMuted};`,
            });

            const controls = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 6px; margin-top: 2px;',
            }));

            shuffleBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-playlist-shuffle-symbolic', icon_size: 13 }),
            });
            shuffleBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.toggleShuffle();
                } else if (activeBusName) {
                    mpris.getPlayerState(activeBusName).then(st => {
                        if (st) mpris.setProperty(activeBusName, 'Shuffle', new GLib.Variant('b', !st.shuffle));
                    });
                }
            });

            const prevBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-skip-backward-symbolic', icon_size: 15 }),
            });
            prevBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.previous();
                } else {
                    mpris.callMethod(activeBusName, 'Previous');
                }
            });

            playIcon = new St.Icon({ icon_name: 'media-playback-start-symbolic', icon_size: 16 });
            const playBtn = new St.Button({
                style_class: 'nexus-w-pill-btn',
                style: `background-color: ${tokens.accentSoft}; color: ${tokens.accent}; border-radius: 999px; padding: 5px 12px;`,
                child: playIcon,
            });
            playBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.togglePlayPause();
                } else {
                    mpris.callMethod(activeBusName, 'PlayPause');
                }
            });

            const nextBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-skip-forward-symbolic', icon_size: 15 }),
            });
            nextBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.next();
                } else {
                    mpris.callMethod(activeBusName, 'Next');
                }
            });

            repeatBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-playlist-repeat-symbolic', icon_size: 13 }),
            });
            repeatBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.cycleRepeat();
                } else if (activeBusName) {
                    mpris.getPlayerState(activeBusName).then(st => {
                        if (!st) return;
                        const order = ['None', 'Playlist', 'Track'];
                        const nextLoop = order[(order.indexOf(st.loopStatus) + 1) % order.length];
                        mpris.setProperty(activeBusName, 'LoopStatus', new GLib.Variant('s', nextLoop));
                    });
                }
            });

            controls.add_child(shuffleBtn);
            controls.add_child(prevBtn);
            controls.add_child(playBtn);
            controls.add_child(nextBtn);
            controls.add_child(repeatBtn);

            if (ctx.getSettings().sourceMode === 'mpris' && players.length > 1) {
                const switchBtn = new St.Button({
                    style_class: 'nexus-w-icon-btn',
                    child: new St.Icon({ icon_name: 'object-flip-horizontal-symbolic', icon_size: 13 }),
                });
                switchBtn.connect('clicked', () => {
                    const idx = players.indexOf(activeBusName);
                    activeBusName = players[(idx + 1) % players.length];
                    update();
                });
                controls.add_child(switchBtn);
            }

            right.add_child(titleLbl);
            right.add_child(artistLbl);
            right.add_child(progress.track);
            right.add_child(timeLbl);
            right.add_child(controls);
            body.add_child(right);
            ctx.contentBox.add_child(body);
            update();
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 1, () => {
                update();
                return GLib.SOURCE_CONTINUE;
            });
        };

        return {
            mount: startTimer,
            render,
            configure: (p) => render(p),
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                timerId = 0;
                if (localPlayer) {
                    localPlayer.destroy();
                    localPlayer = null;
                }
            },
        };
    },
};
