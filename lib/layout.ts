/**
 * layout.ts - pure TypeScript Flexbox (FlexBox, hstack, vstack) and CSS-style Grid (GridBox, gridLayout) engine.
 */

import boxFactory from './widgets/box.js';

const Box = boxFactory.Box;

export type FlexDirection = 'row' | 'column';
export type FlexJustify =
  | 'start'
  | 'center'
  | 'end'
  | 'space-between'
  | 'space-around'
  | 'space-evenly';
export type FlexAlign = 'start' | 'center' | 'end' | 'stretch';

export interface CellRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlexItemSpec {
  basis?: number | string;
  crossBasis?: number | string;
  flexGrow?: number;
  flexShrink?: number;
  minMain?: number;
  maxMain?: number;
  minCross?: number;
  maxCross?: number;
  alignSelf?: FlexAlign;
}

export interface FlexBreakpoint {
  maxWidth?: number;
  maxHeight?: number;
  direction?: FlexDirection;
  gap?: number;
  justify?: FlexJustify;
  alignItems?: FlexAlign;
}

export interface FlexBoxOptions {
  direction?: FlexDirection;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  justify?: FlexJustify;
  alignItems?: FlexAlign;
  wrapItems?: boolean;
  responsive?: FlexBreakpoint[];
  [key: string]: any;
}

export type GridTrackSpec = number | 'auto' | `${number}fr` | `${number}%`;

export interface GridItemPlacement {
  column?: number;
  row?: number;
  columnSpan?: number;
  rowSpan?: number;
  intrinsicWidth?: number;
  intrinsicHeight?: number;
}

export interface GridBoxOptions {
  columns?: number | GridTrackSpec[];
  rows?: number | GridTrackSpec[];
  minColumnWidth?: number;
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  [key: string]: any;
}

function clampDim(val: number, minVal = 0, maxVal = Infinity): number {
  const hi = Number.isFinite(maxVal) ? maxVal : Infinity;
  const lo = Math.max(0, minVal);
  return Math.max(lo, Math.min(hi, Math.round(val)));
}

function resolveBasis(
  spec: number | string | undefined,
  containerSize: number,
  fallback: number
): number {
  if (typeof spec === 'number' && Number.isFinite(spec)) {
    return Math.max(0, Math.floor(spec));
  }
  if (typeof spec === 'string') {
    const trimmed = spec.trim();
    if (trimmed === 'half') return Math.floor(containerSize * 0.5);
    if (trimmed.endsWith('%')) {
      const pct = parseFloat(trimmed.slice(0, -1));
      if (!Number.isNaN(pct)) {
        return Math.max(0, Math.floor((containerSize * pct) / 100));
      }
    }
    if (/^\d+$/.test(trimmed)) {
      return parseInt(trimmed, 10);
    }
  }
  return fallback;
}

/**
 * Pure cell-accurate Flexbox solver with 2-pass min/max freeze and largest-remainder rounding.
 */
