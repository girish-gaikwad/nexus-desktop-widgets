/**
 * Pure adaptive desktop grid layout engine.
 * Computes square cell dimensions from work-area geometry, validates and clamps
 * widget spans against declared size classes, handles snapping, collision
 * detection, and automatic empty-spot placement.
 * Zero GNOME Shell UI dependencies so it can be unit tested directly in GJS.
 */

export const GRID_GAP = 16;
export const GRID_TARGET_CELL = 140;

export function outerMarginFor(workArea) {
    return (workArea?.width || 1920) < 1600 ? 24 : 32;
}

/**
 * Maps a grid span (cols x rows) to one of the five layout classes.
 */
export function layoutFor(cols, rows) {
    const c = Math.max(1, Math.round(cols));
    const r = Math.max(1, Math.round(rows));
    if (r === 1) return 'strip';
    if (c <= 3 && r === 2) return 'compact';
    if (c >= 4 && r === 2) return 'wide';
    if (c <= 3 && r >= 3) return 'tall';
    return 'large';
}

export class LayoutEngine {
    constructor(config = {}) {
        this.gap = Math.max(0, config.gap ?? config.spacing ?? GRID_GAP);
        this.targetCell = Math.max(40, config.targetCell ?? GRID_TARGET_CELL);
        this._overrideMargin = Number.isFinite(config.margin) ? config.margin : null;
    }

    updateConfig(config = {}) {
        if (Number.isFinite(config.gap ?? config.spacing)) {
            this.gap = Math.max(0, config.gap ?? config.spacing);
        }
        if (Number.isFinite(config.targetCell)) {
            this.targetCell = Math.max(40, config.targetCell);
        }
        if (config.margin === null) {
            this._overrideMargin = null;
        } else if (Number.isFinite(config.margin)) {
            this._overrideMargin = config.margin;
        }
    }

    getGridDimensions(workArea = { x: 0, y: 0, width: 1920, height: 1080 }) {
        const waX = Number(workArea?.x) || 0;
        const waY = Number(workArea?.y) || 0;
        const waW = Math.max(320, Number(workArea?.width) || 1920);
        const waH = Math.max(240, Number(workArea?.height) || 1080);

        const gap = this.gap;
        const margin = this._overrideMargin !== null ? this._overrideMargin : outerMarginFor({ width: waW });

        const cols = Math.max(6, Math.round((waW - 2 * margin + gap) / (this.targetCell + gap)));
        const cell = Math.max(40, Math.floor((waW - 2 * margin - (cols - 1) * gap) / cols));

        const stepX = cell + gap;
        const stepY = cell + gap;
        const rows = Math.max(1, Math.floor((waH - 2 * margin + gap) / stepY));

        const totalGridW = cols * cell + (cols - 1) * gap;
        const totalGridH = rows * cell + (rows - 1) * gap;
        const offsetX = waX + Math.round((waW - totalGridW) / 2);
        const offsetY = waY + Math.round((waH - totalGridH) / 2);

        return {
            cols,
            rows,
            cell,
            cellWidth: cell,
            cellHeight: cell,
            gap,
            spacing: gap,
            margin,
            stepX,
            stepY,
            offsetX,
            offsetY,
            totalGridW,
            totalGridH,
        };
    }

    cellRectToPixels(col, row, colSpan, rowSpan, workArea) {
        const grid = this.getGridDimensions(workArea);
        const clampedColSpan = Math.max(1, Math.min(colSpan, grid.cols));
        const clampedRowSpan = Math.max(1, Math.min(rowSpan, grid.rows));
        const clampedCol = Math.max(0, Math.min(col, grid.cols - clampedColSpan));
        const clampedRow = Math.max(0, Math.min(row, grid.rows - clampedRowSpan));

        const x = grid.offsetX + clampedCol * grid.stepX;
        const y = grid.offsetY + clampedRow * grid.stepY;
        const width = clampedColSpan * grid.cell + (clampedColSpan - 1) * grid.gap;
        const height = clampedRowSpan * grid.cell + (clampedRowSpan - 1) * grid.gap;

        return {
            col: clampedCol,
            row: clampedRow,
            colSpan: clampedColSpan,
            rowSpan: clampedRowSpan,
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
        };
    }

