/**
 * donut.ts - High-resolution Braille circular donut chart with aligned breakdown legend
 */

import {
  BrailleCanvas,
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

export interface DonutSlice {
  label: string;
  value: number;
  color?: string;
}

export interface DonutOptions extends ChartBaseOptions {
  slices?: DonutSlice[];
  centerText?: string;
  showLegend?: boolean;
  emptyText?: string;
}

const SLICE_PALETTE = [
  'cyan',
  'green',
  'yellow',
  'magenta',
  'blue',
  'red',
  'white',
];

class Donut extends ChartWidgetBase {
  override type = 'donut';
  private _slices: DonutSlice[] = [];
  private _centerText: string | undefined;
  private _showLegend: boolean;
  private _emptyText: string;

  constructor(options?: DonutOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ fallbackWidth: 44, fallbackHeight: 9, ...safe });
    this._slices = (safe.slices ?? []).map(s => ({ ...s }));
    this._centerText = safe.centerText;
    this._showLegend = safe.showLegend ?? true;
    this._emptyText = safe.emptyText ?? 'No data';
    this.markChartDirty();
  }

  setData(slices: DonutSlice[], centerText?: string): this {
    this._slices = slices.map(s => ({ ...s }));
    if (centerText !== undefined) this._centerText = centerText;
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    const active = this._slices.filter(
      s => Number.isFinite(s.value) && s.value > 0
    );
    const total = active.reduce((sum, s) => sum + s.value, 0);
    if (active.length === 0 || total <= 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    const canShowRing = height >= 5 && width >= 16;
    if (!canShowRing) {
      return active
        .map((s, idx) => {
          const color = s.color ?? SLICE_PALETTE[idx % SLICE_PALETTE.length]!;
          const pct = Math.round((s.value / total) * 100);
          return `${wrapColorTag('●', color)} ${s.label}: ${formatCompactNumber(s.value)} (${pct}%)`;
        })
        .join('\n');
    }

    const ringDiameterPx = Math.min(
      height * 4 - 2,
      (this._showLegend ? Math.floor(width * 0.44) : width) * 2 - 2
    );
    const ringCellWidth = Math.max(8, Math.ceil((ringDiameterPx + 4) / 2));
    const canvas = new BrailleCanvas(ringCellWidth, height);
    const cx = canvas.pixelWidth / 2;
    const cy = canvas.pixelHeight / 2;
    const outerR = Math.max(4, ringDiameterPx / 2);
    const innerR = Math.max(2, outerR * 0.56);

    let cursorAngle = -Math.PI / 2;
    active.forEach((slice, idx) => {
      const color = slice.color ?? SLICE_PALETTE[idx % SLICE_PALETTE.length]!;
      const sweep =
        idx === active.length - 1
          ? -Math.PI / 2 + Math.PI * 2 - cursorAngle
          : (slice.value / total) * Math.PI * 2;
      canvas.drawRingSlice(
        cx,
        cy,
        outerR,
        innerR,
        cursorAngle,
        cursorAngle + sweep,
        color
      );
      cursorAngle += sweep;
    });

    const center = this._centerText ?? formatCompactNumber(total);
    if (visibleWidth(center) <= Math.floor(innerR)) {
      const textCol = Math.max(
        0,
        Math.floor((ringCellWidth - visibleWidth(center)) / 2)
      );
      const textRow = Math.floor(height / 2);
      canvas.drawText(textCol, textRow, center);
    }

    const ringLines = canvas.toLines();
    if (!this._showLegend || width - ringCellWidth < 12) {
      return ringLines.join('\n');
    }

    const legendBudget = width - ringCellWidth - 2;
    const legendRows = active.slice(0, height).map((slice, idx) => {
      const color = slice.color ?? SLICE_PALETTE[idx % SLICE_PALETTE.length]!;
      const pct = `${Math.round((slice.value / total) * 100)}%`;
      const countStr = formatCompactNumber(slice.value);
      const rightText = `${countStr} ${padTaggedText(pct, 4, 'right')}`;
      const labelBudget = Math.max(
        4,
        legendBudget - visibleWidth(rightText) - 3
      );
      return `${wrapColorTag('●', color)} ${padTaggedText(slice.label, labelBudget, 'left')} ${wrapColorTag(rightText, 'gray')}`;
    });

    const startRow = Math.max(0, Math.floor((height - legendRows.length) / 2));
    return ringLines
      .map((ringRow, rowIdx) => {
        const legendIdx = rowIdx - startRow;
        const legendLine =
          legendIdx >= 0 && legendIdx < legendRows.length
            ? `  ${legendRows[legendIdx]}`
            : '';
        return `${ringRow}${legendLine}`;
      })
      .join('\n');
  }
}

function donut(options?: DonutOptions): Donut {
  return new Donut(options);
}

donut.Donut = Donut;

export default donut;
