import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { fetchJson } from '../../utils/http.js';

function weatherLabelAndIcon(code) {
    if (code === 0) return ['Clear', 'weather-clear-symbolic'];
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
    description: 'Clean weather card with live temperature, hi/lo range, and forecast.',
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
            const { tokens, sizeMode, settings } = params;
            ctx.contentBox.destroy_all_children();

            const root = new St.BoxLayout(boxLayoutProps({
                vertical: true,
                x_expand: true,
                y_expand: true,
            }));

            const cityRow = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 4px;',
            }));
            cityRow.add_child(new St.Label({
                text: settings.city || 'Weather',
                style: `font-size: 14px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            cityRow.add_child(new St.Icon({
                icon_name: 'find-location-symbolic',
                icon_size: 12,
                style: `color: ${tokens.accent};`,
            }));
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

            root.add_child(new St.Label({
                text: `${Math.round(cur.temperature_2m)}°`,
                style: `font-size: ${sizeMode === 'compact' ? 32 : 42}px; font-weight: 700; color: ${tokens.textPrimary}; margin-top: 2px;`,
            }));

            root.add_child(new St.Widget({ y_expand: true }));

            root.add_child(new St.Icon({
                icon_name: condIcon,
                icon_size: 20,
                style: `color: ${tokens.textPrimary}; margin-bottom: 2px;`,
                x_align: Clutter.ActorAlign.START,
            }));
            root.add_child(new St.Label({
                text: condText,
                style: `font-size: 12px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            if (hi !== undefined && lo !== undefined) {
                root.add_child(new St.Label({
                    text: `H:${Math.round(hi)}°  L:${Math.round(lo)}°`,
                    style: `font-size: 11px; color: ${tokens.textMuted};`,
                }));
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
            mount: () => {
                fetchWeather();
                startTimer();
            },
            render,
            configure: (p) => {
                render(p);
                fetchWeather();
                startTimer();
            },
            onThemeChanged: () => { if (lastParams) render({ ...lastParams, tokens: ctx.getTokens() }); },
            suspend: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
            resume: startTimer,
            destroy: () => { ctx.tracker.removeTimer(timerId); timerId = 0; },
        };
    },
};
