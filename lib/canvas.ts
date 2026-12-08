/**
 * canvas.ts - High-resolution Braille canvas and Unicode data-visualization primitives
 */

import { strWidth } from './unicode.js';
import { parseColorChannel, PALETTE_RGB } from './style-attr.js';

function channelToRgbTriplet(color: string): [number, number, number] {
  const ch = parseColorChannel(color);
  if (ch.kind === 'rgb') return [ch.r, ch.g, ch.b];
  if (ch.kind === 'palette') {
    const p = PALETTE_RGB[ch.index] || [56, 189, 248];
    return [p[0], p[1], p[2]];
  }
  return [56, 189, 248];
}

function rgbTripletToHex(r: number, g: number, b: number): string {
  const to2 = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/**
 * Interpolate smoothly across 2+ TrueColor stops (hex, rgb(), oklch(), or named colors) for t in [0, 1].
 */
export function interpolateHexColor(
  stops: readonly string[],
  t: number
): string {
  if (stops.length === 0) return '#38bdf8';
  if (stops.length === 1) {
    const [r, g, b] = channelToRgbTriplet(stops[0]);
    return rgbTripletToHex(r, g, b);
  }
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (stops.length - 1);
  const lo = Math.min(stops.length - 2, Math.floor(scaled));
  const localT = scaled - lo;
  const [r1, g1, b1] = channelToRgbTriplet(stops[lo]);
  const [r2, g2, b2] = channelToRgbTriplet(stops[lo + 1]);
  return rgbTripletToHex(
    r1 + (r2 - r1) * localT,
    g1 + (g2 - g1) * localT,
    b1 + (b2 - b1) * localT
  );
}

/**
 * Render a smooth 1/8th-cell horizontal bar with per-column 24-bit TrueColor gradient stops.
 */
export function renderGradientHorizontalBar(
  ratio: number,
  width: number,
  gradientStops: readonly string[],
  trackChar = '░',
  trackColor = '#283147'
): string {
  if (width <= 0) return '';
  const clamped = Math.max(0, Math.min(1, ratio));
  const totalEighths = Math.round(clamped * width * 8);
  const fullCells = Math.floor(totalEighths / 8);
  const rem = totalEighths % 8;

  let out = '';
  for (let i = 0; i < width; i++) {
    const colT = width <= 1 ? 1 : i / (width - 1);
    if (i < fullCells) {
      out += wrapColorTag('█', interpolateHexColor(gradientStops, colT));
    } else if (i === fullCells && rem > 0) {
      out += wrapColorTag(
        HORIZONTAL_BLOCKS[rem],
        interpolateHexColor(gradientStops, colT)
      );
    } else if (trackChar) {
      out += wrapColorTag(trackChar, trackColor);
    } else {
      out += ' ';
    }
  }
  return out;
}

const BRAILLE_BASE = 0x2800;
const BRAILLE_MAP: readonly [
  readonly [number, number, number, number],
  readonly [number, number, number, number],
] = [
  [0x01, 0x02, 0x04, 0x40],
  [0x08, 0x10, 0x20, 0x80],
];

export const HORIZONTAL_BLOCKS = [
  ' ',
  '▏',
  '▎',
  '▍',
  '▌',
  '▋',
  '▊',
  '▉',
  '█',
] as const;
export const VERTICAL_BLOCKS = [
  ' ',
  '▁',
  '▂',
  '▃',
  '▄',
  '▅',
  '▆',
  '▇',
  '█',
] as const;
export const SHADE_BLOCKS = ['·', '░', '▒', '▓', '█'] as const;

export function wrapColorTag(
  text: string,
  color?: string,
  bold = false
): string {
  if (!text) return '';
  let out = text;
  if (color && color.trim() !== '') {
    const clean = color.trim();
    const tag =
      clean.endsWith('-fg') || clean.endsWith('-bg') ? clean : `${clean}-fg`;
    out = `{${tag}}${out}{/${tag}}`;
  }
  if (bold) {
    out = `{bold}${out}{/bold}`;
  }
  return out;
}

export function stripBlessedTags(text: string): string {
  if (!text) return '';
  return text.replace(/\{(?:\{[^{}]*\}|[^{}])*\}/g, match => {
    if (match === '{open}') return '{';
    if (match === '{close}') return '}';
    return '';
  });
}

export function visibleWidth(text: string): number {
  return strWidth(stripBlessedTags(text));
}

export function truncateTaggedText(
  text: string,
  maxCols: number,
  ellipsis = '…'
): string {
  if (maxCols <= 0) return '';
  if (visibleWidth(text) <= maxCols) return text;
  const plain = stripBlessedTags(text);
  const ellipsisWidth = strWidth(ellipsis);
  if (maxCols <= ellipsisWidth) {
    return ellipsis.slice(0, maxCols);
  }
  const budget = maxCols - ellipsisWidth;
  let used = 0;
  let out = '';
  for (const ch of plain) {
    const w = strWidth(ch);
    if (used + w > budget) break;
    out += ch;
    used += w;
  }
  return out + ellipsis;
}

export function padTaggedText(
  text: string,
  targetCols: number,
  align: 'left' | 'right' | 'center' = 'left'
): string {
  if (targetCols <= 0) return '';
  const fitted =
    visibleWidth(text) > targetCols
      ? truncateTaggedText(text, targetCols)
      : text;
  const diff = Math.max(0, targetCols - visibleWidth(fitted));
  if (diff === 0) return fitted;
  if (align === 'right') return ' '.repeat(diff) + fitted;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    const right = diff - left;
    return ' '.repeat(left) + fitted + ' '.repeat(right);
  }
  return fitted + ' '.repeat(diff);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000)
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 10_000) return `${Math.round(value / 1_000)}k`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(1).replace(/\.0$/, '');
}

