/**
 * image.ts - zero-dependency 2027 terminal image widget (ImageBox)
 *
 * Supports:
 *   1. TrueColor Half-Block (`▀`) 2x vertical pixel rendering from RGBA buffers
 *      or 2D hex color matrices (works in every modern terminal with zero deps).
 *   2. Kitty Graphics Protocol (`\x1b_Ga=T,f=32,...\x1b\\`) encoder.
 *   3. iTerm2 Inline Image Protocol (`\x1b]1337;File=inline=1:...`) encoder.
 */

import { ChartWidgetBase } from './chart-base.js';
import * as colors from '../colors.js';

export interface RgbaPixelBuffer {
  width: number;
  height: number;
  /** Row-major RGBA (4 bytes/pixel) or RGB (3 bytes/pixel) buffer */
  data: Uint8Array | Buffer | readonly number[];
  channels?: 3 | 4;
}

export interface ImageBoxOptions {
  parent?: any;
  pixels?: RgbaPixelBuffer;
  /** 2D matrix of `#rrggbb` hex strings (`colorGrid[y][x]`) */
  colorGrid?: readonly (readonly (string | null | undefined)[])[];
  protocol?: 'halfblock' | 'kitty' | 'iterm2';
  fit?: 'contain' | 'fill';
  [key: string]: any;
}

function rgbToHexFast(r: number, g: number, b: number): string {
  const hr = (r & 0xff).toString(16).padStart(2, '0');
  const hg = (g & 0xff).toString(16).padStart(2, '0');
  const hb = (b & 0xff).toString(16).padStart(2, '0');
  return `#${hr}${hg}${hb}`;
}

function sampleBufferPixel(
  buf: RgbaPixelBuffer,
  px: number,
  py: number
): [number, number, number, number] {
  const channels = buf.channels ?? 4;
  const x = Math.max(0, Math.min(buf.width - 1, Math.floor(px)));
  const y = Math.max(0, Math.min(buf.height - 1, Math.floor(py)));
  const idx = (y * buf.width + x) * channels;
  const r = buf.data[idx] ?? 0;
  const g = buf.data[idx + 1] ?? 0;
  const b = buf.data[idx + 2] ?? 0;
  const a = channels === 4 ? (buf.data[idx + 3] ?? 255) : 255;
  return [r, g, b, a];
}

/**
 * Encodes an RGBA pixel buffer as a Kitty Graphics Protocol escape sequence.
 */
export function encodeKittyRgbaImage(
  buf: RgbaPixelBuffer,
  cols?: number,
  rows?: number
): string {
  const channels = buf.channels ?? 4;
  const format = channels === 4 ? 32 : 24;
  const raw = Buffer.from(buf.data as Uint8Array);
  const b64 = raw.toString('base64');
  const chunkSize = 4096;
  const chunks: string[] = [];
  const sizeParams = [
    `a=T`,
    `f=${format}`,
    `s=${buf.width}`,
    `v=${buf.height}`,
    `q=2`,
    ...(cols ? [`c=${cols}`] : []),
    ...(rows ? [`r=${rows}`] : []),
  ];

  for (let offset = 0; offset < b64.length; offset += chunkSize) {
    const slice = b64.slice(offset, offset + chunkSize);
    const more = offset + chunkSize < b64.length ? 1 : 0;
    if (offset === 0) {
      chunks.push(`\x1b_G${sizeParams.join(',')},m=${more};${slice}\x1b\\`);
    } else {
      chunks.push(`\x1b_Gm=${more};${slice}\x1b\\`);
    }
  }
  return chunks.join('');
}

/**
 * Encodes a PNG/image byte buffer as an iTerm2 Inline Image OSC 1337 sequence.
 */
export function encodeITerm2InlineImage(
  fileBytes: Uint8Array | Buffer,
  options?: {
    widthCells?: number;
    heightCells?: number;
    preserveAspectRatio?: boolean;
  }
): string {
  const raw = Buffer.from(fileBytes);
  const b64 = raw.toString('base64');
  const params = [
    `inline=1`,
    `size=${raw.byteLength}`,
    ...(options?.widthCells ? [`width=${options.widthCells}`] : []),
    ...(options?.heightCells ? [`height=${options.heightCells}`] : []),
    `preserveAspectRatio=${options?.preserveAspectRatio === false ? 0 : 1}`,
  ];
  return `\x1b]1337;File=${params.join(';')}:${b64}\x07`;
}

/**
 * Renders a 2D pixel source into tagged TrueColor Half-Block (`▀`) lines,
 * packing 2 vertical pixels into every terminal cell.
 */
