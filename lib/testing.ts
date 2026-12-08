/**
 * testing.ts - Headless deterministic TUI test harness for neo-neo-bblessed.
 */

import { PassThrough } from 'stream';
import Screen from './widgets/screen.js';
import { getStyleById, type CellStyle, type ColorDepth } from './style-attr.js';
import { segmentGraphemes } from './unicode.js';
import type { Theme } from './themes.js';

export interface TestScreenOptions {
  cols?: number;
  rows?: number;
  colorDepth?: ColorDepth;
  syncOutput?: boolean;
  fullUnicode?: boolean;
  bracketedPaste?: boolean;
  kittyKeyboard?: boolean;
  isTTY?: boolean;
  theme?: Theme;
  terminal?: string;
}

const KEY_SEQUENCES: Record<string, string> = {
  enter: '\r',
  return: '\r',
  escape: '\x1b',
  esc: '\x1b',
  tab: '\t',
  'shift+tab': '\x1b[Z',
  's-tab': '\x1b[Z',
  backspace: '\x7f',
  delete: '\x1b[3~',
  insert: '\x1b[2~',
  up: '\x1b[A',
  down: '\x1b[B',
  right: '\x1b[C',
  left: '\x1b[D',
  home: '\x1b[H',
  end: '\x1b[F',
  pageup: '\x1b[5~',
  pagedown: '\x1b[6~',
  space: ' ',
  'alt+left': '\x1b[1;3D',
  'alt+right': '\x1b[1;3C',
  'ctrl+left': '\x1b[1;5D',
  'ctrl+right': '\x1b[1;5C',
  'alt+backspace': '\x1b\x7f',
  f1: '\x1bOP',
  f2: '\x1bOQ',
  f3: '\x1bOR',
  f4: '\x1bOS',
  f5: '\x1b[15~',
  f6: '\x1b[17~',
  f7: '\x1b[18~',
  f8: '\x1b[19~',
  f9: '\x1b[20~',
  f10: '\x1b[21~',
  f11: '\x1b[23~',
  f12: '\x1b[24~',
};

function resolveKeySequence(spec: string): string {
  const lower = spec.toLowerCase();
  if (KEY_SEQUENCES[lower] !== undefined) {
    return KEY_SEQUENCES[lower];
  }
  const ctrlMatch = /^(?:ctrl|c)[+-]([a-z])$/.exec(lower);
  if (ctrlMatch) {
    return String.fromCharCode(ctrlMatch[1].charCodeAt(0) - 96);
  }
  const altMatch = /^(?:alt|meta|m)[+-]([a-z0-9])$/.exec(lower);
  if (altMatch) {
    return `\x1b${altMatch[1]}`;
  }
  return spec;
}

export interface TestHarness {
  readonly screen: any;
  readonly input: PassThrough & {
    isTTY?: boolean;
    isRaw?: boolean;
    setRawMode?: (mode: boolean) => void;
  };
  readonly output: PassThrough & {
    isTTY?: boolean;
    columns: number;
    rows: number;
  };
  render(): void;
  getRawOutput(): string;
  clearRawOutput(): void;
  getLine(row: number): string;
  getLines(): string[];
  getText(): string;
  containsText(text: string): boolean;
  cellAt(
    col: number,
    row: number
  ): {
    char: string;
    styleId: number;
    style: CellStyle;
  };
  writeRaw(data: string): void;
  press(keySpec: string): void;
  typeText(text: string): void;
  paste(text: string): void;
  click(x: number, y: number, button?: 'left' | 'middle' | 'right'): void;
  drag(fromX: number, fromY: number, toX: number, toY: number): void;
  wheel(x: number, y: number, direction?: 'up' | 'down'): void;
  resize(cols: number, rows: number): void;
  waitFor(predicate: () => boolean, timeoutMs?: number): Promise<void>;
  destroy(): void;
}

