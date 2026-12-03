/**
 * Design Tokens & Resolution Chain
 *
 * Hierarchy:
 *   appearance mode -> light|dark token set -> curated accent -> per-widget cardStyle
 */

import {
    ACCENT_SWATCHES,
    DARK_TOKENS,
    GEOMETRY,
    LIGHT_TOKENS,
    getThemeTokens,
    resolveAccentSwatch,
} from './presets/index.js';

export { ACCENT_SWATCHES, GEOMETRY, resolveAccentSwatch };

export const SPACING = {
    xxs: 2,
    xs: 4,
    sm: 6,
    md: 8,
    lg: 12,
    xl: 18,
    xxl: 24,
};

export const FONT_STACK = 'Inter, Cantarell, system-ui, sans-serif';
export const MONO_STACK = 'JetBrains Mono, Fira Mono, DejaVu Sans Mono, Monospace';

export function parseHexColor(hex) {
    if (!hex || typeof hex !== 'string') return [123, 92, 255];
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        clean = clean.split('').map(c => c + c).join('');
    }
    if (clean.length !== 6) return [123, 92, 255];
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (![r, g, b].every(Number.isFinite)) return [123, 92, 255];
    return [r, g, b];
}

export function hexToRgba(hex, alpha = 1.0) {
    const [r, g, b] = parseHexColor(hex);
    const a = Math.max(0, Math.min(1, Number(alpha) || 0));
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function mixHex(hexA, hexB, weight = 0.5) {
    const [r1, g1, b1] = parseHexColor(hexA);
    const [r2, g2, b2] = parseHexColor(hexB);
    const w = Math.max(0, Math.min(1, weight));
    const r = Math.round(r1 * (1 - w) + r2 * w);
    const g = Math.round(g1 * (1 - w) + g2 * w);
    const b = Math.round(b1 * (1 - w) + b2 * w);
    return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

export function relativeLuminance(hex) {
    const [r, g, b] = parseHexColor(hex).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA, hexB) {
    const l1 = relativeLuminance(hexA);
    const l2 = relativeLuminance(hexB);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
}

export function pickContrastText(bgHex, darkText = '#0B0C0E', lightText = '#FFFFFF') {
    return contrastRatio(bgHex, darkText) >= contrastRatio(bgHex, lightText) ? darkText : lightText;
}

export function resolveEffectiveDarkMode(appearanceMode, systemIsDark) {
    switch (appearanceMode) {
        case 'light':
            return false;
        case 'dark':
            return true;
        case 'system':
        default:
            return Boolean(systemIsDark);
    }
}

export function computeTypeScale(scale = 1.0, sizeMode = 'standard', tokens = {}) {
    const s = Math.max(0.85, Math.min(1.25, Number(scale) || 1.0));
    const modeMul = sizeMode === 'compact' ? 0.85 : sizeMode === 'expanded' ? 1.12 : 1.0;

    return {
        hero: {
            size: Math.max(32, Math.round(48 * s * modeMul)),
            weight: 400,
            letterSpacing: -1.5,
            color: tokens.text,
            fontFamily: FONT_STACK,
        },
        display: {
            size: Math.max(28, Math.round(44 * s * modeMul)),
            weight: 400,
            letterSpacing: -1.5,
            color: tokens.text,
            fontFamily: FONT_STACK,
        },
        metric: {
            size: Math.max(18, Math.round(22 * s)),
            weight: 500,
            letterSpacing: -0.4,
            color: tokens.text,
            fontFamily: FONT_STACK,
        },
        title: {
            size: 15,
            weight: 500,
            letterSpacing: -0.1,
            color: tokens.text,
            fontFamily: FONT_STACK,
        },
        body: {
            size: 13,
            weight: 500,
            letterSpacing: 0,
            color: tokens.text,
            fontFamily: FONT_STACK,
        },
        label: {
            size: 12,
            weight: 500,
            letterSpacing: 0,
            color: tokens.textSecondary,
            fontFamily: FONT_STACK,
        },
        caption: {
            size: 11,
            weight: 500,
            letterSpacing: 0.2,
            color: tokens.textSecondary,
            fontFamily: FONT_STACK,
        },
        overline: {
            size: 11,
            weight: 500,
            letterSpacing: 0.7,
            color: tokens.textSecondary,
            fontFamily: FONT_STACK,
        },
    };
}

/**
 * Resolves final tokens for a widget instance:
 * appearance mode -> light|dark token set -> curated accent -> per-widget cardStyle
 */
export function resolveThemeTokens({
    isDark = true,
    accentId = 'violet',
    cardStyle = 'default', // 'default' | 'accent' | 'inverse'
    scale = 1.0,
    sizeMode = 'standard',
} = {}) {
    const base = getThemeTokens(isDark);
    const swatch = resolveAccentSwatch(accentId);
    const baseAccent = isDark ? swatch.dark : swatch.light;
    const onAccent = pickContrastText(baseAccent, '#0B0C0E', '#FFFFFF');
    const baseAccentSoft = hexToRgba(baseAccent, isDark ? 0.18 : 0.12);

    const normalizedStyle = (cardStyle === 'accent' || cardStyle === 'inverse') ? cardStyle : 'default';

    let surface = base.surface;
    let surfaceInset = base.surfaceInset;
    let hairline = base.hairline;
    let text = base.text;
    let textSecondary = base.textSecondary;
    let textMuted = base.textMuted;
    let activeAccent = baseAccent;
    let activeAccentSoft = baseAccentSoft;
    let activeAccentContrast = onAccent;

    if (normalizedStyle === 'accent') {
        surface = baseAccent;
        text = '#FFFFFF';
        textSecondary = 'rgba(255,255,255,0.78)';
        textMuted = 'rgba(255,255,255,0.52)';
        surfaceInset = 'rgba(255,255,255,0.16)';
        hairline = 'rgba(255,255,255,0.18)';
        activeAccent = '#FFFFFF';
        activeAccentSoft = 'rgba(255,255,255,0.20)';
        activeAccentContrast = baseAccent;
    } else if (normalizedStyle === 'inverse') {
        surface = base.inverseSurface;
        text = base.inverseText;
        textSecondary = base.inverseSecondary;
        textMuted = base.inverseMuted;
        surfaceInset = isDark ? '#E6E8EC' : 'rgba(255,255,255,0.10)';
        hairline = isDark ? 'rgba(10,12,16,0.10)' : 'rgba(255,255,255,0.10)';
    }

    const radii = {
        chip: GEOMETRY.pillRadius,
        control: GEOMETRY.tileRadius,
        tile: GEOMETRY.tileRadius,
        iconTile: GEOMETRY.iconTileRadius,
        card: GEOMETRY.cardRadius,
        pill: GEOMETRY.pillRadius,
    };

    const resolved = {
        themeId: isDark ? 'dark' : 'light',
        isDark,
        cardStyle: normalizedStyle,
        swatchId: swatch.id,

        // Canonical Part B token names
        surface,
        surfaceHex: surface,
        surfaceBg: surface,
        surfaceInset,
        surfaceRaised: surfaceInset,
        elevatedBg: surfaceInset,
        secondaryBg: surfaceInset,
        hairline,
        borderSubtle: hairline,
        borderColor: 'transparent',
        borderWidth: 0,
        topHighlight: normalizedStyle === 'default' ? base.topHighlight : 'none',
        shadow: base.shadow,

        text,
        textPrimary: text,
        textSecondary,
        textMuted,

        accent: activeAccent,
        baseAccent,
        onAccent: activeAccentContrast,
        accentContrast: activeAccentContrast,
        accentSoft: activeAccentSoft,
        accentBorder: hexToRgba(activeAccent, 0.32),

        hot: base.hot,
        positive: base.positive,
        negative: base.negative,
        warning: base.warning,
        semantic: {
            success: base.positive,
            warning: base.warning,
            danger: base.negative,
            info: baseAccent,
        },
        palette: {
            green: base.positive,
            violet: isDark ? DARK_TOKENS.accent : LIGHT_TOKENS.accent,
            cyan: '#2DD4BF',
            nvidiaGreen: base.positive,
            githubGreen: base.positive,
            hot: base.hot,
        },

        radius: GEOMETRY.cardRadius,
        radii,
        geometry: GEOMETRY,
        spacing: SPACING,
        fontFamily: FONT_STACK,
        displayFontFamily: FONT_STACK,
        monoFamily: MONO_STACK,
        type: null,
    };

    resolved.type = computeTypeScale(scale, sizeMode, resolved);
    return resolved;
}
