/**
 * stackedbar.ts - Single and multi-row proportional stacked horizontal bar widget
 */

import {
  allocateProportionalWidths,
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

export interface StackedBarSegment {
  label: string;
  value: number;
  color?: string;
}

export interface StackedBarRow {
  label: string;
  segments: StackedBarSegment[];
  suffix?: string;
}

export interface StackedBarOptions extends ChartBaseOptions {
  segments?: StackedBarSegment[];
  rows?: StackedBarRow[];
  showLegend?: boolean;
  showCounts?: boolean;
  emptyText?: string;
}

const DEFAULT_PALETTE = [
  'green',
  'cyan',
  'yellow',
  'red',
  'magenta',
  'blue',
  'white',
];

class StackedBar extends ChartWidgetBase {
  override type = 'stacked-bar';
  private _rows: StackedBarRow[] = [];
  private _showLegend: boolean;
  private _showCounts: boolean;
  private _emptyText: string;

  constructor(options?: StackedBarOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ scrollable: true, keys: true, vi: true, mouse: true, ...safe });
    this._showLegend = safe.showLegend ?? true;
    this._showCounts = safe.showCounts ?? true;
    this._emptyText = safe.emptyText ?? 'No data';
    if (safe.rows && safe.rows.length > 0) {
      this._rows = safe.rows.map(r => ({
        ...r,
        segments: r.segments.map(s => ({ ...s })),
      }));
    } else if (safe.segments && safe.segments.length > 0) {
      this._rows = [
        { label: '', segments: safe.segments.map(s => ({ ...s })) },
      ];
    }
    this.markChartDirty();
  }

  setSegments(segments: StackedBarSegment[]): this {
    this._rows = [{ label: '', segments: segments.map(s => ({ ...s })) }];
    this.markChartDirty();
    return this;
  }

  setRows(rows: StackedBarRow[]): this {
    this._rows = rows.map(r => ({
      ...r,
      segments: r.segments.map(s => ({ ...s })),
    }));
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, _height: number): string {
    if (this._rows.length === 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    const hasLabels = this._rows.some(r => r.label.trim() !== '');
    const rowTotals = this._rows.map(r =>
      r.segments.reduce(
        (acc, s) =>
          acc + (Number.isFinite(s.value) && s.value > 0 ? s.value : 0),
        0
      )
    );
    const suffixes = this._rows.map((r, idx) => {
      if (r.suffix !== undefined) return r.suffix;
      return this._showCounts ? formatCompactNumber(rowTotals[idx] ?? 0) : '';
    });

    const labelWidth = hasLabels
      ? Math.min(
          Math.max(6, Math.floor(width * 0.34)),
          Math.max(4, ...this._rows.map(r => visibleWidth(r.label)))
        )
      : 0;
    const suffixWidth = suffixes.some(Boolean)
      ? Math.max(1, ...suffixes.map(s => visibleWidth(s)))
      : 0;

    const barWidth = Math.max(
      6,
      width -
        (labelWidth > 0 ? labelWidth + 1 : 0) -
        (suffixWidth > 0 ? suffixWidth + 1 : 0)
    );

    const lines: string[] = [];
    const legendOrder: Array<{ label: string; color: string; total: number }> =
      [];
    const legendMap = new Map<
      string,
      { label: string; color: string; total: number }
    >();

    for (let rIdx = 0; rIdx < this._rows.length; rIdx++) {
      const row = this._rows[rIdx]!;
      const total = rowTotals[rIdx] ?? 0;
      const segColors = row.segments.map(
        (s, sIdx) => s.color ?? DEFAULT_PALETTE[sIdx % DEFAULT_PALETTE.length]!
      );

      row.segments.forEach((seg, sIdx) => {
        const color = segColors[sIdx]!;
        const existing = legendMap.get(seg.label);
        const val = Number.isFinite(seg.value) && seg.value > 0 ? seg.value : 0;
        if (existing) {
          existing.total += val;
        } else {
          const entry = { label: seg.label, color, total: val };
          legendMap.set(seg.label, entry);
          legendOrder.push(entry);
        }
      });

      let barStr = '';
      if (total <= 0) {
        barStr = wrapColorTag('░'.repeat(barWidth), 'gray');
      } else {
        const widths = allocateProportionalWidths(
          row.segments.map(s => s.value),
          barWidth,
          1
        );
        barStr = widths
          .map((w, sIdx) =>
            w > 0 ? wrapColorTag('█'.repeat(w), segColors[sIdx]) : ''
          )
          .join('');
      }

      const prefix =
        labelWidth > 0
          ? `${padTaggedText(row.label, labelWidth, 'left')} `
          : '';
      const suffix =
        suffixWidth > 0
          ? ` ${padTaggedText(suffixes[rIdx] ?? '', suffixWidth, 'right')}`
          : '';
      lines.push(`${prefix}${barStr}${suffix}`);
    }

    if (this._showLegend && legendOrder.length > 0) {
      const grandTotal = legendOrder.reduce((acc, item) => acc + item.total, 0);
      const chips = legendOrder.map(item => {
        const dot = wrapColorTag('■', item.color);
        if (!this._showCounts) return `${dot} ${item.label}`;
        const pct =
          !hasLabels && grandTotal > 0
            ? ` (${Math.round((item.total / grandTotal) * 100)}%)`
            : '';
        return `${dot} ${item.label}: ${formatCompactNumber(item.total)}${pct}`;
      });

      let currentLine = '';
      const legendLines: string[] = [];
      for (const chip of chips) {
        const sep = currentLine ? '  ' : '';
        if (
          currentLine &&
          visibleWidth(currentLine) + sep.length + visibleWidth(chip) > width
        ) {
          legendLines.push(currentLine);
          currentLine = chip;
        } else {
          currentLine += sep + chip;
        }
      }
      if (currentLine) legendLines.push(currentLine);
      if (legendLines.length > 0) {
        lines.push(...legendLines);
      }
    }

    return lines.join('\n');
  }
}

function stackedbar(options?: StackedBarOptions): StackedBar {
  return new StackedBar(options);
}

stackedbar.StackedBar = StackedBar;

export default stackedbar;
