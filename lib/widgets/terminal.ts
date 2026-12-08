/**
 * terminal.js - terminal element for blessed
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * https://github.com/chjj/blessed
 */

/**
 * Modules
 */

import boxFactory from './box.js';
const Box = boxFactory.Box;
import { createRequire } from 'module';
const _require: NodeJS.Require = (typeof require === 'function'
  ? require
  : createRequire(import.meta.url)) as unknown as NodeJS.Require;

function getXTerminal(): any {
  try {
    const xterm = _require('@xterm/headless');
    return (xterm && (xterm.Terminal || xterm.default?.Terminal)) || null;
  } catch {
    return null;
  }
}

function getSpawn() {
  try {
    const pty = _require('node-pty');
    // Support both default and named exports
    return (pty && (pty.spawn || pty.default?.spawn)) || null;
  } catch {
    return null;
  }
}
import { match } from '../colors.js';
import {
  DEFAULT_COLOR,
  type ColorChannel,
  internStyle,
} from '../style-attr.js';

/**
 * Type definitions
 */

import { TerminalOptions, TerminalInterface } from '../types/widgets';

/**
 * Terminal - Modern ES6 Class
 */

class Terminal extends Box {
  type = 'terminal';
  shell: string;
  args: string[];
  term: any;
  pty: any;
  _onData: ((...args: any[]) => void) | undefined;
  _rawAnsiBuffer = '';

  constructor(options?: TerminalOptions) {
    // Handle malformed options gracefully
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
      options = {};
    }

    super(options);

    this.shell = options.shell || process.env.SHELL || 'bash';
    this.args = options.args || [];