export function computeNiceTicks(
  min: number,
  max: number,
  tickCount = 4
): number[] {
  const safeCount = Math.max(2, tickCount);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
  if (max <= min) {
    const top = min <= 0 ? 1 : min * 2;
    return [0, top];
  }
  const span = max - min;
  const rawStep = span / (safeCount - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  let niceNorm = 10;
  if (norm <= 1) niceNorm = 1;
  else if (norm <= 2) niceNorm = 2;
  else if (norm <= 5) niceNorm = 5;
  const step = niceNorm * mag;
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
    ticks.push(Number(v.toPrecision(10)));
  }
  return ticks.length >= 2 ? ticks : [niceMin, niceMin + step];
}

export function allocateProportionalWidths(
  values: readonly number[],
  totalWidth: number,
  minNonZeroWidth = 1
): number[] {
  const safeTotal = Math.max(0, Math.floor(totalWidth));
  if (values.length === 0) return [];
  const clean = values.map(v => (Number.isFinite(v) && v > 0 ? v : 0));
  const sum = clean.reduce((acc, v) => acc + v, 0);
  if (sum <= 0 || safeTotal === 0) {
    return clean.map(() => 0);
  }

  const nonZeroIndices = clean
    .map((v, idx) => (v > 0 ? idx : -1))
    .filter(idx => idx >= 0);

  const widths = new Array<number>(clean.length).fill(0);
  if (
    minNonZeroWidth > 0 &&
    nonZeroIndices.length * minNonZeroWidth >= safeTotal
  ) {
    for (let i = 0; i < safeTotal; i++) {
      const targetIdx = nonZeroIndices[i % nonZeroIndices.length];
      if (targetIdx !== undefined) {
        widths[targetIdx] = (widths[targetIdx] ?? 0) + 1;
      }
    }
    return widths;
  }

  const remainders: Array<{ idx: number; rem: number }> = [];
  let allocated = 0;
  for (let i = 0; i < clean.length; i++) {
    const val = clean[i] ?? 0;
    if (val <= 0) continue;
    const exact = (val / sum) * safeTotal;
    const base = Math.max(minNonZeroWidth, Math.floor(exact));
    widths[i] = base;
    allocated += base;
    remainders.push({ idx: i, rem: exact - Math.floor(exact) });
  }

  while (allocated > safeTotal) {
    let widestIdx = -1;
    let widestVal = minNonZeroWidth;
    for (let i = 0; i < widths.length; i++) {
      const w = widths[i] ?? 0;
      if (w > widestVal) {
        widestVal = w;
        widestIdx = i;
      }
    }
    if (widestIdx === -1) break;
    widths[widestIdx] = (widths[widestIdx] ?? 1) - 1;
    allocated -= 1;
  }

  remainders.sort((a, b) => b.rem - a.rem || a.idx - b.idx);
  let cursor = 0;
  while (allocated < safeTotal && remainders.length > 0) {
    const pick = remainders[cursor % remainders.length];
    if (pick) {
      widths[pick.idx] = (widths[pick.idx] ?? 0) + 1;
      allocated += 1;
    }
    cursor += 1;
  }

  return widths;
}

export interface SmoothBarOptions {
  color?: string;
  trackColor?: string;
  trackChar?: string;
}

