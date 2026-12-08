/**
 * generate-unicode-ranges.ts
 *
 * Generates lib/unicode-ranges.ts with sorted, inclusive [low, high] code point
 * range tables for:
 *   - Emoji_Presentation (\p{Emoji_Presentation})
 *   - Combining Marks (\p{M}: Mn | Me | Mc)
 *   - East Asian Wide & Fullwidth (W | F)
 *   - East Asian Ambiguous (A)
 *
 * Zero runtime dependencies are required once generated.
 *
 * Run with:
 *   npx tsx scripts/generate-unicode-ranges.ts
 */

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_CODE_POINT = 0x10ffff;
const isEmojiPresentationRe = /\p{Emoji_Presentation}/u;
const isCombiningMarkRe = /\p{M}/u;

/**
 * Canonical Unicode 16.0 East_Asian_Width Wide (W) and Fullwidth (F) blocks
 * (excluding Emoji_Presentation, which is tracked in its own table).
 */
function isEastAsianWideOrFullwidth(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) || // Hangul Choseong
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0x303e) || // CJK Radicals .. CJK Symbols & Punctuation
    (cp >= 0x3041 && cp <= 0x33ff) || // Hiragana, Katakana, Bopomofo, Hangul Compat, Kanbun, Enclosed CJK, CJK Compat
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK Unified Ideographs Extension A
    (cp >= 0x4e00 && cp <= 0xa4c6) || // CJK Unified Ideographs & Yi Syllables/Radicals
    (cp >= 0xa960 && cp <= 0xa97c) || // Hangul Jamo Extended-A
    (cp >= 0xac00 && cp <= 0xd7a3) || // Hangul Syllables
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK Compatibility Ideographs
    (cp >= 0xfe10 && cp <= 0xfe19) || // Vertical Forms
    (cp >= 0xfe30 && cp <= 0xfe6b) || // CJK Compatibility Forms & Small Form Variants
    (cp >= 0xff01 && cp <= 0xff60) || // Fullwidth ASCII variants
    (cp >= 0xffe0 && cp <= 0xffe6) || // Fullwidth symbol variants
    (cp >= 0x16fe0 && cp <= 0x16fe4) || // Ideographic Symbols and Punctuation
    (cp >= 0x16ff0 && cp <= 0x16ff1) ||
    (cp >= 0x17000 && cp <= 0x187f7) || // Tangut
    (cp >= 0x18800 && cp <= 0x18cd5) || // Tangut Components & Khitan Small Script
    (cp >= 0x18cff && cp <= 0x18d08) || // Tangut Supplement
    (cp >= 0x1aff0 && cp <= 0x1aff3) || // Kana Extended-B
    (cp >= 0x1aff5 && cp <= 0x1affb) ||
    (cp >= 0x1affd && cp <= 0x1affe) ||
    (cp >= 0x1b000 && cp <= 0x1b122) || // Kana Supplement & Kana Extended-A
    cp === 0x1b132 ||
    (cp >= 0x1b150 && cp <= 0x1b152) ||
    cp === 0x1b155 ||
    (cp >= 0x1b164 && cp <= 0x1b167) || // Small Kana Extension
    (cp >= 0x1b170 && cp <= 0x1b2fb) || // Nushu
    cp === 0x1f200 || // Square Hiragana Hoka
    (cp >= 0x1f210 && cp <= 0x1f23b) || // Enclosed Ideographic Supplement
    (cp >= 0x1f240 && cp <= 0x1f248) ||
    (cp >= 0x1f250 && cp <= 0x1f251) ||
    (cp >= 0x1f260 && cp <= 0x1f265) ||
    (cp >= 0x20000 && cp <= 0x2fffd) || // CJK Unified Ideographs Extensions B..F & Compat Supplement
    (cp >= 0x30000 && cp <= 0x3fffd) // CJK Unified Ideographs Extensions G..I
  );
}

/**
 * Common East_Asian_Width Ambiguous (A) blocks used when NCURSES_CJK_WIDTH=2.
 */
