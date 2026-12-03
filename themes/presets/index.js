/**
 * Two curated themes: Light and Dark, plus 6 accent swatches.
 */

export const ACCENT_SWATCHES = [
    { id: 'violet', name: 'Violet', light: '#6B4EFF', dark: '#7B5CFF', onAccent: '#FFFFFF' },
    { id: 'blue',   name: 'Blue',   light: '#2563EB', dark: '#4C8DFF', onAccent: '#FFFFFF' },
    { id: 'teal',   name: 'Teal',   light: '#0D9488', dark: '#2DD4BF', onAccent: '#0B0C0E' },
    { id: 'green',  name: 'Green',  light: '#12B76A', dark: '#2BD48A', onAccent: '#0B0C0E' },
    { id: 'orange', name: 'Orange', light: '#FF4A1C', dark: '#FF5A2C', onAccent: '#FFFFFF' },
    { id: 'pink',   name: 'Pink',   light: '#E11D74', dark: '#FF4D94', onAccent: '#FFFFFF' },
];

export const GEOMETRY = {
    cardRadius: 24,
    tileRadius: 14,
    iconTileRadius: 12,
    pillRadius: 999,
    cardPadding: 18,
    sectionGap: 12,
    rowHeight: 34,
};

export const LIGHT_TOKENS = {
    id: 'light',
    name: 'Light',
    isDark: false,
    surface: '#FFFFFF',
    surfaceInset: '#F4F5F6',
    hairline: 'rgba(10,12,16,0.08)',
    text: '#0B0C0E',
    textSecondary: '#6B7078',
    textMuted: '#C3C6CC',
    accent: '#6B4EFF',
    onAccent: '#FFFFFF',
    accentSoft: 'rgba(107,78,255,0.12)',
    inverseSurface: '#0B0B0C',
    inverseText: '#FFFFFF',
    inverseSecondary: 'rgba(255,255,255,0.55)',
    inverseMuted: 'rgba(255,255,255,0.38)',
    hot: '#FF4A1C',
    positive: '#12B76A',
    negative: '#F04438',
    warning: '#F5A524',
    shadow: '0 1px 2px rgba(16,24,40,0.04), 0 8px 24px rgba(16,24,40,0.06)',
    topHighlight: 'none',
};

export const DARK_TOKENS = {
    id: 'dark',
    name: 'Dark',
    isDark: true,
    surface: '#17181B',
    surfaceInset: '#202125',
    hairline: 'rgba(255,255,255,0.07)',
    text: '#F5F5F6',
    textSecondary: '#9A9EA7',
    textMuted: '#4B4E56',
    accent: '#7B5CFF',
    onAccent: '#FFFFFF',
    accentSoft: 'rgba(123,92,255,0.18)',
    inverseSurface: '#F5F5F6',
    inverseText: '#0B0C0E',
    inverseSecondary: '#6B7078',
    inverseMuted: '#9A9EA7',
    hot: '#FF5A2C',
    positive: '#2BD48A',
    negative: '#FF6B5E',
    warning: '#FFB84D',
    shadow: '0 12px 32px rgba(0,0,0,0.45)',
    topHighlight: 'rgba(255,255,255,0.04)',
};

export const THEMES = {
    light: LIGHT_TOKENS,
    dark: DARK_TOKENS,
};

export function getThemeTokens(isDark = true) {
    return isDark ? DARK_TOKENS : LIGHT_TOKENS;
}

export function resolveAccentSwatch(accentIdOrHex) {
    const raw = String(accentIdOrHex || 'violet').trim();
    const byId = ACCENT_SWATCHES.find(s => s.id === raw.toLowerCase());
    if (byId) return byId;
    const byHex = ACCENT_SWATCHES.find(
        s => s.light.toLowerCase() === raw.toLowerCase() || s.dark.toLowerCase() === raw.toLowerCase()
    );
    return byHex || ACCENT_SWATCHES[0];
}
