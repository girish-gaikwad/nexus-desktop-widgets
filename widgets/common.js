import Clutter from 'gi://Clutter';
import St from 'gi://St';
import { boxLayoutProps } from '../utils/compatibility.js';

export function createHeader(iconName, title, tokens, rightActions = []) {
    const row = new St.BoxLayout(boxLayoutProps({
        vertical: false,
        style_class: 'nexus-w-header',
        y_align: Clutter.ActorAlign.CENTER,
    }));

    if (iconName) {
        row.add_child(new St.Icon({
            icon_name: iconName,
            icon_size: 14,
            style: `color: ${tokens.accent}; margin-right: 6px;`,
        }));
    }

    const titleLbl = new St.Label({
        text: title,
        style: `font-size: 11px; font-weight: 700; letter-spacing: 0.4px; color: ${tokens.textMuted};`,
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
    });
    row.add_child(titleLbl);

    for (const act of rightActions) {
        const btn = new St.Button({
            style_class: 'nexus-w-icon-btn',
            can_focus: true,
            child: new St.Icon({ icon_name: act.icon, icon_size: 13 }),
        });
        btn.connect('clicked', act.onClick);
        row.add_child(btn);
    }

    return { row, titleLbl };
}

export function createProgressBar(percent, tokens, height = 5) {
    const track = new St.Widget({
        style: `background-color: rgba(255,255,255,0.10); border-radius: ${height}px; height: ${height}px;`,
        x_expand: true,
        layout_manager: new Clutter.BinLayout(),
    });
    const fill = new St.Widget({
        style: `background-color: ${tokens.accent}; border-radius: ${height}px; height: ${height}px;`,
        x_align: Clutter.ActorAlign.START,
    });
    track.add_child(fill);

    const setPercent = (pct) => {
        const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
        const w = Math.max(0, Math.round((track.width || 160) * (clamped / 100)));
        fill.set_width(w);
    };

    track.connect('notify::width', () => {
        if (track._lastPct !== undefined) {
            setPercent(track._lastPct);
        }
    });

    return {
        track,
        fill,
        update(pct, color = null) {
            track._lastPct = pct;
            if (color) {
                fill.set_style(`background-color: ${color}; border-radius: ${height}px; height: ${height}px;`);
            }
            setPercent(pct);
        },
    };
}
