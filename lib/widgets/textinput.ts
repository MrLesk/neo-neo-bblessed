/**
 * textinput.ts - 2027 grapheme-safe single-line TextInput widget with undo/redo, ghost completion, validation, and Bracketed Paste.
 */

import boxFactory from './box.js';
import { getScreenTheme } from '../themes.js';
import { graphemeWidth, segmentGraphemes } from '../unicode.js';

const Box = boxFactory.Box;

export interface TextInputOptions {
  value?: string;
  placeholder?: string;
  password?: boolean;
  maskChar?: string;
  ghostText?: string | ((value: string) => string | null | undefined);
  validator?: (value: string) => boolean | string;
  maxLength?: number;
  disabled?: boolean;
  [key: string]: any;
}

interface UndoEntry {
  value: string;
  cursor: number;
}

const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;

export class TextInput extends Box {
  type = 'textinput';
  value: string;
  placeholder: string;
  password: boolean;
  maskChar: string;
  ghostSource?: string | ((value: string) => string | null | undefined);
  validator?: (value: string) => boolean | string;
  maxLength?: number;
  disabled: boolean;
  cursor: number;
  scrollOffset = 0;
  isValid = true;
  errorMessage: string | null = null;

  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];

  constructor(options: TextInputOptions = {}) {
    const theme = getScreenTheme(options.screen || options.parent?.screen);
    super({
      height: options.height ?? (options.border === false ? 1 : 3),
      border:
        options.border === false ? undefined : (options.border ?? 'rounded'),
      tags: true,
      keys: true,
      mouse: true,
      clickable: true,
      keyable: true,
      input: true,
      wrap: false,
      ...options,
      style: {
        fg: theme.text,
        bg: theme.surface,
        border: { fg: theme.border },
        ...options.style,
      },
    });

    this.value = options.value ?? '';
    this.placeholder = options.placeholder ?? '';
    this.password = Boolean(options.password);
    this.maskChar = options.maskChar || '•';
    this.ghostSource = options.ghostText;
    this.validator = options.validator;
    this.maxLength = options.maxLength;
    this.disabled = Boolean(options.disabled);
    this.cursor = segmentGraphemes(this.value).length;

    this.runValidation();
    this.bindInputEvents();
    this.refreshDisplay();
  }

  private getGraphemes(): string[] {
    return segmentGraphemes(this.value);
  }

  private pushUndoSnapshot(): void {
    const last = this.undoStack[this.undoStack.length - 1];
    if (last && last.value === this.value && last.cursor === this.cursor) {
      return;
    }
    this.undoStack.push({ value: this.value, cursor: this.cursor });
    if (this.undoStack.length > 100) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
  }

  private runValidation(): void {
    if (!this.validator) {
      this.isValid = true;
      this.errorMessage = null;
      return;
    }
    const res = this.validator(this.value);
    if (res === true || res === '') {
      this.isValid = true;
      this.errorMessage = null;
    } else {
      this.isValid = false;
      this.errorMessage = typeof res === 'string' ? res : 'Invalid input';
    }
  }

  private resolveGhostSuffix(): string {
    if (this.password || !this.ghostSource) return '';
    const candidate =
      typeof this.ghostSource === 'function'
        ? this.ghostSource(this.value)
        : this.ghostSource;
    if (!candidate) return '';
    if (
      candidate.startsWith(this.value) &&
      candidate.length > this.value.length
    ) {
      return candidate.slice(this.value.length);
    }
    return '';
  }

  setValue(next: string, moveCursorToEnd = true): void {
    const clean = (next ?? '').replace(/[\r\n]/g, '');
    const graphemes = segmentGraphemes(clean);
    const capped =
      this.maxLength != null ? graphemes.slice(0, this.maxLength) : graphemes;
    const joined = capped.join('');
    const changed = joined !== this.value;
    this.value = joined;
    this.cursor = moveCursorToEnd
      ? capped.length
      : Math.max(0, Math.min(this.cursor, capped.length));
    this.runValidation();
    this.refreshDisplay();
    if (changed) {
      this.emit('change', this.value);
    }
  }

  getValue(): string {
    return this.value;
  }

  clear(): void {
    if (!this.value) return;
    this.pushUndoSnapshot();
    this.setValue('', true);
  }

  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push({ value: this.value, cursor: this.cursor });
    this.value = prev.value;
    this.cursor = prev.cursor;
    this.runValidation();
    this.refreshDisplay();
    this.emit('change', this.value);
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push({ value: this.value, cursor: this.cursor });
    this.value = next.value;
    this.cursor = next.cursor;
    this.runValidation();
    this.refreshDisplay();
    this.emit('change', this.value);
    return true;
  }

  insertText(rawText: string): void {
    if (this.disabled || !rawText) return;
    const sanitized = rawText.replace(/[\r\n\t]/g, ' ');
    if (!sanitized) return;

    const current = this.getGraphemes();
    const incoming = segmentGraphemes(sanitized);
    if (this.maxLength != null) {
      const budget = Math.max(0, this.maxLength - current.length);
      if (budget === 0) return;
      incoming.splice(budget);
    }
    if (incoming.length === 0) return;

    this.pushUndoSnapshot();
    current.splice(this.cursor, 0, ...incoming);
    this.value = current.join('');
    this.cursor += incoming.length;
    this.runValidation();
    this.refreshDisplay();
    this.emit('change', this.value);
  }

  private moveWordLeft(): void {
    const g = this.getGraphemes();
    let idx = this.cursor;
    while (idx > 0 && !WORD_CHAR_RE.test(g[idx - 1])) idx--;
    while (idx > 0 && WORD_CHAR_RE.test(g[idx - 1])) idx--;
    this.cursor = idx;
    this.refreshDisplay();
  }

  private moveWordRight(): void {
    const g = this.getGraphemes();
    let idx = this.cursor;
    while (idx < g.length && WORD_CHAR_RE.test(g[idx])) idx++;
    while (idx < g.length && !WORD_CHAR_RE.test(g[idx])) idx++;
    this.cursor = idx;
    this.refreshDisplay();
  }

  private deleteWordBackward(): void {
    if (this.cursor === 0) return;
    const g = this.getGraphemes();
    const end = this.cursor;
    let start = this.cursor;
    while (start > 0 && !WORD_CHAR_RE.test(g[start - 1])) start--;
    while (start > 0 && WORD_CHAR_RE.test(g[start - 1])) start--;
    this.pushUndoSnapshot();
    g.splice(start, end - start);
    this.value = g.join('');
    this.cursor = start;
    this.runValidation();
    this.refreshDisplay();
    this.emit('change', this.value);
  }

  private acceptGhostCompletion(): boolean {
    const ghost = this.resolveGhostSuffix();
    if (!ghost) return false;
    this.pushUndoSnapshot();
    this.setValue(this.value + ghost, true);
    this.emit('complete', this.value);
    return true;
  }

  private handleNavigationOrEditKey(key: any): boolean {
    const g = this.getGraphemes();
    const name = key?.name;
    const ctrl = Boolean(key?.ctrl);
    const meta = Boolean(key?.meta);
    const shift = Boolean(key?.shift);

    if (name === 'enter' || (name === 'return' && key?.sequence !== '\r')) {
      this.emit('submit', this.value);
      return true;
    }
    if (name === 'return') {
      return true;
    }
    if (name === 'escape') {
      this.emit('cancel', this.value);
      return true;
    }
    if (ctrl && !shift && name === 'z') {
      this.undo();
      return true;
    }
    if ((ctrl && name === 'y') || (ctrl && shift && name === 'z')) {
      this.redo();
      return true;
    }
    if ((meta || ctrl) && name === 'left') {
      this.moveWordLeft();
      return true;
    }
    if ((meta || ctrl) && name === 'right') {
      this.moveWordRight();
      return true;
    }
    if (meta && name === 'b') {
      this.moveWordLeft();
      return true;
    }
    if (meta && name === 'f') {
      this.moveWordRight();
      return true;
    }
    if (name === 'left' || (ctrl && name === 'b')) {
      if (this.cursor > 0) this.cursor--;
      this.refreshDisplay();
      return true;
    }
    if (name === 'right' || (ctrl && name === 'f')) {
      if (this.cursor < g.length) {
        this.cursor++;
        this.refreshDisplay();
      } else {
        this.acceptGhostCompletion();
      }
      return true;
    }
    if (name === 'tab' && !shift) {
      if (this.cursor === g.length && this.acceptGhostCompletion()) {
        return true;
      }
      return false;
    }
    if (name === 'home' || (ctrl && name === 'a')) {
      this.cursor = 0;
      this.refreshDisplay();
      return true;
    }
    if (name === 'end' || (ctrl && name === 'e')) {
      this.cursor = g.length;
      this.refreshDisplay();
      return true;
    }
    if ((ctrl && name === 'w') || (meta && name === 'backspace')) {
      this.deleteWordBackward();
      return true;
    }
    if (ctrl && name === 'u') {
      if (this.cursor > 0) {
        this.pushUndoSnapshot();
        g.splice(0, this.cursor);
        this.value = g.join('');
        this.cursor = 0;
        this.runValidation();
        this.refreshDisplay();
        this.emit('change', this.value);
      }
      return true;
    }
    if (ctrl && name === 'k') {
      if (this.cursor < g.length) {
        this.pushUndoSnapshot();
        g.splice(this.cursor);
        this.value = g.join('');
        this.runValidation();
        this.refreshDisplay();
        this.emit('change', this.value);
      }
      return true;
    }
    if (name === 'backspace') {
      if (this.cursor > 0) {
        this.pushUndoSnapshot();
        g.splice(this.cursor - 1, 1);
        this.value = g.join('');
        this.cursor--;
        this.runValidation();
        this.refreshDisplay();
        this.emit('change', this.value);
      }
      return true;
    }
    if (name === 'delete' || (ctrl && name === 'd')) {
      if (this.cursor < g.length) {
        this.pushUndoSnapshot();
        g.splice(this.cursor, 1);
        this.value = g.join('');
        this.runValidation();
        this.refreshDisplay();
        this.emit('change', this.value);
      }
      return true;
    }
    return false;
  }

  private bindInputEvents(): void {
    this.on('focus', () => {
      this.refreshDisplay();
      if (this.screen) this.screen.requestRender?.();
    });

    this.on('blur', () => {
      this.refreshDisplay();
      if (this.screen) this.screen.requestRender?.();
    });

    this.on('resize', () => {
      this.refreshDisplay();
    });

    this.on('paste', (text: string) => {
      if (this.disabled) return;
      this.insertText(text);
      if (this.screen) this.screen.requestRender?.();
    });

    this.on('click', (data: any) => {
      if (this.disabled) return;
      this.focus();
      if (this.lpos && typeof data?.x === 'number') {
        const relX = Math.max(0, data.x - this.lpos.xi - this.ileft);
        const g = this.getGraphemes();
        let col = 0;
        let targetIdx = this.scrollOffset;
        while (targetIdx < g.length) {
          const gw = this.password
            ? 1
            : Math.max(1, graphemeWidth(g[targetIdx]));
          if (col + gw > relX) break;
          col += gw;
          targetIdx++;
        }
        this.cursor = Math.min(g.length, targetIdx);
        this.refreshDisplay();
        if (this.screen) this.screen.requestRender?.();
      }
    });

    this.on('keypress', (ch: string, key: any) => {
      if (this.disabled) return;
      if (key?.name === 'linefeed') return;

      if (this.handleNavigationOrEditKey(key)) {
        if (this.screen) this.screen.requestRender?.();
        return;
      }

      if (ch && !key?.ctrl && !key?.meta && ch >= ' ' && ch !== '\x7f') {
        this.insertText(ch);
        if (this.screen) this.screen.requestRender?.();
      }
    });
  }

  applyTheme(theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.surface;
    this.refreshDisplay();
  }

  refreshDisplay(): void {
    const theme = getScreenTheme(this.screen);
    const isFocused = Boolean(this.screen && this.screen.focused === this);

    if (this.border && this.style.border) {
      if (!this.isValid) {
        this.style.border.fg = theme.danger;
      } else if (isFocused) {
        this.style.border.fg = theme.borderFocus;
      } else {
        this.style.border.fg = theme.border;
      }
    }

    let innerW = 24;
    if (!this.detached) {
      try {
        const w = this.width - this.iwidth;
        if (Number.isFinite(w) && w > 0) innerW = Math.max(2, w);
      } catch {
        // Fallback before screen attach
      }
    } else if (typeof this.options?.width === 'number') {
      innerW = Math.max(2, this.options.width - (this.border ? 2 : 0));
    }

    const rawGraphemes = this.getGraphemes();
    const displayGraphemes = this.password
      ? rawGraphemes.map(() => this.maskChar)
      : rawGraphemes;

    if (displayGraphemes.length === 0) {
      this.scrollOffset = 0;
      const ghost = this.resolveGhostSuffix();
      const hintText = ghost || this.placeholder;
      if (isFocused) {
        const firstHint = hintText ? segmentGraphemes(hintText) : [];
        const cursorGlyph = firstHint.length > 0 ? firstHint[0] : ' ';
        const restHint =
          firstHint.length > 1 ? firstHint.slice(1).join('') : '';
        this.setContent(
          `{${theme.accent}-bg}{${theme.bg}-fg}${this.escapeTagChars(cursorGlyph)}{/${theme.bg}-fg}{/${theme.accent}-bg}` +
            (restHint
              ? `{${theme.textMuted}-fg}${this.escapeTagChars(restHint)}{/${theme.textMuted}-fg}`
              : '')
        );
      } else if (hintText) {
        this.setContent(
          `{${theme.textMuted}-fg}${this.escapeTagChars(hintText)}{/${theme.textMuted}-fg}`
        );
      } else {
        this.setContent('');
      }
      return;
    }

    // Adjust scrollOffset so cursor remains inside viewport [scrollOffset .. visibleEnd]
    if (this.cursor < this.scrollOffset) {
      this.scrollOffset = this.cursor;
    }
    const maxCells = Math.max(1, innerW - 1);
    while (this.scrollOffset < this.cursor) {
      let spanCols = 0;
      for (let i = this.scrollOffset; i < this.cursor; i++) {
        spanCols += Math.max(1, graphemeWidth(displayGraphemes[i]));
      }
      if (spanCols <= maxCells) break;
      this.scrollOffset++;
    }

    let usedCols = 0;
    let rendered = '';
    const ghost =
      this.cursor === displayGraphemes.length ? this.resolveGhostSuffix() : '';
    const ghostGraphemes = ghost ? segmentGraphemes(ghost) : [];

    for (let i = this.scrollOffset; i < displayGraphemes.length; i++) {
      const g = displayGraphemes[i];
      const w = Math.max(1, graphemeWidth(g));
      if (usedCols + w > innerW) break;
      const escaped = this.escapeTagChars(g);
      if (isFocused && i === this.cursor) {
        rendered += `{${theme.accent}-bg}{${theme.bg}-fg}${escaped}{/${theme.bg}-fg}{/${theme.accent}-bg}`;
      } else {
        rendered += escaped;
      }
      usedCols += w;
    }

    if (
      isFocused &&
      this.cursor === displayGraphemes.length &&
      usedCols < innerW
    ) {
      const cursorChar =
        ghostGraphemes.length > 0
          ? this.escapeTagChars(ghostGraphemes[0])
          : ' ';
      rendered += `{${theme.accent}-bg}{${theme.bg}-fg}${cursorChar}{/${theme.bg}-fg}{/${theme.accent}-bg}`;
      usedCols += 1;
      if (ghostGraphemes.length > 1 && usedCols < innerW) {
        let rest = '';
        for (let k = 1; k < ghostGraphemes.length; k++) {
          const gw = Math.max(1, graphemeWidth(ghostGraphemes[k]));
          if (usedCols + gw > innerW) break;
          rest += this.escapeTagChars(ghostGraphemes[k]);
          usedCols += gw;
        }
        if (rest) {
          rendered += `{${theme.textMuted}-fg}${rest}{/${theme.textMuted}-fg}`;
        }
      }
    }

    this.setContent(rendered);
  }

  private escapeTagChars(str: string): string {
    return str.replace(/\{/g, '{open}').replace(/\}/g, '{close}');
  }
}

export function textinput(options?: TextInputOptions): TextInput {
  return new TextInput(options);
}
textinput.TextInput = TextInput;

export default textinput;
