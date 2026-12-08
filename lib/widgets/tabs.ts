/**
 * tabs.ts - Interactive TrueColor Tabs bar + panel switcher with underline/pill variants, badges, mouse click, and keyboard navigation.
 */

import boxFactory from './box.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { stringDisplayWidth } from '../unicode.js';

const Box = boxFactory.Box;

export interface TabDefinition {
  id: string;
  label: string;
  badge?: string | number;
  content?: string;
  panel?: any;
}

export interface TabsOptions {
  tabs?: TabDefinition[];
  activeId?: string;
  variant?: 'underline' | 'pills';
  numberKeys?: boolean;
  [key: string]: any;
}

export class Tabs extends Box {
  type = 'tabs';
  tabItems: TabDefinition[] = [];
  activeIndex = 0;
  variant: 'underline' | 'pills';
  numberKeys: boolean;
  headerBar: any;
  bodyContainer: any;
  private tabHitRanges: Array<{ start: number; end: number; index: number }> =
    [];

  constructor(options: TabsOptions = {}) {
    const theme = getScreenTheme(options.screen || options.parent?.screen);
    super({
      keys: true,
      mouse: true,
      keyable: true,
      clickable: true,
      ...options,
      style: {
        fg: theme.text,
        bg: theme.bg,
        ...options.style,
      },
    });

    this.variant = options.variant ?? 'underline';
    this.numberKeys = options.numberKeys !== false;

    const headerHeight = this.variant === 'underline' ? 2 : 1;

    this.headerBar = new Box({
      parent: this,
      top: 0,
      left: 0,
      right: 0,
      height: headerHeight,
      tags: true,
      clickable: true,
      mouse: true,
      wrap: false,
      style: {
        fg: theme.text,
        bg: theme.surface,
      },
    });

    this.bodyContainer = new Box({
      parent: this,
      top: headerHeight,
      left: 0,
      right: 0,
      bottom: 0,
      tags: true,
      style: {
        fg: theme.text,
        bg: theme.bg,
      },
    });

    if (Array.isArray(options.tabs)) {
      this.setTabs(options.tabs, options.activeId);
    }

    this.bindTabEvents();
  }

  setTabs(tabs: TabDefinition[], activeId?: string): void {
    this.tabItems = tabs.map(t => {
      if (!t.panel) {
        t.panel = new Box({
          parent: this.bodyContainer,
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          tags: true,
          hidden: true,
          content: t.content ?? '',
          style: {
            fg: getScreenTheme(this.screen).text,
            bg: getScreenTheme(this.screen).bg,
          },
        });
      } else if (t.panel.parent !== this.bodyContainer) {
        this.bodyContainer.append(t.panel);
        t.panel.hide();
      }
      return t;
    });

    const foundIdx = activeId
      ? this.tabItems.findIndex(t => t.id === activeId)
      : 0;
    this.selectTab(foundIdx >= 0 ? foundIdx : 0, false);
  }

  get activeTab(): TabDefinition | undefined {
    return this.tabItems[this.activeIndex];
  }

  getPanel(idOrIndex: string | number): any {
    if (typeof idOrIndex === 'number') {
      return this.tabItems[idOrIndex]?.panel;
    }
    return this.tabItems.find(t => t.id === idOrIndex)?.panel;
  }

  selectTab(indexOrId: number | string, emitChange = true): void {
    if (this.tabItems.length === 0) return;
    const nextIdx =
      typeof indexOrId === 'number'
        ? Math.max(0, Math.min(this.tabItems.length - 1, indexOrId))
        : this.tabItems.findIndex(t => t.id === indexOrId);
    if (nextIdx < 0) return;

    const changed = nextIdx !== this.activeIndex;
    this.activeIndex = nextIdx;

    for (let i = 0; i < this.tabItems.length; i++) {
      const panel = this.tabItems[i].panel;
      if (!panel) continue;
      if (i === this.activeIndex) panel.show();
      else panel.hide();
    }

    this.renderHeader();
    if (changed && emitChange) {
      const current = this.tabItems[this.activeIndex];
      this.emit('change', current.id, this.activeIndex, current);
    }
    this.screen?.requestRender?.();
  }

