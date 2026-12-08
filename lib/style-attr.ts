/**
 * style-attr.ts - lossless 24-bit TrueColor, OKLCH, extended SGR, and OSC 8 style table.
 */

export type ColorDepth = 'truecolor' | '256' | '16' | 'mono';

export type UnderlineMode =
  | false
  | 'single'
  | 'double'
  | 'curly'
  | 'dotted'
  | 'dashed';

export type UnderlineInput = boolean | UnderlineMode | undefined | null;

export type ColorChannel =
  | { readonly kind: 'default' }
  | { readonly kind: 'palette'; readonly index: number }
  | {
      readonly kind: 'rgb';
      readonly r: number;
      readonly g: number;
      readonly b: number;
    };

export interface CellStyleInput {
  fg?: ColorChannel;
  bg?: ColorChannel;
  underlineColor?: ColorChannel;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: UnderlineInput;
  blink?: boolean;
  inverse?: boolean;
  invisible?: boolean;
  strikethrough?: boolean;
  link?: string | null;
}

export interface CellStyle {
  readonly id: number;
  readonly key: string;
  readonly fg: ColorChannel;
  readonly bg: ColorChannel;
  readonly underlineColor: ColorChannel;
  readonly bold: boolean;
  readonly dim: boolean;
  readonly italic: boolean;
  readonly underline: UnderlineMode;
  readonly blink: boolean;
  readonly inverse: boolean;
  readonly invisible: boolean;
  readonly strikethrough: boolean;
  readonly link: string | null;
  sgrTruecolor?: string;
  sgr256?: string;
  sgr16?: string;
  sgrMono?: string;
}

export const DEFAULT_COLOR: ColorChannel = Object.freeze({ kind: 'default' });

// Tagged RGB marker used when legacy callers pass numbers through colors.convert()
export const TAGGED_RGB_FLAG = 0x1000000;

// XTerm 256-color RGB lookup table
const XTERM_16_HEX = [
  '#000000',
  '#cd0000',
  '#00cd00',
  '#cdcd00',
  '#0000ee',
  '#cd00cd',
  '#00cdcd',
  '#e5e5e5',
  '#7f7f7f',
  '#ff0000',
  '#00ff00',
  '#ffff00',
  '#5c5cff',
  '#ff00ff',
  '#00ffff',
  '#ffffff',
];

