import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createProgressBar } from '../common.js';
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
    description: 'MPRIS media controller with album artwork and local folder GStreamer playback.',
    category: 'media',
    icon: 'audio-x-generic-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        sourceMode: 'mpris',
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
        let posLbl = null;
        let durLbl = null;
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
            titleLbl.text = state.title || "I'm waiting";
            artistLbl.text = state.artist || 'Play something to get going';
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
            if (posLbl) posLbl.text = formatTime(state.positionSec);
            if (durLbl) durLbl.text = formatTime(state.lengthSec);

            if (artBin) {
                if (state.artUrl && state.artUrl.startsWith('file://')) {
                    artBin.set_style(`background-image: url("${state.artUrl}"); background-size: cover; border-radius: 14px;`);
                    artBin.set_child(null);
                } else {
                    artBin.set_style('background-color: rgba(255,255,255,0.06); border-radius: 14px;');
                    artBin.set_child(new St.Icon({
                        icon_name: 'audio-x-generic-symbolic',
                        icon_size: 40,
                        style: `color: ${ctx.getTokens().accent};`,
                    }));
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
                applyState(localPlayer.getState());
                return GLib.SOURCE_CONTINUE;
            }

            players = await mpris.listPlayers();
            if (players.length === 0) {
                activeBusName = null;
                applyState({
                    title: "I'm waiting",
                    artist: 'Play something to get going',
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
            if (st) applyState(st);
            return GLib.SOURCE_CONTINUE;
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_expand: true,
                y_expand: true,
                style: 'spacing: 16px;',
            }));

            if (sizeMode !== 'compact') {
                const artSize = sizeMode === 'expanded' ? 128 : 112;
                artBin = new St.Bin({
                    width: artSize,
                    height: artSize,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'background-color: rgba(255,255,255,0.06); border-radius: 14px;',
                    child: new St.Icon({ icon_name: 'audio-x-generic-symbolic', icon_size: 40 }),
                });
                root.add_child(artBin);
            } else {
                artBin = null;
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));

            const topRow = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.CENTER }));
            titleLbl = new St.Label({
                text: "I'm waiting",
                x_expand: true,
                style: `font-size: 14px; font-weight: 700; color: ${tokens.textPrimary};`,
            });
            const modeBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({
                    icon_name: settings.sourceMode === 'local' ? 'folder-music-symbolic' : 'emblem-music-symbolic',
                    icon_size: 13,
                    style: `color: ${tokens.textMuted};`,
                }),
            });
            modeBtn.connect('clicked', () => {
                const nextMode = ctx.getSettings().sourceMode === 'local' ? 'mpris' : 'local';
                ctx.updateSettings({ sourceMode: nextMode });
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            });
            topRow.add_child(titleLbl);
            topRow.add_child(modeBtn);

            artistLbl = new St.Label({
                text: 'Play something to get going',
                style: `font-size: 12px; color: ${tokens.textMuted}; margin-bottom: 6px;`,
            });

            progress = createProgressBar(0, tokens, 4);

            const timeRow = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-top: 2px;' }));
            posLbl = new St.Label({ text: '0:00', x_expand: true, style: `font-size: 10px; color: ${tokens.textMuted};` });
            durLbl = new St.Label({ text: '0:00', style: `font-size: 10px; color: ${tokens.textMuted};` });
            timeRow.add_child(posLbl);
            timeRow.add_child(durLbl);

            const controls = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 10px; margin-top: 4px;',
            }));

            shuffleBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
                child: new St.Icon({ icon_name: 'media-playlist-shuffle-symbolic', icon_size: 14 }),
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
                child: new St.Icon({ icon_name: 'media-skip-backward-symbolic', icon_size: 16 }),
            });
            prevBtn.connect('clicked', () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.previous();
                } else {
                    mpris.callMethod(activeBusName, 'Previous');
                }
            });

            playIcon = new St.Icon({ icon_name: 'media-playback-start-symbolic', icon_size: 20 });
            const playBtn = new St.Button({
                style_class: 'nexus-w-icon-btn',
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
                child: new St.Icon({ icon_name: 'media-skip-forward-symbolic', icon_size: 16 }),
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
                child: new St.Icon({ icon_name: 'media-playlist-repeat-symbolic', icon_size: 14 }),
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

            right.add_child(topRow);
            right.add_child(artistLbl);
            right.add_child(progress.track);
            right.add_child(timeRow);
            right.add_child(controls);

            root.add_child(right);
            ctx.contentBox.add_child(root);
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