  private bindTabEvents(): void {
    this.headerBar.on('click', (data: any) => {
      if (!this.headerBar.lpos || typeof data?.x !== 'number') return;
      const relX = data.x - this.headerBar.lpos.xi;
      for (const hit of this.tabHitRanges) {
        if (relX >= hit.start && relX < hit.end) {
          this.selectTab(hit.index);
          break;
        }
      }
    });

    this.on('keypress', (ch: string, key: any) => {
      if (key?.name === 'left' || key?.name === 'h') {
        if (this.tabItems.length > 0) {
          this.selectTab(
            (this.activeIndex - 1 + this.tabItems.length) % this.tabItems.length
          );
        }
        return;
      }
      if (key?.name === 'right' || key?.name === 'l') {
        if (this.tabItems.length > 0) {
          this.selectTab((this.activeIndex + 1) % this.tabItems.length);
        }
        return;
      }
      if (this.numberKeys && ch && ch >= '1' && ch <= '9') {
        const idx = parseInt(ch, 10) - 1;
        if (idx < this.tabItems.length) {
          this.selectTab(idx);
        }
      }
    });

    this.on('resize', () => {
      this.renderHeader();
    });
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.bg;
    this.headerBar.style.fg = theme.text;
    this.headerBar.style.bg = theme.surface;
    this.bodyContainer.style.fg = theme.text;
    this.bodyContainer.style.bg = theme.bg;
    this.renderHeader();
  }

  renderHeader(): void {
    const theme = getScreenTheme(this.screen);
    this.tabHitRanges = [];

    let totalW = 80;
    if (!this.detached) {
      try {
        const w = this.width - this.iwidth;
        if (Number.isFinite(w) && w > 4) totalW = w;
      } catch {
        // Fallback width
      }
    }

    let col = 1;
    let topRow = ' ';
    let bottomRow = `{${theme.border}-fg}─{/}`;

    for (let i = 0; i < this.tabItems.length; i++) {
      const tab = this.tabItems[i];
      const active = i === this.activeIndex;
      const badgeStr = tab.badge != null ? ` (${tab.badge})` : '';
      const plainLabel = ` ${tab.label}${badgeStr} `;
      const labelWidth = stringDisplayWidth(plainLabel);

      this.tabHitRanges.push({
        start: col,
        end: col + labelWidth,
        index: i,
      });

      if (this.variant === 'pills') {
        if (active) {
          topRow += `{${theme.accent}-bg}{${theme.bg}-fg}{bold}${plainLabel}{/bold}{/${theme.bg}-fg}{/${theme.accent}-bg} `;
        } else {
          topRow += `{${theme.surfaceAlt}-bg}{${theme.textMuted}-fg}${plainLabel}{/${theme.textMuted}-fg}{/${theme.surfaceAlt}-bg} `;
        }
      } else {
        if (active) {
          topRow += `{${theme.accent}-fg}{bold}${plainLabel}{/bold}{/${theme.accent}-fg} `;
          bottomRow += `{${theme.accent}-fg}${'━'.repeat(labelWidth)}{/${theme.accent}-fg}{${theme.border}-fg}─{/}`;
        } else {
          topRow += `{${theme.textMuted}-fg}${plainLabel}{/${theme.textMuted}-fg} `;
          bottomRow += `{${theme.border}-fg}${'─'.repeat(labelWidth + 1)}{/${theme.border}-fg}`;
        }
      }

      col += labelWidth + 1;
    }

    if (this.variant === 'underline') {
      const rem = Math.max(0, totalW - col);
      if (rem > 0) {
        bottomRow += `{${theme.border}-fg}${'─'.repeat(rem)}{/${theme.border}-fg}`;
      }
      this.headerBar.setContent(`${topRow}\n${bottomRow}`);
    } else {
      this.headerBar.setContent(topRow);
    }
  }
}

export function tabs(options?: TabsOptions): Tabs {
  return new Tabs(options);
}
tabs.Tabs = Tabs;

export default tabs;
