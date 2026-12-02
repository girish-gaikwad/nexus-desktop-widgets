/**
 * Visual Identity 2.0 — Design Tokens & Pure Inheritance Resolver
 *
 * Hierarchy:
 *   System appearance -> Global Theme Preset -> Global Tokens -> Widget Identity Accent -> Per-widget Override
 */

export const BASE_PALETTE = {
    bg: '#101114',
    surface: '#17191D',
    elevated: '#1D2025',
    secondary: '#242830',
    border: '#303640',
    textPrimary: '#F2F4F7',
    textSecondary: '#A0A8B5',
    textMuted: '#707987',
};

export const ACCENT_PALETTE = {
    green: '#8BC99A',
    blue: '#63A8FF',
    violet: '#A78BFA',
    amber: '#E9B872',
    coral: '#FF817E',
    cyan: '#65D6DC',
    githubGreen: '#39D353',
};

export const WIDGET_ACCENTS = {
    'clock': ACCENT_PALETTE.green,
    'calendar': ACCENT_PALETTE.blue,
    'pomodoro': ACCENT_PALETTE.coral,
    'todo': ACCENT_PALETTE.amber,
    'music': ACCENT_PALETTE.violet,
    'weather': ACCENT_PALETTE.cyan,
    'system-hud': ACCENT_PALETTE.green,
    'nvidia-monitor': ACCENT_PALETTE.blue,
    'terminal-monitor': ACCENT_PALETTE.cyan,
    'github-activity': ACCENT_PALETTE.githubGreen,
    'quick-notes': ACCENT_PALETTE.amber,
    'app-launcher': ACCENT_PALETTE.blue,
    'folder-launcher': ACCENT_PALETTE.amber,
    'clipboard': ACCENT_PALETTE.violet,
    'ambient': ACCENT_PALETTE.blue,
};

export const TYPOGRAPHY_SCALE = {
    hero: 38,
    display: 28,
    title: 14,
    body: 12,
    meta: 11,
    micro: 10,
};

export const SPACING_SCALE = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
};

export function parseHexColor(hex) {
    if (!hex || typeof hex !== 'string') return [139, 201, 154];
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        clean = clean.split('').map(c => c + c).join('');
    }
    if (clean.length !== 6) return [139, 201, 154];
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (![r, g, b].every(Number.isFinite)) return [139, 201, 154];
    return [r, g, b];
}

export function hexToRgba(hex, alpha = 1.0) {
    const [r, g, b] = parseHexColor(hex);
    const a = Math.max(0, Math.min(1, Number(alpha) || 0));
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function isAutoDarkHour(date = new Date()) {
    const hour = date.getHours();
    return hour < 7 || hour >= 19;
}

export function resolveEffectiveDarkMode(appearanceMode, systemIsDark, now = new Date()) {
    switch (appearanceMode) {
        case 'light':
            return false;
        case 'dark':
            return true;
        case 'auto':
            return isAutoDarkHour(now);
        case 'system':
        default:
            return Boolean(systemIsDark);
    }
}

/**
 * Resolves the final token set for a widget instance, including
 * per-widget identity accent unless overridden by monochrome tint or preset lock.
 */
export function resolveThemeTokens({
    preset,
    widgetType = null,
    isDark = true,
    globalTokens = {},
    instanceOverride = null,
    tintEnabled = false,
    tintColor = ACCENT_PALETTE.green,
    glassMode = 'regular',
}) {
    const variant = isDark ? (preset.dark || preset) : (preset.light || preset);

    const opacity = Number.isFinite(instanceOverride?.opacity)
        ? instanceOverride.opacity
        : (Number.isFinite(globalTokens.opacity) ? globalTokens.opacity : variant.opacity);

    const radius = Number.isFinite(instanceOverride?.radius)
        ? instanceOverride.radius
        : (Number.isFinite(globalTokens.radius) ? globalTokens.radius : variant.radius);

    const widgetIdentityAccent = widgetType && !preset.lockAccent
        ? WIDGET_ACCENTS[widgetType]
        : null;

    const accent = instanceOverride?.accentColor
        || (globalTokens.useCustomAccent ? globalTokens.accentColor : null)
        || widgetIdentityAccent
        || variant.accent;

    const fontFamily = instanceOverride?.fontFamily
        || (globalTokens.fontFamily && globalTokens.fontFamily !== 'Sans' ? globalTokens.fontFamily : null)
        || variant.fontFamily
        || 'Inter, Fira Sans, Cantarell, Sans';

    const monoFamily = 'JetBrains Mono, Fira Mono, DejaVu Sans Mono, Monospace';

    const bgHex = instanceOverride?.backgroundColor || variant.surfaceHex;
    const elevatedHex = variant.elevatedHex || (isDark ? BASE_PALETTE.elevated : '#FFFFFF');
    const textPrimary = instanceOverride?.textColor || variant.textPrimary;
    const textSecondary = variant.textSecondary || (isDark ? BASE_PALETTE.textSecondary : '#4B5563');
    const textMuted = variant.textMuted;
    const borderHex = variant.borderHex;
    const borderAlpha = variant.borderAlpha;

    const effectiveGlassMode = instanceOverride?.glassMode || glassMode || variant.glassMode || 'regular';
    const glassEnabled = Boolean(
        instanceOverride?.glassEnabled !== undefined
            ? instanceOverride.glassEnabled
            : variant.glassEnabled
    );

    const finalAccent = tintEnabled ? tintColor : accent;
    const finalTextPrimary = tintEnabled ? tintColor : textPrimary;
    const finalSurfaceBg = tintEnabled
        ? hexToRgba('#17191D', Math.max(0.60, opacity))
        : (glassEnabled
            ? hexToRgba(bgHex, effectiveGlassMode === 'clear' ? 0.16 : effectiveGlassMode === 'frosted' ? 0.44 : 0.28)
            : hexToRgba(bgHex, opacity));

    return {
        themeId: preset.id,
        isDark,
        surfaceBg: finalSurfaceBg,
        surfaceHex: bgHex,
        elevatedBg: isDark ? hexToRgba(elevatedHex, 0.72) : 'rgba(0, 0, 0, 0.04)',
        secondaryBg: isDark ? hexToRgba(BASE_PALETTE.secondary, 0.65) : 'rgba(0, 0, 0, 0.07)',
        opacity,
        radius,
        accent: finalAccent,
        accentSoft: hexToRgba(finalAccent, 0.16),
        accentBorder: hexToRgba(finalAccent, 0.36),
        palette: ACCENT_PALETTE,
        textPrimary: finalTextPrimary,
        textSecondary: tintEnabled ? hexToRgba(tintColor, 0.80) : textSecondary,
        textMuted: tintEnabled ? hexToRgba(tintColor, 0.62) : textMuted,
        borderColor: hexToRgba(tintEnabled ? tintColor : borderHex, borderAlpha),
        borderSubtle: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.08)',
        borderWidth: variant.borderWidth ?? 1,
        fontFamily,
        monoFamily,
        glassEnabled,
        glassMode: effectiveGlassMode,
        tintEnabled,
        tintColor,
        shadow: variant.shadow || '0 12px 32px rgba(0, 0, 0, 0.36)',
    };
}
