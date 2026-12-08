/**
 * chart-base.ts - Shared resize-reactive base class for terminal visualization widgets
 */

import scrollableBox from './scrollablebox.js';
import type { BoxOptions } from '../types/index';

const ScrollableBox = scrollableBox.ScrollableBox;

export interface ChartBaseOptions extends BoxOptions {
  fallbackWidth?: number;
  fallbackHeight?: number;
  tooltipFormatter?: (relX: number, relY: number) => string | null | undefined;
}

export function normalizeWidgetOptions<T extends object>(options?: T): T {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    return {} as T;
  }
  return options;
}

export abstract class ChartWidgetBase extends ScrollableBox {
  private _lastRenderWidth = -1;
  private _lastRenderHeight = -1;
  private _chartDirty = true;
  protected readonly _fallbackWidth: number;
  protected readonly _fallbackHeight: number;

  constructor(options?: ChartBaseOptions) {
    const safe = normalizeWidgetOptions(options);
    super({
      ...safe,
      tags: safe.tags ?? true,
      wrap: safe.wrap ?? false,
    });
    this._fallbackWidth = safe.fallbackWidth ?? 48;
    this._fallbackHeight = safe.fallbackHeight ?? 10;

    if (typeof safe.tooltipFormatter === 'function') {
      this.enableMouse();
      this.on('mousemove', (data: any) => {
        if (!this.lpos || typeof data?.x !== 'number') return;
        const relX = data.x - this.lpos.xi - this.ileft;
        const relY = data.y - this.lpos.yi - this.itop;
        const tip = safe.tooltipFormatter!(relX, relY);
        if (tip) {
          this.setHover(tip);
        } else {
          this.removeHover();
        }
      });
    }

    this.on('prerender', () => {
      const { width, height } = this.getPlotAreaSize();
      if (
        this._chartDirty ||
        width !== this._lastRenderWidth ||
        height !== this._lastRenderHeight
      ) {
        this._syncRenderedChart(width, height);
      }
    });
  }

  getPlotAreaSize(): { width: number; height: number } {
    const insetW =
      typeof this.iwidth === 'number' && Number.isFinite(this.iwidth)
        ? this.iwidth
        : this.border
          ? 2
          : 0;
    const insetH =
      typeof this.iheight === 'number' && Number.isFinite(this.iheight)
        ? this.iheight
        : this.border
          ? 2
          : 0;

    let outerW: number | undefined;
    let outerH: number | undefined;

    if (!this.detached) {
      try {
        const w = this.width;
        const h = this.height;
        if (typeof w === 'number' && Number.isFinite(w) && w > 0) outerW = w;
        if (typeof h === 'number' && Number.isFinite(h) && h > 0) outerH = h;
      } catch {
        // Fall through to configured numeric dimensions when detached from a live screen.
      }
    }

    if (outerW === undefined && typeof this.options?.width === 'number') {
      outerW = this.options.width;
    }
    if (outerH === undefined && typeof this.options?.height === 'number') {
      outerH = this.options.height;
    }

    const innerW = outerW !== undefined ? outerW - insetW : this._fallbackWidth;
    const innerH =
      outerH !== undefined ? outerH - insetH : this._fallbackHeight;

    return {
      width: Math.max(4, Math.floor(innerW)),
      height: Math.max(1, Math.floor(innerH)),
    };
  }

  protected markChartDirty(): void {
    this._chartDirty = true;
    const { width, height } = this.getPlotAreaSize();
    this._syncRenderedChart(width, height);
  }

  private _syncRenderedChart(width: number, height: number): void {
    this._lastRenderWidth = width;
    this._lastRenderHeight = height;
    this._chartDirty = false;
    const output = this.buildChartContent(width, height);
    this.setContent(output);
  }

  protected abstract buildChartContent(width: number, height: number): string;
}
