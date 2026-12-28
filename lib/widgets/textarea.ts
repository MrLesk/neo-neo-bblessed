// @ts-nocheck
/**
 * textarea.js - textarea element for blessed
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * https://github.com/chjj/blessed
 */

/**
 * Modules
 */

import { segmentGraphemes } from '../unicode.js';
import inputFactory from './input.js';
const Input = inputFactory.Input;
import scrollableTextFactory from './scrollabletext.js';
const ScrollableText = scrollableTextFactory.ScrollableText;

var nextTick = global.setImmediate || process.nextTick.bind(process);
const specialKeys: Record<string, string> = {
  '\t': 'tab',
  '\x1b': 'escape',
  '\r': 'return',
  '\n': 'enter',
};

/**
 * Interfaces
 */

export interface TextareaOptions {
  scrollable?: boolean;
  value?: string;
  inputOnFocus?: boolean;
  keys?: boolean;
  ignoreKeys?: boolean | string[];
  vi?: boolean;
  mouse?: boolean;
  [key: string]: any;
}

export interface CursorPosition {
  x: number;
  y: number;
}

export interface KeyData {
  name: string;
  ctrl?: boolean;
  shift?: boolean;
  meta?: boolean;
}

interface MouseData {
  button?: string;
  x: number;
  y: number;
}

interface TextareaScreen {
  tabc: string;
  focused: any;
  program: {
    x: number;
    y: number;
    showCursor(): void;
    hideCursor(): void;
    cuf(n: number): void;
    cub(n: number): void;
    cud(n: number): void;
    cuu(n: number): void;
    cup(y: number, x: number): void;
  };
  grabKeys: boolean;
  fullUnicode: boolean;
  saveFocus(): void;
  restoreFocus(): void;
  rewindFocus(): void;
  render(): void;
  readEditor(options: { value: string }, callback: Function): any;
  _listenKeys(element: any): void;
}

interface TextareaCoords {
  xi: number;
  xl: number;
  yi: number;
  yl: number;
}

interface TextareaCLines {
  real: string[];
  fake: string[];
  rtof: number[];
  ftor: number[][];
  length: number;
}

interface TextareaInterface extends Input {
  type: string;
  screen: TextareaScreen;
  options: TextareaOptions;
  offsetY: number;
  offsetX: number;
  value: string;
  _value?: string;
  _reading?: boolean;
  _callback?: Function;
  _done?: Function;
  __listener?: Function;
  __done?: Function;
  __updateCursor: Function;
  lpos?: TextareaCoords;
  _clines: TextareaCLines;
  childBase?: number;
  iheight: number;
  itop: number;
  ileft: number;
  iwidth: number;
  width: number;

  // Methods
  getCursor(): CursorPosition;
  setCursor(x: number, y: number): void;
  moveCursor(x: number, y: number): void;
  _updateCursor(get?: boolean): void;
  input(callback?: Function): any;
  setInput(callback?: Function): any;
  readInput(callback?: Function): any;
  _listener(ch: string, key: KeyData): void;
  _typeScroll(): void;
  getValue(): string;
  setValue(value?: string): void;
  clearInput(): any;
  clearValue(): any;
  submit(): any;
  cancel(): any;
  render(): any;
  editor(callback?: Function): any;
  setEditor(callback?: Function): any;
  readEditor(callback?: Function): any;
  _render(): any;
  _getCoords(): TextareaCoords | null;
  strWidth(str: string): number;
  setContent(content: string): void;
  setScroll(offset: number): void;
  emit(event: string, ...args: any[]): any;
  on(event: string, listener: Function): void;
  removeListener(event: string, listener: Function): void;
  focus(): void;
}

/**
 * Textarea - Modern ES6 Class
 */

class Textarea extends ScrollableText {
  type = 'textarea';
  ignoreKeys: string[];
  // Keep the edit position in the original string. Rows and cells are a
  // projection that can change when a line wraps or the terminal resizes.
  protected caret: number;
  offsetY: number;
  offsetX: number;
  value: string;
  _value?: string;
  _reading?: boolean;
  _callback?: Function;
  _done?: Function;
  __listener?: Function;
  __done?: Function;
  __updateCursor: Function;

  constructor(options?: TextareaOptions) {
    // Handle malformed options gracefully
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      options = {};
    }

    // Textarea gets scrollability through ScrollableText inheritance

    super(options);

    this.screen._listenKeys(this);

    this.offsetY = 0;
    this.offsetX = 0;

    this.value = options.value || '';
    this.caret = this.value.length;
    this.ignoreKeys = Array.isArray(options.ignoreKeys)
      ? options.ignoreKeys
      : [];

    // Defer binding until after constructor completes to ensure method is available
    setImmediate(() => {
      if (typeof this._updateCursor === 'function') {
        this.__updateCursor = this._updateCursor.bind(this);
        this.on('resize', () => this.positionCursor(this.caret));
        this.on('move', this.__updateCursor);
      }
    });

    if (options.inputOnFocus) {
      this.on('focus', this.readInput.bind(this, null));
    }

