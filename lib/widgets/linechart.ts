/**
 * linechart.ts - High-resolution multi-series Braille line and area chart widget
 */

import {
  BrailleCanvas,
  computeNiceTicks,
  formatCompactNumber,
  padTaggedText,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface LineChartSeries {
  label: string;
  data: number[];
  color?: string;
  fillArea?: boolean;
}

export interface LineChartOptions extends ChartBaseOptions {
  series?: LineChartSeries[];
  labels?: string[];
  minY?: number;
  maxY?: number;
  showLegend?: boolean;
  showGrid?: boolean;
  emptyText?: string;
}

const SERIES_COLORS = ['cyan', 'green', 'yellow', 'magenta', 'blue', 'red'];

class LineChart extends ChartWidgetBase {
  override type = 'line-chart';
  private _series: LineChartSeries[] = [];
  private _labels: string[] = [];
  private _minY: number | undefined;
  private _maxY: number | undefined;
  private _showLegend: boolean;
  private _showGrid: boolean;
  private _emptyText: string;

  constructor(options?: LineChartOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ fallbackWidth: 56, fallbackHeight: 12, ...safe });
    this._series = (safe.series ?? []).map(s => ({ ...s, data: [...s.data] }));
    this._labels = [...(safe.labels ?? [])];
    this._minY = safe.minY;
    this._maxY = safe.maxY;
    this._showLegend = safe.showLegend ?? true;
    this._showGrid = safe.showGrid ?? true;
    this._emptyText = safe.emptyText ?? 'No trend data';
    this.markChartDirty();
  }

  setData(series: LineChartSeries[], labels?: string[]): this {
    this._series = series.map(s => ({ ...s, data: [...s.data] }));
    if (labels !== undefined) this._labels = [...labels];
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    const maxLen = Math.max(0, ...this._series.map(s => s.data.length));
    if (this._series.length === 0 || maxLen === 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    const allVals: number[] = [];
    for (const s of this._series) {
      for (const v of s.data) {
        if (Number.isFinite(v)) allVals.push(v);
      }
    }
    const rawMin = this._minY ?? Math.min(0, ...allVals);
    const rawMax = this._maxY ?? Math.max(1, ...allVals);
    const ticks = computeNiceTicks(
      rawMin,
      rawMax,
      Math.min(5, Math.max(2, Math.floor(height / 2)))
    );
    const yMin = this._minY ?? ticks[0] ?? 0;
    const yMax = this._maxY ?? ticks[ticks.length - 1] ?? 1;
    const ySpan = yMax > yMin ? yMax - yMin : 1;

    const showLegendRow = this._showLegend && height >= 4;
    const showXAxisRow = this._labels.length > 0 && height >= 3;
    const plotCellHeight = Math.max(
      1,
      height - (showLegendRow ? 1 : 0) - (showXAxisRow ? 1 : 0)
    );

    const tickStrings = [
      formatCompactNumber(yMax),
      formatCompactNumber(yMin + ySpan / 2),
      formatCompactNumber(yMin),
    ];
    const yGutter = Math.max(3, ...tickStrings.map(s => visibleWidth(s))) + 1;
    const plotCellWidth = Math.max(4, width - yGutter - 1);

    const canvas = new BrailleCanvas(plotCellWidth, plotCellHeight);
    const pxMax = canvas.pixelWidth - 1;
    const pyMax = canvas.pixelHeight - 1;

    const toPy = (val: number) => {
      const clamped = Math.max(
        yMin,
        Math.min(yMax, Number.isFinite(val) ? val : yMin)
      );
      const norm = (clamped - yMin) / ySpan;
      return Math.round(pyMax - norm * pyMax);
    };

    if (this._showGrid && plotCellHeight >= 3) {
      const midPy = Math.round(pyMax / 2);
      for (let px = 0; px <= pxMax; px += 4) {
        canvas.setPixel(px, midPy, 'gray');
        canvas.setPixel(px, pyMax, 'gray');
      }
    }

    this._series.forEach((series, sIdx) => {
      const color = series.color ?? SERIES_COLORS[sIdx % SERIES_COLORS.length]!;
      const pts = series.data;
      if (pts.length === 0) return;
      if (pts.length === 1) {
        const py = toPy(pts[0] ?? 0);
        canvas.drawLine(0, py, pxMax, py, color);
        if (series.fillArea) {
          canvas.fillBelowLine(0, py, pxMax, py, pyMax, color, 2);
        }
        return;
      }

      for (let i = 0; i < pts.length - 1; i++) {
        const x0 = Math.round((i / (pts.length - 1)) * pxMax);
        const x1 = Math.round(((i + 1) / (pts.length - 1)) * pxMax);
        const y0 = toPy(pts[i] ?? 0);
        const y1 = toPy(pts[i + 1] ?? 0);
        if (series.fillArea) {
          canvas.fillBelowLine(x0, y0, x1, y1, pyMax, color, 2);
        }
        canvas.drawLine(x0, y0, x1, y1, color);
      }
    });

    const outLines: string[] = [];

    if (showLegendRow) {
      const legendText = this._series
        .map((s, idx) => {
          const color = s.color ?? SERIES_COLORS[idx % SERIES_COLORS.length]!;
          const lastVal = s.data[s.data.length - 1] ?? 0;
          return `${wrapColorTag('━', color)} ${s.label} (${formatCompactNumber(lastVal)})`;
        })
        .join('   ');
      outLines.push(padTaggedText(legendText, width, 'left'));
    }

    const canvasRows = canvas.toLines();
    for (let r = 0; r < plotCellHeight; r++) {
      let tickLabel = '';
      if (r === 0) tickLabel = formatCompactNumber(yMax);
      else if (r === plotCellHeight - 1) tickLabel = formatCompactNumber(yMin);
      else if (plotCellHeight >= 5 && r === Math.floor(plotCellHeight / 2)) {
        tickLabel = formatCompactNumber(yMin + ySpan / 2);
      }
      const axisText = wrapColorTag(
        `${padTaggedText(tickLabel, yGutter - 1, 'right')}│`,
        'gray'
      );
      outLines.push(`${axisText}${canvasRows[r] ?? ''}`);
    }

    if (showXAxisRow) {
      const firstLabel = this._labels[0] ?? '';
      const midLabel =
        this._labels.length >= 3
          ? (this._labels[Math.floor((this._labels.length - 1) / 2)] ?? '')
          : '';
      const lastLabel =
        this._labels.length >= 2
          ? (this._labels[this._labels.length - 1] ?? '')
          : '';

      let axisRow = ' '.repeat(yGutter);
      const firstW = visibleWidth(firstLabel);
      const lastW = visibleWidth(lastLabel);
      const midW = visibleWidth(midLabel);

      if (plotCellWidth >= firstW + lastW + 2) {
        const middleSpace = plotCellWidth - firstW - lastW;
        if (midLabel && middleSpace >= midW + 2) {
          const leftGap = Math.floor((middleSpace - midW) / 2);
          const rightGap = middleSpace - midW - leftGap;
          axisRow += `${firstLabel}${' '.repeat(leftGap)}${midLabel}${' '.repeat(rightGap)}${lastLabel}`;
        } else {
          axisRow += `${firstLabel}${' '.repeat(middleSpace)}${lastLabel}`;
        }
      } else {
        axisRow += padTaggedText(firstLabel, plotCellWidth, 'left');
      }
      outLines.push(wrapColorTag(axisRow, 'gray'));
    }

    return outLines.join('\n');
  }
}

function linechart(options?: LineChartOptions): LineChart {
  return new LineChart(options);
}

linechart.LineChart = LineChart;

export default linechart;