export const PALETTE_RGB: ReadonlyArray<readonly [number, number, number]> =
  (() => {
    const out: Array<readonly [number, number, number]> = new Array(256);
    for (let i = 0; i < 16; i++) {
      const n = parseInt(XTERM_16_HEX[i].slice(1), 16);
      out[i] = [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
    }
    for (let r = 0; r < 6; r++) {
      for (let g = 0; g < 6; g++) {
        for (let b = 0; b < 6; b++) {
          const idx = 16 + r * 36 + g * 6 + b;
          out[idx] = [
            r ? r * 40 + 55 : 0,
            g ? g * 40 + 55 : 0,
            b ? b * 40 + 55 : 0,
          ];
        }
      }
    }
    for (let g = 0; g < 24; g++) {
      const level = g * 10 + 8;
      out[232 + g] = [level, level, level];
    }
    return out;
  })();

export const NAMED_PALETTE_COLORS: Readonly<Record<string, number>> = {
  default: -1,
  normal: -1,
  bg: -1,
  fg: -1,
  black: 0,
  red: 1,
  green: 2,
  yellow: 3,
  blue: 4,
  magenta: 5,
  cyan: 6,
  white: 7,
  lightblack: 8,
  lightred: 9,
  lightgreen: 10,
  lightyellow: 11,
  lightblue: 12,
  lightmagenta: 13,
  lightcyan: 14,
  lightwhite: 15,
  brightblack: 8,
  brightred: 9,
  brightgreen: 10,
  brightyellow: 11,
  brightblue: 12,
  brightmagenta: 13,
  brightcyan: 14,
  brightwhite: 15,
  grey: 8,
  gray: 8,
  lightgrey: 7,
  lightgray: 7,
  brightgrey: 7,
  brightgray: 7,
};

function clampByte(n: number): number {
  if (Number.isNaN(n) || n <= 0) return 0;
  if (n >= 255) return 255;
  return Math.round(n);
}

function linearToSrgbChannel(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const encoded =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return clampByte(encoded * 255);
}

/**
 * Convert perceptual OKLCH (L in 0..1 or 0%..100%, C >= 0, H in degrees) to 24-bit sRGB.
 */
export function oklchToRgb(
  l: number,
  c: number,
  hDeg: number
): [number, number, number] {
  const rad = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return [
    linearToSrgbChannel(rLin),
    linearToSrgbChannel(gLin),
    linearToSrgbChannel(bLin),
  ];
}

export function rgbToNearestPalette(
  r: number,
  g: number,
  b: number,
  maxPalette = 256
): number {
  const limit = Math.min(256, Math.max(2, maxPalette));
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < limit; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    const dr = (r - pr) * 30;
    const dg = (g - pg) * 59;
    const db = (b - pb) * 11;
    const dist = dr * dr + dg * dg + db * db;
    if (dist === 0) return i;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function colorChannelToRgb(
  ch: ColorChannel,
  fallback: readonly [number, number, number]
): readonly [number, number, number] {
  if (ch.kind === 'rgb') return [ch.r, ch.g, ch.b];
  if (ch.kind === 'palette') {
    return PALETTE_RGB[ch.index & 0xff] || fallback;
  }
  return fallback;
}

export function parseHexRgb(hex: string): [number, number, number] | null {
  const raw = hex.startsWith('#') ? hex.slice(1) : hex;
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    const r = parseInt(raw[0] + raw[0], 16);
    const g = parseInt(raw[1] + raw[1], 16);
    const b = parseInt(raw[2] + raw[2], 16);
    return [r, g, b];
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    const n = parseInt(raw, 16);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  }
  return null;
}

export function parseColorChannel(input: unknown): ColorChannel {
  if (input == null || input === '' || input === -1) {
    return DEFAULT_COLOR;
  }

  if (typeof input === 'object' && !Array.isArray(input)) {
    const maybe = input as Partial<ColorChannel>;
    if (maybe.kind === 'default') return DEFAULT_COLOR;
    if (maybe.kind === 'palette' && typeof maybe.index === 'number') {
      return maybe.index >= 0 && maybe.index <= 255
        ? { kind: 'palette', index: maybe.index | 0 }
        : DEFAULT_COLOR;
    }
    if (
      maybe.kind === 'rgb' &&
      typeof maybe.r === 'number' &&
      typeof maybe.g === 'number' &&
      typeof maybe.b === 'number'
    ) {
      return {
        kind: 'rgb',
        r: clampByte(maybe.r),
        g: clampByte(maybe.g),
        b: clampByte(maybe.b),
      };
    }
  }

  if (typeof input === 'number') {
    if (input < 0 || Number.isNaN(input)) return DEFAULT_COLOR;
    if ((input & TAGGED_RGB_FLAG) !== 0) {
      return {
        kind: 'rgb',
        r: (input >> 16) & 0xff,
        g: (input >> 8) & 0xff,
        b: input & 0xff,
      };
    }
    if (input === 0xffffff) return DEFAULT_COLOR;
    if (input >= 0 && input <= 255) {
      return { kind: 'palette', index: input | 0 };
    }
    return {
      kind: 'rgb',
      r: (input >> 16) & 0xff,
      g: (input >> 8) & 0xff,
      b: input & 0xff,
    };
  }

  if (Array.isArray(input) && input.length >= 3) {
    return {
      kind: 'rgb',
      r: clampByte(Number(input[0])),
      g: clampByte(Number(input[1])),
      b: clampByte(Number(input[2])),
    };
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return DEFAULT_COLOR;

    if (trimmed[0] === '#') {
      const rgb = parseHexRgb(trimmed);
      return rgb
        ? { kind: 'rgb', r: rgb[0], g: rgb[1], b: rgb[2] }
        : DEFAULT_COLOR;
    }

    const lower = trimmed.toLowerCase();
    const compactName = lower.replace(/[-_\s]/g, '');
    if (
      Object.prototype.hasOwnProperty.call(NAMED_PALETTE_COLORS, compactName)
    ) {
      const idx = NAMED_PALETTE_COLORS[compactName];
      return idx < 0 ? DEFAULT_COLOR : { kind: 'palette', index: idx };
    }

    if (/^\d{1,3}$/.test(lower)) {
      const idx = parseInt(lower, 10);
      if (idx >= 0 && idx <= 255) {
        return { kind: 'palette', index: idx };
      }
    }

    const rgbMatch =
      /^rgba?\(\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)\s*[, ]\s*(\d+(?:\.\d+)?)(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/.exec(
        lower
      );
    if (rgbMatch) {
      return {
        kind: 'rgb',
        r: clampByte(parseFloat(rgbMatch[1])),
        g: clampByte(parseFloat(rgbMatch[2])),
        b: clampByte(parseFloat(rgbMatch[3])),
      };
    }

    const oklchMatch =
      /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?(?:\s*\/\s*[\d.]+%?)?\s*\)$/.exec(
        lower
      );
    if (oklchMatch) {
      let l = parseFloat(oklchMatch[1]);
      if (oklchMatch[2] === '%') l /= 100;
      const c = parseFloat(oklchMatch[3]);
      const h = parseFloat(oklchMatch[4]);
      const [r, g, b] = oklchToRgb(l, c, h);
      return { kind: 'rgb', r, g, b };
    }
  }

  return DEFAULT_COLOR;
}

export function normalizeUnderline(input: UnderlineInput): UnderlineMode {
  if (!input) return false;
  if (input === true || input === 'single') return 'single';
  if (
    input === 'double' ||
    input === 'curly' ||
    input === 'dotted' ||
    input === 'dashed'
  ) {
    return input;
  }
  return 'single';
}

function encodeChannelKey(ch: ColorChannel): string {
  if (ch.kind === 'default') return 'd';
  if (ch.kind === 'palette') return `p${ch.index}`;
  return `r${(ch.r << 16) | (ch.g << 8) | ch.b}`;
}

function buildStyleKey(
  fg: ColorChannel,
  bg: ColorChannel,
  underlineColor: ColorChannel,
  bold: boolean,
  dim: boolean,
  italic: boolean,
  underline: UnderlineMode,
  blink: boolean,
  inverse: boolean,
  invisible: boolean,
  strikethrough: boolean,
  link: string | null
): string {
  const flagBits =
    (bold ? 1 : 0) |
    (dim ? 2 : 0) |
    (italic ? 4 : 0) |
    (blink ? 8 : 0) |
    (inverse ? 16 : 0) |
    (invisible ? 32 : 0) |
    (strikethrough ? 64 : 0);
  const ulKey = underline === false ? '0' : underline[0] + underline[1];
  const linkKey = link ? `|${link}` : '';
  return `${encodeChannelKey(fg)}:${encodeChannelKey(bg)}:${encodeChannelKey(underlineColor)}:${flagBits}:${ulKey}${linkKey}`;
}

// Style ID 1 is always DEFAULT_STYLE_ID (truthy positive SMI integer).
export const DEFAULT_STYLE_ID = 1;

const stylesById: CellStyle[] = [];
const idByKey = new Map<string, number>();

function createDefaultStyle(): CellStyle {
  const key = buildStyleKey(
    DEFAULT_COLOR,
    DEFAULT_COLOR,
    DEFAULT_COLOR,
    false,
    false,
    false,
    false,
    false,
    false,
    false,
    false,
    null
  );
  return {
    id: DEFAULT_STYLE_ID,
    key,
    fg: DEFAULT_COLOR,
    bg: DEFAULT_COLOR,
    underlineColor: DEFAULT_COLOR,
    bold: false,
    dim: false,
    italic: false,
    underline: false,
    blink: false,
    inverse: false,
    invisible: false,
    strikethrough: false,
    link: null,
  };
}

export const DEFAULT_STYLE: CellStyle = createDefaultStyle();

function initRegistry(): void {
  stylesById.length = 0;
  idByKey.clear();
  // Slot 0 aliases DEFAULT_STYLE so any 0 fallback is also safe.
  stylesById.push(DEFAULT_STYLE);
  stylesById.push(DEFAULT_STYLE);
  idByKey.set(DEFAULT_STYLE.key, DEFAULT_STYLE_ID);
}

initRegistry();

export function resetStyleRegistry(): void {
  initRegistry();
}

export function internStyle(input?: CellStyleInput): number {
  if (!input) return DEFAULT_STYLE_ID;
  const fg = input.fg || DEFAULT_COLOR;
  const bg = input.bg || DEFAULT_COLOR;
  const underlineColor = input.underlineColor || DEFAULT_COLOR;
  const bold = Boolean(input.bold);
  const dim = Boolean(input.dim);
  const italic = Boolean(input.italic);
  const underline = normalizeUnderline(input.underline);
  const blink = Boolean(input.blink);
  const inverse = Boolean(input.inverse);
  const invisible = Boolean(input.invisible);
  const strikethrough = Boolean(input.strikethrough);
  const link = input.link ? String(input.link) : null;

  const key = buildStyleKey(
    fg,
    bg,
    underlineColor,
    bold,
    dim,
    italic,
    underline,
    blink,
    inverse,
    invisible,
    strikethrough,
    link
  );
  const existing = idByKey.get(key);
  if (existing !== undefined) return existing;

  const id = stylesById.length;
  const style: CellStyle = {
    id,
    key,
    fg,
    bg,
    underlineColor,
    bold,
    dim,
    italic,
    underline,
    blink,
    inverse,
    invisible,
    strikethrough,
    link,
  };
  stylesById.push(style);
  idByKey.set(key, id);
  return id;
}

export function getStyleById(id: number): CellStyle {
  if (typeof id !== 'number' || id <= 0 || id >= stylesById.length) {
    return DEFAULT_STYLE;
  }
  return stylesById[id] || DEFAULT_STYLE;
}

export function mergeStyleId(
  baseId: number,
  patch: Partial<CellStyleInput>
): number {
  const base = getStyleById(baseId);
  return internStyle({
    fg: patch.fg !== undefined ? patch.fg : base.fg,
    bg: patch.bg !== undefined ? patch.bg : base.bg,
    underlineColor:
      patch.underlineColor !== undefined
        ? patch.underlineColor
        : base.underlineColor,
    bold: patch.bold !== undefined ? patch.bold : base.bold,
    dim: patch.dim !== undefined ? patch.dim : base.dim,
    italic: patch.italic !== undefined ? patch.italic : base.italic,
    underline: patch.underline !== undefined ? patch.underline : base.underline,
    blink: patch.blink !== undefined ? patch.blink : base.blink,
    inverse: patch.inverse !== undefined ? patch.inverse : base.inverse,
    invisible: patch.invisible !== undefined ? patch.invisible : base.invisible,
    strikethrough:
      patch.strikethrough !== undefined
        ? patch.strikethrough
        : base.strikethrough,
    link: patch.link !== undefined ? patch.link : base.link,
  });
}

export function copyForegroundStyleId(
  targetId: number,
  sourceId: number
): number {
  const target = getStyleById(targetId);
  const source = getStyleById(sourceId);
  if (target.fg === source.fg) return targetId;
  return mergeStyleId(targetId, { fg: source.fg });
}

export function hasDefaultBgAndNoInverse(
  styleId: number,
  defaultId: number
): boolean {
  const s = getStyleById(styleId);
  const d = getStyleById(defaultId);
  if (s.link) return false;
  if (s.inverse !== d.inverse) return false;
  return encodeChannelKey(s.bg) === encodeChannelKey(d.bg);
}

/**
 * Alpha-blend topId over bottomId in 24-bit RGB space.
 * When bottomId is omitted/null (e.g. drop shadows), dims topId by 50% toward black.
 */
export function blendStyleIds(
  topId: number,
  bottomId?: number | null,
  alpha = 0.5
): number {
  const top = getStyleById(topId);
  const t = Math.max(0, Math.min(1, alpha));

  if (bottomId == null) {
    const [br, bg, bb] = colorChannelToRgb(top.bg, [0, 0, 0]);
    const [fr, fg, fb] = colorChannelToRgb(top.fg, [229, 229, 229]);
    return mergeStyleId(topId, {
      bg: {
        kind: 'rgb',
        r: clampByte(br * (1 - t)),
        g: clampByte(bg * (1 - t)),
        b: clampByte(bb * (1 - t)),
      },
      fg: {
        kind: 'rgb',
        r: clampByte(fr * (1 - t)),
        g: clampByte(fg * (1 - t)),
        b: clampByte(fb * (1 - t)),
      },
    });
  }

  const bottom = getStyleById(bottomId);
  const [r1, g1, b1] = colorChannelToRgb(top.bg, [0, 0, 0]);
  const [r2, g2, b2] = colorChannelToRgb(bottom.bg, [0, 0, 0]);
  const [fr1, fg1, fb1] = colorChannelToRgb(top.fg, [229, 229, 229]);
  const [fr2, fg2, fb2] = colorChannelToRgb(bottom.fg, [229, 229, 229]);

  return mergeStyleId(topId, {
    bg: {
      kind: 'rgb',
      r: clampByte(r1 + (r2 - r1) * t),
      g: clampByte(g1 + (g2 - g1) * t),
      b: clampByte(b1 + (b2 - b1) * t),
    },
    fg: {
      kind: 'rgb',
      r: clampByte(fr1 + (fr2 - fr1) * t),
      g: clampByte(fg1 + (fg2 - fg1) * t),
      b: clampByte(fb1 + (fb2 - fb1) * t),
    },
  });
}

const FORCE_COLOR_MAP: Record<string, ColorDepth> = {
  '0': 'mono',
  false: 'mono',
  '1': '16',
  '2': '256',
};

const UNDERLINE_SGR_MAP: Record<Exclude<UnderlineMode, false>, string> = {
  single: '4',
  double: '4:2',
  curly: '4:3',
  dotted: '4:4',
  dashed: '4:5',
};

const UNDERLINE_SUBPARAM_MAP: Record<number, UnderlineMode> = {
  0: false,
  1: 'single',
  2: 'double',
  3: 'curly',
  4: 'dotted',
  5: 'dashed',
};

export function detectColorDepth(
  env: Record<string, string | undefined> = typeof process !== 'undefined'
    ? process.env
    : {},
  tputColors?: number
): ColorDepth {
  if (env.NO_COLOR && env.NO_COLOR !== '') {
    return 'mono';
  }
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '') {
    const fc = env.FORCE_COLOR.trim().toLowerCase();
    return FORCE_COLOR_MAP[fc] ?? 'truecolor';
  }
  const term = (env.TERM || '').toLowerCase();
  if (term === 'dumb') return 'mono';

  const colorTerm = (env.COLORTERM || '').toLowerCase();
  if (colorTerm === 'truecolor' || colorTerm === '24bit') {
    return 'truecolor';
  }

  const termProgram = (env.TERM_PROGRAM || '').toLowerCase();
  if (termProgram === 'apple_terminal') {
    return '256';
  }
  if (
    termProgram.includes('ghostty') ||
    termProgram.includes('wezterm') ||
    termProgram.includes('iterm') ||
    termProgram.includes('vscode') ||
    termProgram.includes('warp') ||
    termProgram.includes('hyper') ||
    termProgram.includes('rio') ||
    Boolean(env.KITTY_WINDOW_ID) ||
    Boolean(env.WT_SESSION) ||
    Boolean(env.GHOSTTY_RESOURCES_DIR) ||
    Boolean(env.WEZTERM_EXECUTABLE) ||
    term.includes('kitty') ||
    term.includes('ghostty') ||
    term.includes('wezterm') ||
    term.includes('alacritty') ||
    term.includes('foot') ||
    term.includes('direct')
  ) {
    return 'truecolor';
  }

  if (typeof tputColors === 'number') {
    if (tputColors <= 2) return 'mono';
    if (
      tputColors <= 16 &&
      !term.includes('256color') &&
      !term.includes('xterm')
    ) {
      return '16';
    }
  }

  return 'truecolor';
}

