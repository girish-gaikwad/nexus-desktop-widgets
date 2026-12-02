import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { boxLayoutProps } from '../../utils/compatibility.js';
import { createHeader } from '../common.js';
import { fetchJson } from '../../utils/http.js';

function weatherLabelAndIcon(code) {
    if (code === 0) return ['Clear', 'weather-clear-symbolic'];
    if (code <= 3) return ['Partly Cloudy', 'weather-few-clouds-symbolic'];
    if (code <= 48) return ['Fog', 'weather-fog-symbolic'];
    if (code <= 67) return ['Rain', 'weather-showers-symbolic'];
    if (code <= 77) return ['Snow', 'weather-snow-symbolic'];
    if (code <= 82) return ['Showers', 'weather-showers-scattered-symbolic'];
    return ['Storm', 'weather-storm-symbolic'];
}

export const weatherDefinition = {
    id: 'weather',
    name: 'Weather',
    description: 'Live temperature, humidity, wind, and forecast via Open-Meteo.',
    category: 'media',
    icon: 'weather-clear-symbolic',
    defaultSpan: { colSpan: 3, rowSpan: 2 },
    minSpan: { colSpan: 2, rowSpan: 2 },
    maxSpan: { colSpan: 5, rowSpan: 4 },
    defaultSettings: {
        city: 'San Francisco',
        latitude: 37.7749,
        longitude: -122.4194,
        unit: 'C', // 'C' | 'F'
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

            const { row } = createHeader('weather-clear-symbolic', settings.city.toUpperCase(), tokens, [
                { icon: 'view-refresh-symbolic', onClick: () => fetchWeather() },
            ]);
            ctx.contentBox.add_child(row);

            if (errorMsg && !weatherData) {
                ctx.contentBox.add_child(new St.Label({
                    text: errorMsg,
                    style: `font-size: 12px; color: ${tokens.textMuted}; margin-top: 10px;`,
                }));
                return;
            }

            if (!weatherData?.current) {
                ctx.contentBox.add_child(new St.Label({
                    text: 'Fetching weather...',
                    style: `font-size: 12px; color: ${tokens.textMuted}; margin-top: 10px;`,
                }));
                return;
            }

            const cur = weatherData.current;
            const [condText, condIcon] = weatherLabelAndIcon(cur.weather_code);
            const unitSym = settings.unit === 'F' ? '°F' : '°C';

            const top = new St.BoxLayout(boxLayoutProps({
                vertical: false,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'spacing: 10px; margin-top: 6px;',
            }));
            top.add_child(new St.Icon({
                icon_name: condIcon,
                icon_size: sizeMode === 'compact' ? 28 : 38,
                style: `color: ${tokens.accent};`,
            }));

            const tempCol = new St.BoxLayout(boxLayoutProps({ vertical: true, x_expand: true }));
            tempCol.add_child(new St.Label({
                text: `${Math.round(cur.temperature_2m)}${unitSym}`,
                style: `font-size: ${sizeMode === 'compact' ? 22 : 28}px; font-weight: 700; color: ${tokens.textPrimary};`,
            }));
            tempCol.add_child(new St.Label({
                text: `${condText}  •  💧 ${cur.relative_humidity_2m}%  •  💨 ${Math.round(cur.wind_speed_10m)} km/h`,
                style: `font-size: 11px; color: ${tokens.textMuted};`,
            }));
            top.add_child(tempCol);
            ctx.contentBox.add_child(top);

            if (sizeMode !== 'compact' && weatherData.daily?.time?.length) {
                const forecastRow = new St.BoxLayout(boxLayoutProps({
                    vertical: false,
                    style: 'spacing: 6px; margin-top: 10px;',
                }));
                const count = Math.min(4, weatherData.daily.time.length);
                for (let i = 0; i < count; i++) {
                    const dtStr = weatherData.daily.time[i];
                    const [, fIcon] = weatherLabelAndIcon(weatherData.daily.weather_code[i]);
                    const maxT = Math.round(weatherData.daily.temperature_2m_max[i]);
                    const minT = Math.round(weatherData.daily.temperature_2m_min[i]);
                    const dayCol = new St.BoxLayout(boxLayoutProps({
                        vertical: true,
                        x_expand: true,
                        x_align: Clutter.ActorAlign.CENTER,
                        style: 'spacing: 2px;',
                    }));
                    dayCol.add_child(new St.Label({
                        text: i === 0 ? 'Today' : dtStr.slice(5),
                        style: `font-size: 10px; color: ${tokens.textMuted};`,
                    }));
                    dayCol.add_child(new St.Icon({ icon_name: fIcon, icon_size: 15 }));
                    dayCol.add_child(new St.Label({
                        text: `${maxT}°/${minT}°`,
                        style: `font-size: 10px; font-weight: 600; color: ${tokens.textPrimary};`,
                    }));
                    forecastRow.add_child(dayCol);
                }
                ctx.contentBox.add_child(forecastRow);
            }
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
