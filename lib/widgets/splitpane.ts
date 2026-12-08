/**
 * splitpane.ts - Resizable two-pane SplitPane container with mouse-drag divider, keyboard resizing, and collapse toggles.
 */

import boxFactory from './box.js';
import { getScreenTheme, type Theme } from '../themes.js';

const Box = boxFactory.Box;

export type SplitOrientation = 'horizontal' | 'vertical';

export interface SplitPaneOptions {
  orientation?: SplitOrientation;
  ratio?: number;
  fixedFirst?: number;
  minFirst?: number;
  minSecond?: number;
  showDivider?: boolean;
  first?: any;
  second?: any;
  [key: string]: any;
}

export class SplitPane extends Box {
  type = 'splitpane';
  orientation: SplitOrientation;
  ratio: number;
  fixedFirst?: number;
  minFirst: number;
  minSecond: number;
  showDivider: boolean;
  firstPane: any;
  secondPane: any;
  divider: any;
  collapsed: 'none' | 'first' | 'second' = 'none';
  private draggingDivider = false;

  constructor(options: SplitPaneOptions = {}) {
    const theme = getScreenTheme(options.screen || options.parent?.screen);
    super({
      ...options,
      style: {
        fg: theme.text,
        bg: theme.bg,
        ...options.style,
      },
    });

    this.orientation = options.orientation ?? 'horizontal';
    this.ratio = Math.max(0.05, Math.min(0.95, options.ratio ?? 0.5));
    this.fixedFirst = options.fixedFirst;
    this.minFirst = Math.max(1, options.minFirst ?? 8);
    this.minSecond = Math.max(1, options.minSecond ?? 8);
    this.showDivider = options.showDivider !== false;

    this.firstPane =
      options.first ||
      new Box({
        parent: this,
        tags: true,
        style: { fg: theme.text, bg: theme.bg },
      });
    if (this.firstPane.parent !== this) this.append(this.firstPane);

    this.divider = new Box({
      parent: this,
      clickable: true,
      mouse: true,
      tags: false,
      hidden: !this.showDivider,
      style: {
        fg: theme.border,
        bg: theme.bg,
      },
    });

    this.secondPane =
      options.second ||
      new Box({
        parent: this,
        tags: true,
        style: { fg: theme.text, bg: theme.bg },
      });
    if (this.secondPane.parent !== this) this.append(this.secondPane);

    this.bindDragAndKeyEvents();
  }

  private bindDragAndKeyEvents(): void {
    this.divider.on('mousedown', () => {
      this.draggingDivider = true;
      const theme = getScreenTheme(this.screen);
      this.divider.style.fg = theme.accent;
      this.screen?.requestRender?.();
    });

    this.onScreenEvent('mouse', (data: any) => {
      if (!this.draggingDivider) return;
      if (data.action === 'mouseup') {
        this.draggingDivider = false;
        const theme = getScreenTheme(this.screen);
        this.divider.style.fg = theme.border;
        this.screen?.requestRender?.();
        return;
      }
      if (data.action !== 'mousemove' && data.action !== 'mousedown') return;
      if (!this.lpos) return;

      const innerW = Math.max(1, this.lpos.xl - this.lpos.xi - this.iwidth);
      const innerH = Math.max(1, this.lpos.yl - this.lpos.yi - this.iheight);
      const divSize = this.showDivider ? 1 : 0;

      if (this.orientation === 'horizontal') {
        const relX = data.x - this.lpos.xi - this.ileft;
        const budget = Math.max(1, innerW - divSize);
        const clamped = Math.max(
          this.minFirst,
          Math.min(budget - this.minSecond, relX)
        );
        this.fixedFirst = undefined;
        this.ratio = clamped / budget;
      } else {
        const relY = data.y - this.lpos.yi - this.itop;
        const budget = Math.max(1, innerH - divSize);
        const clamped = Math.max(
          this.minFirst,
          Math.min(budget - this.minSecond, relY)
        );
        this.fixedFirst = undefined;
        this.ratio = clamped / budget;
      }

      this.collapsed = 'none';
      this.emit('split', this.ratio);
      this.screen?.requestRender?.();
    });
  }

  setRatio(nextRatio: number): void {
    this.fixedFirst = undefined;
    this.collapsed = 'none';
    this.ratio = Math.max(0.05, Math.min(0.95, nextRatio));
    this.emit('split', this.ratio);
    this.screen?.requestRender?.();
  }

