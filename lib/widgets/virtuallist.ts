/**
 * virtuallist.ts - O(viewport) VirtualList capable of scrolling 100,000+ rows at 60fps without per-item widget nodes.
 */

import boxFactory from './box.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { sliceByDisplayWidth } from '../unicode.js';

const Box = boxFactory.Box;

export interface VirtualListRenderState {
  selected: boolean;
  focused: boolean;
  width: number;
}

export interface VirtualListOptions<T = any> {
  items?: T[];
  selectedIndex?: number;
  renderItem?: (
    item: T,
    index: number,
    state: VirtualListRenderState
  ) => string;
  showScrollbar?: boolean;
  emptyText?: string;
  [key: string]: any;
}

export class VirtualList<T = any> extends Box {
  type = 'virtuallist';
  items: T[] = [];
  selectedIndex = 0;
  scrollTop = 0;
  showScrollbar: boolean;
  emptyText: string;
  renderItemFn?: (
    item: T,
    index: number,
    state: VirtualListRenderState
  ) => string;

  constructor(options: VirtualListOptions<T> = {}) {
    const theme = getScreenTheme(options.screen || options.parent?.screen);
    super({
      tags: true,
      keys: true,
      mouse: true,
      keyable: true,
      clickable: true,
      wrap: false,
      ...options,
      style: {
        fg: theme.text,
        bg: theme.surface,
        border: { fg: theme.border },
        ...options.style,
      },
    });

    this.items = Array.isArray(options.items) ? options.items : [];
    this.selectedIndex = Math.max(
      0,
      Math.min(Math.max(0, this.items.length - 1), options.selectedIndex ?? 0)
    );
    this.renderItemFn = options.renderItem;
    this.showScrollbar = options.showScrollbar !== false;
    this.emptyText = options.emptyText ?? 'No items';

    this.bindVirtualEvents();
  }

  setItems(items: T[], preserveSelection = true): void {
    this.items = Array.isArray(items) ? items : [];
    if (!preserveSelection) {
      this.selectedIndex = 0;
      this.scrollTop = 0;
    } else if (this.selectedIndex >= this.items.length) {
      this.selectedIndex = Math.max(0, this.items.length - 1);
    }
    this.ensureSelectedVisible();
    this.screen?.requestRender?.();
  }

  get selectedItem(): T | undefined {
    return this.items[this.selectedIndex];
  }

  private getViewportSize(): { width: number; height: number } {
    let w = 40;
    let h = 10;
    if (!this.detached) {
      try {
        const cw = this.width - this.iwidth;
        const ch = this.height - this.iheight;
        if (Number.isFinite(cw) && cw > 0) w = cw;
        if (Number.isFinite(ch) && ch > 0) h = ch;
      } catch {
        // Fallback dimensions
      }
    } else {
      if (typeof this.options?.width === 'number') {
        w = Math.max(2, this.options.width - (this.border ? 2 : 0));
      }
      if (typeof this.options?.height === 'number') {
        h = Math.max(1, this.options.height - (this.border ? 2 : 0));
      }
    }
    return { width: Math.max(2, w), height: Math.max(1, h) };
  }

  scrollToIndex(index: number): void {
    if (this.items.length === 0) {
      this.selectedIndex = 0;
      this.scrollTop = 0;
      return;
    }
    const clamped = Math.max(0, Math.min(this.items.length - 1, index));
    const changed = clamped !== this.selectedIndex;
    this.selectedIndex = clamped;
    this.ensureSelectedVisible();
    if (changed) {
      this.emit(
        'highlight',
        this.items[this.selectedIndex],
        this.selectedIndex
      );
    }
    this.screen?.requestRender?.();
  }

  private ensureSelectedVisible(): void {
    const { height } = this.getViewportSize();
    if (this.selectedIndex < this.scrollTop) {
      this.scrollTop = this.selectedIndex;
    } else if (this.selectedIndex >= this.scrollTop + height) {
      this.scrollTop = this.selectedIndex - height + 1;
    }
    const maxScroll = Math.max(0, this.items.length - height);
    this.scrollTop = Math.max(0, Math.min(maxScroll, this.scrollTop));
  }