    this.bootstrap(options);
  }

  bootstrap(options: TerminalOptions) {
    var cols = 80;
    var rows = 24;

    if (this.width > 0 && this.height > 0) {
      cols = Math.max(this.width - this.iwidth, 1);
      rows = Math.max(this.height - this.iheight, 1);
    }

    const XTerminal = getXTerminal();
    if (!XTerminal) {
      this.term = null;
      this.setContent(
        '{yellow-fg}Optional peer dependency "@xterm/headless" is required for Terminal widget.{/yellow-fg}'
      );
      return;
    }

    this.term = new XTerminal({
      cols: cols,
      rows: rows,
      scrollback: 5000,
      allowProposedApi: true,
      // Enhanced color support configuration
      allowTransparency: true,
      drawBoldTextInBrightColors: true,
      // Enable all color modes for maximum compatibility
      minimumContrastRatio: 1,
      // Advanced features for better compatibility
      convertEol: false, // Don't convert \n to \r\n (preserves original formatting)
      disableStdin: false, // Allow input handling
      cursorBlink: options.cursorBlink || false,
      cursorStyle: 'block', // Default cursor style
      altClickMovesCursor: false, // Disable alt-click cursor movement for compatibility
      rightClickSelectsWord: false, // Disable right-click selection to avoid conflicts
      fastScrollModifier: 'none', // Disable fast scroll modifiers
      wordSeparator: ' ()[]{},"\':;', // Standard word separators
    });

    const spawn = getSpawn();
    if (spawn) {
      this.pty = spawn(this.shell, this.args, {
        cols: cols,
        rows: rows,
        cwd: process.env.HOME,
      });

      this.term.onData((d: any) => this.pty && this.pty.write(d));
    } else {
      this.pty = null as any;
    }

    // Store raw ANSI sequences with line tracking for tmux-like passthrough
    this._rawAnsiBuffer = '';

    if (this.pty && typeof this.pty.onData === 'function') {
      this.pty.onData((d: any) => {
        const data = d.toString();

        // Store raw ANSI data - keep it organized by recent output
        this._rawAnsiBuffer = data; // Only keep the most recent chunk for direct replay

        // Send to xterm.js for structural processing
        this.term.write(d);
      });
    }

    if (
      this.screen.program.input &&
      typeof this.screen.program.input.on === 'function'
    ) {
      this.screen.program.input.on(
        'data',
        (this._onData = (data: any) => {
          if (this.screen.focused === this) {
            this.term.input(data.toString());
          }
        })
      );
    }

    if (this.pty && typeof this.pty.onData === 'function') {
      this.pty.onData(() => {
        // Auto-scroll to bottom when new content arrives
        if (this.term && typeof this.term.scrollToBottom === 'function') {
          this.term.scrollToBottom();
        }
        setTimeout(() => this.screen.render(), 16);
      });
    }

    this.on('resize', () => {
      var cols = Math.max(this.width - this.iwidth, 1);
      var rows = Math.max(this.height - this.iheight, 1);
      this.term.resize(cols, rows);
      if (this.pty && typeof this.pty.resize === 'function') {
        this.pty.resize(cols, rows);
      }
    });

    this.once('render', () => {
      var actualCols = Math.max(this.width - this.iwidth, 1);
      var actualRows = Math.max(this.height - this.iheight, 1);
      if (actualCols !== cols || actualRows !== rows) {
        this.term.resize(actualCols, actualRows);
        if (this.pty && typeof this.pty.resize === 'function') {
          this.pty.resize(actualCols, actualRows);
        }
      }
    });

    this.on('destroy', () => this.kill());
  }

  extractColor(cell: any, type: 'foreground' | 'background'): number {
    // Check if it's default color first
    if (type === 'foreground' && cell.isFgDefault()) {
      return -1;
    }
    if (type === 'background' && cell.isBgDefault()) {
      return -1;
    }

    const color = type === 'foreground' ? cell.getFgColor() : cell.getBgColor();

    // Handle RGB colors (24-bit true color)
    if (type === 'foreground' ? cell.isFgRGB() : cell.isBgRGB()) {
      // For RGB mode, color is 0xRRGGBB
      const r = (color >> 16) & 0xff;
      const g = (color >> 8) & 0xff;
      const b = color & 0xff;

      // Use blessed's color matching to find closest terminal color
      return match(r, g, b);
    }

    // Handle 256-color palette mode
    if (type === 'foreground' ? cell.isFgPalette() : cell.isBgPalette()) {
      // In palette mode, color is directly the palette index (0-255)
      return color >= 0 && color <= 255 ? color : -1;
    }

    // Fallback for any other cases
    return -1;
  }

  render() {
    var ret = this._render();
    if (!ret) return;

    var xi = ret.xi + this.ileft;
    var xl = ret.xl - this.iright;
    var yi = ret.yi + this.itop;
    var yl = ret.yl - this.ibottom;

    xi = Math.max(xi, 0);
    xl = Math.min(xl, this.screen.width);
    yi = Math.max(yi, 0);
    yl = Math.min(yl, this.screen.height);

    if (xi >= xl || yi >= yl) return ret;

    if (!this.term) return ret;
    const buf = this.term.buffer.active;
    const viewportY = buf.viewportY || 0; // Get the current scroll position

    for (var y = yi; y < yl; y++) {
      var line = this.screen.lines[y];
      if (!line) continue;

      var bufferY = y - yi + viewportY; // Account for scroll position
      var bufferLine = buf.getLine(bufferY);
      if (!bufferLine) continue;

      for (var x = xi; x < xl; x++) {
        if (!line[x]) continue;

        var cellX = x - xi;
        var cell = bufferLine.getCell(cellX);
        if (!cell) continue;

        // Enhanced character handling for Unicode
        var chars = cell.getChars();
        if (!chars || chars === '') {
          chars = ' ';
        }
        line[x][1] = chars;

        let fg: ColorChannel = DEFAULT_COLOR;
        let bg: ColorChannel = DEFAULT_COLOR;

        if (!cell.isFgDefault()) {
          if (cell.isFgRGB()) {
            const c = cell.getFgColor();
            fg = {
              kind: 'rgb',
              r: (c >> 16) & 0xff,
              g: (c >> 8) & 0xff,
              b: c & 0xff,
            };
          } else if (cell.isFgPalette()) {
            fg = { kind: 'palette', index: cell.getFgColor() & 0xff };
          }
        }

        if (!cell.isBgDefault()) {
          if (cell.isBgRGB()) {
            const c = cell.getBgColor();
            bg = {
              kind: 'rgb',
              r: (c >> 16) & 0xff,
              g: (c >> 8) & 0xff,
              b: c & 0xff,
            };
          } else if (cell.isBgPalette()) {
            bg = { kind: 'palette', index: cell.getBgColor() & 0xff };
          }
        }

        line[x][0] = internStyle({
          fg,
          bg,
          bold: Boolean(cell.isBold()),
          dim: Boolean(cell.isDim()),
          italic: Boolean(cell.isItalic()),
          underline: cell.isUnderline() ? 'single' : false,
          blink: Boolean(cell.isBlink()),
          inverse: Boolean(cell.isInverse()),
          invisible: Boolean(cell.isInvisible()),
          strikethrough: Boolean(cell.isStrikethrough()),
        });
      }
      (line as any).dirty = true;
    }

    return ret;
  }

  write(data: string) {
    if (this.term) {
      this.term.write(data);
    }
  }

  scrollTo(line: number): void {
    if (this.term && typeof this.term.scrollToLine === 'function') {
      this.term.scrollToLine(line);
    }
  }

  scroll(offset: number): void {
    if (this.term && typeof this.term.scrollLines === 'function') {
      this.term.scrollLines(offset);
    }
  }

  scrollToTop(): void {
    if (this.term && typeof this.term.scrollToTop === 'function') {
      this.term.scrollToTop();
    }
  }

  scrollToBottom(): void {
    if (this.term && typeof this.term.scrollToBottom === 'function') {
      this.term.scrollToBottom();
    }
  }

  kill() {
    if (this.pty) this.pty.kill();
    if (this.term) this.term.dispose();
    if (
      this._onData &&
      this.screen.program.input &&
      typeof this.screen.program.input.removeListener === 'function'
    ) {
      this.screen.program.input.removeListener('data', this._onData);
    } else if (
      this._onData &&
      this.screen.program.input &&
      typeof this.screen.program.input.off === 'function'
    ) {
      this.screen.program.input.off('data', this._onData);
    }
  }
}

/**
 * Factory function for backward compatibility
 */
function terminal(options?: TerminalOptions): TerminalInterface {
  return new Terminal(options) as unknown as TerminalInterface;
}

// Attach the class as a property for direct access
terminal.Terminal = Terminal;

/**
 * Expose
 */

export default terminal;
