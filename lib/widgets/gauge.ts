/**
 * gauge.ts - Radial Braille arc gauge and smooth sub-character horizontal gauge widget
 */

import {
  BrailleCanvas,
  padTaggedText,
  renderHorizontalSmoothBar,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface GaugeThreshold {
  upTo: number;
  color: string;
}

export interface GaugeOptions extends ChartBaseOptions {
  percent?: number;
  variant?: 'bar' | 'arc';
  label?: string;
  valueText?: string;
  color?: string;
  trackColor?: string;
  thresholds?: GaugeThreshold[];
}

class Gauge extends ChartWidgetBase {
  override type = 'gauge';
  private _percent: number;
  private _variant: 'bar' | 'arc';
  private _gaugeLabel: string | undefined;
  private _valueText: string | undefined;
  private _color: string;
  private _trackColor: string;
  private _thresholds: GaugeThreshold[];

  constructor(options?: GaugeOptions) {
    const safe = normalizeWidgetOptions(options);
    super({ fallbackWidth: 30, fallbackHeight: 6, ...safe });
    this._percent = this._clampPercent(safe.percent ?? 0);
    this._variant = safe.variant ?? 'bar';
    this._gaugeLabel = safe.label;
    this._valueText = safe.valueText;
    this._color = safe.color ?? 'cyan';
    this._trackColor = safe.trackColor ?? 'gray';
    this._thresholds = [...(safe.thresholds ?? [])].sort(
      (a, b) => a.upTo - b.upTo
    );
    this.markChartDirty();
  }

  private _clampPercent(raw: number): number {
    if (!Number.isFinite(raw)) return 0;
    const normalized = raw > 0 && raw <= 1 ? raw * 100 : raw;
    return Math.max(0, Math.min(100, normalized));
  }

  private _activeColor(): string {
    for (const threshold of this._thresholds) {
      if (this._percent <= threshold.upTo) return threshold.color;
    }
    return this._color;
  }

  setPercent(percent: number, valueText?: string): this {
    this._percent = this._clampPercent(percent);
    if (valueText !== undefined) this._valueText = valueText;
    this.markChartDirty();
    return this;
  }

  setData(data: { percent: number; label?: string; valueText?: string }): this {
    this._percent = this._clampPercent(data.percent);
    if (data.label !== undefined) this._gaugeLabel = data.label;
    if (data.valueText !== undefined) this._valueText = data.valueText;
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    const color = this._activeColor();
    const displayVal = this._valueText ?? `${Math.round(this._percent)}%`;

    if (this._variant === 'arc' && height >= 4 && width >= 12) {
      const hasFooter = Boolean(this._gaugeLabel) && height >= 5;
      const canvasHeight = hasFooter ? height - 1 : height;
      const canvas = new BrailleCanvas(width, canvasHeight);
      const cx = canvas.pixelWidth / 2;
      const cy = canvas.pixelHeight * 0.72;
      const maxR = Math.min(cx - 2, cy - 1);
      const outerR = Math.max(4, maxR);
      const innerR = Math.max(2, outerR * 0.64);

      const startAngle = Math.PI * 0.85;
      const fullSweep = Math.PI * 1.3;
      const endTrack = startAngle + fullSweep;
      const endFill = startAngle + fullSweep * (this._percent / 100);

      canvas.drawRingSlice(
        cx,
        cy,
        outerR,
        innerR,
        startAngle,
        endTrack,
        this._trackColor
      );
      if (this._percent > 0) {
        canvas.drawRingSlice(
          cx,
          cy,
          outerR,
          innerR,
          startAngle,
          endFill,
          color
        );
      }

      const textCol = Math.max(
        0,
        Math.floor((width - visibleWidth(displayVal)) / 2)
      );
      const textRow = Math.min(
        canvasHeight - 1,
        Math.max(0, Math.floor(canvasHeight * 0.65))
      );
      canvas.drawText(textCol, textRow, displayVal, color);

      const lines = canvas.toLines();
      if (hasFooter && this._gaugeLabel) {
        lines.push(
          wrapColorTag(padTaggedText(this._gaugeLabel, width, 'center'), 'gray')
        );
      }
      return lines.join('\n');
    }

    const lines: string[] = [];
    if (this._gaugeLabel && height >= 2) {
      const rightStat = displayVal;
      const leftBudget = Math.max(1, width - visibleWidth(rightStat) - 1);
      lines.push(
        `${padTaggedText(this._gaugeLabel, leftBudget, 'left')} ${wrapColorTag(rightStat, color, true)}`
      );
      lines.push(
        renderHorizontalSmoothBar(this._percent / 100, width, {
          color,
          trackColor: this._trackColor,
        })
      );
      return lines.join('\n');
    }

    const statWidth = visibleWidth(displayVal);
    const barWidth = Math.max(4, width - statWidth - 1);
    const bar = renderHorizontalSmoothBar(this._percent / 100, barWidth, {
      color,
      trackColor: this._trackColor,
    });
    return `${bar} ${wrapColorTag(displayVal, color, true)}`;
  }
}

function gauge(options?: GaugeOptions): Gauge {
  return new Gauge(options);
}

gauge.Gauge = Gauge;

export default gauge;
