/**
 * sparkline.ts - Multi-row and multi-series Unicode block sparkline widget
 */

import {
  formatCompactNumber,
  padTaggedText,
  renderMultiRowSparkline,
  renderSparklineRow,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface SparklineSeries {
  label?: string;
  data: number[];
  color?: string;
  highColor?: string;
  highThreshold?: number;
}

export interface SparklineOptions extends ChartBaseOptions {
  data?: number[];
  series?: SparklineSeries[];
  color?: string;
  highColor?: string;
  highThreshold?: number;
  min?: number;
  max?: number;
  showStats?: boolean;
  emptyText?: string;
}

class Sparkline extends ChartWidgetBase {
  override type = 'sparkline';
  private _series: SparklineSeries[] = [];
  private _color: string | undefined;
  private _highColor: string | undefined;
  private _highThreshold: number | undefined;
  private _min: number | undefined;
  private _max: number | undefined;
  private _showStats: boolean;
  private _emptyText: string;

  constructor(options?: SparklineOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ fallbackHeight: 3, ...safe });
    this._color = safe.color ?? 'cyan';
    this._highColor = safe.highColor;
    this._highThreshold = safe.highThreshold;
    this._min = safe.min;
    this._max = safe.max;
    this._showStats = safe.showStats ?? false;
    this._emptyText = safe.emptyText ?? 'No trend data';
    if (safe.series && safe.series.length > 0) {
      this._series = safe.series.map(item => ({
        ...item,
        data: [...item.data],
      }));
    } else if (safe.data) {
      this._series = [{ data: [...safe.data], color: this._color }];
    }
    this.markChartDirty();
  }

  setData(data: number[] | SparklineSeries[]): this {
    if (
      Array.isArray(data) &&
      (data.length === 0 || typeof data[0] === 'number')
    ) {
      this._series = [{ data: [...(data as number[])], color: this._color }];
    } else {
      this._series = (data as SparklineSeries[]).map(item => ({
        ...item,
        data: [...item.data],
      }));
    }
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    if (
      this._series.length === 0 ||
      this._series.every(entry => entry.data.length === 0)
    ) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    if (this._series.length === 1) {
      const only = this._series[0]!;
      const lines: string[] = [];
      let chartHeight = height;
      let footerLine: string | undefined;

      if (this._showStats && height >= 2 && only.data.length > 0) {
        chartHeight = height - 1;
        const minVal = Math.min(...only.data);
        const maxVal = Math.max(...only.data);
        const lastVal = only.data[only.data.length - 1] ?? 0;
        const prefix = only.label
          ? `${wrapColorTag(only.label, undefined, true)} `
          : '';
        footerLine = `${prefix}${wrapColorTag(`last ${formatCompactNumber(lastVal)} · min ${formatCompactNumber(minVal)} · max ${formatCompactNumber(maxVal)}`, 'gray')}`;
      }

      const sparkRows = renderMultiRowSparkline(only.data, width, chartHeight, {
        min: this._min,
        max: this._max,
        color: only.color ?? this._color,
        highColor: only.highColor ?? this._highColor,
        highThreshold: only.highThreshold ?? this._highThreshold,
      });
      lines.push(...sparkRows);
      if (footerLine) lines.push(footerLine);
      return lines.join('\n');
    }

    const labelWidth = Math.min(
      Math.floor(width * 0.35),
      Math.max(0, ...this._series.map(s => visibleWidth(s.label ?? '')))
    );
    const lines: string[] = [];
    for (const entry of this._series) {
      const lastVal = entry.data[entry.data.length - 1] ?? 0;
      const statSuffix = this._showStats
        ? ` ${padTaggedText(formatCompactNumber(lastVal), 5, 'right')}`
        : '';
      const suffixCols = this._showStats ? 6 : 0;
      const prefixCols = labelWidth > 0 ? labelWidth + 1 : 0;
      const sparkWidth = Math.max(4, width - prefixCols - suffixCols);
      const labelPart =
        labelWidth > 0
          ? `${padTaggedText(entry.label ?? '', labelWidth, 'left')} `
          : '';
      const rowSpark = renderSparklineRow(entry.data, sparkWidth, {
        min: this._min,
        max: this._max,
        color: entry.color ?? this._color,
        highColor: entry.highColor ?? this._highColor,
        highThreshold: entry.highThreshold ?? this._highThreshold,
      });
      lines.push(`${labelPart}${rowSpark}${statSuffix}`);
    }
    return lines.join('\n');
  }
}

function sparkline(options?: SparklineOptions): Sparkline {
  return new Sparkline(options);
}

sparkline.Sparkline = Sparkline;

export default sparkline;
