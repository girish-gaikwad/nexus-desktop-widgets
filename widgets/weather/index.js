import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createMonoMeta, createStatusPill, setEllipsize } from '../common.js';
import { fetchJson } from '../../utils/http.js';

function weatherLabelAndIcon(code) {
    if (code === 0) return ['Clear Sky', 'weather-clear-symbolic'];
    if (code <= 3) return ['Partly Cloudy', 'weather-few-clouds-symbolic'];
    if (code <= 48) return ['Fog', 'weather-fog-symbolic'];
    if (code <= 67) return ['Rain', 'weather-showers-symbolic'];
    if (code <= 77) return ['Snow', 'weather-snow-symbolic'];
    if (code <= 82) return ['Drizzle', 'weather-showers-scattered-symbolic'];
    return ['Storm', 'weather-storm-symbolic'];
}

export const weatherDefinition = {
    id: 'weather',
    name: 'Weather',
    description: 'Cyan-accented weather card with live conditions, telemetry, and forecast.',
    category: 'media',
    icon: 'weather-clear-symbolic',
    defaultSpan: { colSpan: 2, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        city: 'San Francisco',
        latitude: 37.7749,
        longitude: -122.4194,
        unit: 'C',
        refreshMinutes: 30,
    },
    configSchema: {
        city: { type: 'string', label: 'City Name' },
        unit: { type: 'enum', label: 'Temperature Unit', options: ['C', 'F'] },
        refreshMinutes: { type: 'int', label: 'Refresh Interval (min)', min: 10, max: 120 },
    },
    create(ctx) {
        let timerId = 0;
        let weatherData = null;
        let errorMsg = null;
        let lastParams = null;

        const fetchWeather = async () => {
            const s = ctx.getSettings();
            try {
                let lat = s.latitude;
                let lon = s.longitude;
                if (s.city && s._geocodedCity !== s.city) {
                    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(s.city)}&count=1`;
                    const geo = await fetchJson(geoUrl);
                    if (geo?.results?.length > 0) {
                        lat = geo.results[0].latitude;
                        lon = geo.results[0].longitude;
                        ctx.updateSettings({ latitude: lat, longitude: lon, _geocodedCity: s.city });
                    }
                }
                const unitParam = s.unit === 'F' ? '&temperature_unit=fahrenheit' : '';
                const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto${unitParam}`;
                weatherData = await fetchJson(url);
                errorMsg = null;
            } catch (e) {
                errorMsg = `Offline (${e.message})`;
            }
            if (lastParams) {
                render({ ...lastParams, settings: ctx.getSettings(), tokens: ctx.getTokens() });
            }
        };

        const render = (params) => {
            lastParams = params;
            const { tokens, sizeMode, isWide, settings } = params;
            ctx.contentBox.destroy_all_children();

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
            }));

            const cityRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 5px;',
            }));
            cityRow.add_child(new St.Icon({
                icon_name: 'find-location-symbolic',
                icon_size: 12,
                style: `color: ${tokens.accent};`,
            }));
            cityRow.add_child(setEllipsize(new St.Label({
                text: settings.city || 'Weather',
                x_expand: true,
                style: `font-size: 13px; font-weight: 700; color: ${tokens.textPrimary};`,
            })));
            if (sizeMode !== 'compact') {
                cityRow.add_child(createStatusPill(`°${settings.unit || 'C'}`, tokens));
            }
            root.add_child(cityRow);

            if (errorMsg && !weatherData) {
                root.add_child(new St.Label({
                    text: errorMsg,
                    style: `font-size: 11px; color: ${tokens.textMuted}; margin-top: 8px;`,
                }));
                ctx.contentBox.add_child(root);
                return;
            }

            if (!weatherData?.current) {
                root.add_child(new St.Label({
                    text: 'Fetching...',
                    style: `font-size: 12px; color: ${tokens.textMuted}; margin-top: 8px;`,
                }));
                ctx.contentBox.add_child(root);
                return;
            }

            const cur = weatherData.current;
            const [condText, condIcon] = weatherLabelAndIcon(cur.weather_code);
            const hi = weatherData.daily?.temperature_2m_max?.[0];
            const lo = weatherData.daily?.temperature_2m_min?.[0];

            const heroRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 10px; margin-top: 4px;',
            }));
            heroRow.add_child(new St.Label({
                text: `${Math.round(cur.temperature_2m)}°`,
                style: `font-size: ${sizeMode === 'compact' ? 30 : 40}px; font-weight: 800; color: ${tokens.textPrimary};`,
            }));
            if (isWide) {
                heroRow.add_child(new St.Widget({ x_expand: true }));
                heroRow.add_child(new St.Icon({
                    icon_name: condIcon,
                    icon_size: 28,
                    style: `color: ${tokens.accent};`,
                }));
            }
            root.add_child(heroRow);

            root.add_child(new St.Widget({ y_expand: true }));

            if (!isWide) {
                root.add_child(new St.Icon({
                    icon_name: condIcon,
                    icon_size: 18,
                    style: `color: ${tokens.accent}; margin-bottom: 2px;`,
                    x_align: Clutter.ActorAlign.START,
                }));
            }
            root.add_child(setEllipsize(new St.Label({
                text: condText,
                style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
            })));
            if (hi !== undefined && lo !== undefined) {
                const details = sizeMode === 'compact'
                    ? `H:${Math.round(hi)}° L:${Math.round(lo)}°`
                    : `H:${Math.round(hi)}° L:${Math.round(lo)}°  •  ${cur.relative_humidity_2m}% RH`;
                root.add_child(createMonoMeta(details, tokens, 10));
            }

            if (sizeMode === 'expanded' && weatherData.daily?.time?.length) {
                const fRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: `spacing: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid ${tokens.borderSubtle};`,
                }));
                for (let i = 1; i < Math.min(5, weatherData.daily.time.length); i++) {
                    const [, fIcon] = weatherLabelAndIcon(weatherData.daily.weather_code[i]);
                    const col = new St.BoxLayout(boxLayoutProps({
                        vertical: true,
                        x_expand: true,
                        x_align: Clutter.ActorAlign.CENTER,
                        style: 'spacing: 2px;',
                    }));
                    col.add_child(new St.Label({
                        text: weatherData.daily.time[i].slice(5),
                        style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted};`,
                    }));
                    col.add_child(new St.Icon({ icon_name: fIcon, icon_size: 14, style: `color: ${tokens.accent};` }));
                    col.add_child(new St.Label({
                        text: `${Math.round(weatherData.daily.temperature_2m_max[i])}°`,
                        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; font-weight: 700; color: ${tokens.textPrimary};`,
                    }));
                    fRow.add_child(col);
                }
                root.add_child(fRow);
            }

            ctx.contentBox.add_child(root);
        };

        const startTimer = () => {
            ctx.tracker.removeTimer(timerId);
            const mins = Math.max(10, ctx.getSettings().refreshMinutes || 30);
            timerId = ctx.tracker.addSeconds(GLib.PRIORITY_DEFAULT, mins * 60, () => {
                fetchWeather();
                return GLib.SOURCE_CONTINUE;
            });
        };

        return {
            mount: () => { fetchWeather(); startTimer(); },
            render,
            configure: (p) => { render(p); fetchWeather(); startTimer(); },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