function emitChannelSgrParts(
  ch: ColorChannel,
  role: 'fg' | 'bg' | 'ul',
  depth: ColorDepth
): string | null {
  if (ch.kind === 'default' || depth === 'mono') return null;

  if (role === 'ul') {
    if (depth === 'truecolor') {
      const [r, g, b] = colorChannelToRgb(ch, [255, 255, 255]);
      return `58;2;${r};${g};${b}`;
    }
    const idx =
      ch.kind === 'palette'
        ? ch.index
        : rgbToNearestPalette(ch.r, ch.g, ch.b, depth === '16' ? 16 : 256);
    return `58;5;${idx}`;
  }

  if (depth === 'truecolor' && ch.kind === 'rgb') {
    return role === 'fg'
      ? `38;2;${ch.r};${ch.g};${ch.b}`
      : `48;2;${ch.r};${ch.g};${ch.b}`;
  }

  let idx: number;
  if (ch.kind === 'palette') {
    idx =
      depth === '16' && ch.index >= 16
        ? rgbToNearestPalette(
            PALETTE_RGB[ch.index][0],
            PALETTE_RGB[ch.index][1],
            PALETTE_RGB[ch.index][2],
            16
          )
        : ch.index;
  } else {
    idx = rgbToNearestPalette(ch.r, ch.g, ch.b, depth === '16' ? 16 : 256);
  }

  if (idx < 16) {
    if (role === 'fg') {
      return String(idx < 8 ? 30 + idx : 90 + (idx - 8));
    }
    return String(idx < 8 ? 40 + idx : 100 + (idx - 8));
  }

  return role === 'fg' ? `38;5;${idx}` : `48;5;${idx}`;
}

