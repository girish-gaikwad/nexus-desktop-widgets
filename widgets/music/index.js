import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { parseHexColor } from '../../themes/tokens.js';
import { createIconButton, createProgressBar, createStatusPill, setEllipsize } from '../common.js';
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
    description: 'Artwork-first media player with Vinyl, Equalizer, MPRIS, and local playback.',
    category: 'media',
    icon: 'audio-x-generic-symbolic',
    defaultSpan: { colSpan: 4, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 6, rowSpan: 4 },
    defaultSettings: {
        sourceMode: 'mpris',
        visualStyle: 'vinyl', // 'vinyl' | 'artwork' | 'equalizer' | 'minimal'
        localFolder: GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC) || GLib.get_home_dir(),
        preferredPlayer: '',
    },
    configSchema: {
        sourceMode: { type: 'enum', label: 'Source', options: ['mpris', 'local'] },
        visualStyle: { type: 'enum', label: 'Visual Style', options: ['vinyl', 'artwork', 'equalizer', 'minimal'] },
        localFolder: { type: 'folder', label: 'Local Music Folder' },
    },
    create(ctx) {
        const mpris = new MprisController();
        let localPlayer = null;
        let timerId = 0;
        let animTimerId = 0;
        let activeBusName = null;
        let players = [];
        let lastParams = null;
        let spinAngle = 0;
        let isPlaying = false;
        let lastState = null;

        let titleLbl = null;
        let artistLbl = null;
        let posLbl = null;
        let durLbl = null;
        let progress = null;
        let playIcon = null;
        let shuffleBtn = null;
        let repeatBtn = null;
        let artBin = null;
        let visualCanvas = null;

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

        const paintVinyl = (area, tokens) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            const [ar, ag, ab] = parseHexColor(tokens.accent);
            const cx = w / 2;
            const cy = h / 2;
            const r = Math.min(cx, cy) - 3;

            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            cr.save();
            cr.translate(cx, cy);
            cr.rotate(spinAngle);

            // Outer disc
            cr.setSourceRGBA(0.08, 0.09, 0.11, 0.98);
            cr.arc(0, 0, r, 0, Math.PI * 2);
            cr.fill();

            // Grooves
            for (let gr = r * 0.44; gr < r * 0.92; gr += 4.5) {
                cr.setSourceRGBA(1, 1, 1, 0.07);
                cr.setLineWidth(0.9);
                cr.arc(0, 0, gr, 0, Math.PI * 2);
                cr.stroke();
            }

            // Specular highlight arc
            cr.setSourceRGBA(1, 1, 1, 0.16);
            cr.setLineWidth(1.6);
            cr.arc(0, 0, r * 0.72, -0.8, 0.35);
            cr.stroke();

            // Center accent label
            cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.92);
            cr.arc(0, 0, r * 0.34, 0, Math.PI * 2);
            cr.fill();

            // Spindle hole
            cr.setSourceRGBA(0.08, 0.09, 0.11, 1.0);
            cr.arc(0, 0, r * 0.10, 0, Math.PI * 2);
            cr.fill();

            cr.restore();
        };

        const paintEq = (area, tokens) => {
            const [w, h] = area.get_surface_size();
            if (w <= 0 || h <= 0) return;
            const cr = area.get_context();
            if (!cr) return;

            const [ar, ag, ab] = parseHexColor(tokens.accent);
            cr.setOperator(Cairo.Operator.CLEAR);
            cr.paint();
            cr.setOperator(Cairo.Operator.OVER);

            const bars = 12;
            const gap = 3;
            const bw = Math.max(3, (w - (bars - 1) * gap) / bars);
            for (let i = 0; i < bars; i++) {
                const amp = isPlaying
                    ? (0.25 + 0.75 * Math.abs(Math.sin(spinAngle * 2.2 + i * 0.65)))
                    : 0.14;
                const bh = Math.max(4, h * 0.85 * amp);
                cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, isPlaying ? 0.85 : 0.35);
                cr.rectangle(i * (bw + gap), h - bh, bw, bh);
                cr.fill();
            }
        };

        const applyState = (state) => {
            lastState = state;
            isPlaying = state.status === 'Playing';
            if (titleLbl) titleLbl.text = state.title || 'Ready to Play';
            if (artistLbl) artistLbl.text = state.artist || 'No active media';
            if (playIcon) {
                playIcon.icon_name = isPlaying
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
                    artBin.set_style(`background-color: ${ctx.getTokens().elevatedBg}; border: 1px solid ${ctx.getTokens().borderSubtle}; border-radius: 14px;`);
                    artBin.set_child(new St.Icon({
                        icon_name: 'audio-x-generic-symbolic',
                        icon_size: 32,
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
                    title: 'Ready to Play',
                    artist: 'Start a player or switch to Local',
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
            const { tokens, sizeMode, isWide, settings } = params;
            ctx.contentBox.destroy_all_children();
            artBin = null;
            visualCanvas = null;
            titleLbl = null;
            artistLbl = null;
            posLbl = null;
            durLbl = null;
            progress = null;
            playIcon = null;
            shuffleBtn = null;
            repeatBtn = null;

            const style = settings.visualStyle || 'vinyl';

            if (sizeMode === 'compact') {
                const box = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    x_expand: true,
                    y_expand: true,
                    y_align: Clutter.ActorAlign.CENTER,
                    style: 'spacing: 10px;',
                }));
                artBin = new St.Bin({
                    width: 48,
                    height: 48,
                    style: `background-color: ${tokens.elevatedBg}; border-radius: 10px;`,
                    child: new St.Icon({ icon_name: 'audio-x-generic-symbolic', icon_size: 20, style: `color: ${tokens.accent};` }),
                });
                box.add_child(artBin);
                titleLbl = setEllipsize(new St.Label({
                    text: lastState?.title || 'Ready',
                    x_expand: true,
                    style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
                }));
                box.add_child(titleLbl);
                playIcon = new St.Icon({
                    icon_name: isPlaying ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
                    icon_size: 18,
                    style: `color: ${tokens.accent};`,
                });
                const pBtn = new St.Button({ style_class: 'nexus-w-icon-btn', child: playIcon });
                pBtn.connect('clicked', () => {
                    if (ctx.getSettings().sourceMode === 'local') {
                        ensureLocalPlayer();
                        localPlayer.togglePlayPause();
                    } else {
                        mpris.callMethod(activeBusName, 'PlayPause');
                    }
                });
                box.add_child(pBtn);
                ctx.contentBox.add_child(box);
                if (lastState) applyState(lastState);
                return;
            }

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: !isWide,
                x_expand: true,
                y_expand: true,
                style: isWide ? 'spacing: 16px;' : 'spacing: 10px;',
            }));

            if (style !== 'minimal') {
                const artSize = sizeMode === 'expanded' ? 124 : 96;
                if (style === 'vinyl') {
                    visualCanvas = new St.DrawingArea({
                        width: artSize,
                        height: artSize,
                        x_align: Clutter.ActorAlign.CENTER,
                        y_align: Clutter.ActorAlign.CENTER,
                    });
                    visualCanvas.connect('repaint', (a) => paintVinyl(a, tokens));
                    root.add_child(visualCanvas);
                } else if (style === 'equalizer') {
                    visualCanvas = new St.DrawingArea({
                        width: isWide ? artSize : undefined,
                        height: isWide ? artSize : 46,
                        x_expand: !isWide,
                        y_align: Clutter.ActorAlign.CENTER,
                    });
                    visualCanvas.connect('repaint', (a) => paintEq(a, tokens));
                    root.add_child(visualCanvas);
                } else {
                    artBin = new St.Bin({
                        width: artSize,
                        height: artSize,
                        x_align: Clutter.ActorAlign.CENTER,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: `background-color: ${tokens.elevatedBg}; border-radius: 14px;`,
                        child: new St.Icon({ icon_name: 'audio-x-generic-symbolic', icon_size: 36, style: `color: ${tokens.accent};` }),
                    });
                    root.add_child(artBin);
                }
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));

            const topRow = new St.BoxLayout(boxLayoutProps({ vertical: false, y_align: Clutter.ActorAlign.CENTER, style: 'spacing: 6px;' }));
            titleLbl = setEllipsize(new St.Label({
                text: lastState?.title || 'Ready to Play',
                x_expand: true,
                style: `font-size: ${sizeMode === 'expanded' ? 15 : 13}px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            topRow.add_child(titleLbl);
            topRow.add_child(createStatusPill(settings.sourceMode === 'local' ? 'LOCAL' : 'MPRIS', tokens));
            topRow.add_child(createIconButton('object-flip-horizontal-symbolic', tokens, () => {
                const nextMode = ctx.getSettings().sourceMode === 'local' ? 'mpris' : 'local';
                ctx.updateSettings({ sourceMode: nextMode });
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));

            artistLbl = setEllipsize(new St.Label({
                text: lastState?.artist || 'Start a player or switch to Local',
                style: `font-size: 12px; color: ${tokens.textSecondary}; margin-bottom: 4px;`,
            }));

            progress = createProgressBar(0, tokens, 4);

            const timeRow = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-top: 2px;' }));
            posLbl = new St.Label({
                text: '0:00',
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
            });
            durLbl = new St.Label({
                text: '0:00',
                style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
            });
            timeRow.add_child(posLbl);
            timeRow.add_child(durLbl);

            const controls = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 10px; margin-top: 4px;',
            }));

            if (sizeMode === 'expanded') {
                shuffleBtn = createIconButton('media-playlist-shuffle-symbolic', tokens, () => {
                    if (ctx.getSettings().sourceMode === 'local') {
                        ensureLocalPlayer();
                        localPlayer.toggleShuffle();
                    } else if (activeBusName) {
                        mpris.getPlayerState(activeBusName).then(st => {
                            if (st) mpris.setProperty(activeBusName, 'Shuffle', new GLib.Variant('b', !st.shuffle));
                        });
                    }
                }, { size: 14 });
                controls.add_child(shuffleBtn);
            }

            controls.add_child(createIconButton('media-skip-backward-symbolic', tokens, () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.previous();
                } else {
                    mpris.callMethod(activeBusName, 'Previous');
                }
            }, { size: 16 }));

            playIcon = new St.Icon({
                icon_name: isPlaying ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic',
                icon_size: 18,
                style: 'color: #101114;',
            });
            const playBtn = new St.Button({
                style: `background-color: ${tokens.accent}; border-radius: 999px; width: 32px; height: 32px;`,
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
            controls.add_child(playBtn);

            controls.add_child(createIconButton('media-skip-forward-symbolic', tokens, () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.next();
                } else {
                    mpris.callMethod(activeBusName, 'Next');
                }
            }, { size: 16 }));

            if (sizeMode === 'expanded') {
                repeatBtn = createIconButton('media-playlist-repeat-symbolic', tokens, () => {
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
                }, { size: 14 });
                controls.add_child(repeatBtn);
            }

            right.add_child(topRow);
            right.add_child(artistLbl);
            right.add_child(progress.track);
            right.add_child(timeRow);
            right.add_child(controls);
            root.add_child(right);
            ctx.contentBox.add_child(root);
            if (lastState) applyState(lastState);
        };

        const startTimers = () => {
            ctx.tracker.removeTimer(timerId);
            ctx.tracker.removeTimer(animTimerId);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, 1, () => {
                update();
                return GLib.SOURCE_CONTINUE;
            });
            if (!ctx.services.settingsManager.getBoolean('reduced-motion')) {
                animTimerId = ctx.tracker.addTimeout(GLib.PRIORITY_LOW, 60, () => {
                    if (isPlaying && visualCanvas) {
                        spinAngle = (spinAngle + 0.08) % (Math.PI * 2);
                        visualCanvas.queue_repaint();
                    }
                    return GLib.SOURCE_CONTINUE;
                });
            }
        };

        return {
            mount: () => { update(); startTimers(); },
            render,
            configure: (p) => { render(p); startTimers(); },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => {
                ctx.tracker.removeTimer(timerId);
                ctx.tracker.removeTimer(animTimerId);
                timerId = 0;
                animTimerId = 0;
            },
            resume: startTimers,
            destroy: () => {
                ctx.tracker.removeTimer(timerId);
                ctx.tracker.removeTimer(animTimerId);
                timerId = 0;
                animTimerId = 0;
                if (localPlayer) {
                    localPlayer.destroy();
                    localPlayer = null;
                }
            },
        };
    },
};
