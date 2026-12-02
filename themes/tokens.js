/**
 * Theme token definitions and pure inheritance resolver.
 * Hierarchy:
 *   System appearance -> Global Theme Preset -> Global Tokens -> Per-widget Override
 */

export function parseHexColor(hex) {
    if (!hex || typeof hex !== 'string') return [130, 184, 138];
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
        clean = clean.split('').map(c => c + c).join('');
    }
    if (clean.length !== 6) return [130, 184, 138];
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (![r, g, b].every(Number.isFinite)) return [130, 184, 138];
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
 * Resolves the final token set for a widget instance.
 */
export function resolveThemeTokens({
    preset,
    isDark = true,
    globalTokens = {},
    instanceOverride = null,
    tintEnabled = false,
    tintColor = '#82B88A',
    glassMode = 'regular',
}) {
    const variant = isDark ? (preset.dark || preset) : (preset.light || preset);

    const opacity = Number.isFinite(instanceOverride?.opacity)
        ? instanceOverride.opacity
        : (Number.isFinite(globalTokens.opacity) ? globalTokens.opacity : variant.opacity);

    const radius = Number.isFinite(instanceOverride?.radius)
        ? instanceOverride.radius
        : (Number.isFinite(globalTokens.radius) ? globalTokens.radius : variant.radius);

    const accent = instanceOverride?.accentColor
        || (globalTokens.useCustomAccent ? globalTokens.accentColor : null)
        || variant.accent;

    const fontFamily = instanceOverride?.fontFamily
        || (globalTokens.fontFamily && globalTokens.fontFamily !== 'Sans' ? globalTokens.fontFamily : null)
        || variant.fontFamily
        || 'Sans';

    const bgHex = instanceOverride?.backgroundColor || variant.surfaceHex;
    const textPrimary = instanceOverride?.textColor || variant.textPrimary;
    const textMuted = variant.textMuted;
    const borderHex = variant.borderHex;
    const borderAlpha = variant.borderAlpha;

    const effectiveGlassMode = instanceOverride?.glassMode || glassMode || variant.glassMode || 'regular';
    const glassEnabled = Boolean(
        instanceOverride?.glassEnabled !== undefined
            ? instanceOverride.glassEnabled
            : variant.glassEnabled
    );

    // Apply tint mode if enabled
    const finalAccent = tintEnabled ? tintColor : accent;
    const finalTextPrimary = tintEnabled ? tintColor : textPrimary;
    const finalSurfaceBg = tintEnabled
        ? hexToRgba('#1c1c1f', Math.max(0.55, opacity))
        : (glassEnabled ? hexToRgba(bgHex, effectiveGlassMode === 'clear' ? 0.14 : effectiveGlassMode === 'frosted' ? 0.42 : 0.24) : hexToRgba(bgHex, opacity));

    return {
        themeId: preset.id,
        isDark,
        surfaceBg: finalSurfaceBg,
        surfaceHex: bgHex,
        opacity,
        radius,
        accent: finalAccent,
        accentSoft: hexToRgba(finalAccent, 0.18),
        textPrimary: finalTextPrimary,
        textMuted: tintEnabled ? hexToRgba(tintColor, 0.72) : textMuted,
        borderColor: hexToRgba(tintEnabled ? tintColor : borderHex, borderAlpha),
        borderWidth: variant.borderWidth ?? 1,
        fontFamily,
        glassEnabled,
        glassMode: effectiveGlassMode,
        tintEnabled,
        tintColor,
        shadow: variant.shadow || '0 8px 24px rgba(0, 0, 0, 0.28)',
    };
}