export function createTestScreen(options: TestScreenOptions = {}): TestHarness {
  const cols = options.cols ?? 80;
  const rows = options.rows ?? 24;
  const isTTY = options.isTTY ?? false;

  const input = new PassThrough() as PassThrough & {
    isTTY?: boolean;
    isRaw?: boolean;
    setRawMode?: (mode: boolean) => void;
  };
  input.isTTY = isTTY;
  input.isRaw = true;
  input.setRawMode = (mode: boolean) => {
    input.isRaw = mode;
  };

  const output = new PassThrough() as PassThrough & {
    isTTY?: boolean;
    columns: number;
    rows: number;
  };
  output.isTTY = isTTY;
  output.columns = cols;
  output.rows = rows;

  const chunks: string[] = [];
  output.on('data', chunk => {
    chunks.push(
      Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
    );
  });

  const screen: any = new (Screen as any)({
    input,
    output,
    terminal: options.terminal ?? 'xterm-256color',
    fullUnicode: options.fullUnicode !== false,
    forceUnicode: true,
    colorDepth: options.colorDepth ?? 'truecolor',
    syncOutput: options.syncOutput ?? false,
    bracketedPaste: options.bracketedPaste ?? false,
    kittyKeyboard: options.kittyKeyboard ?? false,
    theme: options.theme,
    smartCSR: true,
  });

  // Ensure mouse and keyboard listeners are active for synthetic test events
  screen.enableInput();

  const flushProgram = (): void => {
    if (typeof screen.program?.flush === 'function') {
      screen.program.flush();
    }
  };

  const render = (): void => {
    if (typeof screen.flushRender === 'function') {
      screen.flushRender();
    } else {
      screen.render();
    }
    flushProgram();
  };

  const getLine = (row: number): string => {
    const line = screen.lines?.[row];
    if (!line) return '';
    let out = '';
    for (let x = 0; x < line.length; x++) {
      const ch = line[x][1];
      if (ch === '\x00' || ch === '\x03') continue;
      out += ch;
    }
    return out.replace(/\s+$/, '');
  };

  const getLines = (): string[] => {
    const total = screen.lines ? screen.lines.length : rows;
    const out: string[] = [];
    for (let r = 0; r < total; r++) {
      out.push(getLine(r));
    }
    return out;
  };

  const getText = (): string => getLines().join('\n');

  const containsText = (needle: string): boolean => getText().includes(needle);

  const cellAt = (col: number, row: number) => {
    const cell = screen.lines?.[row]?.[col] || [screen.dattr, ' '];
    const styleId = cell[0];
    return {
      char: cell[1],
      styleId,
      style: getStyleById(styleId),
    };
  };

  const writeRaw = (data: string): void => {
    input.write(Buffer.from(data, 'utf8'));
  };

  const press = (keySpec: string): void => {
    writeRaw(resolveKeySequence(keySpec));
  };

  const typeText = (text: string): void => {
    for (const g of segmentGraphemes(text)) {
      writeRaw(g);
    }
  };

  const paste = (text: string): void => {
    writeRaw(`\x1b[200~${text}\x1b[201~`);
  };

  const click = (
    x: number,
    y: number,
    button: 'left' | 'middle' | 'right' = 'left'
  ): void => {
    const code = button === 'left' ? 0 : button === 'middle' ? 1 : 2;
    const cx = Math.max(1, Math.floor(x) + 1);
    const cy = Math.max(1, Math.floor(y) + 1);
    writeRaw(`\x1b[<${code};${cx};${cy}M`);
    writeRaw(`\x1b[<${code};${cx};${cy}m`);
  };

  const drag = (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number
  ): void => {
    const sx = Math.max(1, Math.floor(fromX) + 1);
    const sy = Math.max(1, Math.floor(fromY) + 1);
    const ex = Math.max(1, Math.floor(toX) + 1);
    const ey = Math.max(1, Math.floor(toY) + 1);
    writeRaw(`\x1b[<0;${sx};${sy}M`);
    writeRaw(`\x1b[<35;${ex};${ey}M`);
    writeRaw(`\x1b[<0;${ex};${ey}m`);
  };

  const wheel = (
    x: number,
    y: number,
    direction: 'up' | 'down' = 'down'
  ): void => {
    const code = direction === 'up' ? 64 : 65;
    const cx = Math.max(1, Math.floor(x) + 1);
    const cy = Math.max(1, Math.floor(y) + 1);
    writeRaw(`\x1b[<${code};${cx};${cy}M`);
  };

  const resize = (nextCols: number, nextRows: number): void => {
    output.columns = nextCols;
    output.rows = nextRows;
    output.emit('resize');
    render();
  };

  const waitFor = async (
    predicate: () => boolean,
    timeoutMs = 1500
  ): Promise<void> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      render();
      if (predicate()) return;
      await new Promise(resolve => setTimeout(resolve, 15));
    }
    render();
    if (!predicate()) {
      throw new Error(`waitFor timed out after ${timeoutMs}ms`);
    }
  };

  const destroy = (): void => {
    if (!screen.destroyed) {
      screen.destroy();
    }
    input.end();
    output.end();
  };

  return {
    screen,
    input,
    output,
    render,
    getRawOutput: () => {
      flushProgram();
      return chunks.join('');
    },
    clearRawOutput: () => {
      chunks.length = 0;
    },
    getLine,
    getLines,
    getText,
    containsText,
    cellAt,
    writeRaw,
    press,
    typeText,
    paste,
    click,
    drag,
    wheel,
    resize,
    waitFor,
    destroy,
  };
}