function buildSgrForStyle(style: CellStyle, depth: ColorDepth): string {
  const parts: string[] = [];

  if (style.bold) parts.push('1');
  if (style.dim) parts.push('2');
  if (style.italic) parts.push('3');

  if (style.underline) {
    parts.push(UNDERLINE_SGR_MAP[style.underline]);
  }

  if (style.blink) parts.push('5');
  if (style.inverse) parts.push('7');
  if (style.invisible) parts.push('8');
  if (style.strikethrough) parts.push('9');

  const bgPart = emitChannelSgrParts(style.bg, 'bg', depth);
  if (bgPart) parts.push(bgPart);

  const fgPart = emitChannelSgrParts(style.fg, 'fg', depth);
  if (fgPart) parts.push(fgPart);

  const ulPart = emitChannelSgrParts(style.underlineColor, 'ul', depth);
  if (ulPart) parts.push(ulPart);

  return `\x1b[${parts.join(';')}m`;
}

export function styleIdToSgr(
  styleId: number,
  depth: ColorDepth = 'truecolor'
): string {
  const style = getStyleById(styleId);
  if (depth === 'truecolor') {
    if (style.sgrTruecolor === undefined) {
      style.sgrTruecolor = buildSgrForStyle(style, 'truecolor');
    }
    return style.sgrTruecolor;
  }
  if (depth === '256') {
    if (style.sgr256 === undefined) {
      style.sgr256 = buildSgrForStyle(style, '256');
    }
    return style.sgr256;
  }
  if (depth === '16') {
    if (style.sgr16 === undefined) {
      style.sgr16 = buildSgrForStyle(style, '16');
    }
    return style.sgr16;
  }
  if (style.sgrMono === undefined) {
    style.sgrMono = buildSgrForStyle(style, 'mono');
  }
  return style.sgrMono;
}

