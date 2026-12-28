import path from 'path';
import { fileURLToPath } from 'url';
import { describe, it, expect } from 'vitest';
import { TuiTest } from '@microsoft/tui-test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureApp = path.join(__dirname, 'fixtures', 'e2e-app.mjs');

describe('@microsoft/tui-test real-PTY end-to-end verification', () => {
  it('renders TrueColor, curly underlines, OSC 8 links, OSC 52 clipboard, mouse tabs, CommandPalette, and SIGWINCH resize in a real PTY', async () => {
    const terminal = TuiTest.ephemeral('neo-2027-e2e');
    try {
      await terminal.run(process.execPath, [fixtureApp], {
        cols: 90,
        rows: 26,
        env: {
          ...process.env,
          NO_COLOR: '',
          FORCE_COLOR: '',
          COLORTERM: 'truecolor',
          TERM: 'xterm-256color',
        },
      });

      await terminal.getByText('Status: READY').expect();

      // 1. Verify lossless 24-bit TrueColor (#ffffff on #000080) in real VT buffer!
      await terminal
        .getByText('NEO-2027')
        .getByStyle({
          foreground: '#ffffff',
          background: '#000080',
          bold: true,
        })
        .expect();

      // 2. Verify extended SGR curly colored underline (4:3 + 58;2;239;68;68)!
      await terminal
        .getByText('CurlyCheck')
        .getByStyle({
          underlineStyle: 'curly',
          underlineColor: '#ef4444',
        })
        .expect();

      // 3. Verify OSC 8 clickable hyperlink target in real VT cells!
      await terminal
        .getByLink('https://github.com/MrLesk/neo-neo-bblessed')
        .expect();

      // 4. Verify interactive TextInput typing + Enter submit + OSC 52 clipboard!
      await terminal.type('ship-2.0');
      await terminal.press('Enter');
      await terminal.getByText('Status: SUBMITTED:ship-2.0').expect();
      await terminal.waitClipboard('clip:ship-2.0');
      expect(await terminal.getClipboard()).toBe('clip:ship-2.0');

      // 5. Verify real PTY mouse click on Tabs switches to DiffView!
      await terminal.getByText('DiffReview').unique().click();
      await terminal.getByText('truecolor-24bit').expect();

      // Switch back to Workspace tab via mouse click
      await terminal.getByText('Workspace').unique().click();

      // 6. Verify CommandPalette fuzzy search + live theme swap!
      await terminal.press('Ctrl+P');
      await terminal.getByText('Command Palette').expect();
      await terminal.type('tokyo');
      await terminal.press('Enter');
      await terminal.getByText('Theme: Tokyo Night').expect();

      // 7. Verify live PTY SIGWINCH resize updates layout cleanly!
      await terminal.resize(104, 30);
      await terminal.getByText('RESIZED:104x30').expect();

      // Clean shutdown
      await terminal.press('Ctrl+Q');
      await terminal.waitExit({ timeout: 5000 });
    } finally {
      await terminal.closeQuiet();
    }
  }, 25_000);
});
