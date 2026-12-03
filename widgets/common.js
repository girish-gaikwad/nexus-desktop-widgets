import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {
    AccentBlob,
    Badge,
    Divider,
    EmptyState,
    GlowOrb,
    IconButton,
    IconChip,
    MetricBlock,
    SegmentedControl,
    StatPill,
    ToggleDot,
    UnavailableState,
    WidgetHeader,
    loadIcon,
    setEllipsize,
    setIconSource,
} from './ui/components.js';
import {
    ArcGauge,
    BarMeter,
    MiniBarChart,
    RingGauge,
    Sparkline,
    createValueTween,
} from './ui/charts.js';

export {
    AccentBlob,
    ArcGauge,
    Badge,
    BarMeter,
    Divider,
    EmptyState,
    GlowOrb,
    IconButton,
    IconChip,
    MetricBlock,
    MiniBarChart,
    RingGauge,
    SegmentedControl,
    Sparkline,
    StatPill,
    ToggleDot,
    UnavailableState,
    WidgetHeader,
    createValueTween,
    loadIcon,
    setEllipsize,
    setIconSource,
};

export function createHeader(iconName, title, tokens, rightActions = [], badgeText = null) {
    return WidgetHeader(iconName, title, tokens, {
        actions: rightActions,
        badge: badgeText,
    });
}

export function createStatusPill(text, tokens, color = null) {
    return Badge(text, tokens, { color });
}

export function createMonoMeta(text, tokens, size = 10) {
    return setEllipsize(new St.Label({
        text: String(text ?? ''),
        style: `font-family: "${tokens.monoFamily}"; font-size: ${size}px; color: ${tokens.textMuted};`,
    }));
}

export function createIconButton(iconName, tokens, onClick, { size = 14, accent = false, accentColor = null } = {}) {
    return IconButton(iconName, tokens, onClick, { size, accent, accentColor });
}

export function createProgressBar(percent, tokens, height = 5, color = null) {
    return BarMeter(percent, tokens, { height, color });
}

export function createSparkline(samples, tokens, { color = null, fillAlpha = 0.22, height = 42 } = {}) {
    return Sparkline(samples, tokens, { color, fillAlpha, height });
}

export function createCircularProgress(getFraction, tokens, { size = 84, lineWidth = 5.5, color = null } = {}) {
    return RingGauge(getFraction, tokens, { size, lineWidth, color });
}

export function createEmptyState(iconName, title, subtitle, tokens) {
    return EmptyState(iconName, title, subtitle, tokens);
}