    pixelsToCell(px, py, colSpan, rowSpan, workArea) {
        const grid = this.getGridDimensions(workArea);
        const rawCol = Math.round((px - grid.offsetX) / grid.stepX);
        const rawRow = Math.round((py - grid.offsetY) / grid.stepY);
        const col = Math.max(0, Math.min(rawCol, grid.cols - colSpan));
        const row = Math.max(0, Math.min(rawRow, grid.rows - rowSpan));
        return { col, row };
    }

    getEffectiveConstraints(widgetDef, settings = null, workArea = null) {
        const isClockAnalog = widgetDef?.id === 'clock' && settings?.mode === 'analog';
        let minCol = isClockAnalog ? 2 : (widgetDef?.minSpan?.colSpan || 1);
        let minRow = isClockAnalog ? 2 : (widgetDef?.minSpan?.rowSpan || 1);
        let maxCol = isClockAnalog ? 4 : (widgetDef?.maxSpan?.colSpan || 12);
        let maxRow = isClockAnalog ? 4 : (widgetDef?.maxSpan?.rowSpan || 8);
        const requireSquare = isClockAnalog || widgetDef?.aspect === 'square';
        const allowedLayouts = isClockAnalog
            ? ['compact', 'tall', 'large']
            : (Array.isArray(widgetDef?.layouts) && widgetDef.layouts.length > 0
                ? widgetDef.layouts
                : ['strip', 'compact', 'wide', 'tall', 'large']);

        if (workArea) {
            const grid = this.getGridDimensions(workArea);
            maxCol = Math.min(maxCol, grid.cols);
            maxRow = Math.min(maxRow, grid.rows);
            minCol = Math.min(minCol, maxCol);
            minRow = Math.min(minRow, maxRow);
        }

        return { minCol, minRow, maxCol, maxRow, requireSquare, allowedLayouts };
    }

    isValidSpan(colSpan, rowSpan, widgetDef, workArea = null, settings = null) {
        const c = Math.round(colSpan);
        const r = Math.round(rowSpan);
        const { minCol, minRow, maxCol, maxRow, requireSquare, allowedLayouts } =
            this.getEffectiveConstraints(widgetDef, settings, workArea);
        if (c < minCol || c > maxCol || r < minRow || r > maxRow) return false;
        if (requireSquare && c !== r) return false;
        return allowedLayouts.includes(layoutFor(c, r));
    }

    clampSpanToValid(colSpan, rowSpan, widgetDef, workArea = null, settings = null) {
        const { minCol, minRow, maxCol, maxRow, requireSquare, allowedLayouts } =
            this.getEffectiveConstraints(widgetDef, settings, workArea);

        const targetC = Math.max(minCol, Math.min(maxCol, Math.round(colSpan)));
        const targetR = Math.max(minRow, Math.min(maxRow, Math.round(rowSpan)));

        if (this.isValidSpan(targetC, targetR, widgetDef, workArea, settings)) {
            return { colSpan: targetC, rowSpan: targetR };
        }

        let best = null;
        let bestDist = Infinity;
        for (let r = minRow; r <= maxRow; r++) {
            for (let c = minCol; c <= maxCol; c++) {
                if (requireSquare && c !== r) continue;
                if (!allowedLayouts.includes(layoutFor(c, r))) continue;
                const d = (c - targetC) * (c - targetC) + (r - targetR) * (r - targetR);
                if (d < bestDist) {
                    bestDist = d;
                    best = { colSpan: c, rowSpan: r };
                }
            }
        }

        if (best) return best;
        return {
            colSpan: Math.max(minCol, Math.min(maxCol, widgetDef?.defaultSpan?.colSpan || minCol)),
            rowSpan: Math.max(minRow, Math.min(maxRow, widgetDef?.defaultSpan?.rowSpan || minRow)),
        };
    }

