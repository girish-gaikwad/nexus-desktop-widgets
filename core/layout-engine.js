/**
 * Pure desktop grid layout engine.
 * Handles cell geometry, grid snapping, collision detection, automatic
 * placement, resize clamping, and layout-size classification.
 * Zero GNOME Shell UI dependencies so it can be unit tested directly in GJS.
 */
export class LayoutEngine {
    constructor(config = {}) {
        this.cellWidth = Math.max(40, config.cellWidth || 110);
        this.cellHeight = Math.max(40, config.cellHeight || 110);
        this.spacing = Math.max(0, config.spacing ?? 14);
        this.margin = Math.max(0, config.margin ?? 24);
    }

    updateConfig(config = {}) {
        if (Number.isFinite(config.cellWidth)) this.cellWidth = Math.max(40, config.cellWidth);
        if (Number.isFinite(config.cellHeight)) this.cellHeight = Math.max(40, config.cellHeight);
        if (Number.isFinite(config.spacing)) this.spacing = Math.max(0, config.spacing);
        if (Number.isFinite(config.margin)) this.margin = Math.max(0, config.margin);
    }

    getGridDimensions(workArea) {
        const usableW = Math.max(this.cellWidth, workArea.width - this.margin * 2);
        const usableH = Math.max(this.cellHeight, workArea.height - this.margin * 2);
        const stepX = this.cellWidth + this.spacing;
        const stepY = this.cellHeight + this.spacing;

        const cols = Math.max(1, Math.floor((usableW + this.spacing) / stepX));
        const rows = Math.max(1, Math.floor((usableH + this.spacing) / stepY));

        const totalGridW = cols * this.cellWidth + (cols - 1) * this.spacing;
        const totalGridH = rows * this.cellHeight + (rows - 1) * this.spacing;
        const offsetX = workArea.x + Math.round((workArea.width - totalGridW) / 2);
        const offsetY = workArea.y + Math.round((workArea.height - totalGridH) / 2);

        return { cols, rows, stepX, stepY, offsetX, offsetY, totalGridW, totalGridH };
    }

    cellRectToPixels(col, row, colSpan, rowSpan, workArea) {
        const grid = this.getGridDimensions(workArea);
        const clampedColSpan = Math.max(1, Math.min(colSpan, grid.cols));
        const clampedRowSpan = Math.max(1, Math.min(rowSpan, grid.rows));
        const clampedCol = Math.max(0, Math.min(col, grid.cols - clampedColSpan));
        const clampedRow = Math.max(0, Math.min(row, grid.rows - clampedRowSpan));

        const x = grid.offsetX + clampedCol * grid.stepX;
        const y = grid.offsetY + clampedRow * grid.stepY;
        const width = clampedColSpan * this.cellWidth + (clampedColSpan - 1) * this.spacing;
        const height = clampedRowSpan * this.cellHeight + (clampedRowSpan - 1) * this.spacing;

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

    pixelsToSpan(width, height, minSpan = { colSpan: 1, rowSpan: 1 }, maxSpan = { colSpan: 16, rowSpan: 12 }, workArea = null) {
        const rawCols = Math.round((width + this.spacing) / (this.cellWidth + this.spacing));
        const rawRows = Math.round((height + this.spacing) / (this.cellHeight + this.spacing));
        let colSpan = Math.max(minSpan.colSpan || 1, Math.min(maxSpan.colSpan || 16, rawCols));
        let rowSpan = Math.max(minSpan.rowSpan || 1, Math.min(maxSpan.rowSpan || 12, rawRows));
        if (workArea) {
            const grid = this.getGridDimensions(workArea);
            colSpan = Math.min(colSpan, grid.cols);
            rowSpan = Math.min(rowSpan, grid.rows);
        }
        return { colSpan, rowSpan };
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
        const clampedW = Math.max(this.cellWidth, Math.min(width, workArea.width - this.margin * 2));
        const clampedH = Math.max(this.cellHeight, Math.min(height, workArea.height - this.margin * 2));
        const minX = workArea.x + this.margin;
        const minY = workArea.y + this.margin;
        const maxX = workArea.x + workArea.width - this.margin - clampedW;
        const maxY = workArea.y + workArea.height - this.margin - clampedH;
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
     * Computes responsive layout metrics from allocated pixel dimensions.
     */
    computeResponsiveMetrics(width, height) {
        const w = Math.max(60, Number(width) || 180);
        const h = Math.max(60, Number(height) || 180);
        const sizeMode = this.classifySize(0, 0, w, h);
        const isWide = w >= h * 1.35 && w >= 240;
        const isTall = h >= w * 1.25 && h >= 210;
        const padding = sizeMode === 'compact' ? 10 : sizeMode === 'expanded' ? 18 : 14;
        const innerW = Math.max(40, w - padding * 2);
        const innerH = Math.max(40, h - padding * 2);
        const scale = Math.max(0.80, Math.min(1.35, Math.min(w / 260, h / 180)));
        return { width: w, height: h, innerW, innerH, sizeMode, isWide, isTall, padding, scale };
    }
}