export function renderHorizontalSmoothBar(
  ratio: number,
  width: number,
  options: SmoothBarOptions = {}
): string {
  const safeWidth = Math.max(0, Math.floor(width));
  if (safeWidth === 0) return '';
  const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
  const totalEighths = Math.round(clamped * safeWidth * 8);
  const fullCells = Math.floor(totalEighths / 8);
  const partialEighths = totalEighths % 8;

  let filled = '█'.repeat(fullCells);
  let usedCells = fullCells;
  if (partialEighths > 0 && usedCells < safeWidth) {
    filled += HORIZONTAL_BLOCKS[partialEighths] ?? '';
    usedCells += 1;
  }

  const remaining = Math.max(0, safeWidth - usedCells);
  const trackChar = options.trackChar ?? '░';
  const track = remaining > 0 ? trackChar.repeat(remaining) : '';

  const coloredFilled = filled ? wrapColorTag(filled, options.color) : '';
  const coloredTrack =
    track && trackChar !== ' '
      ? wrapColorTag(track, options.trackColor ?? 'gray')
      : track;
  return coloredFilled + coloredTrack;
}

export function resampleSeries(
  values: readonly number[],
  targetLength: number
): number[] {
  const len = Math.max(0, Math.floor(targetLength));
  if (len === 0) return [];
  if (values.length === 0) return new Array<number>(len).fill(0);
  const clean = values.map(v => (Number.isFinite(v) ? v : 0));
  if (clean.length === 1) return new Array<number>(len).fill(clean[0] ?? 0);
  if (clean.length === len) return [...clean];

  const out: number[] = [];
  for (let i = 0; i < len; i++) {
    const pos = (i * (clean.length - 1)) / Math.max(1, len - 1);
    const left = Math.floor(pos);
    const right = Math.min(clean.length - 1, Math.ceil(pos));
    const t = pos - left;
    const vLeft = clean[left] ?? 0;
    const vRight = clean[right] ?? 0;
    out.push(vLeft + (vRight - vLeft) * t);
  }
  return out;
}

export interface SparklineRenderOptions {
  min?: number;
  max?: number;
  color?: string;
  highColor?: string;
  highThreshold?: number;
  emptyChar?: string;
}

export function renderMultiRowSparkline(
  values: readonly number[],
  width: number,
  height = 1,
  options: SparklineRenderOptions = {}
): string[] {
  const cols = Math.max(1, Math.floor(width));
  const rows = Math.max(1, Math.floor(height));
  if (values.length === 0) {
    const emptyLine = wrapColorTag(
      (options.emptyChar ?? '·').repeat(cols),
      'gray'
    );
    return Array.from({ length: rows }, (_, idx) =>
      idx === rows - 1 ? emptyLine : ' '.repeat(cols)
    );
  }

  const sampled = resampleSeries(values, cols);
  const rawMin = options.min ?? Math.min(0, ...sampled);
  const rawMax = options.max ?? Math.max(...sampled);
  const span = rawMax - rawMin;
  const maxSubSteps = rows * 8;

  const colSubHeights = sampled.map(v => {
    if (span <= 0)
      return v > 0 ? Math.max(1, Math.round(maxSubSteps * 0.5)) : 0;
    const norm = Math.max(0, Math.min(1, (v - rawMin) / span));
    if (v > rawMin && norm > 0) {
      return Math.max(1, Math.round(norm * maxSubSteps));
    }
    return 0;
  });

  const lines: string[] = [];
  for (let r = 0; r < rows; r++) {
    const rowFromBottom = rows - 1 - r;
    const rowBaseSub = rowFromBottom * 8;
    let line = '';
    for (let c = 0; c < cols; c++) {
      const subH = colSubHeights[c] ?? 0;
      const val = sampled[c] ?? 0;
      const localEighths = Math.max(0, Math.min(8, subH - rowBaseSub));
      if (localEighths === 0) {
        const ch = rowFromBottom === 0 ? (options.emptyChar ?? '·') : ' ';
        line += ch === ' ' ? ' ' : wrapColorTag(ch, 'gray');
      } else {
        const glyph = VERTICAL_BLOCKS[localEighths] ?? '█';
        const useHigh =
          options.highColor !== undefined &&
          options.highThreshold !== undefined &&
          val >= options.highThreshold;
        line += wrapColorTag(
          glyph,
          useHigh ? options.highColor : options.color
        );
      }
    }
    lines.push(line);
  }
  return lines;
}

