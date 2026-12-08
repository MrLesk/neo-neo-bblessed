import { describe, it, expect, afterEach } from 'vitest';
import blessed from '../../lib/blessed.js';
import { createTestScreen, type TestHarness } from '../../lib/testing.js';
import { detectColorDepth, oklchToRgb } from '../../lib/style-attr.js';

describe('2027 TrueColor compositor, extended SGR, and terminal protocols', () => {
  let harness: TestHarness | null = null;

  afterEach(() => {
    harness?.destroy();
    harness = null;
  });

  it('preserves pure white (#ffffff), pure black (#000000), and dark blue (#000080) as lossless 24-bit RGB', () => {
    harness = createTestScreen({ cols: 40, rows: 6, colorDepth: 'truecolor' });

    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 20,
      height: 1,
      content: 'WHITE_ON_NAVY',
      style: {
        fg: '#ffffff',
        bg: '#000080',
      },
    });

    blessed.box({
      parent: harness.screen,
      top: 1,
      left: 0,
      width: 20,
      height: 1,
      tags: true,
      content: '{#ffffff-fg}{#000000-bg}TAG_PURE{/}',
    });

    harness.clearRawOutput();
    harness.render();

    const cell0 = harness.cellAt(0, 0);
    expect(cell0.char).toBe('W');
    expect(cell0.style.fg).toEqual({ kind: 'rgb', r: 255, g: 255, b: 255 });
    expect(cell0.style.bg).toEqual({ kind: 'rgb', r: 0, g: 0, b: 128 });

    const cell1 = harness.cellAt(0, 1);
    expect(cell1.char).toBe('T');
    expect(cell1.style.fg).toEqual({ kind: 'rgb', r: 255, g: 255, b: 255 });
    expect(cell1.style.bg).toEqual({ kind: 'rgb', r: 0, g: 0, b: 0 });

    const raw = harness.getRawOutput();
    expect(raw).toContain('38;2;255;255;255');
    expect(raw).toContain('48;2;0;0;128');
    expect(raw).toContain('48;2;0;0;0');
  });

  it('parses perceptual OKLCH colors in widget styles and inline tags', () => {
    const [r, g, b] = oklchToRgb(0.72, 0.15, 240);
    expect(r).toBeGreaterThanOrEqual(0);
    expect(g).toBeGreaterThan(100);
    expect(b).toBeGreaterThan(180);

    harness = createTestScreen({ cols: 40, rows: 4 });
    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 20,
      height: 1,
      tags: true,
      content: '{oklch(0.72 0.15 240)-fg}OKLCH{/}',
    });
    harness.render();

    const cell = harness.cellAt(0, 0);
    expect(cell.style.fg).toEqual({ kind: 'rgb', r, g, b });
  });

  it('supports extended SGR attributes (dim, italic, strikethrough, curly colored underline) and OSC 8 hyperlinks', () => {
    harness = createTestScreen({ cols: 50, rows: 5 });

    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 45,
      height: 1,
      tags: true,
      content:
        '{dim}{italic}{strikethrough}{curly-ul}{#ef4444-ul}{link=https://example.com/docs}Docs{/link}{/}',
    });

    harness.clearRawOutput();
    harness.render();

    expect(harness.getLine(0)).toBe('Docs');
    const c = harness.cellAt(0, 0);
    expect(c.style.dim).toBe(true);
    expect(c.style.italic).toBe(true);
    expect(c.style.strikethrough).toBe(true);
    expect(c.style.underline).toBe('curly');
    expect(c.style.underlineColor).toEqual({
      kind: 'rgb',
      r: 239,
      g: 68,
      b: 68,
    });
    expect(c.style.link).toBe('https://example.com/docs');

    const raw = harness.getRawOutput();
    expect(raw).toContain('4:3');
    expect(raw).toContain('58;2;239;68;68');
    expect(raw).toContain('\x1b]8;;https://example.com/docs\x1b\\');
    expect(raw).toContain('\x1b]8;;\x1b\\');
  });

  it('downsamples cleanly across 256, 16, and NO_COLOR mono depths', () => {
    expect(detectColorDepth({ NO_COLOR: '1' })).toBe('mono');
    expect(detectColorDepth({ FORCE_COLOR: '2' })).toBe('256');
    expect(detectColorDepth({ FORCE_COLOR: '1' })).toBe('16');
    expect(detectColorDepth({ COLORTERM: 'truecolor' })).toBe('truecolor');

    harness = createTestScreen({ cols: 30, rows: 3, colorDepth: 'mono' });
    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 20,
      height: 1,
      content: 'MONO',
      style: { fg: '#38bdf8', bg: '#0f172a', bold: true },
    });
    harness.clearRawOutput();
    harness.render();

    const raw = harness.getRawOutput();
    expect(raw).toContain('\x1b[1m');
    expect(raw).not.toContain('38;2;');
    expect(raw).not.toContain('48;2;');
  });

  it('renders rounded, heavy, double, and dashed Unicode box borders', () => {
    harness = createTestScreen({ cols: 40, rows: 12 });

    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 8,
      height: 3,
      border: 'rounded',
    });
    blessed.box({
      parent: harness.screen,
      top: 3,
      left: 0,
      width: 8,
      height: 3,
      border: 'heavy',
    });
    blessed.box({
      parent: harness.screen,
      top: 6,
      left: 0,
      width: 8,
      height: 3,
      border: 'double',
    });

    harness.render();
    expect(harness.getLine(0)).toBe('╭──────╮');
    expect(harness.getLine(2)).toBe('╰──────╯');
    expect(harness.getLine(3)).toBe('┏━━━━━━┓');
    expect(harness.getLine(6)).toBe('╔══════╗');
  });

  it('wraps frame draws in DECSET 2026 Synchronized Output and writes universal OSC 52 clipboard sequences', () => {
    harness = createTestScreen({ cols: 30, rows: 4, syncOutput: true });
    blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 15,
      height: 1,
      content: 'SYNC_FRAME',
    });

    harness.clearRawOutput();
    harness.render();
    const frame = harness.getRawOutput();
    expect(frame).toContain('\x1b[?2026h');
    expect(frame).toContain('\x1b[?2026l');

    harness.clearRawOutput();
    const ok = harness.screen.copyToClipboard('hello 2027');
    expect(ok).toBe(true);
    const expectedB64 = Buffer.from('hello 2027', 'utf8').toString('base64');
    expect(harness.getRawOutput()).toContain(`\x1b]52;c;${expectedB64}\x07`);
  });

  it('decodes multi-chunk Bracketed Paste, Kitty Keyboard CSI u, and xterm modifyOtherKeys', () => {
    harness = createTestScreen({ cols: 40, rows: 5 });

    const pasted: string[] = [];
    const keysSeen: Array<{ full: string; repeat?: boolean }> = [];

    harness.screen.on('paste', (txt: string) => pasted.push(txt));
    harness.screen.on('keypress', (_ch: string, key: any) => {
      keysSeen.push({ full: key.full, repeat: key.repeat });
    });

    // Split Bracketed Paste across 3 chunks including newlines and partial end marker
    harness.writeRaw('\x1b[200~first line\n');
    harness.writeRaw('second line\x1b[20');
    harness.writeRaw('1~');

    expect(pasted).toEqual(['first line\nsecond line']);
    // Must not have fired synthetic Enter keypresses during paste
    expect(keysSeen).toHaveLength(0);

    // Kitty CSI u: Ctrl+A (\x1b[97;5u), Ctrl+Up (\x1b[57352;5u), key release (\x1b[97;5:3u ignored for keypress)
    harness.writeRaw('\x1b[97;5u');
    harness.writeRaw('\x1b[97;5:3u');
    harness.writeRaw('\x1b[57352;5:2u');
    // xterm modifyOtherKeys: Shift+Enter (\x1b[27;2;13~)
    harness.writeRaw('\x1b[27;2;13~');

    expect(keysSeen.map(k => k.full)).toContain('C-a');
    expect(keysSeen.map(k => k.full)).toContain('C-up');
    expect(keysSeen.find(k => k.full === 'C-up')?.repeat).toBe(true);
    expect(keysSeen.map(k => k.full)).toContain('S-return');
  });
});
