/**
 * unicode.ts - zero-dependency Unicode 16 width & grapheme cluster engine
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * Copyright (c) 2025-2026, neo-neo-bblessed contributors (MIT License).
 */

import {
  combiningMarkRanges,
  eastAsianAmbiguousRanges,
  eastAsianWideRanges,
  emojiPresentationRanges,
} from './unicode-ranges.js';

const VS15 = 0xfe0e;
const VS16 = 0xfe0f;
const ZWJ = 0x200d;
const KEYCAP = 0x20e3;

// Matches CSI (\x1b[...m), OSC 8 / OSC sequences (\x1b]...\x07 or \x1b]...\x1b\\), and APC/DCS
const ANSI_ESCAPE_RE =
  // eslint-disable-next-line no-control-regex
  /\x1b(?:\[[0-9;?]*[A-Za-z]|\][^\x07\x1b]*(?:\x07|\x1b\\)|_[^\x1b]*\x1b\\|[()][AB012])/g;

function inRanges(
  point: number,
  ranges: ReadonlyArray<readonly [number, number]>
): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const range = ranges[mid];
    if (!range) return false;
    if (point < range[0]) {
      hi = mid - 1;
    } else if (point > range[1]) {
      lo = mid + 1;
    } else {
      return true;
    }
  }
  return false;
}

export function isEmojiPresentation(point: number): boolean {
  return inRanges(point, emojiPresentationRanges);
}

function isRegionalIndicator(point: number): boolean {
  return point >= 0x1f1e6 && point <= 0x1f1ff;
}

function isEmojiModifier(point: number): boolean {
  return point >= 0x1f3fb && point <= 0x1f3ff;
}

function hasVariationSelector16(
  str: string,
  index: number,
  point: number
): boolean {
  return str.charCodeAt(index + (point > 0xffff ? 2 : 1)) === VS16;
}

function hasVariationSelector15(
  str: string,
  index: number,
  point: number
): boolean {
  return str.charCodeAt(index + (point > 0xffff ? 2 : 1)) === VS15;
}

export function charWidth(str: string | number, i?: number): number {
  const index = typeof str === 'number' ? 0 : i || 0;
  const point = typeof str !== 'number' ? codePointAt(str, index) : str;

  // Fast ASCII path
  if (point >= 0x20 && point < 0x7f) {
    if (typeof str !== 'number' && str.charCodeAt(index + 1) === VS16) {
      return 2;
    }
    return 1;
  }

  if (point === 0) return 0;

  if (point === 0x09) {
    return +(process.env['BLESSED_TAB_WIDTH'] || 8);
  }

  if (point < 32 || (point >= 0x7f && point < 0xa0)) {
    return 0;
  }

  // Zero-width format controls (ZWJ, ZWNJ, BOM) and combining marks
  if (
    point === ZWJ ||
    point === 0x200b ||
    point === 0x200c ||
    point === 0xfeff ||
    inRanges(point, combiningMarkRanges)
  ) {
    return 0;
  }

  // Explicit text presentation selector (VS15)
  if (typeof str !== 'number' && hasVariationSelector15(str, index, point)) {
    return 1;
  }

  // Emoji presentation or explicit VS16 upgrade
  if (
    isEmojiPresentation(point) ||
    (typeof str !== 'number' && hasVariationSelector16(str, index, point))
  ) {
    return 2;
  }

  if (inRanges(point, eastAsianWideRanges)) {
    return 2;
  }

  if (
    process.env['NCURSES_CJK_WIDTH'] &&
    inRanges(point, eastAsianAmbiguousRanges)
  ) {
    return +process.env['NCURSES_CJK_WIDTH'] || 1;
  }

  return 1;
}

export function strWidth(str: string): number {
  if (!str) return 0;
  let width = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    // Fast printable ASCII run without VS16 or surrogate checks
    if (code >= 0x20 && code < 0x7f) {
      const next = str.charCodeAt(i + 1);
      if (next !== VS16 && next !== KEYCAP) {
        width += 1;
        continue;
      }
    }
    width += charWidth(str, i);
    if (isSurrogate(str, i)) i++;
  }
  return width;
}

// Shared Intl.Segmenter instance for Unicode 16 grapheme cluster segmentation
const graphemeSegmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

/**
 * Splits a string into user-perceived Unicode grapheme clusters (preserving ZWJ
 * emoji families, flags, skin-tone modifiers, keycaps, and combining accents).
 */
export function segmentGraphemes(str: string): string[] {
  if (!str) return [];
  if (!graphemeSegmenter) return Array.from(str);
  const out: string[] = [];
  for (const part of graphemeSegmenter.segment(str)) {
    out.push(part.segment);
  }
  return out;
}

/**
 * Computes the terminal cell width (0, 1, or 2) of a single grapheme cluster.
 */
export function graphemeWidth(grapheme: string): number {
  if (!grapheme) return 0;
  if (grapheme.length === 1) {
    const code = grapheme.charCodeAt(0);
    if (code >= 0x20 && code < 0x7f) return 1;
    return charWidth(code);
  }

  const first = codePointAt(grapheme, 0);

  // Regional indicator flag pair (e.g. 🇺🇸, 🇯🇵)
  if (isRegionalIndicator(first)) {
    return 2;
  }

  // Scan code points in cluster for VS15, VS16, keycap, ZWJ emoji, or emoji modifier
  let hasZwj = false;
  let hasEmoji = isEmojiPresentation(first);
  for (let i = 0; i < grapheme.length; i++) {
    const cp = codePointAt(grapheme, i);
    if (cp > 0xffff) i++;
    if (cp === VS15) return 1;
    if (cp === VS16 || cp === KEYCAP || isEmojiModifier(cp)) return 2;
    if (cp === ZWJ) hasZwj = true;
    if (isEmojiPresentation(cp)) hasEmoji = true;
  }
  if (hasEmoji || hasZwj) return 2;

  return charWidth(grapheme, 0);
}