export function solveFlexLine(
  items: FlexItemSpec[],
  mainSize: number,
  crossSize: number,
  options: {
    gap?: number;
    justify?: FlexJustify;
    alignItems?: FlexAlign;
  } = {}
): Array<{
  mainOffset: number;
  mainLen: number;
  crossOffset: number;
  crossLen: number;
}> {
  const count = items.length;
  if (count === 0) return [];

  const gap = Math.max(0, Math.floor(options.gap ?? 0));
  const justify = options.justify ?? 'start';
  const alignItems = options.alignItems ?? 'stretch';
  const totalGap = gap * Math.max(0, count - 1);
  const availableMain = Math.max(0, mainSize - totalGap);

  const rawBases = items.map(item =>
    Math.max(0, resolveBasis(item.basis, availableMain, 0))
  );
  const sumRawBases = rawBases.reduce((a, b) => a + b, 0);
  const exactSizes = items.map((item, idx) => {
    const grow = item.flexGrow ?? 0;
    const shrink = item.flexShrink ?? 1;
    const isInflexible =
      sumRawBases <= availableMain
        ? grow <= 0
        : shrink <= 0 || rawBases[idx] === 0;
    return isInflexible
      ? clampDim(rawBases[idx], item.minMain ?? 0, item.maxMain ?? Infinity)
      : rawBases[idx];
  });
  const frozen = items.map((item, idx) => {
    const grow = item.flexGrow ?? 0;
    const shrink = item.flexShrink ?? 1;
    return sumRawBases <= availableMain
      ? grow <= 0
      : shrink <= 0 || rawBases[idx] === 0;
  });

  // 2-pass freeze loop for min/max constraints
  for (let pass = 0; pass < 3; pass++) {
    const currentSum = exactSizes.reduce((a, b) => a + b, 0);
    const freeSpace = availableMain - currentSum;
    if (Math.abs(freeSpace) < 0.001) break;

    let anyClamped = false;
    if (freeSpace > 0) {
      let totalGrow = 0;
      for (let i = 0; i < count; i++) {
        if (!frozen[i]) totalGrow += Math.max(0, items[i].flexGrow ?? 0);
      }
      if (totalGrow <= 0) break;

      for (let i = 0; i < count; i++) {
        if (frozen[i]) continue;
        const weight = Math.max(0, items[i].flexGrow ?? 0) / totalGrow;
        const proposed = exactSizes[i] + freeSpace * weight;
        const maxLim = items[i].maxMain ?? Infinity;
        const minLim = items[i].minMain ?? 0;
        if (proposed > maxLim) {
          exactSizes[i] = maxLim;
          frozen[i] = true;
          anyClamped = true;
        } else if (proposed < minLim) {
          exactSizes[i] = minLim;
          frozen[i] = true;
          anyClamped = true;
        } else {
          exactSizes[i] = proposed;
        }
      }
    } else {
      let totalScaledShrink = 0;
      for (let i = 0; i < count; i++) {
        if (!frozen[i]) {
          totalScaledShrink +=
            Math.max(0, items[i].flexShrink ?? 1) * Math.max(1, rawBases[i]);
        }
      }
      if (totalScaledShrink <= 0) break;

      for (let i = 0; i < count; i++) {
        if (frozen[i]) continue;
        const scaled =
          Math.max(0, items[i].flexShrink ?? 1) * Math.max(1, rawBases[i]);
        const proposed =
          exactSizes[i] + freeSpace * (scaled / totalScaledShrink);
        const minLim = items[i].minMain ?? 0;
        if (proposed <= minLim) {
          exactSizes[i] = minLim;
          frozen[i] = true;
          anyClamped = true;
        } else {
          exactSizes[i] = Math.max(0, proposed);
        }
      }
    }
    if (!anyClamped) break;
  }

  // Largest-remainder integer rounding so flexed items fill exact cell budget without 1-cell drift
  const floored = exactSizes.map(v => Math.max(0, Math.floor(v)));
  const targetSum = Math.round(
    Math.min(
      availableMain,
      exactSizes.reduce((a, b) => a + b, 0)
    )
  );
  let remainderCells = targetSum - floored.reduce((a, b) => a + b, 0);
  if (remainderCells > 0) {
    const order = exactSizes
      .map((v, idx) => ({ idx, frac: v - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (const entry of order) {
      if (remainderCells <= 0) break;
      const maxLim = items[entry.idx].maxMain ?? Infinity;
      if (floored[entry.idx] + 1 <= maxLim) {
        floored[entry.idx] += 1;
        remainderCells--;
      }
    }
  }

  const usedMain = floored.reduce((a, b) => a + b, 0) + totalGap;
  const leftover = Math.max(0, mainSize - usedMain);

  let startCursor = 0;
  let extraBetween = 0;

  if (justify === 'center') {
    startCursor = Math.floor(leftover / 2);
  } else if (justify === 'end') {
    startCursor = leftover;
  } else if (justify === 'space-between' && count > 1) {
    extraBetween = leftover / (count - 1);
  } else if (justify === 'space-around' && count > 0) {
    const unit = leftover / count;
    startCursor = unit / 2;
    extraBetween = unit;
  } else if (justify === 'space-evenly' && count > 0) {
    const unit = leftover / (count + 1);
    startCursor = unit;
    extraBetween = unit;
  }

  const result: Array<{
    mainOffset: number;
    mainLen: number;
    crossOffset: number;
    crossLen: number;
  }> = [];

  let cursor = startCursor;
  for (let i = 0; i < count; i++) {
    const item = items[i];
    const align = item.alignSelf ?? alignItems;
    const rawCross =
      align === 'stretch' && item.crossBasis == null
        ? crossSize
        : resolveBasis(item.crossBasis, crossSize, crossSize);
    const crossLen = clampDim(
      rawCross,
      item.minCross ?? 0,
      Math.min(crossSize, item.maxCross ?? Infinity)
    );
    let crossOffset = 0;
    if (align === 'center') {
      crossOffset = Math.max(0, Math.floor((crossSize - crossLen) / 2));
    } else if (align === 'end') {
      crossOffset = Math.max(0, crossSize - crossLen);
    }

    const mainLen = floored[i];
    result.push({
      mainOffset: Math.round(cursor),
      mainLen,
      crossOffset,
      crossLen,
    });
    cursor += mainLen + gap + extraBetween;
  }

  return result;
}

export function solveFlexLayout(
  items: FlexItemSpec[],
  containerWidth: number,
  containerHeight: number,
  options: {
    direction?: FlexDirection;
    gap?: number;
    rowGap?: number;
    columnGap?: number;
    justify?: FlexJustify;
    alignItems?: FlexAlign;
    wrapItems?: boolean;
  } = {}
): CellRect[] {
  if (items.length === 0) return [];
  const direction = options.direction ?? 'row';
  const mainGap =
    direction === 'row'
      ? (options.columnGap ?? options.gap ?? 0)
      : (options.rowGap ?? options.gap ?? 0);
  const crossGap =
    direction === 'row'
      ? (options.rowGap ?? options.gap ?? 0)
      : (options.columnGap ?? options.gap ?? 0);

  const mainSize = direction === 'row' ? containerWidth : containerHeight;
  const crossSize = direction === 'row' ? containerHeight : containerWidth;

  if (!options.wrapItems) {
    const solved = solveFlexLine(items, mainSize, crossSize, {
      gap: mainGap,
      justify: options.justify,
      alignItems: options.alignItems,
    });
    return solved.map(s =>
      direction === 'row'
        ? {
            x: s.mainOffset,
            y: s.crossOffset,
            width: s.mainLen,
            height: s.crossLen,
          }
        : {
            x: s.crossOffset,
            y: s.mainOffset,
            width: s.crossLen,
            height: s.mainLen,
          }
    );
  }

  // Multi-line flex wrap
  const lines: Array<{ indices: number[]; specs: FlexItemSpec[] }> = [];
  let currentIndices: number[] = [];
  let currentSpecs: FlexItemSpec[] = [];
  let runningMain = 0;

  for (let i = 0; i < items.length; i++) {
    const basis = clampDim(
      resolveBasis(items[i].basis, mainSize, 10),
      items[i].minMain ?? 0,
      items[i].maxMain ?? Infinity
    );
    const nextMain =
      currentSpecs.length === 0 ? basis : runningMain + mainGap + basis;
    if (currentSpecs.length > 0 && nextMain > mainSize) {
      lines.push({ indices: currentIndices, specs: currentSpecs });
      currentIndices = [i];
      currentSpecs = [items[i]];
      runningMain = basis;
    } else {
      currentIndices.push(i);
      currentSpecs.push(items[i]);
      runningMain = nextMain;
    }
  }
  if (currentSpecs.length > 0) {
    lines.push({ indices: currentIndices, specs: currentSpecs });
  }

  const lineCount = lines.length;
  const availCross = Math.max(
    0,
    crossSize - crossGap * Math.max(0, lineCount - 1)
  );
  const perLineCross = Math.max(1, Math.floor(availCross / lineCount));

  const rects: CellRect[] = new Array(items.length);
  let crossCursor = 0;

  for (let l = 0; l < lineCount; l++) {
    const lineCross =
      l === lineCount - 1 ? Math.max(1, crossSize - crossCursor) : perLineCross;
    const solved = solveFlexLine(lines[l].specs, mainSize, lineCross, {
      gap: mainGap,
      justify: options.justify,
      alignItems: options.alignItems,
    });
    for (let k = 0; k < solved.length; k++) {
      const idx = lines[l].indices[k];
      const s = solved[k];
      rects[idx] =
        direction === 'row'
          ? {
              x: s.mainOffset,
              y: crossCursor + s.crossOffset,
              width: s.mainLen,
              height: s.crossLen,
            }
          : {
              x: crossCursor + s.crossOffset,
              y: s.mainOffset,
              width: s.crossLen,
              height: s.mainLen,
            };
    }
    crossCursor += lineCross + crossGap;
  }

  return rects;
}

function canFitGridSpan(
  occupied: boolean[][],
  row: number,
  col: number,
  rowSpan: number,
  colSpan: number
): boolean {
  for (let dr = 0; dr < rowSpan; dr++) {
    for (let dc = 0; dc < colSpan; dc++) {
      if (occupied[row + dr][col + dc]) return false;
    }
  }
  return true;
}

function occupyGridSpan(
  occupied: boolean[][],
  row: number,
  col: number,
  rowSpan: number,
  colSpan: number
): void {
  for (let dr = 0; dr < rowSpan; dr++) {
    for (let dc = 0; dc < colSpan; dc++) {
      occupied[row + dr][col + dc] = true;
    }
  }
}

function solveGridTracks(
  tracks: GridTrackSpec[],
  totalSize: number,
  gap: number,
  intrinsicSizes: number[]
): Array<{ offset: number; size: number }> {
  const count = tracks.length;
  if (count === 0) return [];
  const totalGap = Math.max(0, gap) * Math.max(0, count - 1);
  const available = Math.max(0, totalSize - totalGap);

  const exact = new Array<number>(count).fill(0);
  const frWeights = new Array<number>(count).fill(0);
  let totalFr = 0;

  for (let i = 0; i < count; i++) {
    const spec = tracks[i];
    if (typeof spec === 'number') {
      exact[i] = Math.max(0, Math.floor(spec));
    } else if (spec === 'auto') {
      if (intrinsicSizes[i] && intrinsicSizes[i] > 0) {
        exact[i] = intrinsicSizes[i];
      } else {
        frWeights[i] = 1;
        totalFr += 1;
      }
    } else if (typeof spec === 'string' && spec.endsWith('fr')) {
      const w = Math.max(0, parseFloat(spec.slice(0, -2)) || 1);
      frWeights[i] = w;
      totalFr += w;
    } else if (typeof spec === 'string' && spec.endsWith('%')) {
      const pct = Math.max(0, parseFloat(spec.slice(0, -1)) || 0);
      exact[i] = Math.floor((available * pct) / 100);
    }
  }

  const fixedSum = exact.reduce((a, b) => a + b, 0);
  const remaining = Math.max(0, available - fixedSum);

  if (totalFr > 0 && remaining > 0) {
    for (let i = 0; i < count; i++) {
      if (frWeights[i] > 0) {
        exact[i] = (remaining * frWeights[i]) / totalFr;
      }
    }
  }

  const floored = exact.map(v => Math.max(0, Math.floor(v)));
  const target = Math.round(
    Math.min(
      available,
      exact.reduce((a, b) => a + b, 0)
    )
  );
  let rem = target - floored.reduce((a, b) => a + b, 0);
  if (rem > 0) {
    const order = exact
      .map((v, idx) => ({ idx, frac: v - floored[idx] }))
      .sort((a, b) => b.frac - a.frac);
    for (const entry of order) {
      if (rem <= 0) break;
      floored[entry.idx] += 1;
      rem--;
    }
  }

  const out: Array<{ offset: number; size: number }> = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    out.push({ offset: cursor, size: floored[i] });
    cursor += floored[i] + Math.max(0, gap);
  }
  return out;
}

export function solveGridLayout(
  items: GridItemPlacement[],
  containerWidth: number,
  containerHeight: number,
  options: GridBoxOptions = {}
): CellRect[] {
  if (items.length === 0) return [];

  const colGap = Math.max(0, Math.floor(options.columnGap ?? options.gap ?? 0));
  const rowGap = Math.max(0, Math.floor(options.rowGap ?? options.gap ?? 0));

  let colSpecs: GridTrackSpec[];
  if (Array.isArray(options.columns) && options.columns.length > 0) {
    colSpecs = options.columns;
  } else if (typeof options.columns === 'number' && options.columns > 0) {
    colSpecs = new Array<GridTrackSpec>(Math.floor(options.columns)).fill(
      '1fr'
    );
  } else if (options.minColumnWidth && options.minColumnWidth > 0) {
    const autoCols = Math.max(
      1,
      Math.floor((containerWidth + colGap) / (options.minColumnWidth + colGap))
    );
    colSpecs = new Array<GridTrackSpec>(autoCols).fill('1fr');
  } else {
    colSpecs = ['1fr'];
  }

  const numCols = colSpecs.length;
  const occupied: boolean[][] = [];
  const ensureRow = (r: number): void => {
    while (occupied.length <= r) {
      occupied.push(new Array<boolean>(numCols).fill(false));
    }
  };

  const placements: Array<{
    col: number;
    row: number;
    colSpan: number;
    rowSpan: number;
  }> = [];

  for (const item of items) {
    const colSpan = Math.max(1, Math.min(numCols, item.columnSpan ?? 1));
    const rowSpan = Math.max(1, item.rowSpan ?? 1);

    let placedCol =
      item.column != null
        ? Math.max(0, Math.min(numCols - colSpan, item.column))
        : -1;
    let placedRow = item.row != null ? Math.max(0, item.row) : -1;

    if (placedCol >= 0 && placedRow >= 0) {
      ensureRow(placedRow + rowSpan - 1);
      occupyGridSpan(occupied, placedRow, placedCol, rowSpan, colSpan);
      placements.push({ col: placedCol, row: placedRow, colSpan, rowSpan });
      continue;
    }

    // Auto-flow dense search
    let r = placedRow >= 0 ? placedRow : 0;
    outer: for (;;) {
      ensureRow(r + rowSpan - 1);
      const startC = placedCol >= 0 ? placedCol : 0;
      const endC = placedCol >= 0 ? placedCol : numCols - colSpan;
      for (let c = startC; c <= endC; c++) {
        if (canFitGridSpan(occupied, r, c, rowSpan, colSpan)) {
          occupyGridSpan(occupied, r, c, rowSpan, colSpan);
          placedCol = c;
          placedRow = r;
          break outer;
        }
      }
      r++;
    }
    placements.push({ col: placedCol, row: placedRow, colSpan, rowSpan });
  }

  const maxUsedRow = placements.reduce(
    (m, p) => Math.max(m, p.row + p.rowSpan),
    1
  );

  let rowSpecs: GridTrackSpec[];
  if (Array.isArray(options.rows) && options.rows.length > 0) {
    rowSpecs = [...options.rows];
    while (rowSpecs.length < maxUsedRow) rowSpecs.push('1fr');
  } else if (typeof options.rows === 'number' && options.rows > 0) {
    const count = Math.max(maxUsedRow, Math.floor(options.rows));
    rowSpecs = new Array<GridTrackSpec>(count).fill('1fr');
  } else {
    rowSpecs = new Array<GridTrackSpec>(maxUsedRow).fill('1fr');
  }

  const intrinsicCol = new Array<number>(numCols).fill(0);
  const intrinsicRow = new Array<number>(rowSpecs.length).fill(0);
  for (let i = 0; i < items.length; i++) {
    const p = placements[i];
    if (p.colSpan === 1 && items[i].intrinsicWidth) {
      intrinsicCol[p.col] = Math.max(
        intrinsicCol[p.col],
        items[i].intrinsicWidth!
      );
    }
    if (p.rowSpan === 1 && items[i].intrinsicHeight) {
      intrinsicRow[p.row] = Math.max(
        intrinsicRow[p.row],
        items[i].intrinsicHeight!
      );
    }
  }

  const colTracks = solveGridTracks(
    colSpecs,
    containerWidth,
    colGap,
    intrinsicCol
  );
  const rowTracks = solveGridTracks(
    rowSpecs,
    containerHeight,
    rowGap,
    intrinsicRow
  );

  return placements.map(p => {
    const firstCol = colTracks[p.col] || { offset: 0, size: 0 };
    const lastCol =
      colTracks[Math.min(colTracks.length - 1, p.col + p.colSpan - 1)] ||
      firstCol;
    const firstRow = rowTracks[p.row] || { offset: 0, size: 0 };
    const lastRow =
      rowTracks[Math.min(rowTracks.length - 1, p.row + p.rowSpan - 1)] ||
      firstRow;

    return {
      x: firstCol.offset,
      y: firstRow.offset,
      width: Math.max(0, lastCol.offset + lastCol.size - firstCol.offset),
      height: Math.max(0, lastRow.offset + lastRow.size - firstRow.offset),
    };
  });
}

function applyChildRect(
  child: any,
  rect: CellRect,
  offsetX: number,
  offsetY: number
): void {
  const nextLeft = offsetX + rect.x;
  const nextTop = offsetY + rect.y;
  const nextWidth = Math.max(0, rect.width);
  const nextHeight = Math.max(0, rect.height);

  const prevW = child.position.width;
  const prevH = child.position.height;
  const changed =
    child.position.left !== nextLeft ||
    child.position.top !== nextTop ||
    prevW !== nextWidth ||
    prevH !== nextHeight;

  child.position.left = nextLeft;
  child.position.top = nextTop;
  child.position.right = undefined;
  child.position.bottom = undefined;
  child.position.width = nextWidth;
  child.position.height = nextHeight;

  if (changed) {
    delete child.lpos;
    if (prevW !== nextWidth || prevH !== nextHeight) {
      if (typeof child.parseContent === 'function') {
        child.parseContent();
      }
      child.emit('resize');
    }
  }

  if (nextWidth === 0 || nextHeight === 0) {
    child._flexZeroHidden = true;
  } else if (child._flexZeroHidden) {
    delete child._flexZeroHidden;
  }
}

function readChildFlexSpec(child: any, direction: FlexDirection): FlexItemSpec {
  if (!child._initialLayoutCaptured) {
    child._initialLayoutCaptured = {
      width: child.options?.width ?? child.position?.width,
      height: child.options?.height ?? child.position?.height,
    };
  }
  const init = child._initialLayoutCaptured;
  const opt = child.options || {};
  const meta = opt.flexLayout || {};

  const flexVal = meta.flex ?? opt.flex;
  const flexGrow =
    meta.flexGrow ??
    opt.flexGrow ??
    (typeof flexVal === 'number' ? flexVal : undefined);
  const flexShrink =
    meta.flexShrink ??
    opt.flexShrink ??
    (typeof flexVal === 'number' && flexVal > 0 ? 1 : 1);

  const mainProp = direction === 'row' ? init.width : init.height;
  const crossProp = direction === 'row' ? init.height : init.width;

  const explicitBasis =
    meta.flexBasis ??
    opt.flexBasis ??
    (typeof flexGrow === 'number' && flexGrow > 0 && mainProp == null
      ? 0
      : mainProp);

  const minMain =
    direction === 'row'
      ? (meta.minWidth ?? opt.minWidth)
      : (meta.minHeight ?? opt.minHeight);
  const maxMain =
    direction === 'row'
      ? (meta.maxWidth ?? opt.maxWidth)
      : (meta.maxHeight ?? opt.maxHeight);
  const minCross =
    direction === 'row'
      ? (meta.minHeight ?? opt.minHeight)
      : (meta.minWidth ?? opt.minWidth);
  const maxCross =
    direction === 'row'
      ? (meta.maxHeight ?? opt.maxHeight)
      : (meta.maxWidth ?? opt.maxWidth);

  return {
    basis: explicitBasis ?? (flexGrow ? 0 : 1),
    crossBasis: crossProp,
    flexGrow: flexGrow ?? (explicitBasis == null ? 1 : 0),
    flexShrink,
    minMain,
    maxMain,
    minCross,
    maxCross,
    alignSelf: meta.alignSelf ?? opt.alignSelf,
  };
}

export class FlexBox extends Box {
  type = 'flexbox';
  direction: FlexDirection;
  gap: number;
  rowGap?: number;
  columnGap?: number;
  justify: FlexJustify;
  alignItems: FlexAlign;
  wrapItems: boolean;
  responsive: FlexBreakpoint[];

  constructor(options: FlexBoxOptions = {}) {
    super(options);
    this.direction = options.direction ?? 'row';
    this.gap = options.gap ?? 0;
    this.rowGap = options.rowGap;
    this.columnGap = options.columnGap;
    this.justify = options.justify ?? 'start';
    this.alignItems = options.alignItems ?? 'stretch';
    this.wrapItems = Boolean(options.wrapItems);
    this.responsive = Array.isArray(options.responsive)
      ? options.responsive
      : [];
  }

  private resolveResponsiveConfig(width: number, height: number) {
    let direction = this.direction;
    let gap = this.gap;
    let justify = this.justify;
    let alignItems = this.alignItems;

    for (const bp of this.responsive) {
      const matchW = bp.maxWidth == null || width <= bp.maxWidth;
      const matchH = bp.maxHeight == null || height <= bp.maxHeight;
      if (matchW && matchH) {
        if (bp.direction) direction = bp.direction;
        if (bp.gap != null) gap = bp.gap;
        if (bp.justify) justify = bp.justify;
        if (bp.alignItems) alignItems = bp.alignItems;
      }
    }

    return { direction, gap, justify, alignItems };
  }

  layoutChildren(innerW?: number, innerH?: number): CellRect[] {
    const w = innerW != null ? innerW : Math.max(0, this.width - this.iwidth);
    const h = innerH != null ? innerH : Math.max(0, this.height - this.iheight);
    const visibleChildren = this.children.filter(
      (c: any) => !c.hidden && !c.detached
    );
    if (visibleChildren.length === 0) return [];

    const cfg = this.resolveResponsiveConfig(w, h);
    const specs = visibleChildren.map((c: any) =>
      readChildFlexSpec(c, cfg.direction)
    );
    const rects = solveFlexLayout(specs, w, h, {
      direction: cfg.direction,
      gap: cfg.gap,
      rowGap: this.rowGap,
      columnGap: this.columnGap,
      justify: cfg.justify,
      alignItems: cfg.alignItems,
      wrapItems: this.wrapItems,
    });

    const offsetX =
      this.screen && (this.screen as any).autoPadding ? 0 : this.ileft;
    const offsetY =
      this.screen && (this.screen as any).autoPadding ? 0 : this.itop;

    for (let i = 0; i < visibleChildren.length; i++) {
      applyChildRect(visibleChildren[i], rects[i], offsetX, offsetY);
    }

    return rects;
  }

  render() {
    const coords = this._getCoords(true);
    if (!coords) {
      delete this.lpos;
      return;
    }
    const innerW = Math.max(0, coords.xl - coords.xi - this.iwidth);
    const innerH = Math.max(0, coords.yl - coords.yi - this.iheight);
    this.layoutChildren(innerW, innerH);
    return super.render();
  }
}

export class GridBox extends Box {
  type = 'gridbox';
  columns?: number | GridTrackSpec[];
  rows?: number | GridTrackSpec[];
  minColumnWidth?: number;
  gap: number;
  rowGap?: number;
  columnGap?: number;

  constructor(options: GridBoxOptions = {}) {
    super(options);
    this.columns = options.columns;
    this.rows = options.rows;
    this.minColumnWidth = options.minColumnWidth;
    this.gap = options.gap ?? 0;
    this.rowGap = options.rowGap;
    this.columnGap = options.columnGap;
  }

  layoutChildren(innerW?: number, innerH?: number): CellRect[] {
    const w = innerW != null ? innerW : Math.max(0, this.width - this.iwidth);
    const h = innerH != null ? innerH : Math.max(0, this.height - this.iheight);
    const visibleChildren = this.children.filter(
      (c: any) => !c.hidden && !c.detached
    );
    if (visibleChildren.length === 0) return [];

    const placements: GridItemPlacement[] = visibleChildren.map((c: any) => {
      const opt = c.options || {};
      const area = opt.gridArea || {};
      return {
        column: area.column ?? area.col ?? opt.column ?? opt.col,
        row: area.row ?? opt.row,
        columnSpan:
          area.columnSpan ?? area.colSpan ?? opt.columnSpan ?? opt.colSpan ?? 1,
        rowSpan: area.rowSpan ?? opt.rowSpan ?? 1,
        intrinsicWidth:
          typeof opt.intrinsicWidth === 'number'
            ? opt.intrinsicWidth
            : undefined,
        intrinsicHeight:
          typeof opt.intrinsicHeight === 'number'
            ? opt.intrinsicHeight
            : undefined,
      };
    });

    const rects = solveGridLayout(placements, w, h, {
      columns: this.columns,
      rows: this.rows,
      minColumnWidth: this.minColumnWidth,
      gap: this.gap,
      rowGap: this.rowGap,
      columnGap: this.columnGap,
    });

    const offsetX =
      this.screen && (this.screen as any).autoPadding ? 0 : this.ileft;
    const offsetY =
      this.screen && (this.screen as any).autoPadding ? 0 : this.itop;

    for (let i = 0; i < visibleChildren.length; i++) {
      applyChildRect(visibleChildren[i], rects[i], offsetX, offsetY);
    }

    return rects;
  }

  render() {
    const coords = this._getCoords(true);
    if (!coords) {
      delete this.lpos;
      return;
    }
    const innerW = Math.max(0, coords.xl - coords.xi - this.iwidth);
    const innerH = Math.max(0, coords.yl - coords.yi - this.iheight);
    this.layoutChildren(innerW, innerH);
    return super.render();
  }
}

export function flexbox(options?: FlexBoxOptions): FlexBox {
  return new FlexBox(options);
}
flexbox.FlexBox = FlexBox;

export function hstack(options?: Omit<FlexBoxOptions, 'direction'>): FlexBox {
  return new FlexBox({ ...options, direction: 'row' });
}

export function vstack(options?: Omit<FlexBoxOptions, 'direction'>): FlexBox {
  return new FlexBox({ ...options, direction: 'column' });
}

export function gridbox(options?: GridBoxOptions): GridBox {
  return new GridBox(options);
}
gridbox.GridBox = GridBox;

export const gridLayout = gridbox;

export default flexbox;
