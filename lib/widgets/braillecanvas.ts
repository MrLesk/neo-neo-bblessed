/**
 * braillecanvas.ts - Resize-reactive high-resolution Braille canvas widget
 */

import { BrailleCanvas } from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export type BrailleDrawCallback = (
  canvas: BrailleCanvas,
  cellWidth: number,
  cellHeight: number
) => void;

export interface BrailleCanvasOptions extends ChartBaseOptions {
  onDraw?: BrailleDrawCallback;
}

class BrailleCanvasElement extends ChartWidgetBase {
  override type = 'braille-canvas';
  canvas: BrailleCanvas;
  private _drawCallback?: BrailleDrawCallback;

  constructor(options?: BrailleCanvasOptions) {
    const safe = normalizeWidgetOptions(options);
    super(safe);
    this._drawCallback = safe.onDraw;
    const { width, height } = this.getPlotAreaSize();
    this.canvas = new BrailleCanvas(width, height);
    this.markChartDirty();
  }

  setDrawCallback(callback?: BrailleDrawCallback): this {
    this._drawCallback = callback;
    this.markChartDirty();
    return this;
  }

  clearCanvas(): this {
    this.canvas.clear();
    this.setContent(this.canvas.toString());
    return this;
  }

  flushCanvas(): this {
    this.setContent(this.canvas.toString());
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    if (this.canvas.cellWidth !== width || this.canvas.cellHeight !== height) {
      this.canvas = new BrailleCanvas(width, height);
    }
    if (this._drawCallback) {
      this.canvas.clear();
      this._drawCallback(this.canvas, width, height);
    }
    return this.canvas.toString();
  }
}

function braillecanvas(options?: BrailleCanvasOptions): BrailleCanvasElement {
  return new BrailleCanvasElement(options);
}

braillecanvas.BrailleCanvas = BrailleCanvasElement;

export default braillecanvas;