export function stripAnsi(str: string): string {
  if (!str) return '';
  return str.replace(ANSI_ESCAPE_RE, '');
}

/**
 * Modern grapheme-cluster-aware terminal display width (strips ANSI escapes).
 */
export function stringDisplayWidth(str: string): number {
  if (!str) return 0;
  const clean = stripAnsi(str);
  if (!clean) return 0;
  let total = 0;
  for (const g of segmentGraphemes(clean)) {
    total += graphemeWidth(g);
  }
  return total;
}

/**
 * Slices plain text cleanly at grapheme boundaries without exceeding `maxCols`.
 */
export function sliceByDisplayWidth(
  str: string,
  maxCols: number
): { text: string; width: number } {
  if (!str || maxCols <= 0) return { text: '', width: 0 };
  let out = '';
  let width = 0;
  for (const g of segmentGraphemes(str)) {
    const gw = graphemeWidth(g);
    if (width + gw > maxCols) break;
    out += g;
    width += gw;
  }
  return { text: out, width };
}

export function isSurrogate(str: string | number, i?: number): boolean {
  const point = typeof str !== 'number' ? codePointAt(str, i || 0) : str;
  return point > 0x00ffff;
}

export function isCombining(str: string | number, i?: number): boolean {
  const point = typeof str !== 'number' ? codePointAt(str, i || 0) : str;
  return inRanges(point, combiningMarkRanges);
}

export function codePointAt(str: string, position?: number): number {
  if (str == null) {
    throw TypeError('codePointAt called on null or undefined');
  }
  const string = String(str);
  const index = position ? Number(position) : 0;
  if (index !== index || index < 0 || index >= string.length) {
    return 0;
  }
  return string.codePointAt(index) || 0;
}

export function fromCodePoint(...codePoints: number[]): string {
  return String.fromCodePoint(...codePoints);
}

function escapeUnit(codeUnit: number): string {
  return '\\u' + codeUnit.toString(16).padStart(4, '0');
}

function unitRange(lo: number, hi: number): string {
  return lo === hi ? escapeUnit(lo) : escapeUnit(lo) + '-' + escapeUnit(hi);
}

const emojiBmpRanges = emojiPresentationRanges
  .filter(([, hi]) => hi <= 0xffff)
  .map(([lo, hi]) => unitRange(lo, hi))
  .join('');

function surrogatePairAlternatives([lo, hi]: readonly [
  number,
  number,
]): string {
  const parts: string[] = [];
  let start = lo;

  while (start <= hi) {
    const high = 0xd800 + ((start - 0x10000) >> 10);
    const blockEnd = Math.min(hi, ((start - 0x10000) | 0x3ff) + 0x10000);
    const low = unitRange(
      0xdc00 + ((start - 0x10000) & 0x3ff),
      0xdc00 + ((blockEnd - 0x10000) & 0x3ff)
    );
    parts.push(escapeUnit(high) + '[' + low + ']');
    start = blockEnd + 1;
  }

  return parts.join('|');
}

const emojiSurrogateSource = emojiPresentationRanges
  .filter(([, hi]) => hi > 0xffff)
  .map(surrogatePairAlternatives)
  .join('|');

const variationSelectorSource =
  '[\\ud800-\\udbff][\\udc00-\\udfff]\\ufe0f|[\\s\\S]\\ufe0f';

const baseChars = {
  wide: new RegExp(
    '([' +
      '\\u1100-\\u115f' +
      '\\u2329\\u232a' +
      '\\u2e80-\\u303e\\u3040-\\ua4cf' +
      '\\ua960-\\ua97c' +
      '\\uac00-\\ud7a3' +
      '\\uf900-\\ufaff' +
      '\\ufe10-\\ufe19' +
      '\\ufe30-\\ufe6f' +
      '\\uff00-\\uff60' +
      '\\uffe0-\\uffe6' +
      emojiBmpRanges +
      '])',
    'g'
  ),
  swide: new RegExp(
    '(' +
      emojiSurrogateSource +
      '|[\\ud840-\\ud87f][\\udc00-\\udffd]' +
      '|[\\ud880-\\ud8bf][\\udc00-\\udffd]' +
      ')',
    'g'
  ),
  surrogate: /[\ud800-\udbff][\udc00-\udfff]/g,
  combining: /\p{M}/gu,
};

export const chars = {
  ...baseChars,
  all: new RegExp(
    '(' +
      variationSelectorSource +
      '|' +
      baseChars.swide.source.slice(1, -1) +
      '|' +
      baseChars.wide.source.slice(1, -1) +
      ')',
    'g'
  ),
};

export const combiningTable: ReadonlyArray<readonly [number, number]> =
  combiningMarkRanges;

export const combining: Record<number, boolean> = new Proxy(
  {} as Record<number, boolean>,
  {
    get(_target, prop) {
      if (typeof prop === 'symbol') return undefined;
      const num = Number(prop);
      if (!Number.isInteger(num) || num < 0) return undefined;
      return inRanges(num, combiningMarkRanges) || undefined;
    },
  }
);

export default {
  charWidth,
  strWidth,
  isSurrogate,
  isCombining,
  codePointAt,
  fromCodePoint,
  chars,
  combining,
  combiningTable,
  segmentGraphemes,
  graphemeWidth,
  stripAnsi,
  stringDisplayWidth,
  sliceByDisplayWidth,
};
