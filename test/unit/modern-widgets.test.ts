import { describe, it, expect, afterEach } from 'vitest';
import blessed from '../../lib/blessed.js';
import { createTestScreen, type TestHarness } from '../../lib/testing.js';
import {
  encodeKittyRgbaImage,
  encodeITerm2InlineImage,
} from '../../lib/widgets/image.js';

describe('2027 UX, Developer, and Image Widgets', () => {
  let harness: TestHarness | null = null;

  afterEach(() => {
    harness?.destroy();
    harness = null;
  });

  it('TextInput handles ZWJ emojis, word jumps, undo/redo, ghost completion, validation, and paste', () => {
    harness = createTestScreen({ cols: 60, rows: 8 });

    const submitted: string[] = [];
    const input = blessed.textinput({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 40,
      ghostText: (val: string) =>
        val && 'deploy --production'.startsWith(val)
          ? 'deploy --production'
          : null,
      validator: (val: string) =>
        val.includes('bad') ? 'Forbidden word' : true,
    });

    input.on('submit', (val: string) => submitted.push(val));
    input.focus();
    harness.render();

    // Type prefix and accept ghost completion with Tab
    harness.typeText('dep');
    harness.press('Tab');
    expect(input.getValue()).toBe('deploy --production');

    // Undo restores 'dep', Redo restores 'deploy --production'
    harness.press('Ctrl+Z');
    expect(input.getValue()).toBe('dep');
    harness.press('Ctrl+Y');
    expect(input.getValue()).toBe('deploy --production');

    // Ctrl+W deletes 'production'
    harness.press('Ctrl+W');
    expect(input.getValue()).toBe('deploy --');

    // Clear and test ZWJ emoji grapheme safety + Bracketed Paste
    input.clear();
    harness.typeText('Hi 👨‍👩‍👧‍👦!');
    harness.press('Left');
    harness.press('Backspace');
    // Single Backspace removes the entire 7-codepoint ZWJ family emoji cleanly!
    expect(input.getValue()).toBe('Hi !');

    harness.paste('bad\ntext');
    expect(input.isValid).toBe(false);
    expect(input.errorMessage).toBe('Forbidden word');

    harness.press('Enter');
    expect(submitted).toEqual(['Hi bad text!']);
  });

  it('Modal traps Tab focus among descendants and restores prior focus on Escape', () => {
    harness = createTestScreen({ cols: 70, rows: 20 });

    const outside = blessed.textinput({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 20,
      value: 'outside',
    });
    outside.focus();

    const dlg = blessed.modal({
      parent: harness.screen,
      title: 'Confirm Action',
      footer: 'Tab to switch, Esc to close',
      modalWidth: 44,
      modalHeight: 12,
    });

    const fieldA = blessed.textinput({
      parent: dlg.card,
      top: 1,
      left: 0,
      width: 30,
      value: 'first',
    });
    const fieldB = blessed.textinput({
      parent: dlg.card,
      top: 4,
      left: 0,
      width: 30,
      value: 'second',
    });

    dlg.open();
    harness.render();
    expect(dlg.isOpen).toBe(true);
    expect(harness.screen.focused).toBe(fieldA);

    harness.press('Tab');
    expect(harness.screen.focused).toBe(fieldB);

    harness.press('Tab');
    expect(harness.screen.focused).toBe(fieldA);

    harness.press('Escape');
    expect(dlg.isOpen).toBe(false);
    expect(harness.screen.focused).toBe(outside);
  });

  it('ToastManager stacks corner notifications and CommandPalette fuzzy-matches and executes actions', () => {
    harness = createTestScreen({ cols: 80, rows: 24 });

    let ranThemeCmd = false;
    const palette = blessed.commandpalette({
      parent: harness.screen,
      commands: [
        {
          id: 'git.push',
          title: 'Git: Push Current Branch',
          category: 'Git',
          shortcut: 'Ctrl+Shift+P',
        },
        {
          id: 'theme.tokyo',
          title: 'Switch Theme to Tokyo Night',
          category: 'Preferences',
          shortcut: 'Ctrl+T',
          action: () => {
            ranThemeCmd = true;
          },
        },
      ],
    });

    const id1 = blessed.toast(harness.screen, {
      title: 'Build Ready',
      message: 'Compiled in 18ms',
      variant: 'success',
      durationMs: 0,
    });
    harness.render();
    expect(harness.containsText('Build Ready')).toBe(true);

    palette.open();
    harness.render();
    harness.typeText('tkngt');
    harness.press('Enter');
    expect(ranThemeCmd).toBe(true);
    expect(palette.hidden).toBe(true);

    harness.screen._toastManager.dismiss(id1);
    harness.render();
    expect(harness.containsText('Build Ready')).toBe(false);
  });

  it('VirtualList renders 100,000 rows in O(viewport) and TreeView expands/collapses hierarchies', () => {
    harness = createTestScreen({ cols: 60, rows: 16 });

    const huge = Array.from({ length: 100_000 }, (_, i) => `Row #${i}`);
    const t0 = performance.now();
    const vlist = blessed.virtuallist({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 28,
      height: 10,
      border: 'rounded',
      items: huge,
    });
    harness.render();
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(250);
    expect(harness.containsText('Row #0')).toBe(true);

    vlist.focus();
    harness.press('End');
    harness.render();
    expect(vlist.selectedIndex).toBe(99_999);
    expect(harness.containsText('Row #99999')).toBe(true);

    const tree = blessed.treeview({
      parent: harness.screen,
      top: 0,
      left: 30,
      width: 28,
      height: 10,
      border: 'rounded',
      nodes: [
        {
          id: 'src',
          label: 'src',
          expanded: false,
          children: [{ id: 'index.ts', label: 'index.ts' }],
        },
      ],
    });
    tree.focus();
    harness.render();
    expect(harness.containsText('index.ts')).toBe(false);

    harness.press('Right');
    harness.render();
    expect(harness.containsText('index.ts')).toBe(true);
  });

  it('fits a Markdown rule on one line beside a scrollbar', () => {
    harness = createTestScreen({ cols: 40, rows: 8 });
    blessed.markdownview({
      parent: harness.screen,
      width: '100%',
      height: '100%',
      scrollbar: {},
      markdown: 'Title\n---\nBody',
    });

    harness.render();
    expect(harness.getLine(1)).toBe('─'.repeat(39));
    expect(harness.getLine(2)).toBe('Body');
  });

  it('renders SplitPane, Tabs, MarkdownView, DiffView, and half-block TrueColor ImageBox', () => {
    harness = createTestScreen({ cols: 90, rows: 26 });

    const tabWidget = blessed.tabs({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      tabs: [
        { id: 'docs', label: 'Docs', badge: 2 },
        { id: 'diff', label: 'Diff' },
        { id: 'split', label: 'Split' },
      ],
    });

    blessed.markdownview({
      parent: tabWidget.getPanel('docs'),
      width: '100%',
      height: '100%',
      markdown: [
        '# Welcome 2027',
        '> [!TIP] Zero dependencies',
        '| Engine | Color |',
        '| --- | --- |',
        '| Core | 24-bit |',
        'See [Repo](https://example.com)',
      ].join('\n'),
    });

    const dv = blessed.diffview({
      parent: tabWidget.getPanel('diff'),
      width: '100%',
      height: '100%',
      fileName: 'colors.ts',
      before: 'const depth = 256;\nreturn old;',
      after: 'const depth = 16777216;\nreturn modern;',
      mode: 'split',
    });

    const sp = blessed.splitpane({
      parent: tabWidget.getPanel('split'),
      width: '100%',
      height: '100%',
      ratio: 0.4,
    });
    blessed.image({
      parent: sp.firstPane,
      width: 2,
      height: 1,
      fit: 'fill',
      colorGrid: [
        ['#ff0000', '#00ff00'],
        ['#0000ff', '#ffffff'],
      ],
    });

    harness.render();
    expect(harness.containsText('Welcome 2027')).toBe(true);
    expect(harness.containsText('24-bit')).toBe(true);

    tabWidget.selectTab('diff');
    harness.render();
    expect(dv.stats).toEqual({ additions: 2, deletions: 2 });
    expect(harness.containsText('16777216')).toBe(true);

    tabWidget.selectTab('split');
    harness.render();
    expect(harness.containsText('▀')).toBe(true);

    const rgba = new Uint8Array([255, 0, 0, 255]);
    expect(encodeKittyRgbaImage({ width: 1, height: 1, data: rgba })).toContain(
      '\x1b_Ga=T,f=32,s=1,v=1'
    );
    expect(encodeITerm2InlineImage(Buffer.from('PNG'))).toContain(
      '\x1b]1337;File=inline=1'
    );
  });
});