export function transitionStyleSgr(
  prevId: number,
  nextId: number,
  defaultId: number,
  depth: ColorDepth = 'truecolor'
): string {
  if (prevId === nextId) return '';
  const prev = getStyleById(prevId);
  const next = getStyleById(nextId);

  let out = '';

  if (prev.link !== next.link) {
    out += next.link ? `\x1b]8;;${next.link}\x1b\\` : '\x1b]8;;\x1b\\';
  }

  const prevSgr = styleIdToSgr(prevId, depth);
  const nextSgr = styleIdToSgr(nextId, depth);
  if (prevSgr !== nextSgr) {
    if (prevId !== defaultId) {
      out += '\x1b[m';
    }
    if (nextId !== defaultId && nextSgr !== '\x1b[m') {
      out += nextSgr;
    }
  }

  return out;
}

/**
 * Apply an inline ANSI SGR or OSC 8 sequence onto a current StyleId.
 */
export function applyAnsiCodeToStyleId(
  code: string,
  curId: number,
  defId: number
): number {
  // OSC 8 hyperlink sequence: \x1b]8;params;url\x1b\\ or \x1b]8;params;url\x07
  if (code.startsWith('\x1b]8;')) {
    const body = code.endsWith('\x1b\\')
      ? code.slice(4, -2)
      : code.endsWith('\x07')
        ? code.slice(4, -1)
        : code.slice(4);
    const semi = body.indexOf(';');
    const url = semi >= 0 ? body.slice(semi + 1) : '';
    return mergeStyleId(curId, { link: url || null });
  }

  if (!code.startsWith('\x1b[') || !code.endsWith('m')) {
    return curId;
  }

  const cur = getStyleById(curId);
  const def = getStyleById(defId);

  let fg = cur.fg;
  let bg = cur.bg;
  let underlineColor = cur.underlineColor;
  let bold = cur.bold;
  let dim = cur.dim;
  let italic = cur.italic;
  let underline = cur.underline;
  let blink = cur.blink;
  let inverse = cur.inverse;
  let invisible = cur.invisible;
  let strikethrough = cur.strikethrough;
  const link = cur.link;

  const rawTokens = code.slice(2, -1).split(';');
  if (
    rawTokens.length === 0 ||
    (rawTokens.length === 1 && rawTokens[0] === '')
  ) {
    rawTokens[0] = '0';
  }

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];

    // Extended underline subparameters: 4:0..4:5
    if (token.startsWith('4:')) {
      const sub = parseInt(token.slice(2), 10) || 0;
      if (Object.prototype.hasOwnProperty.call(UNDERLINE_SUBPARAM_MAP, sub)) {
        underline = UNDERLINE_SUBPARAM_MAP[sub];
      }
      continue;
    }

    // Colon-separated TrueColor/palette forms: 38:2:r:g:b / 38:2:cs:r:g:b / 58:2:...
    if (
      token.startsWith('38:') ||
      token.startsWith('48:') ||
      token.startsWith('58:')
    ) {
      const sub = token.split(':').map(n => parseInt(n, 10) || 0);
      const target = sub[0];
      let ch: ColorChannel | null = null;
      if (sub[1] === 5 && sub.length >= 3) {
        ch = { kind: 'palette', index: clampByte(sub[2]) };
      } else if (sub[1] === 2) {
        const offset = sub.length >= 6 ? 3 : 2;
        ch = {
          kind: 'rgb',
          r: clampByte(sub[offset] ?? 0),
          g: clampByte(sub[offset + 1] ?? 0),
          b: clampByte(sub[offset + 2] ?? 0),
        };
      }
      if (ch) {
        if (target === 38) fg = ch;
        else if (target === 48) bg = ch;
        else if (target === 58) underlineColor = ch;
      }
      continue;
    }

    const c = parseInt(token, 10) || 0;
    switch (c) {
      case 0:
        fg = def.fg;
        bg = def.bg;
        underlineColor = def.underlineColor;
        bold = def.bold;
        dim = def.dim;
        italic = def.italic;
        underline = def.underline;
        blink = def.blink;
        inverse = def.inverse;
        invisible = def.invisible;
        strikethrough = def.strikethrough;
        break;
      case 1:
        bold = true;
        break;
      case 2:
        dim = true;
        break;
      case 3:
        italic = true;
        break;
      case 4:
        underline = 'single';
        break;
      case 5:
        blink = true;
        break;
      case 7:
        inverse = true;
        break;
      case 8:
        invisible = true;
        break;
      case 9:
        strikethrough = true;
        break;
      case 22:
        bold = def.bold;
        dim = def.dim;
        break;
      case 23:
        italic = def.italic;
        break;
      case 24:
        underline = def.underline;
        break;
      case 25:
        blink = def.blink;
        break;
      case 27:
        inverse = def.inverse;
        break;
      case 28:
        invisible = def.invisible;
        break;
      case 29:
        strikethrough = def.strikethrough;
        break;
      case 39:
        fg = def.fg;
        break;
      case 49:
        bg = def.bg;
        break;
      case 59:
        underlineColor = def.underlineColor;
        break;
      default: {
        if ((c === 38 || c === 48 || c === 58) && i + 1 < rawTokens.length) {
          const mode = parseInt(rawTokens[i + 1], 10);
          if (mode === 5 && i + 2 < rawTokens.length) {
            const idx = clampByte(parseInt(rawTokens[i + 2], 10) || 0);
            const ch: ColorChannel = { kind: 'palette', index: idx };
            if (c === 38) fg = ch;
            else if (c === 48) bg = ch;
            else underlineColor = ch;
            i += 2;
            break;
          }
          if (mode === 2 && i + 4 < rawTokens.length) {
            const r = clampByte(parseInt(rawTokens[i + 2], 10) || 0);
            const g = clampByte(parseInt(rawTokens[i + 3], 10) || 0);
            const b = clampByte(parseInt(rawTokens[i + 4], 10) || 0);
            const ch: ColorChannel = { kind: 'rgb', r, g, b };
            if (c === 38) fg = ch;
            else if (c === 48) bg = ch;
            else underlineColor = ch;
            i += 4;
            break;
          }
        }
        if (c >= 30 && c <= 37) {
          fg = { kind: 'palette', index: c - 30 };
        } else if (c >= 90 && c <= 97) {
          fg = { kind: 'palette', index: c - 90 + 8 };
        } else if (c >= 40 && c <= 47) {
          bg = { kind: 'palette', index: c - 40 };
        } else if (c >= 100 && c <= 107) {
          bg = { kind: 'palette', index: c - 100 + 8 };
        }
        break;
      }
    }
  }

  return internStyle({
    fg,
    bg,
    underlineColor,
    bold,
    dim,
    italic,
    underline,
    blink,
    inverse,
    invisible,
    strikethrough,
    link,
  });
}

