import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import Cairo from 'gi://cairo';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { hexToRgba, parseHexColor } from '../../themes/tokens.js';
import {
    Badge,
    IconButton,
    IconChip,
    loadIcon,
    setEllipsize,
    setIconSource,
} from '../ui/components.js';
import { BarMeter, MiniBarChart } from '../ui/charts.js';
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
    description: 'MPRIS2 & local GStreamer player with Vinyl, Artwork, Equalizer, and Minimal modes.',
    category: 'media',
    icon: 'music-note',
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

        const eqValues = Array(14).fill(0.16);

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

            try {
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

                // Soft outer ambient rim
                cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, isPlaying ? 0.22 : 0.08);
                cr.arc(0, 0, r + 2, 0, Math.PI * 2);
                cr.fill();

                // Disc body
                const discGrad = new Cairo.RadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
                discGrad.addColorStopRGBA(0, 0.18, 0.19, 0.23, 0.99);
                discGrad.addColorStopRGBA(1, 0.06, 0.07, 0.09, 0.99);
                cr.setSource(discGrad);
                cr.arc(0, 0, r, 0, Math.PI * 2);
                cr.fill();

                // Concentric micro-grooves
                for (let gr = r * 0.42; gr < r * 0.93; gr += 3.6) {
                    cr.setSourceRGBA(1, 1, 1, 0.065);
                    cr.setLineWidth(0.8);
                    cr.arc(0, 0, gr, 0, Math.PI * 2);
                    cr.stroke();
                }

                // Anisotropic specular highlight arcs
                cr.setSourceRGBA(1, 1, 1, 0.18);
                cr.setLineWidth(1.5);
                cr.arc(0, 0, r * 0.72, -0.75, 0.35);
                cr.stroke();
                cr.arc(0, 0, r * 0.72, Math.PI - 0.75, Math.PI + 0.35);
                cr.stroke();

                // Center label
                cr.setSourceRGBA(ar / 255, ag / 255, ab / 255, 0.95);
                cr.arc(0, 0, r * 0.34, 0, Math.PI * 2);
                cr.fill();

                // Inner ring + spindle hole
                cr.setSourceRGBA(1, 1, 1, 0.35);
                cr.setLineWidth(1);
                cr.arc(0, 0, r * 0.27, 0, Math.PI * 2);
                cr.stroke();

                cr.setSourceRGBA(0.08, 0.09, 0.11, 1.0);
                cr.arc(0, 0, r * 0.09, 0, Math.PI * 2);
                cr.fill();

                cr.restore();
            } finally {
                if (typeof cr.$dispose === 'function') cr.$dispose();
            }
        };

        const applyState = (state) => {
            lastState = state;
            isPlaying = state.status === 'Playing';
            if (titleLbl) titleLbl.text = state.title || 'Ready to Play';
            if (artistLbl) artistLbl.text = state.artist || 'No active media';
            if (playIcon) {
                setIconSource(playIcon, isPlaying ? 'pause' : 'play');
            }
            if (progress && state.lengthSec > 0) {
                progress.update((state.positionSec / state.lengthSec) * 100);
            } else if (progress) {
                progress.update(0);
            }
            if (posLbl) posLbl.text = formatTime(state.positionSec);
            if (durLbl) durLbl.text = formatTime(state.lengthSec);

            const tokens = ctx.getTokens();
            const artRadius = tokens.radii?.control ?? 12;
            if (artBin) {
                if (state.artUrl && state.artUrl.startsWith('file://')) {
                    artBin.set_style(`background-image: url("${state.artUrl}"); background-size: cover; border-radius: ${artRadius}px; border: 1px solid ${tokens.borderSubtle}; box-shadow: 0 8px 22px ${hexToRgba(tokens.accent, 0.24)};`);
                    artBin.set_child(null);
                } else {
                    artBin.set_style(`background-color: ${tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${artRadius}px;`);
                    artBin.set_child(IconChip('music-note', tokens, { size: 42, iconSize: 22 }));
                }
            }
            if (shuffleBtn) {
                shuffleBtn.set_style(`color: ${state.shuffle ? tokens.accent : tokens.textMuted};`);
            }
            if (repeatBtn) {
                repeatBtn.set_style(`color: ${state.loopStatus !== 'None' ? tokens.accent : tokens.textMuted};`);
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
            if (progress) { progress.destroy(); progress = null; }
            artBin = null;
            visualCanvas = null;
            titleLbl = null;
            artistLbl = null;
            posLbl = null;
            durLbl = null;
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
                    style: `spacing: ${tokens.spacing.md}px;`,
                }));
                artBin = new St.Bin({
                    width: 46,
                    height: 46,
                    style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tokens.radii?.control ?? 10}px;`,
                    child: loadIcon('music-note', 18, tokens.accent),
                });
                box.add_child(artBin);

                const col = new St.BoxLayout(boxLayoutProps({ vertical: true, x_expand: true, style: 'spacing: 2px;' }));
                titleLbl = setEllipsize(new St.Label({
                    text: lastState?.title || 'Ready',
                    style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
                }));
                artistLbl = setEllipsize(new St.Label({
                    text: lastState?.artist || 'No media',
                    style: `font-size: 10.5px; color: ${tokens.textMuted};`,
                }));
                col.add_child(titleLbl);
                col.add_child(artistLbl);
                box.add_child(col);

                playIcon = loadIcon(isPlaying ? 'pause' : 'play', 16, tokens.accentContrast);
                const pBtn = new St.Button({
                    width: 34,
                    height: 34,
                    style: `background-color: ${tokens.accent}; border-radius: 999px;`,
                    child: playIcon,
                });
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
                style: isWide ? `spacing: ${tokens.spacing.xl}px;` : `spacing: ${tokens.spacing.md}px;`,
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
                    visualCanvas = MiniBarChart(() => eqValues, tokens, {
                        height: isWide ? artSize : 46,
                        gap: 4,
                    });
                    if (isWide) visualCanvas.width = artSize;
                    root.add_child(visualCanvas);
                } else {
                    artBin = new St.Bin({
                        width: artSize,
                        height: artSize,
                        x_align: Clutter.ActorAlign.CENTER,
                        y_align: Clutter.ActorAlign.CENTER,
                        style: `background-color: ${tokens.surfaceRaised}; border: 1px solid ${tokens.borderSubtle}; border-radius: ${tokens.radii?.control ?? 12}px;`,
                        child: IconChip('music-note', tokens, { size: 42, iconSize: 22 }),
                    });
                    root.add_child(artBin);
                }
            }

            const right = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            const topRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));
            titleLbl = setEllipsize(new St.Label({
                text: lastState?.title || 'Ready to Play',
                x_expand: true,
                style: `font-size: ${sizeMode === 'expanded' ? 16 : 14}px; font-weight: 800; letter-spacing: -0.2px; color: ${tokens.textPrimary};`,
            }));
            topRow.add_child(titleLbl);
            topRow.add_child(Badge(settings.sourceMode === 'local' ? 'LOCAL' : 'MPRIS', tokens));
            topRow.add_child(IconButton('swap', tokens, () => {
                const nextMode = ctx.getSettings().sourceMode === 'local' ? 'mpris' : 'local';
                ctx.updateSettings({ sourceMode: nextMode });
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }, { size: 12 }));

            artistLbl = setEllipsize(new St.Label({
                text: lastState?.artist || 'Start a player or switch to Local',
                style: `font-size: 12px; color: ${tokens.textSecondary}; margin-bottom: 4px;`,
            }));

            progress = BarMeter(0, tokens, { height: 4 });

            const timeRow = new St.BoxLayout(boxLayoutProps({ vertical: false, style: 'margin-top: 2px;' }));
            posLbl = new St.Label({
                text: '0:00',
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
            });
            durLbl = new St.Label({
                text: '0:00',
                style: `font-family: "${tokens.monoFamily}"; font-size: 9.5px; color: ${tokens.textMuted};`,
            });
            timeRow.add_child(posLbl);
            timeRow.add_child(durLbl);

            const controls = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.lg}px; margin-top: 4px;`,
            }));

            if (sizeMode === 'expanded') {
                shuffleBtn = IconButton('shuffle', tokens, () => {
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

            controls.add_child(IconButton('previous', tokens, () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.previous();
                } else {
                    mpris.callMethod(activeBusName, 'Previous');
                }
            }, { size: 15 }));

            playIcon = loadIcon(isPlaying ? 'pause' : 'play', 17, tokens.accentContrast);
            const playBtn = new St.Button({
                width: 36,
                height: 36,
                can_focus: true,
                style: `background-color: ${tokens.accent}; border-radius: 999px; box-shadow: 0 4px 14px ${hexToRgba(tokens.accent, 0.36)};`,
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

            controls.add_child(IconButton('next', tokens, () => {
                if (ctx.getSettings().sourceMode === 'local') {
                    ensureLocalPlayer();
                    localPlayer.next();
                } else {
                    mpris.callMethod(activeBusName, 'Next');
                }
            }, { size: 15 }));

            if (sizeMode === 'expanded') {
                repeatBtn = IconButton('repeat', tokens, () => {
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
                animTimerId = ctx.tracker.addTimeout(GLib.PRIORITY_LOW, 50, () => {
                    if (isPlaying && visualCanvas) {
                        spinAngle = (spinAngle + 0.07) % (Math.PI * 2);
                        for (let i = 0; i < eqValues.length; i++) {
                            eqValues[i] = 0.22 + 0.72 * Math.abs(Math.sin(spinAngle * 2.4 + i * 0.62));
                        }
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
                if (progress) { progress.destroy(); progress = null; }
                if (localPlayer) {
                    localPlayer.destroy();
                    localPlayer = null;
                }
            },
        };
    },
};
