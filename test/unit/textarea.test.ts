import { setImmediate } from 'node:timers/promises';
import { afterEach, describe, expect, it } from 'vitest';
import blessed from '../../lib/blessed.js';
import { createTestScreen, type TestHarness } from '../../lib/testing.js';

describe('Classic terminal inputs', () => {
  let terminal: TestHarness;

  afterEach(() => terminal.destroy());

  async function edit(
    kind: 'textbox' | 'textarea',
    value: string,
    width = 24,
    fullUnicode = true
  ) {
    terminal = createTestScreen({ cols: 40, rows: 8, fullUnicode });
    const field = blessed[kind]({
      parent: terminal.screen,
      width,
      height: 3,
      value,
      ignoreKeys: ['tab'],
    });
    field.focus();
    field.readInput();
    terminal.render();
    // readInput starts listening on the next turn, after the opening key.
    await setImmediate();
    return field;
  }

  it.each(['textbox', 'textarea'] as const)(
    '%s edits whole characters at the cursor and redraws immediately',
    async kind => {
      const field = await edit(kind, 'ab🚀e\u0301cd');
      terminal.press('Left');
      terminal.press('Left');
      terminal.press('Left');
      terminal.press('Backspace');
      expect(field.getValue()).toBe('abe\u0301cd');
      terminal.press('Delete');
      expect(terminal.getLine(0)).toBe('abcd');
      terminal.typeText('例');
      terminal.press('Tab');
      expect(field.getValue()).toBe('ab例cd');
      terminal.press('Ctrl+W');
      expect(field.getValue()).toBe('cd');
      terminal.press('End');
      terminal.press('Delete');
      expect(field.getValue()).toBe('cd');
    }
  );

  it.each([true, false])(
    'keeps wrap boundaries distinct from newlines (fullUnicode=%s)',
    async fullUnicode => {
      const field = await edit('textarea', 'abcdef', 5, fullUnicode);
      terminal.press('Home');
      terminal.press('Backspace');
      expect(field.getValue()).toBe('abcef');
      terminal.press('Enter');
      expect(field.getValue()).toBe('abc\nef');
      terminal.press('Backspace');
      expect(field.getValue()).toBe('abcef');
      terminal.press('Enter');
      terminal.press('Up');
      terminal.press('End');
      terminal.press('Delete');
      terminal.typeText('d');
      expect(field.getValue()).toBe('abcdef');
    }
  );

  it('keeps edits visible when a textbox is narrower than its value', async () => {
    const field = await edit('textbox', 'abcdefgh', 5);
    expect(terminal.getLine(0)).toBe('efgh');
    terminal.press('Left');
    expect(terminal.getLine(0)).toBe('efgh');
    const { x, y } = field.getCursor();
    field.setCursor(x, y);
    terminal.press('Delete');
    expect(field.getValue()).toBe('abcdefg');
    expect(terminal.getLine(0)).toBe('defg');
    terminal.typeText('h');
    terminal.press('Home');
    terminal.press('Delete');
    terminal.typeText('Z');
    expect(field.getValue()).toBe('Zbcdefgh');
    expect(terminal.getLine(0)).toBe('Zbcd');
    terminal.press('End');
    terminal.press('Backspace');
    expect(terminal.getLine(0)).toBe('defg');
  });

  it('releases destroyed fields without removing live input targets', () => {
    terminal = createTestScreen();
    const parent = blessed.box({ parent: terminal.screen });
    const field = blessed.textarea({ parent, mouse: true });
    const live = blessed.textbox({ parent: terminal.screen, mouse: true });
    parent.destroy();
    for (const targets of [
      terminal.screen.keyable,
      terminal.screen.clickable,
    ]) {
      expect(targets.includes(field)).toBe(false);
      expect(targets.includes(live)).toBe(true);
    }
  });
});
