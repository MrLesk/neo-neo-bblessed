/**
 * datagrid.ts - Tag-aware, Unicode-width-aware interactive selectable data grid widget
 */

import {
  padTaggedText,
  stripBlessedTags,
  visibleWidth,
  wrapColorTag,
} from '../canvas.js';
import {
  ChartWidgetBase,
  type ChartBaseOptions,
  normalizeWidgetOptions,
} from './chart-base.js';

export interface DataGridColumn {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;
}

export type DataGridRow = Record<string, string | number | undefined>;

export interface DataGridOptions extends ChartBaseOptions {
  columns?: DataGridColumn[];
  rows?: DataGridRow[];
  selectedIndex?: number;
  interactive?: boolean;
  headerColor?: string;
  selectedBg?: string;
  selectedFg?: string;
  columnGap?: number;
  emptyText?: string;
}

class DataGrid extends ChartWidgetBase {
  override type = 'data-grid';
  private _columns: DataGridColumn[] = [];
  private _rows: DataGridRow[] = [];
  private _selectedIndex = 0;
  private _scrollTop = 0;
  private _interactive: boolean;
  private _headerColor: string;
  private _columnGap: number;
  private _emptyText: string;

  constructor(options?: DataGridOptions) {
    const safe = normalizeWidgetOptions(options);
    const interactive = safe.interactive ?? true;
    super({
      keys: safe.keys ?? interactive,
      vi: safe.vi ?? interactive,
      mouse: safe.mouse ?? interactive,
      fallbackWidth: 64,
      fallbackHeight: 12,
      ...safe,
      scrollable: false,
    });
    this._columns = (safe.columns ?? []).map(c => ({ ...c }));
    this._rows = (safe.rows ?? []).map(r => ({ ...r }));
    this._selectedIndex = Math.max(0, safe.selectedIndex ?? 0);
    this._interactive = interactive;
    this._headerColor = safe.headerColor ?? 'cyan';
    this._columnGap = Math.max(1, safe.columnGap ?? 2);
    this._emptyText = safe.emptyText ?? 'No rows';

    if (this._interactive) {
      this._bindGridNavigation();
    }
    this.markChartDirty();
  }

  get selected(): number {
    return this._selectedIndex;
  }

  private _bindGridNavigation(): void {
    this.on(
      'keypress',
      (_ch: string, key: { name?: string; shift?: boolean }) => {
        if (!key?.name || this._rows.length === 0) return;
        if (key.name === 'up' || key.name === 'k') {
          this.select(this._selectedIndex - 1);
        } else if (key.name === 'down' || key.name === 'j') {
          this.select(this._selectedIndex + 1);
        } else if (key.name === 'pageup') {
          this.select(this._selectedIndex - 5);
        } else if (key.name === 'pagedown') {
          this.select(this._selectedIndex + 5);
        } else if (key.name === 'home' || (key.name === 'g' && !key.shift)) {
          this.select(0);
        } else if (key.name === 'end' || (key.name === 'g' && key.shift)) {
          this.select(this._rows.length - 1);
        } else if (key.name === 'enter' || key.name === 'return') {
          const current = this._rows[this._selectedIndex];
          if (current) {
            this.emit('selectRow', current, this._selectedIndex);
          }
        }
      }
    );

    this.on('wheelup', () => {
      if (this._rows.length > 0) this.select(this._selectedIndex - 1);
    });
    this.on('wheeldown', () => {
      if (this._rows.length > 0) this.select(this._selectedIndex + 1);
    });
  }

  select(index: number): this {
    if (this._rows.length === 0) {
      this._selectedIndex = 0;
      this._scrollTop = 0;
      return this;
    }
    const next = Math.max(0, Math.min(this._rows.length - 1, index));
    if (next === this._selectedIndex) return this;
    this._selectedIndex = next;
    this.markChartDirty();
    const current = this._rows[this._selectedIndex];
    if (current) {
      this.emit('highlightRow', current, this._selectedIndex);
    }
    if (this.screen && typeof this.screen.render === 'function') {
      this.screen.render();
    }
    return this;
  }

  setData(rows: DataGridRow[], columns?: DataGridColumn[]): this {
    if (columns) this._columns = columns.map(c => ({ ...c }));
    this._rows = rows.map(r => ({ ...r }));
    this._selectedIndex =
      this._rows.length > 0
        ? Math.min(this._selectedIndex, this._rows.length - 1)
        : 0;
    this.markChartDirty();
    return this;
  }

