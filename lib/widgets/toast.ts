/**
 * toast.ts - non-blocking stacked corner notifications with TrueColor severity accents and auto-dismiss timers.
 */

import boxFactory from './box.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { stringDisplayWidth } from '../unicode.js';

const Box = boxFactory.Box;

export type ToastVariant = 'info' | 'success' | 'warning' | 'danger';
export type ToastCorner =
  | 'top-right'
  | 'bottom-right'
  | 'top-left'
  | 'bottom-left';

export interface ToastItemOptions {
  id?: string;
  title?: string;
  message: string;
  variant?: ToastVariant;
  durationMs?: number;
}

export interface ToastManagerOptions {
  screen?: any;
  parent?: any;
  corner?: ToastCorner;
  maxVisible?: number;
  width?: number;
  defaultDurationMs?: number;
}

interface ActiveToast {
  id: string;
  options: Required<Pick<ToastItemOptions, 'message' | 'variant'>> &
    ToastItemOptions;
  box: any;
  timer?: ReturnType<typeof setTimeout>;
}

const VARIANT_ICONS: Record<ToastVariant, string> = {
  info: 'ℹ',
  success: '✓',
  warning: '⚠',
  danger: '✕',
};

function variantAccent(theme: Theme, variant: ToastVariant): string {
  if (variant === 'success') return theme.success;
  if (variant === 'warning') return theme.warning;
  if (variant === 'danger') return theme.danger;
  return theme.info;
}

let nextToastSeq = 1;

export class ToastManager {
  readonly screen: any;
  corner: ToastCorner;
  maxVisible: number;
  toastWidth: number;
  defaultDurationMs: number;
  private items: ActiveToast[] = [];

  constructor(options: ToastManagerOptions = {}) {
    this.screen = options.screen || options.parent?.screen || options.parent;
    this.corner = options.corner ?? 'top-right';
    this.maxVisible = options.maxVisible ?? 4;
    this.toastWidth = options.width ?? 38;
    this.defaultDurationMs = options.defaultDurationMs ?? 3200;

    if (this.screen && typeof this.screen.on === 'function') {
      this.screen.on('resize', () => this.relayout());
      this.screen.once('destroy', () => this.clear());
    }
  }

  show(input: string | ToastItemOptions): string {
    const opts: ToastItemOptions =
      typeof input === 'string' ? { message: input } : input;
    const id = opts.id || `toast-${nextToastSeq++}`;
    const variant = opts.variant ?? 'info';
    const durationMs = opts.durationMs ?? this.defaultDurationMs;
    const theme = getScreenTheme(this.screen);
    const accent = variantAccent(theme, variant);
    const icon = VARIANT_ICONS[variant];

    const lines: string[] = [];
    if (opts.title) {
      lines.push(
        `{${accent}-fg}{bold}${icon} ${opts.title}{/bold}{/${accent}-fg}`
      );
      lines.push(`{${theme.text}-fg}${opts.message}{/${theme.text}-fg}`);
    } else {
      lines.push(
        `{${accent}-fg}{bold}${icon}{/bold}{/${accent}-fg} {${theme.text}-fg}${opts.message}{/${theme.text}-fg}`
      );
    }

    const contentWidth = Math.max(
      24,
      Math.min(
        this.toastWidth,
        Math.max(
          ...lines.map(l => stringDisplayWidth(l.replace(/\{[^}]*\}/g, '')) + 6)
        )
      )
    );
    const height = lines.length + 2;

    const toastBox = new Box({
      parent: this.screen,
      screen: this.screen,
      width: contentWidth,
      height,
      border: 'rounded',
      shadow: true,
      tags: true,
      clickable: true,
      mouse: true,
      padding: { left: 1, right: 1, top: 0, bottom: 0 },
      content: lines.join('\n'),
      style: {
        fg: theme.text,
        bg: theme.surfaceElevated,
        border: { fg: accent },
      },
    });

    toastBox.on('click', () => {
      this.dismiss(id);
    });

    const entry: ActiveToast = {
      id,
      options: { ...opts, message: opts.message, variant },
      box: toastBox,
    };

    if (durationMs > 0) {
      entry.timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      if (typeof entry.timer.unref === 'function') {
        entry.timer.unref();
      }
    }

    this.items.push(entry);
    while (this.items.length > this.maxVisible) {
      const oldest = this.items[0];
      this.dismiss(oldest.id, false);
    }

    this.relayout();
    this.screen?.requestRender?.();
    return id;
  }

  dismiss(id: string, triggerRender = true): boolean {
    const idx = this.items.findIndex(item => item.id === id);
    if (idx === -1) return false;
    const [removed] = this.items.splice(idx, 1);
    if (removed.timer) clearTimeout(removed.timer);
    if (removed.box && !removed.box.destroyed) {
      removed.box.destroy();
    }
    this.relayout();
    if (triggerRender) {
      this.screen?.requestRender?.();
    }
    return true;
  }

  clear(): void {
    for (const item of this.items) {
      if (item.timer) clearTimeout(item.timer);
      if (item.box && !item.box.destroyed) {
        item.box.destroy();
      }
    }
    this.items.length = 0;
    this.screen?.requestRender?.();
  }

  get activeCount(): number {
    return this.items.length;
  }

  private relayout(): void {
    const isTop = this.corner.startsWith('top');
    const isRight = this.corner.endsWith('right');
    let offset = 1;

    for (const item of this.items) {
      const b = item.box;
      const h = b.position.height || 3;
      if (isTop) {
        b.position.top = offset;
        b.position.bottom = undefined;
      } else {
        b.position.bottom = offset;
        b.position.top = undefined;
      }
      if (isRight) {
        b.position.right = 2;
        b.position.left = undefined;
      } else {
        b.position.left = 2;
        b.position.right = undefined;
      }
      delete b.lpos;
      b.setFront();
      offset += h + 1;
    }
  }
}

export function toast(
  screenOrOptions?: any,
  messageOrOptions?: string | ToastItemOptions
): any {
  // Factory signature 1: blessed.toast({ screen }) -> ToastManager
  if (
    messageOrOptions === undefined &&
    (!screenOrOptions || typeof screenOrOptions.render !== 'function')
  ) {
    return new ToastManager(screenOrOptions || {});
  }

  // Signature 2: toast(screen, 'Saved!') or toast(screen, { title, message, variant })
  const screen = screenOrOptions;
  if (!screen._toastManager) {
    screen._toastManager = new ToastManager({ screen });
  }
  return screen._toastManager.show(messageOrOptions!);
}
toast.ToastManager = ToastManager;

export default toast;
