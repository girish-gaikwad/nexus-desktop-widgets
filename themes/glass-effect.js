/*
 * Wallpaper blur backdrop for Liquid Glass appearance.
 * Architecture adapted from Desktop Widgets (https://github.com/r3nhick/desktop-widgets)
 * Copyright (c) r3nhick and contributors - GPL-3.0
 */
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import Shell from 'gi://Shell';
import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { isActorDestroyed, watchActorLifecycle } from '../utils/cleanup.js';
import { logDebug } from '../utils/logger.js';

const BLUR_PAD = 36;

export class GlassBackdrop {
    constructor(monitorIndex = 0) {
        this._monitorIndex = monitorIndex;
        this._bgManager = null;
        this._blurEffect = null;

        this.actor = new St.Widget({
            name: 'nexus-glass-backdrop',
            reactive: false,
            clip_to_allocation: true,
        });
        watchActorLifecycle(this.actor);

        this._blurBox = new St.Widget({
            reactive: false,
            x: -BLUR_PAD,
            y: -BLUR_PAD,
        });
        watchActorLifecycle(this._blurBox);
        this.actor.add_child(this._blurBox);

        this._wallpaperContainer = new Clutter.Actor({ reactive: false });
        watchActorLifecycle(this._wallpaperContainer);
        this._blurBox.add_child(this._wallpaperContainer);

        try {
            if (typeof Shell.BlurEffect === 'function') {
                this._blurEffect = new Shell.BlurEffect({
                    brightness: 0.92,
                    sigma: 22,
                    mode: Shell.BlurMode.ACTOR,
                });
                this._blurBox.add_effect(this._blurEffect);
            }
            this._bgManager = new Background.BackgroundManager({
                container: this._wallpaperContainer,
                monitorIndex: this._monitorIndex,
                vignette: false,
                controlPosition: false,
            });
        } catch (e) {
            logDebug('GlassBackdrop', 'Wallpaper blur unavailable, using translucent fallback:', e.message);
        }
    }

    update(x, y, width, height, radius, mode = 'regular') {
        if (isActorDestroyed(this.actor)) return;

        const mon = Main.layoutManager.monitors[this._monitorIndex] || { x: 0, y: 0, width: 1920, height: 1080 };
        this.actor.set_position(x, y);
        this.actor.set_size(width, height);
        this.actor.set_style(`border-radius: ${radius}px;`);

        this._blurBox.set_size(width + BLUR_PAD * 2, height + BLUR_PAD * 2);
        this._wallpaperContainer.set_position(-(x - mon.x) + BLUR_PAD, -(y - mon.y) + BLUR_PAD);
        this._wallpaperContainer.set_size(mon.width, mon.height);

        if (this._blurEffect) {
            if (mode === 'clear') {
                this._blurEffect.sigma = 8;
                this._blurEffect.brightness = 0.98;
            } else if (mode === 'frosted') {
                this._blurEffect.sigma = 34;
                this._blurEffect.brightness = 0.86;
            } else {
                this._blurEffect.sigma = 20;
                this._blurEffect.brightness = 0.92;
            }
        }
    }

    destroy() {
        if (this._bgManager) {
            try {
                this._bgManager.destroy();
            } catch (_e) {
                // Ignore
            }
            this._bgManager = null;
        }
        if (this.actor && !isActorDestroyed(this.actor)) {
            this.actor.destroy();
        }
        this.actor = null;
    }
}
