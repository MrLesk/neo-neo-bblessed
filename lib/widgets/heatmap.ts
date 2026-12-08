/**
 * heatmap.ts - 2D matrix and calendar activity heatmap widget
 */

import {
  formatCompactNumber,
  padTaggedText,
  SHADE_BLOCKS,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface HeatmapOptions extends ChartBaseOptions {
  matrix?: number[][];
  rowLabels?: string[];
  columnLabels?: string[];
  colors?: string[];
  glyphs?: string[];
  cellWidth?: number;
  showLegend?: boolean;
  emptyText?: string;
}

const DEFAULT_HEAT_COLORS = ['gray', 'cyan', 'blue', 'green', 'yellow'];

class Heatmap extends ChartWidgetBase {
  override type = 'heatmap';
  private _matrix: number[][] = [];
  private _rowLabels: string[] = [];
  private _columnLabels: string[] = [];
  private _colors: string[];
  private _glyphs: string[];
  private _cellWidth: number;
  private _showLegend: boolean;
  private _emptyText: string;

  constructor(options?: HeatmapOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ fallbackWidth: 52, fallbackHeight: 9, ...safe });
    this._matrix = (safe.matrix ?? []).map(row => [...row]);
    this._rowLabels = [...(safe.rowLabels ?? [])];
    this._columnLabels = [...(safe.columnLabels ?? [])];
    this._colors = safe.colors ?? [...DEFAULT_HEAT_COLORS];
    this._glyphs = safe.glyphs ?? [...SHADE_BLOCKS];
    this._cellWidth = Math.max(1, safe.cellWidth ?? 2);
    this._showLegend = safe.showLegend ?? true;
    this._emptyText = safe.emptyText ?? 'No activity data';
    this.markChartDirty();
  }

  setData(
    matrix: number[][],
    labels?: { rowLabels?: string[]; columnLabels?: string[] }
  ): this {
    this._matrix = matrix.map(row => [...row]);
    if (labels?.rowLabels !== undefined)
      this._rowLabels = [...labels.rowLabels];
    if (labels?.columnLabels !== undefined) {
      this._columnLabels = [...labels.columnLabels];
    }
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    const rowCount = this._matrix.length;
    const totalCols = Math.max(0, ...this._matrix.map(r => r.length));
    if (rowCount === 0 || totalCols === 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    const rowLabelWidth =
      this._rowLabels.length > 0
        ? Math.min(
            10,
            Math.max(0, ...this._rowLabels.map(l => visibleWidth(l)))
          ) + 1
        : 0;
    const availableGridWidth = Math.max(2, width - rowLabelWidth);
    const visibleCols = Math.max(
      1,
      Math.min(totalCols, Math.floor(availableGridWidth / this._cellWidth))
    );
    const startCol = Math.max(0, totalCols - visibleCols);

    let maxVal = 0;
    let totalSum = 0;
    for (const row of this._matrix) {
      for (let c = startCol; c < startCol + visibleCols; c++) {
        const v = row[c] ?? 0;
        if (Number.isFinite(v) && v > 0) {
          totalSum += v;
          if (v > maxVal) maxVal = v;
        }
      }
    }

    const levels = Math.max(
      2,
      Math.min(this._colors.length, this._glyphs.length)
    );
    const lines: string[] = [];

    if (this._columnLabels.length > 0 && height >= rowCount + 2) {
      let header = ' '.repeat(rowLabelWidth);
      let cursor = 0;
      for (let c = 0; c < visibleCols; c++) {
        const colPos = c * this._cellWidth;
        const lbl = this._columnLabels[startCol + c] ?? '';
        if (
          lbl &&
          colPos >= cursor &&
          colPos + visibleWidth(lbl) <= visibleCols * this._cellWidth
        ) {
          header += ' '.repeat(colPos - cursor) + lbl;
          cursor = colPos + visibleWidth(lbl);
        }
      }
      lines.push(wrapColorTag(header, 'gray'));
    }

    for (let r = 0; r < rowCount; r++) {
      const row = this._matrix[r] ?? [];
      const prefix =
        rowLabelWidth > 0
          ? wrapColorTag(
              `${padTaggedText(this._rowLabels[r] ?? '', rowLabelWidth - 1, 'left')} `,
              'gray'
            )
          : '';
      let cells = '';
      for (let c = startCol; c < startCol + visibleCols; c++) {
        const val = row[c] ?? 0;
        let level = 0;
        if (val > 0 && maxVal > 0) {
          level = Math.min(
            levels - 1,
            Math.max(1, Math.ceil((val / maxVal) * (levels - 1)))
          );
        }
        const glyph = (this._glyphs[level] ?? '█').slice(0, 1);
        const cellText =
          this._cellWidth > 1
            ? `${glyph}${' '.repeat(this._cellWidth - 1)}`
            : glyph;
        cells += wrapColorTag(cellText, this._colors[level]);
      }
      lines.push(`${prefix}${cells}`);
    }

    if (this._showLegend && height >= lines.length + 1) {
      const ramp = Array.from({ length: levels }, (_, idx) =>
        wrapColorTag(this._glyphs[idx] ?? '█', this._colors[idx])
      ).join(' ');
      const legend = `${wrapColorTag('Less', 'gray')} ${ramp} ${wrapColorTag(`More (peak ${formatCompactNumber(maxVal)} · total ${formatCompactNumber(totalSum)})`, 'gray')}`;
      lines.push(legend);
    }

    return lines.join('\n');
  }
}

function heatmap(options?: HeatmapOptions): Heatmap {
  return new Heatmap(options);
}

heatmap.Heatmap = Heatmap;

export default heatmap;