    if (!options.inputOnFocus && options.keys) {
      this.on('keypress', (ch: string, key: KeyData) => {
        if (this._reading) return;
        if (key.name === 'enter' || (options.vi && key.name === 'i')) {
          return this.readInput();
        }
        if (key.name === 'e') {
          return this.readEditor();
        }
      });
    }

    if (options.mouse) {
      this.on('click', (data: MouseData) => {
        if (this._reading) return;
        if (data.button !== 'right') return;
        this.readEditor();
      });
    }
  }

  getCursor(): CursorPosition {
    return { x: this.offsetX, y: this.offsetY };
  }

  // The public cursor uses negative cell offsets from the end of a
  // wrapped row. A real line break consumes a character, a wrap does not.
  setCursor(x: number, y: number): void {
    const rows = this._clines;
    const row = rows.length - 1 + y;
    if (row < 0 || row >= rows.length) return;
    const line = rows.rtof[row];
    const lines = this.value.split('\n');
    const start = lines.slice(0, line).join('\n').length + (line ? 1 : 0);
    let column = x;
    for (let i = rows.ftor[line][0]; i <= row; i++) {
      column += this.strWidth(rows[i]);
    }

    this.offsetX = x;
    this.offsetY = y;
    this.placeCaret(lines[line], start, column);
  }

  // Cells on screen can represent more than one code unit in the value.
  protected placeCaret(text: string, start: number, column: number): void {
    this.caret = start;
    for (const char of segmentGraphemes(text)) {
      const width = this.inputWidth(char);
      if (width > column) break;
      column -= width;
      this.caret += char.length;
    }
    this.offsetX -= column;
  }

  moveCursor(x: number, y: number): void {
    const rows = this._clines;
    const row = rows.length - 1 + y;
    if (row < 0 || row >= rows.length) return;
    const width = this.strWidth(rows[row]);
    if (this.offsetY !== y) {
      const previous = rows[rows.length - 1 + this.offsetY];
      const column = this.strWidth(previous) + this.offsetX;
      x = Math.min(0, column - width);
    }
    if (x > 0 || x < -width) return;
    this.setCursor(x, y);
    this._typeScroll();
    this._updateCursor(true);
    this.screen.render();
  }

  _updateCursor(get?: boolean): void {
    if (this.screen.focused !== this) {
      return;
    }

    var lpos = get ? this.lpos : this._getCoords();

    if (!lpos) return;

    const currentLine = this._clines.length - 1 + this.offsetY;
    var currentText = this._clines[currentLine],
      program = this.screen.program,
      line,
      cx,
      cy;

    line = Math.min(
      currentLine - (this.childBase || 0),
      lpos.yl - lpos.yi - this.iheight - 1
    );

    // When calling clearValue() on a full textarea with a border, the first
    // argument in the above Math.min call ends up being -2. Make sure we stay
    // positive.
    line = Math.max(0, line);

    cy = lpos.yi + this.itop + line;
    cx = this.offsetX + lpos.xi + this.ileft + this.strWidth(currentText);

    // XXX Not sure, but this may still sometimes
    // cause problems when leaving editor.
    if (cy === program.y && cx === program.x) {
      return;
    }

    if (cy === program.y) {
      if (cx > program.x) {
        program.cuf(cx - program.x);
      } else if (cx < program.x) {
        program.cub(program.x - cx);
      }
    } else if (cx === program.x) {
      if (cy > program.y) {
        program.cud(cy - program.y);
      } else if (cy < program.y) {
        program.cuu(program.y - cy);
      }
    } else {
      program.cup(cy, cx);
    }
  }

  input(callback?: Function): any {
    return this.readInput(callback);
  }

  setInput(callback?: Function): any {
    return this.readInput(callback);
  }

  readInput(callback?: Function): any {
    var focused = this.screen.focused === this;

    if (this._reading) return;
    this._reading = true;

    this._callback = callback;

    if (!focused) {
      this.screen.saveFocus();
      this.focus();
    }

    this.screen.grabKeys = true;

    this._updateCursor();
    this.screen.program.showCursor();
    //this.screen.program.sgr('normal');

    this._done = (err?: any, value?: string) => {
      if (!this._reading) return;

      if ((this._done as any).done) return;
      (this._done as any).done = true;

      this._reading = false;

      delete this._callback;
      delete this._done;

      this.removeListener('keypress', this.__listener);
      delete this.__listener;

      this.removeListener('blur', this.__done);
      delete this.__done;

      this.screen.program.hideCursor();
      this.screen.grabKeys = false;

      if (!focused) {
        this.screen.restoreFocus();
      }

      if (this.options.inputOnFocus) {
        this.screen.rewindFocus();
      }

      // Ugly
      if (err === 'stop') return;

      if (err) {
        this.emit('error', err);
      } else if (value != null) {
        this.emit('submit', value);
      } else {
        this.emit('cancel', value);
      }
      this.emit('action', value);

      if (!callback) return;

      return err ? callback(err) : callback(null, value);
    };

    // Put this in a nextTick so the current
    // key event doesn't trigger any keys input.
    nextTick(() => {
      this.__listener = this._listener.bind(this);
      this.on('keypress', this.__listener);
    });

    this.__done = this._done.bind(this, null, null);
    this.on('blur', this.__done);
  }

  protected inputWidth(text: string): number {
    return this.strWidth(text.replace(/\t/g, this.screen.tabc));
  }

  // Textarea reserves a cell for the cursor and wraps long lines. Use the
  // renderer's row map rather than predicting how new text will wrap.
  protected positionCursor(index: number): void {
    this.caret = index;
    if (this.content !== this.value) this.setContent(this.value);
    const rows = this._clines;
    if (this.detached || !rows) return;
    const suffix = this.value.slice(index).split('\n');
    const wrapped = rows.ftor[rows.fake.length - suffix.length];
    let row = wrapped[wrapped.length - 1];
    let cells = this.inputWidth(suffix[0]);
    while (row > wrapped[0] && cells > this.strWidth(rows[row])) {
      cells -= this.strWidth(rows[row]);
      row--;
    }
    this.offsetX = 0 - cells;
    this.offsetY = row - rows.length + 1;
    this._typeScroll();
    this._updateCursor();
  }

  private replaceText(start: number, end: number, text: string): void {
    if (start === end && !text) return;
    const next = this.value.slice(0, start) + text + this.value.slice(end);
    this.value = this._value = next;
    this.positionCursor(start + text.length);
    this.emit('change', this.value);
    this.screen.render();
  }

  _listener(ch: string, key: KeyData): void {
    if (
      this.ignoreKeys.includes(key.name) ||
      this.ignoreKeys.includes(specialKeys[ch])
    )
      return;
    this.handleKey(ch, key);
  }

  protected handleKey(ch: string, key: KeyData): void {
    if (key.name === 'return') return;
    if (key.name === 'escape') return this._done(null, null);
    if (this.options.keys && key.ctrl && key.name === 'e') {
      return this.readEditor();
    }

    const { x, y } = this.getCursor();
    switch (key.name) {
      case 'up':
        return this.moveCursor(x, y - 1);
      case 'down':
        return this.moveCursor(x, y + 1);
      case 'home':
        return this.moveCursor(-this.strWidth(this._clines.at(y - 1)), y);
      case 'end':
        return this.moveCursor(0, y);
      case 'enter':
        ch = '\n';
        break;
    }

    const index = this.caret;
    if (key.name === 'backspace' || key.name === 'left') {
      const before = segmentGraphemes(this.value.slice(0, index)).pop() ?? '';
      const start = index - before.length;
      if (key.name === 'backspace') return this.replaceText(start, index, '');
      this.positionCursor(start);
      this.screen.render();
      return;
    }
    if (key.name === 'delete' || key.name === 'right') {
      const after = segmentGraphemes(this.value.slice(index))[0] ?? '';
      const end = index + after.length;
      if (key.name === 'delete') return this.replaceText(index, end, '');
      this.positionCursor(end);
      this.screen.render();
      return;
    }
    if (key.ctrl && key.name === 'w') {
      let start = index;
      while (start && /\s/.test(this.value[start - 1])) start--;
      while (start && !/\s/.test(this.value[start - 1])) start--;
      return this.replaceText(start, index, '');
    }
    if (ch && !/^[\x00-\x08\x0b-\x1f\x7f]$/.test(ch)) {
      this.replaceText(index, index, ch);
    }
  }

  _typeScroll(): void {
    this.setScroll(this._clines.length - 1 + this.offsetY);
  }

  getValue(): string {
    return this.value;
  }

  setValue(value?: string): void {
    value ??= this.value;
    if (this._value === value) return;
    this.value = this._value = value;
    this.positionCursor(value.length);
  }

  clearInput(): any {
    return this.setValue('');
  }

  clearValue(): any {
    return this.setValue('');
  }

  submit(): any {
    if (!this.__listener) return;
    return this.__listener('\x1b', { name: 'escape' });
  }

  cancel(): any {
    if (!this.__listener) return;
    return this.__listener('\x1b', { name: 'escape' });
  }

  render(): any {
    this.setValue();
    return this._render();
  }

  editor(callback?: Function): any {
    return this.readEditor(callback);
  }

  setEditor(callback?: Function): any {
    return this.readEditor(callback);
  }

  readEditor(callback?: Function): any {
    if (this._reading) {
      var _cb = this._callback,
        cb = callback;

      this._done('stop');

      callback = function (err?: any, value?: string) {
        if (_cb) _cb(err, value);
        if (cb) cb(err, value);
      };
    }

    if (!callback) {
      callback = function () {};
    }

    return this.screen.readEditor(
      { value: this.value },
      (err?: any, value?: string) => {
        if (err) {
          if (err.message === 'Unsuccessful.') {
            this.screen.render();
            return this.readInput(callback);
          }
          this.screen.render();
          this.readInput(callback);
          return callback(err);
        }
        this.setValue(value);
        this.screen.render();
        return callback(null, value);
      }
    );
  }
}

/**
 * Factory function for backward compatibility
 */
function textarea(options?: TextareaOptions): TextareaInterface {
  return new Textarea(options) as TextareaInterface;
}

// Attach the class as a property for direct access
textarea.Textarea = Textarea;

/**
 * Expose
 */

export default textarea;