export function renderSparklineRow(
  values: readonly number[],
  width: number,
  options: SparklineRenderOptions = {}
): string {
  return renderMultiRowSparkline(values, width, 1, options)[0] ?? '';
}

interface TextOverlayCell {
  char: string;
  color?: string;
  continuation?: boolean;
}

export class BrailleCanvas {
  readonly cellWidth: number;
  readonly cellHeight: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  private readonly masks: Uint8Array;
  private readonly colors: Array<string | undefined>;
  private readonly overlays: Array<TextOverlayCell | undefined>;

  constructor(cellWidth: number, cellHeight: number) {
    this.cellWidth = Math.max(1, Math.floor(cellWidth));
    this.cellHeight = Math.max(1, Math.floor(cellHeight));
    this.pixelWidth = this.cellWidth * 2;
    this.pixelHeight = this.cellHeight * 4;
    const totalCells = this.cellWidth * this.cellHeight;
    this.masks = new Uint8Array(totalCells);
    this.colors = new Array<string | undefined>(totalCells);
    this.overlays = new Array<TextOverlayCell | undefined>(totalCells);
  }

  clear(): void {
    this.masks.fill(0);
    this.colors.fill(undefined);
    this.overlays.fill(undefined);
  }

  setPixel(px: number, py: number, color?: string): void {
    const x = Math.round(px);
    const y = Math.round(py);
    if (x < 0 || y < 0 || x >= this.pixelWidth || y >= this.pixelHeight) return;
    const cellX = x >> 1;
    const cellY = y >> 2;
    const subX = (x & 1) as 0 | 1;
    const subY = (y & 3) as 0 | 1 | 2 | 3;
    const idx = cellY * this.cellWidth + cellX;
    this.masks[idx] = (this.masks[idx] ?? 0) | BRAILLE_MAP[subX][subY];
    if (color !== undefined) {
      this.colors[idx] = color;
    }
  }

  unsetPixel(px: number, py: number): void {
    const x = Math.round(px);
    const y = Math.round(py);
    if (x < 0 || y < 0 || x >= this.pixelWidth || y >= this.pixelHeight) return;
    const cellX = x >> 1;
    const cellY = y >> 2;
    const subX = (x & 1) as 0 | 1;
    const subY = (y & 3) as 0 | 1 | 2 | 3;
    const idx = cellY * this.cellWidth + cellX;
    this.masks[idx] = (this.masks[idx] ?? 0) & ~BRAILLE_MAP[subX][subY];
  }

  drawLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color?: string
  ): void {
    let cx = Math.round(x0);
    let cy = Math.round(y0);
    const tx = Math.round(x1);
    const ty = Math.round(y1);
    const dx = Math.abs(tx - cx);
    const sx = cx < tx ? 1 : -1;
    const dy = -Math.abs(ty - cy);
    const sy = cy < ty ? 1 : -1;
    let err = dx + dy;

    for (
      let guard = 0;
      guard <= this.pixelWidth + this.pixelHeight + 4;
      guard++
    ) {
      this.setPixel(cx, cy, color);
      if (cx === tx && cy === ty) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        cx += sx;
      }
      if (e2 <= dx) {
        err += dx;
        cy += sy;
      }
    }
  }

  fillBelowLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    bottomPy: number,
    color?: string,
    step = 2
  ): void {
    const startX = Math.round(Math.min(x0, x1));
    const endX = Math.round(Math.max(x0, x1));
    const span = x1 - x0;
    const floorY = Math.min(this.pixelHeight - 1, Math.round(bottomPy));
    const stride = Math.max(1, Math.floor(step));

    for (let px = startX; px <= endX; px += stride) {
      const t = span === 0 ? 0 : (px - x0) / span;
      const topY = Math.round(y0 + (y1 - y0) * t);
      for (let py = Math.max(0, topY); py <= floorY; py += stride) {
        if (!this.hasPixel(px, py)) {
          this.setPixel(px, py, color);
        }
      }
    }
  }

  hasPixel(px: number, py: number): boolean {
    const x = Math.round(px);
    const y = Math.round(py);
    if (x < 0 || y < 0 || x >= this.pixelWidth || y >= this.pixelHeight)
      return false;
    const cellX = x >> 1;
    const cellY = y >> 2;
    const subX = (x & 1) as 0 | 1;
    const subY = (y & 3) as 0 | 1 | 2 | 3;
    const idx = cellY * this.cellWidth + cellX;
    return ((this.masks[idx] ?? 0) & BRAILLE_MAP[subX][subY]) !== 0;
  }

  drawRect(
    x: number,
    y: number,
    width: number,
    height: number,
    color?: string
  ): void {
    const x1 = x + Math.max(0, width - 1);
    const y1 = y + Math.max(0, height - 1);
    this.drawLine(x, y, x1, y, color);
    this.drawLine(x1, y, x1, y1, color);
    this.drawLine(x1, y1, x, y1, color);
    this.drawLine(x, y1, x, y, color);
  }

  drawCircle(cx: number, cy: number, radius: number, color?: string): void {
    const r = Math.max(1, radius);
    const steps = Math.max(24, Math.ceil(2 * Math.PI * r * 2));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      this.setPixel(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r, color);
    }
  }

  /**
   * Filled ring sector in sub-cell pixel space.
   * Note: Terminal cells are ~1:2 aspect ratio, while Braille pixels are 2x4 per cell,
   * which naturally yields a 1:1 square sub-pixel aspect ratio!
   */
  drawRingSlice(
    cx: number,
    cy: number,
    outerRadius: number,
    innerRadius: number,
    startAngleRad: number,
    endAngleRad: number,
    color?: string
  ): void {
    if (outerRadius <= 0 || endAngleRad <= startAngleRad) return;
    const rOutSq = outerRadius * outerRadius;
    const rInSq = Math.max(0, innerRadius) * Math.max(0, innerRadius);
    const minX = Math.max(0, Math.floor(cx - outerRadius - 1));
    const maxX = Math.min(this.pixelWidth - 1, Math.ceil(cx + outerRadius + 1));
    const minY = Math.max(0, Math.floor(cy - outerRadius - 1));
    const maxY = Math.min(
      this.pixelHeight - 1,
      Math.ceil(cy + outerRadius + 1)
    );

    const sweep = endAngleRad - startAngleRad;
    const fullCircle = sweep >= Math.PI * 2 - 1e-4;

    for (let py = minY; py <= maxY; py++) {
      const dy = py - cy;
      for (let px = minX; px <= maxX; px++) {
        const dx = px - cx;
        const distSq = dx * dx + dy * dy;
        if (distSq > rOutSq || distSq < rInSq) continue;
        if (!fullCircle) {
          let angle = Math.atan2(dy, dx);
          while (angle < startAngleRad) angle += Math.PI * 2;
          while (angle >= startAngleRad + Math.PI * 2) angle -= Math.PI * 2;
          if (angle > endAngleRad) continue;
        }
        this.setPixel(px, py, color);
      }
    }
  }

  drawText(cellX: number, cellY: number, text: string, color?: string): void {
    const row = Math.floor(cellY);
    if (row < 0 || row >= this.cellHeight) return;
    const plain = stripBlessedTags(text);
    let col = Math.floor(cellX);
    for (const ch of plain) {
      const w = Math.max(1, strWidth(ch));
      if (col >= this.cellWidth) break;
      if (col >= 0 && col + w <= this.cellWidth) {
        const idx = row * this.cellWidth + col;
        const overlay: TextOverlayCell =
          color !== undefined ? { char: ch, color } : { char: ch };
        this.overlays[idx] = overlay;
        if (w === 2 && col + 1 < this.cellWidth) {
          this.overlays[idx + 1] = { char: '', continuation: true };
        }
      }
      col += w;
    }
  }

  toLines(): string[] {
    const lines: string[] = [];
    for (let y = 0; y < this.cellHeight; y++) {
      let rowStr = '';
      let activeColor: string | undefined;
      let runBuffer = '';

      const flushRun = () => {
        if (!runBuffer) return;
        rowStr += activeColor
          ? wrapColorTag(runBuffer, activeColor)
          : runBuffer;
        runBuffer = '';
      };

      for (let x = 0; x < this.cellWidth; x++) {
        const idx = y * this.cellWidth + x;
        const overlay = this.overlays[idx];
        if (overlay) {
          if (overlay.continuation) continue;
          const cellColor = overlay.color;
          if (cellColor !== activeColor) {
            flushRun();
            activeColor = cellColor;
          }
          runBuffer += overlay.char;
          continue;
        }

        const mask = this.masks[idx] ?? 0;
        const ch = mask === 0 ? ' ' : String.fromCodePoint(BRAILLE_BASE + mask);
        const cellColor = mask === 0 ? undefined : this.colors[idx];
        if (cellColor !== activeColor) {
          flushRun();
          activeColor = cellColor;
        }
        runBuffer += ch;
      }
      flushRun();
      lines.push(rowStr);
    }
    return lines;
  }

  toString(): string {
    return this.toLines().join('\n');
  }
}
