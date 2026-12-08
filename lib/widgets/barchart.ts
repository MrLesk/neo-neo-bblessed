/**
 * barchart.ts - Sub-character horizontal and vertical Unicode bar chart widget
 */

import {
  formatCompactNumber,
  padTaggedText,
  renderHorizontalSmoothBar,
  VERTICAL_BLOCKS,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface BarChartItem {
  label: string;
  value: number;
  color?: string;
  suffix?: string;
}

export interface BarChartOptions extends ChartBaseOptions {
  data?: BarChartItem[];
  orientation?: 'horizontal' | 'vertical';
  barColor?: string;
  trackChar?: string;
  maxValue?: number;
  showPercentage?: boolean;
  totalValue?: number;
  barWidth?: number;
  emptyText?: string;
}

class BarChart extends ChartWidgetBase {
  override type = 'bar-chart';
  private _items: BarChartItem[] = [];
  private _orientation: 'horizontal' | 'vertical';
  private _barColor: string;
  private _trackChar: string;
  private _maxValue: number | undefined;
  private _showPercentage: boolean;
  private _totalValue: number | undefined;
  private _barColWidth: number;
  private _emptyText: string;

  constructor(options?: BarChartOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ scrollable: true, keys: true, vi: true, mouse: true, ...safe });
    this._items = (safe.data ?? []).map(item => ({ ...item }));
    this._orientation = safe.orientation ?? 'horizontal';
    this._barColor = safe.barColor ?? 'cyan';
    this._trackChar = safe.trackChar ?? '░';
    this._maxValue = safe.maxValue;
    this._showPercentage = safe.showPercentage ?? false;
    this._totalValue = safe.totalValue;
    this._barColWidth = safe.barWidth ?? 3;
    this._emptyText = safe.emptyText ?? 'No data';
    this.markChartDirty();
  }

  setData(
    items: BarChartItem[],
    options?: { maxValue?: number; totalValue?: number }
  ): this {
    this._items = items.map(item => ({ ...item }));
    if (options?.maxValue !== undefined) this._maxValue = options.maxValue;
    if (options?.totalValue !== undefined)
      this._totalValue = options.totalValue;
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    if (this._items.length === 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }
    if (this._orientation === 'vertical') {
      return this._renderVertical(width, height);
    }
    return this._renderHorizontal(width);
  }

  private _renderHorizontal(width: number): string {
    const computedMax = Math.max(
      this._maxValue ?? 0,
      ...this._items.map(item => (Number.isFinite(item.value) ? item.value : 0))
    );
    const total =
      this._totalValue ??
      this._items.reduce(
        (sum, item) =>
          sum +
          (Number.isFinite(item.value) && item.value > 0 ? item.value : 0),
        0
      );

    const formattedStats = this._items.map(item => {
      if (item.suffix !== undefined) return item.suffix;
      const valStr = formatCompactNumber(item.value);
      if (!this._showPercentage) return valStr;
      const pct =
        total > 0 ? Math.round((Math.max(0, item.value) / total) * 100) : 0;
      return `${valStr} (${pct}%)`;
    });

    const statWidth = Math.max(1, ...formattedStats.map(s => visibleWidth(s)));
    const maxLabelBudget = Math.max(6, Math.floor(width * 0.38));
    const labelWidth = Math.min(
      maxLabelBudget,
      Math.max(4, ...this._items.map(item => visibleWidth(item.label)))
    );
    const barTrackWidth = Math.max(4, width - labelWidth - statWidth - 2);

    return this._items
      .map((item, idx) => {
        const ratio =
          computedMax > 0 ? Math.max(0, item.value) / computedMax : 0;
        const label = padTaggedText(item.label, labelWidth, 'left');
        const bar = renderHorizontalSmoothBar(ratio, barTrackWidth, {
          color: item.color ?? this._barColor,
          trackChar: this._trackChar,
        });
        const stat = padTaggedText(
          formattedStats[idx] ?? '',
          statWidth,
          'right'
        );
        return `${label} ${bar} ${stat}`;
      })
      .join('\n');
  }

  private _renderVertical(width: number, height: number): string {
    const colWidth = Math.max(2, this._barColWidth);
    const gap = 1;
    const maxCols = Math.max(1, Math.floor((width + gap) / (colWidth + gap)));
    const shown = this._items.slice(0, maxCols);
    const computedMax = Math.max(
      this._maxValue ?? 0,
      ...shown.map(item => (Number.isFinite(item.value) ? item.value : 0))
    );

    const hasValueRow = height >= 3;
    const hasLabelRow = height >= 2;
    const plotRows = Math.max(
      1,
      height - (hasValueRow ? 1 : 0) - (hasLabelRow ? 1 : 0)
    );
    const maxSubSteps = plotRows * 8;

    const lines: string[] = [];

    if (hasValueRow) {
      const valueRow = shown
        .map(item =>
          wrapColorTag(
            padTaggedText(formatCompactNumber(item.value), colWidth, 'center'),
            'gray'
          )
        )
        .join(' '.repeat(gap));
      lines.push(valueRow);
    }

    const subHeights = shown.map(item => {
      if (computedMax <= 0 || item.value <= 0) return 0;
      return Math.max(1, Math.round((item.value / computedMax) * maxSubSteps));
    });

    for (let r = 0; r < plotRows; r++) {
      const rowFromBottom = plotRows - 1 - r;
      const baseSub = rowFromBottom * 8;
      const cells = shown.map((item, idx) => {
        const local = Math.max(
          0,
          Math.min(8, (subHeights[idx] ?? 0) - baseSub)
        );
        if (local === 0) {
          return rowFromBottom === 0
            ? wrapColorTag('·'.repeat(colWidth), 'gray')
            : ' '.repeat(colWidth);
        }
        const glyph = VERTICAL_BLOCKS[local] ?? '█';
        return wrapColorTag(
          glyph.repeat(colWidth),
          item.color ?? this._barColor
        );
      });
      lines.push(cells.join(' '.repeat(gap)));
    }

    if (hasLabelRow) {
      const labelRow = shown
        .map(item => padTaggedText(item.label, colWidth, 'center'))
        .join(' '.repeat(gap));
      lines.push(labelRow);
    }

    return lines.join('\n');
  }
}

function barchart(options?: BarChartOptions): BarChart {
  return new BarChart(options);
}

barchart.BarChart = BarChart;

export default barchart;