export function applyCursorToStyleId(
  cursor: any,
  baseId: number
): { ch?: string; attr: number } {
  let attr = baseId || DEFAULT_STYLE_ID;
  let ch: string | undefined;

  if (cursor.shape === 'line') {
    attr = mergeStyleId(attr, { fg: { kind: 'palette', index: 7 } });
    ch = '\u2502';
  } else if (cursor.shape === 'underline') {
    attr = mergeStyleId(attr, {
      fg: { kind: 'palette', index: 7 },
      underline: 'single',
    });
  } else if (cursor.shape === 'block') {
    attr = mergeStyleId(attr, {
      fg: { kind: 'palette', index: 7 },
      inverse: true,
    });
  } else if (typeof cursor.shape === 'object' && cursor.shape) {
    const patch: Partial<CellStyleInput> = {};
    if (cursor.shape.bold != null) patch.bold = Boolean(cursor.shape.bold);
    if (cursor.shape.underline != null)
      patch.underline = cursor.shape.underline;
    if (cursor.shape.blink != null) patch.blink = Boolean(cursor.shape.blink);
    if (cursor.shape.inverse != null)
      patch.inverse = Boolean(cursor.shape.inverse);
    if (cursor.shape.invisible != null)
      patch.invisible = Boolean(cursor.shape.invisible);
    if (cursor.shape.fg != null) patch.fg = parseColorChannel(cursor.shape.fg);
    if (cursor.shape.bg != null) patch.bg = parseColorChannel(cursor.shape.bg);
    attr = mergeStyleId(attr, patch);
    if (cursor.shape.ch) ch = cursor.shape.ch;
  }

  if (cursor.color != null) {
    attr = mergeStyleId(attr, { fg: parseColorChannel(cursor.color) });
  }

  return { ch, attr };
}
