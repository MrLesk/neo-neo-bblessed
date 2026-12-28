// @ts-nocheck
/**
 * textbox.js - textbox element for blessed
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * https://github.com/chjj/blessed
 */

/**
 * Modules
 */

import { segmentGraphemes } from '../unicode.js';
import textareaFactory from './textarea.js';
const Textarea = textareaFactory.Textarea;

/**
 * Type definitions
 */

interface TextboxOptions {
  scrollable?: boolean;
  secret?: boolean;
  censor?: boolean;
  ignoreKeys?: boolean | string[];
  [key: string]: any;
}

interface TextboxKey {
  name: string;
}

interface TextboxScreen {
  tabc: string;
}

interface TextboxInterface extends Textarea {
  type: string;
  secret?: boolean;
  censor?: boolean;
  value: string;
  _value: string;
  width: number;
  iwidth: number;
  screen: TextboxScreen;
  __listener?: (ch: string, key: TextboxKey) => void;
  _listener: (ch: string, key: TextboxKey) => any;
  _done: (err: any, value?: string) => void;
  setContent(content: string): void;
  _updateCursor(): void;
  getCursor(): { x: number; y: number };
  setCursor(x: number, y: number): void;
  setValue(value?: string): void;
  submit(): any;
}

/**
 * Textbox - Modern ES6 Class
 */

class Textbox extends Textarea {
  type = 'textbox';
  private viewStart = 0;
  secret?: boolean;
  censor?: boolean;

  constructor(options?: TextboxOptions) {
    // Handle malformed options gracefully
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      options = {};
    }

    // Force scrollable to false for textbox (single-line input)
    options.scrollable = false;

    super(options);

    this.secret = options.secret;
    this.censor = options.censor;
  }

  protected handleKey(ch: string, key: TextboxKey): void {
    if (key.name === 'enter') return this.submit();
    if (key.name === 'home' || key.name === 'end') {
      this.positionCursor(key.name === 'home' ? 0 : this.value.length);
      this.screen.render();
      return;
    }
    super.handleKey(ch, key);
  }

  setValue(value?: string): void {
    value ??= this.value;
    if (this._value !== value) super.setValue(value.replace(/[\r\n]/g, ''));
  }

  setCursor(x: number, y: number): void {
    if (y !== 0 || this.secret) return;
    this.offsetX = x;
    const column = this.inputWidth(this.content) + x;
    this.placeCaret(this.value.slice(this.viewStart), this.viewStart, column);
  }

  protected inputWidth(text: string): number {
    return this.censor ? text.length : super.inputWidth(text);
  }

  // Keep the window stable while the caret is visible. When text shrinks,
  // use the spare cells to show more of the prefix.
  protected positionCursor(index: number): void {
    this.caret = index;
    if (this.secret) {
      this.setContent('');
      this._updateCursor();
      return;
    }

    let available = Math.max(0, this.width - this.iwidth - 1);
    const before = segmentGraphemes(this.value.slice(0, index));
    let start = index;
    let end = index;
    const extendLeft = (limit: number) => {
      while (start > limit && before.length) {
        const char = before.at(-1);
        const cells = this.inputWidth(char);
        if (cells > available) break;
        available -= cells;
        start -= char.length;
        before.pop();
      }
    };
    extendLeft(this.viewStart);
    for (const char of segmentGraphemes(this.value.slice(index))) {
      const cells = this.inputWidth(char);
      if (cells > available) break;
      available -= cells;
      end += char.length;
    }
    extendLeft(0);

    this.viewStart = start;
    const visible = this.censor
      ? '*'.repeat(end - start)
      : this.value.slice(start, end);
    if (this.content !== visible) this.setContent(visible);
    this.offsetX = 0 - this.inputWidth(this.value.slice(index, end));
    this._updateCursor();
  }

  submit(): any {
    if (!this._done) return;
    return this._done(null, this.value);
  }
}

/**
 * Factory function for backward compatibility
 */
function textbox(options?: TextboxOptions): TextboxInterface {
  return new Textbox(options) as TextboxInterface;
}

// Attach the class as a property for direct access
textbox.Textbox = Textbox;

/**
 * Expose
 */

export default textbox;