  private _computeColumnWidths(totalWidth: number): number[] {
    const colCount = this._columns.length;
    if (colCount === 0) return [];
    const totalGaps = Math.max(0, colCount - 1) * this._columnGap;
    const budget = Math.max(colCount * 2, totalWidth - totalGaps);

    const naturalWidths = this._columns.map(col => {
      if (col.width !== undefined) return Math.max(1, col.width);
      const cellMax = Math.max(
        visibleWidth(col.header),
        ...this._rows.map(row => visibleWidth(String(row[col.key] ?? '')))
      );
      const minW = col.minWidth ?? 3;
      const maxW = col.maxWidth ?? Math.max(16, Math.floor(budget * 0.45));
      return Math.max(minW, Math.min(maxW, cellMax));
    });

    let currentSum = naturalWidths.reduce((acc, w) => acc + w, 0);
    if (currentSum < budget) {
      const flexIndices = this._columns
        .map((c, idx) => ((c.flex ?? (idx === 0 ? 1 : 0)) > 0 ? idx : -1))
        .filter(idx => idx >= 0);
      const targets = flexIndices.length > 0 ? flexIndices : [0];
      const extra = budget - currentSum;
      targets.forEach((tIdx, i) => {
        const add =
          i === targets.length - 1
            ? extra - Math.floor(extra / targets.length) * i
            : Math.floor(extra / targets.length);
        naturalWidths[tIdx] = (naturalWidths[tIdx] ?? 1) + add;
      });
    } else if (currentSum > budget) {
      while (currentSum > budget) {
        let widestIdx = -1;
        let widest = 3;
        for (let i = 0; i < naturalWidths.length; i++) {
          const minAllowed = this._columns[i]?.minWidth ?? 3;
          const w = naturalWidths[i] ?? 0;
          if (w > minAllowed && w >= widest) {
            widest = w;
            widestIdx = i;
          }
        }
        if (widestIdx === -1) break;
        naturalWidths[widestIdx] = (naturalWidths[widestIdx] ?? 4) - 1;
        currentSum -= 1;
      }
    }

    return naturalWidths;
  }

  protected buildChartContent(width: number, height: number): string {
    if (this._columns.length === 0) {
      return wrapColorTag(this._emptyText, 'gray');
    }

    const colWidths = this._computeColumnWidths(width);
    const gapStr = ' '.repeat(this._columnGap);

    const headerCells = this._columns.map((col, idx) =>
      wrapColorTag(
        padTaggedText(col.header, colWidths[idx] ?? 4, col.align ?? 'left'),
        this._headerColor,
        true
      )
    );
    const separatorLine = wrapColorTag(
      colWidths.map(w => '─'.repeat(w)).join('─'.repeat(this._columnGap)),
      'gray'
    );

    const lines: string[] = [headerCells.join(gapStr)];
    const hasSep = height >= 3;
    if (hasSep) lines.push(separatorLine);

    if (this._rows.length === 0) {
      lines.push(wrapColorTag(this._emptyText, 'gray'));
      return lines.join('\n');
    }

    const bodyRowsBudget = Math.max(1, height - lines.length);
    if (this._selectedIndex < this._scrollTop) {
      this._scrollTop = this._selectedIndex;
    } else if (this._selectedIndex >= this._scrollTop + bodyRowsBudget) {
      this._scrollTop = this._selectedIndex - bodyRowsBudget + 1;
    }
    this._scrollTop = Math.max(
      0,
      Math.min(this._scrollTop, Math.max(0, this._rows.length - bodyRowsBudget))
    );

    const visibleSlice = this._rows.slice(
      this._scrollTop,
      this._scrollTop + bodyRowsBudget
    );

    visibleSlice.forEach((row, offset) => {
      const actualIdx = this._scrollTop + offset;
      const isSelected = this._interactive && actualIdx === this._selectedIndex;

      const rowText = this._columns
        .map((col, cIdx) => {
          const raw = String(row[col.key] ?? '');
          const cellVal = isSelected ? stripBlessedTags(raw) : raw;
          return padTaggedText(
            cellVal,
            colWidths[cIdx] ?? 4,
            col.align ?? 'left'
          );
        })
        .join(gapStr);

      if (isSelected) {
        lines.push(
          `{inverse}{bold}${padTaggedText(rowText, width, 'left')}{/bold}{/inverse}`
        );
      } else {
        lines.push(rowText);
      }
    });

    return lines.join('\n');
  }
}

function datagrid(options?: DataGridOptions): DataGrid {
  return new DataGrid(options);
}

datagrid.DataGrid = DataGrid;

export default datagrid;
