/**
 * modal.ts - TrueColor alpha-blended Modal dialog with focus-trap stack and Escape dismissal.
 */

import boxFactory from './box.js';
import { getScreenTheme, type Theme } from '../themes.js';

const Box = boxFactory.Box;

export interface ModalOptions {
  title?: string;
  footer?: string;
  modalWidth?: number | string;
  modalHeight?: number | string;
  closeOnEscape?: boolean;
  closeOnBackdropClick?: boolean;
  backdropAlpha?: boolean;
  [key: string]: any;
}

export class Modal extends Box {
  type = 'modal';
  card: any;
  footerBar: any;
  closeOnEscape: boolean;
  closeOnBackdropClick: boolean;
  private priorFocused: any = null;
  private screenKeyHandler: ((ch: string, key: any) => void) | null = null;

  constructor(options: ModalOptions = {}) {
    const screen = options.screen || options.parent?.screen;
    const theme = getScreenTheme(screen);
    const useScrim = options.backdropAlpha !== false;

    super({
      parent: options.parent || screen,
      screen,
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      hidden: options.hidden !== false,
      clickable: true,
      mouse: true,
      style: {
        bg: '#000000',
        transparent: useScrim,
      },
    });

    this.closeOnEscape = options.closeOnEscape !== false;
    this.closeOnBackdropClick = options.closeOnBackdropClick !== false;

    const titleLabel = options.title
      ? ` {bold}${options.title}{/bold} `
      : undefined;

    this.card = new Box({
      parent: this,
      top: options.top ?? 'center',
      left: options.left ?? 'center',
      width: options.modalWidth ?? options.width ?? '60%',
      height: options.modalHeight ?? options.height ?? '50%',
      border: options.border ?? 'rounded',
      shadow: options.shadow !== false,
      padding: options.padding ?? { left: 2, right: 2, top: 1, bottom: 1 },
      label: titleLabel,
      tags: true,
      keys: true,
      mouse: true,
      clickable: true,
      keyable: true,
      content: options.content ?? '',
      style: {
        fg: theme.text,
        bg: theme.surfaceElevated,
        border: { fg: theme.borderFocus },
        label: { fg: theme.accent },
        ...options.style,
      },
    });

    if (options.footer) {
      this.footerBar = new Box({
        parent: this.card,
        bottom: 0,
        left: 0,
        right: 0,
        height: 1,
        tags: true,
        content: `{${theme.textMuted}-fg}${options.footer}{/${theme.textMuted}-fg}`,
        style: {
          fg: theme.textMuted,
          bg: theme.surfaceElevated,
        },
      });
    }

    this.on('click', (data: any) => {
      if (!this.closeOnBackdropClick) return;
      const pos = this.card.lpos;
      if (
        pos &&
        data &&
        data.x >= pos.xi &&
        data.x < pos.xl &&
        data.y >= pos.yi &&
        data.y < pos.yl
      ) {
        return;
      }
      this.close();
    });

    this.on('destroy', () => {
      this.detachTrap();
    });
  }

  get isOpen(): boolean {
    return !this.hidden;
  }

  setTitle(title: string): void {
    this.card.setLabel(title ? ` {bold}${title}{/bold} ` : '');
  }

  setBody(content: string): void {
    this.card.setContent(content);
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.card.style.fg = theme.text;
    this.card.style.bg = theme.surfaceElevated;
    if (this.card.style.border) {
      this.card.style.border.fg = theme.borderFocus;
    }
    if (this.footerBar) {
      this.footerBar.style.fg = theme.textMuted;
      this.footerBar.style.bg = theme.surfaceElevated;
    }
  }

  private collectFocusableTargets(): any[] {
    const list: any[] = [];
    const visit = (node: any): void => {
      if (!node || node.hidden || node.detached) return;
      if (
        node !== this &&
        node !== this.card &&
        node.keyable &&
        !node.disabled
      ) {
        list.push(node);
      }
      if (Array.isArray(node.children)) {
        for (const c of node.children) visit(c);
      }
    };
    visit(this.card);
    return list.length > 0 ? list : [this.card];
  }

  cycleFocus(delta: 1 | -1): void {
    const targets = this.collectFocusableTargets();
    if (targets.length === 0) return;
    const cur = this.screen?.focused;
    const idx = targets.indexOf(cur);
    const nextIdx =
      idx === -1 ? 0 : (idx + delta + targets.length) % targets.length;
    targets[nextIdx].focus();
    this.screen?.requestRender?.();
  }

  private attachTrap(): void {
    if (!this.screen || this.screenKeyHandler) return;
    const stack: Modal[] = (this.screen._modalStack =
      this.screen._modalStack || []);
    if (!stack.includes(this)) {
      stack.push(this);
    }

    this.screenKeyHandler = (_ch: string, key: any) => {
      const topModal = stack[stack.length - 1];
      if (topModal !== this || this.hidden) return;

      if (key?.name === 'escape' && this.closeOnEscape) {
        this.close();
        return;
      }
      if (key?.name === 'tab') {
        this.cycleFocus(key.shift ? -1 : 1);
      }
    };

    this.screen.on('keypress', this.screenKeyHandler);
  }

  private detachTrap(): void {
    if (!this.screen) return;
    if (this.screenKeyHandler) {
      this.screen.removeListener('keypress', this.screenKeyHandler);
      this.screenKeyHandler = null;
    }
    const stack: Modal[] | undefined = this.screen._modalStack;
    if (Array.isArray(stack)) {
      const idx = stack.indexOf(this);
      if (idx !== -1) stack.splice(idx, 1);
    }
  }

  open(): this {
    if (!this.hidden) return this;
    this.priorFocused = this.screen?.focused ?? null;
    this.show();
    this.setFront();
    this.attachTrap();
    const targets = this.collectFocusableTargets();
    if (targets[0]) {
      targets[0].focus();
    }
    this.emit('open');
    this.screen?.requestRender?.();
    return this;
  }

  close(): this {
    if (this.hidden) return this;
    this.detachTrap();
    this.hide();
    if (
      this.priorFocused &&
      !this.priorFocused.detached &&
      !this.priorFocused.hidden &&
      typeof this.priorFocused.focus === 'function'
    ) {
      this.priorFocused.focus();
    }
    this.priorFocused = null;
    this.emit('close');
    this.screen?.requestRender?.();
    return this;
  }
}

export function modal(options?: ModalOptions): Modal {
  return new Modal(options);
}
modal.Modal = Modal;

export default modal;