function isEastAsianAmbiguous(cp: number): boolean {
  return (
    cp === 0x00a1 ||
    cp === 0x00a4 ||
    (cp >= 0x00a7 && cp <= 0x00a8) ||
    cp === 0x00aa ||
    (cp >= 0x00ad && cp <= 0x00ae) ||
    (cp >= 0x00b0 && cp <= 0x00b4) ||
    (cp >= 0x00b6 && cp <= 0x00ba) ||
    (cp >= 0x00bc && cp <= 0x00bf) ||
    cp === 0x00c6 ||
    cp === 0x00d0 ||
    (cp >= 0x00d7 && cp <= 0x00d8) ||
    (cp >= 0x00de && cp <= 0x00e1) ||
    cp === 0x00e6 ||
    (cp >= 0x00e8 && cp <= 0x00ea) ||
    (cp >= 0x00ec && cp <= 0x00ed) ||
    cp === 0x00f0 ||
    (cp >= 0x00f2 && cp <= 0x00f3) ||
    (cp >= 0x00f7 && cp <= 0x00fa) ||
    cp === 0x00fc ||
    cp === 0x00fe ||
    (cp >= 0x0391 && cp <= 0x03a9) || // Greek uppercase
    (cp >= 0x03b1 && cp <= 0x03c9) || // Greek lowercase
    (cp >= 0x0410 && cp <= 0x044f) || // Cyrillic basic
    (cp >= 0x2010 && cp <= 0x2016) ||
    (cp >= 0x2018 && cp <= 0x2019) ||
    (cp >= 0x201c && cp <= 0x201d) ||
    (cp >= 0x2020 && cp <= 0x2022) ||
    (cp >= 0x2024 && cp <= 0x2027) ||
    cp === 0x2030 ||
    (cp >= 0x2032 && cp <= 0x2033) ||
    cp === 0x2035 ||
    cp === 0x203b ||
    (cp >= 0x2153 && cp <= 0x215b) ||
    (cp >= 0x2160 && cp <= 0x2179) || // Roman numerals
    (cp >= 0x2190 && cp <= 0x2199) || // Arrows
    (cp >= 0x2460 && cp <= 0x24e9) || // Enclosed Alphanumerics
    (cp >= 0x2500 && cp <= 0x2573) || // Box Drawing (ambiguous under legacy CJK locale)
    (cp >= 0x2580 && cp <= 0x2595) || // Block Elements
    (cp >= 0x25a0 && cp <= 0x25ef) || // Geometric Shapes
    (cp >= 0x2605 && cp <= 0x2606) ||
    (cp >= 0x2660 && cp <= 0x266f)
  );
}

function collectRanges(
  predicate: (cp: number) => boolean
): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let start = -1;

  for (let point = 0; point <= MAX_CODE_POINT; point++) {
    // Skip UTF-16 surrogate halves
    if (point >= 0xd800 && point <= 0xdfff) {
      if (start !== -1) {
        ranges.push([start, point - 1]);
        start = -1;
      }
      continue;
    }
    if (predicate(point)) {
      if (start === -1) start = point;
    } else if (start !== -1) {
      ranges.push([start, point - 1]);
      start = -1;
    }
  }
  if (start !== -1) ranges.push([start, MAX_CODE_POINT]);
  return ranges;
}

function hex(point: number): string {
  return '0x' + point.toString(16);
}

function formatTable(name: string, ranges: Array<[number, number]>): string {
  const rows = ranges
    .map(([lo, hi]) => `  [${hex(lo)}, ${hex(hi)}],`)
    .join('\n');
  return `export const ${name}: ReadonlyArray<readonly [number, number]> = [\n${rows}\n];`;
}

const emojiRanges = collectRanges(cp =>
  isEmojiPresentationRe.test(String.fromCodePoint(cp))
);
const combiningRanges = collectRanges(cp =>
  isCombiningMarkRe.test(String.fromCodePoint(cp))
);
const wideRanges = collectRanges(isEastAsianWideOrFullwidth);
const ambiguousRanges = collectRanges(
  cp =>
    isEastAsianAmbiguous(cp) &&
    !isEastAsianWideOrFullwidth(cp) &&
    !isEmojiPresentationRe.test(String.fromCodePoint(cp))
);

const content = `/**
 * unicode-ranges.ts - GENERATED FILE, DO NOT EDIT BY HAND.
 *
 * Regenerate with:
 *   npx tsx scripts/generate-unicode-ranges.ts
 *
 * Zero-dependency sorted inclusive [low, high] code point tables generated from
 * Unicode ${process.versions.unicode}.
 */

${formatTable('emojiPresentationRanges', emojiRanges)}

${formatTable('combiningMarkRanges', combiningRanges)}

${formatTable('eastAsianWideRanges', wideRanges)}

${formatTable('eastAsianAmbiguousRanges', ambiguousRanges)}
`;

const out = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'lib',
  'unicode-ranges.ts'
);
writeFileSync(out, content);
console.log(
  `Wrote Unicode ${process.versions.unicode} tables to ${out}: emoji=${emojiRanges.length}, combining=${combiningRanges.length}, wide=${wideRanges.length}, ambiguous=${ambiguousRanges.length}`
);
