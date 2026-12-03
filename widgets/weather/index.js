import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import {
    Badge,
    Divider,
    EmptyState,
    StatPill,
    UnavailableState,
    loadIcon,
    setEllipsize,
} from '../ui/components.js';
import { fetchJson } from '../../utils/http.js';
import { logDebug } from '../../utils/logger.js';

function weatherMeta(code, isDay = true) {
    if (code === 0) {
        return {
            label: 'Clear Sky',
            icon: isDay ? 'weather-clear-day' : 'weather-clear-night',
            tint: isDay ? '#F4B95D' : '#8CB4FF',
        };
    }
    if (code <= 3) {
        return {
            label: code === 1 ? 'Mostly Clear' : 'Partly Cloudy',
            icon: code <= 2 ? 'weather-partly-cloudy' : 'weather-cloudy',
            tint: '#8CC4EE',
        };
    }
    if (code <= 48) {
        return { label: 'Fog', icon: 'weather-fog', tint: '#9FB3C8' };
    }
    if (code <= 67 || (code >= 80 && code <= 82)) {
        return { label: code >= 80 ? 'Showers' : 'Rain', icon: 'weather-rain', tint: '#63D8DE' };
    }
    if (code <= 77) {
        return { label: 'Snow', icon: 'weather-snow', tint: '#BBE6FF' };
    }
    return { label: 'Thunderstorm', icon: 'weather-storm', tint: '#E8B86D' };
}

export const weatherDefinition = {
    id: 'weather',
    name: 'Weather',
    description: 'Layered condition artwork, atmospheric tint, forecast strip, and telemetry.',
    category: 'media',
    icon: 'sun',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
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
                const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto${unitParam}`;
                weatherData = await fetchJson(url);
                errorMsg = null;
                ctx.setUnavailable?.(false);
            } catch (e) {
                logDebug('Weather', 'Fetch failed:', e.message);
                errorMsg = 'Check connection or retry';
                if (!weatherData) ctx.setUnavailable?.(true);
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
                style: `spacing: ${tokens.spacing.xs}px;`,
            }));

            const cityRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.sm}px;`,
            }));
            cityRow.add_child(loadIcon('location', 12, tokens.accent));
            cityRow.add_child(setEllipsize(new St.Label({
                text: (settings.city || 'Weather').toUpperCase(),
                x_expand: true,
                style: `font-family: "${tokens.monoFamily}"; font-size: 10.5px; font-weight: 700; letter-spacing: 0.8px; color: ${tokens.textSecondary};`,
            })));
            if (sizeMode !== 'compact') {
                cityRow.add_child(Badge(`°${settings.unit || 'C'}`, tokens));
            }
            root.add_child(cityRow);

            if (errorMsg && !weatherData) {
                root.add_child(UnavailableState({
                    icon: 'cloud',
                    title: 'Weather Unavailable',
                    reason: errorMsg,
                    actionLabel: 'Retry',
                    onAction: () => fetchWeather(),
                }, tokens));
                ctx.contentBox.add_child(root);
                return;
            }

            if (!weatherData?.current) {
                root.add_child(EmptyState('sun', 'Syncing Forecast', settings.city || 'Locating...', tokens));
                ctx.contentBox.add_child(root);
                return;
            }

            const cur = weatherData.current;
            const isDay = cur.is_day !== 0;
            const cond = weatherMeta(cur.weather_code, isDay);
            const condAccent = tokens.tintEnabled ? tokens.accent : cond.tint;
            const hi = weatherData.daily?.temperature_2m_max?.[0];
            const lo = weatherData.daily?.temperature_2m_min?.[0];

            const heroRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: `spacing: ${tokens.spacing.md}px; margin-top: 2px;`,
            }));
            heroRow.add_child(new St.Label({
                text: `${Math.round(cur.temperature_2m)}°`,
                style: `font-family: "${tokens.displayFontFamily}"; font-size: ${sizeMode === 'compact' ? 32 : 44}px; font-weight: 800; letter-spacing: -1.8px; color: ${tokens.textPrimary};`,
            }));
            heroRow.add_child(new St.Widget({ x_expand: true }));
            heroRow.add_child(loadIcon(cond.icon, sizeMode === 'compact' ? 28 : 36));
            root.add_child(heroRow);

            root.add_child(new St.Widget({ y_expand: true }));

            root.add_child(setEllipsize(new St.Label({
                text: cond.label,
                style: `font-size: 12.5px; font-weight: 700; color: ${condAccent};`,
            })));

            if (sizeMode === 'compact') {
                if (hi !== undefined && lo !== undefined) {
                    root.add_child(new St.Label({
                        text: `H ${Math.round(hi)}° · L ${Math.round(lo)}°`,
                        style: `font-family: "${tokens.monoFamily}"; font-size: 10px; color: ${tokens.textMuted};`,
                    }));
                }
            } else {
                const pills = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: `spacing: ${tokens.spacing.sm}px; margin-top: 4px;`,
                }));
                if (hi !== undefined && lo !== undefined) {
                    pills.add_child(StatPill(`${Math.round(hi)}°/${Math.round(lo)}°`, tokens, { color: condAccent, subtle: true }));
                }
                if (cur.relative_humidity_2m !== undefined) {
                    pills.add_child(StatPill(`${cur.relative_humidity_2m}%`, tokens, { icon: 'droplet', color: condAccent, subtle: true }));
                }
                if (isWide && cur.wind_speed_10m !== undefined) {
                    pills.add_child(StatPill(`${Math.round(cur.wind_speed_10m)} km/h`, tokens, { icon: 'wind', color: condAccent, subtle: true }));
                }
                root.add_child(pills);
            }

            if (sizeMode === 'expanded' && weatherData.daily?.time?.length) {
                root.add_child(Divider(tokens, { margin: 6 }));
                const fRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: `spacing: ${tokens.spacing.sm}px;`,
                }));
                for (let i = 1; i < Math.min(5, weatherData.daily.time.length); i++) {
                    const fc = weatherMeta(weatherData.daily.weather_code[i], true);
                    const col = new St.BoxLayout(boxLayoutProps({
                        vertical: true,
                        x_expand: true,
                        x_align: Clutter.ActorAlign.CENTER,
                        style: `background-color: ${tokens.surfaceInset}; border-radius: ${tokens.radii?.chip ?? 6}px; padding: 5px 4px; spacing: 3px;`,
                    }));
                    col.add_child(new St.Label({
                        text: weatherData.daily.time[i].slice(5),
                        style: `font-family: "${tokens.monoFamily}"; font-size: 9px; color: ${tokens.textMuted};`,
                    }));
                    col.add_child(loadIcon(fc.icon, 16));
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