export function renderHalfBlockImage(
  source:
    | { kind: 'pixels'; pixels: RgbaPixelBuffer }
    | {
        kind: 'grid';
        grid: readonly (readonly (string | null | undefined)[])[];
      },
  targetCols: number,
  targetRows: number,
  fit: 'contain' | 'fill' = 'contain'
): string {
  if (targetCols <= 0 || targetRows <= 0) return '';
  const srcW =
    source.kind === 'pixels'
      ? source.pixels.width
      : Math.max(0, ...source.grid.map(row => row.length));
  const srcH =
    source.kind === 'pixels' ? source.pixels.height : source.grid.length;
  if (srcW <= 0 || srcH <= 0) return '';

  const virtualPixelRows = targetRows * 2;
  let drawCols = targetCols;
  let drawPixelRows = virtualPixelRows;
  if (fit === 'contain') {
    const scale = Math.min(targetCols / srcW, virtualPixelRows / srcH);
    drawCols = Math.max(1, Math.min(targetCols, Math.round(srcW * scale)));
    drawPixelRows = Math.max(
      1,
      Math.min(virtualPixelRows, Math.round(srcH * scale))
    );
  }

  const getHexAt = (vx: number, vy: number): string | null => {
    if (vx < 0 || vx >= drawCols || vy < 0 || vy >= drawPixelRows) return null;
    const sx = (vx / Math.max(1, drawCols)) * srcW;
    const sy = (vy / Math.max(1, drawPixelRows)) * srcH;
    if (source.kind === 'pixels') {
      const [r, g, b, a] = sampleBufferPixel(source.pixels, sx, sy);
      if (a < 32) return null;
      return rgbToHexFast(r, g, b);
    }
    const row = source.grid[Math.min(srcH - 1, Math.floor(sy))];
    const cell = row?.[Math.min(row.length - 1, Math.floor(sx))];
    if (!cell) return null;
    if (cell.startsWith('#') && cell.length === 4) {
      const rgb = colors.hexToRGB(cell);
      return rgbToHexFast(rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0);
    }
    return cell;
  };

  const lines: string[] = [];
  for (let cellY = 0; cellY < targetRows; cellY++) {
    let rowStr = '';
    for (let cellX = 0; cellX < targetCols; cellX++) {
      const topHex = getHexAt(cellX, cellY * 2);
      const botHex = getHexAt(cellX, cellY * 2 + 1);
      if (topHex && botHex) {
        if (topHex === botHex) {
          rowStr += `{${topHex}-bg} {/${topHex}-bg}`;
        } else {
          rowStr += `{${topHex}-fg}{${botHex}-bg}▀{/${botHex}-bg}{/${topHex}-fg}`;
        }
      } else if (topHex) {
        rowStr += `{${topHex}-fg}▀{/${topHex}-fg}`;
      } else if (botHex) {
        rowStr += `{${botHex}-fg}▄{/${botHex}-fg}`;
      } else {
        rowStr += ' ';
      }
    }
    lines.push(rowStr);
  }
  return lines.join('\n');
}

export class ImageBox extends ChartWidgetBase {
  type = 'image';
  private pixels?: RgbaPixelBuffer;
  private colorGrid?: readonly (readonly (string | null | undefined)[])[];
  private fit: 'contain' | 'fill';

  constructor(options?: ImageBoxOptions) {
    const normalized: ImageBoxOptions =
      options && typeof options === 'object' && !Array.isArray(options)
        ? { ...options }
        : {};
    super(normalized);
    this.pixels = normalized.pixels;
    this.colorGrid = normalized.colorGrid;
    this.fit = normalized.fit ?? 'contain';
    this.markChartDirty();
  }

  setPixels(pixels: RgbaPixelBuffer): this {
    this.pixels = pixels;
    this.colorGrid = undefined;
    this.markChartDirty();
    return this;
  }

  setColorGrid(
    grid: readonly (readonly (string | null | undefined)[])[]
  ): this {
    this.colorGrid = grid;
    this.pixels = undefined;
    this.markChartDirty();
    return this;
  }

  protected buildChartContent(width: number, height: number): string {
    if (this.pixels) {
      return renderHalfBlockImage(
        { kind: 'pixels', pixels: this.pixels },
        width,
        height,
        this.fit
      );
    }
    if (this.colorGrid) {
      return renderHalfBlockImage(
        { kind: 'grid', grid: this.colorGrid },
        width,
        height,
        this.fit
      );
    }
    return '';
  }
}

function image(options?: ImageBoxOptions): ImageBox {
  return new ImageBox(options);
}

image.Image = ImageBox;
image.ImageBox = ImageBox;

export default image;