  private bindVirtualEvents(): void {
    this.on('prerender', () => {
      this.rebuildViewportContent();
    });

    this.on('focus', () => {
      const theme = getScreenTheme(this.screen);
      if (this.border && this.style.border) {
        this.style.border.fg = theme.borderFocus;
      }
      this.screen?.requestRender?.();
    });

    this.on('blur', () => {
      const theme = getScreenTheme(this.screen);
      if (this.border && this.style.border) {
        this.style.border.fg = theme.border;
      }
      this.screen?.requestRender?.();
    });

    this.on('wheelup', () => {
      this.scrollTop = Math.max(0, this.scrollTop - 3);
      this.screen?.requestRender?.();
    });

    this.on('wheeldown', () => {
      const { height } = this.getViewportSize();
      const maxScroll = Math.max(0, this.items.length - height);
      this.scrollTop = Math.min(maxScroll, this.scrollTop + 3);
      this.screen?.requestRender?.();
    });

    this.on('click', (data: any) => {
      this.focus();
      if (!this.lpos || typeof data?.y !== 'number') return;
      const relY = data.y - this.lpos.yi - this.itop;
      const idx = this.scrollTop + relY;
      if (idx >= 0 && idx < this.items.length) {
        this.scrollToIndex(idx);
        this.emit('select', this.items[idx], idx);
      }
    });

    this.on('keypress', (_ch: string, key: any) => {
      const name = key?.name;
      const { height } = this.getViewportSize();

      if (name === 'up' || name === 'k') {
        this.scrollToIndex(this.selectedIndex - 1);
      } else if (name === 'down' || name === 'j') {
        this.scrollToIndex(this.selectedIndex + 1);
      } else if (name === 'pageup' || (key?.ctrl && name === 'u')) {
        this.scrollToIndex(this.selectedIndex - Math.max(1, height - 1));
      } else if (name === 'pagedown' || (key?.ctrl && name === 'd')) {
        this.scrollToIndex(this.selectedIndex + Math.max(1, height - 1));
      } else if (name === 'home' || (!key?.shift && name === 'g')) {
        this.scrollToIndex(0);
      } else if (name === 'end' || (key?.shift && name === 'g')) {
        this.scrollToIndex(this.items.length - 1);
      } else if (name === 'return' || name === 'enter') {
        if (this.items.length > 0) {
          this.emit(
            'select',
            this.items[this.selectedIndex],
            this.selectedIndex
          );
        }
      }
    });
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.surface;
    if (this.border && this.style.border) {
      this.style.border.fg =
        this.screen?.focused === this ? theme.borderFocus : theme.border;
    }
  }

  private formatDefaultRow(
    item: T,
    selected: boolean,
    isFocused: boolean,
    rowWidth: number,
    theme: Theme
  ): string {
    const rawLabel =
      typeof item === 'string' ? item : ((item as any)?.label ?? String(item));
    const prefix = selected ? '▸ ' : '  ';
    const { text: fitted, width: fittedWidth } = sliceByDisplayWidth(
      prefix + rawLabel,
      rowWidth
    );
    const pad = ' '.repeat(Math.max(0, rowWidth - fittedWidth));
    const escaped = (fitted + pad)
      .replace(/\{/g, '{open}')
      .replace(/\}/g, '{close}');
    if (!selected) return escaped;
    const bg = isFocused ? theme.selectionBg : theme.surfaceElevated;
    const fg = isFocused ? theme.selectionFg : theme.text;
    return `{${bg}-bg}{${fg}-fg}${escaped}{/${fg}-fg}{/${bg}-bg}`;
  }

  private rebuildViewportContent(): void {
    const theme = getScreenTheme(this.screen);
    const { width, height } = this.getViewportSize();
    const isFocused = Boolean(this.screen && this.screen.focused === this);

    if (this.items.length === 0) {
      this.setContent(`{${theme.textMuted}-fg}${this.emptyText}{/}`);
      return;
    }

    this.ensureSelectedVisible();

    const needsBar = this.showScrollbar && this.items.length > height;
    const rowWidth = Math.max(1, needsBar ? width - 1 : width);

    const maxScroll = Math.max(1, this.items.length - height);
    const thumbSize = Math.max(
      1,
      Math.round((height * height) / this.items.length)
    );
    const thumbStart = Math.min(
      height - thumbSize,
      Math.round((this.scrollTop / maxScroll) * (height - thumbSize))
    );

    const lines: string[] = [];
    const endIdx = Math.min(this.items.length, this.scrollTop + height);

    for (let row = 0; row < height; row++) {
      const itemIdx = this.scrollTop + row;
      let rowStr = '';

      if (itemIdx < endIdx) {
        const item = this.items[itemIdx];
        const selected = itemIdx === this.selectedIndex;

        rowStr = this.renderItemFn
          ? this.renderItemFn(item, itemIdx, {
              selected,
              focused: isFocused,
              width: rowWidth,
            })
          : this.formatDefaultRow(item, selected, isFocused, rowWidth, theme);
      } else if (needsBar) {
        rowStr = ' '.repeat(rowWidth);
      }

      if (needsBar) {
        const inThumb = row >= thumbStart && row < thumbStart + thumbSize;
        const barGlyph = inThumb
          ? `{${theme.accent}-fg}┃{/${theme.accent}-fg}`
          : `{${theme.border}-fg}│{/${theme.border}-fg}`;
        rowStr += barGlyph;
      }

      if (itemIdx < endIdx || needsBar) {
        lines.push(rowStr);
      }
    }

    this.setContent(lines.join('\n'));
  }
}

export function virtuallist<T = any>(
  options?: VirtualListOptions<T>
): VirtualList<T> {
  return new VirtualList<T>(options);
}
virtuallist.VirtualList = VirtualList;

export default virtuallist;