  nudgeSplit(cells: number): void {
    const innerMain =
      this.orientation === 'horizontal'
        ? Math.max(1, this.width - this.iwidth - (this.showDivider ? 1 : 0))
        : Math.max(1, this.height - this.iheight - (this.showDivider ? 1 : 0));
    const curFirst =
      this.fixedFirst != null
        ? this.fixedFirst
        : Math.round(innerMain * this.ratio);
    const nextFirst = Math.max(
      this.minFirst,
      Math.min(innerMain - this.minSecond, curFirst + cells)
    );
    this.fixedFirst = undefined;
    this.collapsed = 'none';
    this.ratio = nextFirst / innerMain;
    this.emit('split', this.ratio);
    this.screen?.requestRender?.();
  }

  toggleCollapseFirst(): void {
    this.collapsed = this.collapsed === 'first' ? 'none' : 'first';
    this.screen?.requestRender?.();
  }

  toggleCollapseSecond(): void {
    this.collapsed = this.collapsed === 'second' ? 'none' : 'second';
    this.screen?.requestRender?.();
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.bg;
    this.divider.style.fg = theme.border;
    this.divider.style.bg = theme.bg;
  }

  private layoutPanes(innerW: number, innerH: number): void {
    const offsetX = this.screen && this.screen.autoPadding ? 0 : this.ileft;
    const offsetY = this.screen && this.screen.autoPadding ? 0 : this.itop;

    if (this.collapsed === 'first') {
      this.firstPane.hide();
      this.divider.hide();
      this.secondPane.show();
      this.assignRect(this.secondPane, offsetX, offsetY, innerW, innerH);
      return;
    }

    if (this.collapsed === 'second') {
      this.secondPane.hide();
      this.divider.hide();
      this.firstPane.show();
      this.assignRect(this.firstPane, offsetX, offsetY, innerW, innerH);
      return;
    }

    this.firstPane.show();
    this.secondPane.show();
    if (this.showDivider) this.divider.show();
    else this.divider.hide();

    const divSize = this.showDivider ? 1 : 0;

    if (this.orientation === 'horizontal') {
      const budget = Math.max(0, innerW - divSize);
      const desiredFirst =
        this.fixedFirst != null
          ? this.fixedFirst
          : Math.round(budget * this.ratio);
      const firstW =
        budget <= this.minFirst + this.minSecond
          ? Math.floor(budget / 2)
          : Math.max(
              this.minFirst,
              Math.min(budget - this.minSecond, desiredFirst)
            );
      const secondW = Math.max(0, budget - firstW);

      this.assignRect(this.firstPane, offsetX, offsetY, firstW, innerH);
      if (this.showDivider) {
        this.assignRect(this.divider, offsetX + firstW, offsetY, 1, innerH);
        this.divider.setContent(
          Array(Math.max(1, innerH)).fill('│').join('\n')
        );
      }
      this.assignRect(
        this.secondPane,
        offsetX + firstW + divSize,
        offsetY,
        secondW,
        innerH
      );
    } else {
      const budget = Math.max(0, innerH - divSize);
      const desiredFirst =
        this.fixedFirst != null
          ? this.fixedFirst
          : Math.round(budget * this.ratio);
      const firstH =
        budget <= this.minFirst + this.minSecond
          ? Math.floor(budget / 2)
          : Math.max(
              this.minFirst,
              Math.min(budget - this.minSecond, desiredFirst)
            );
      const secondH = Math.max(0, budget - firstH);

      this.assignRect(this.firstPane, offsetX, offsetY, innerW, firstH);
      if (this.showDivider) {
        this.assignRect(this.divider, offsetX, offsetY + firstH, innerW, 1);
        this.divider.setContent('─'.repeat(Math.max(1, innerW)));
      }
      this.assignRect(
        this.secondPane,
        offsetX,
        offsetY + firstH + divSize,
        innerW,
        secondH
      );
    }
  }

  private assignRect(
    el: any,
    left: number,
    top: number,
    width: number,
    height: number
  ): void {
    const resized =
      el.position.width !== width || el.position.height !== height;
    el.position.left = left;
    el.position.top = top;
    el.position.right = undefined;
    el.position.bottom = undefined;
    el.position.width = width;
    el.position.height = height;
    delete el.lpos;
    if (resized) {
      el.parseContent?.();
      el.emit('resize');
    }
  }

  render() {
    const coords = this._getCoords(true);
    if (!coords) {
      delete this.lpos;
      return;
    }
    const innerW = Math.max(0, coords.xl - coords.xi - this.iwidth);
    const innerH = Math.max(0, coords.yl - coords.yi - this.iheight);
    this.layoutPanes(innerW, innerH);
    return super.render();
  }
}

export function splitpane(options?: SplitPaneOptions): SplitPane {
  return new SplitPane(options);
}
splitpane.SplitPane = SplitPane;

export default splitpane;