    pixelsToSpan(width, height, widgetDefOrMin = { colSpan: 1, rowSpan: 1 }, maxSpan = { colSpan: 12, rowSpan: 8 }, workArea = null, settings = null) {
        const grid = this.getGridDimensions(workArea);
        const rawCols = Math.max(1, Math.round((width + grid.gap) / grid.stepX));
        const rawRows = Math.max(1, Math.round((height + grid.gap) / grid.stepY));

        if (widgetDefOrMin && (widgetDefOrMin.layouts || widgetDefOrMin.minSpan)) {
            return this.clampSpanToValid(rawCols, rawRows, widgetDefOrMin, workArea, settings);
        }

        const minC = widgetDefOrMin?.colSpan || 1;
        const minR = widgetDefOrMin?.rowSpan || 1;
        const maxC = Math.min(maxSpan?.colSpan || 12, grid.cols);
        const maxR = Math.min(maxSpan?.rowSpan || 8, grid.rows);
        return {
            colSpan: Math.max(minC, Math.min(maxC, rawCols)),
            rowSpan: Math.max(minR, Math.min(maxR, rawRows)),
        };
    }

    rectsOverlap(a, b) {
        return !(
            a.col + a.colSpan <= b.col ||
            b.col + b.colSpan <= a.col ||
            a.row + a.rowSpan <= b.row ||
            b.row + b.rowSpan <= a.row
        );
    }

    hasCollision(candidate, instances, ignoreId = null) {
        for (const inst of instances) {
            if (!inst.visible) continue;
            if (ignoreId && inst.id === ignoreId) continue;
            if (this.rectsOverlap(candidate, inst)) {
                return true;
            }
        }
        return false;
    }

    findEmptySpot(colSpan, rowSpan, instances, workArea, ignoreId = null) {
        const grid = this.getGridDimensions(workArea);
        const w = Math.min(colSpan, grid.cols);
        const h = Math.min(rowSpan, grid.rows);

        for (let r = 0; r <= grid.rows - h; r++) {
            for (let c = 0; c <= grid.cols - w; c++) {
                const candidate = { col: c, row: r, colSpan: w, rowSpan: h };
                if (!this.hasCollision(candidate, instances, ignoreId)) {
                    return { col: c, row: r, colSpan: w, rowSpan: h };
                }
            }
        }
        return { col: 0, row: 0, colSpan: w, rowSpan: h };
    }

    clampFreeformRect(x, y, width, height, workArea) {
        const grid = this.getGridDimensions(workArea);
        const clampedW = Math.max(grid.cell, Math.min(width, workArea.width - grid.margin * 2));
        const clampedH = Math.max(grid.cell, Math.min(height, workArea.height - grid.margin * 2));
        const minX = workArea.x + grid.margin;
        const minY = workArea.y + grid.margin;
        const maxX = workArea.x + workArea.width - grid.margin - clampedW;
        const maxY = workArea.y + workArea.height - grid.margin - clampedH;
        return {
            x: Math.round(Math.max(minX, Math.min(x, maxX))),
            y: Math.round(Math.max(minY, Math.min(y, maxY))),
            width: Math.round(clampedW),
            height: Math.round(clampedH),
        };
    }

    /**
     * Classifies widget size into 'compact', 'standard', or 'expanded'
     * strictly from allocated pixel dimensions for responsive reflow.
     */
    classifySize(_colSpan, _rowSpan, width, height) {
        const w = Number(width) || 0;
        const h = Number(height) || 0;
        if (w < 220 || h < 145) {
            return 'compact';
        }
        if ((w >= 340 && h >= 210) || w >= 400 || h >= 290) {
            return 'expanded';
        }
        return 'standard';
    }

    /**
     * Computes responsive layout metrics from allocated pixel dimensions and grid span.
     */
    computeResponsiveMetrics(width, height, colSpan = null, rowSpan = null) {
        const w = Math.max(60, Number(width) || 296);
        const h = Math.max(60, Number(height) || 296);
        const sizeMode = this.classifySize(colSpan, rowSpan, w, h);
        const layoutClass = (Number.isFinite(colSpan) && Number.isFinite(rowSpan))
            ? layoutFor(colSpan, rowSpan)
            : (h < 180 ? 'strip' : sizeMode === 'compact' ? 'compact' : sizeMode === 'expanded' ? 'large' : 'wide');
        const isWide = w >= h * 1.35 && w >= 240;
        const isTall = h >= w * 1.25 && h >= 210;
        const padding = 18;
        const innerW = Math.max(40, w - padding * 2);
        const innerH = Math.max(40, h - padding * 2);
        const scale = Math.max(0.85, Math.min(1.25, Math.min(w / 300, h / 220)));
        return { width: w, height: h, innerW, innerH, sizeMode, layoutClass, isWide, isTall, padding, scale };
    }
}
