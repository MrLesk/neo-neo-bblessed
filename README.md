# neo-neo-bblessed

[![npm version](https://img.shields.io/npm/v/neo-neo-bblessed?color=38bdf8&label=npm)](https://www.npmjs.com/package/neo-neo-bblessed)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-818cf8)](./package.json)
[![Node & Bun](https://img.shields.io/badge/runtime-Node%2020%2B%20%7C%20Bun-fbbf24)](https://github.com/MrLesk/neo-neo-bblessed)

**neo-neo-bblessed** is a zero-dependency, 24-bit TrueColor terminal UI framework for TypeScript, Node.js, and Bun.

It pairs a battle-tested terminal screen compositor with modern 2027 ergonomics: pure-TypeScript Flexbox and CSS-style Grid layouts, fine-grained reactive Signals, semantic TrueColor themes, sub-cell Braille data visualization, developer-focused UX widgets, modern terminal protocols, and a deterministic headless test harness.

---

## Highlights

- **Zero Runtime Dependencies**: Pure TypeScript/JavaScript core with inlined terminfo fallbacks. Bundles cleanly into single-file Node.js or `bun build --compile` binaries with zero native build steps.
- **Lossless 24-bit TrueColor & OKLCH**: Interned cell-style engine supporting full 24-bit `#rrggbb`, `rgb()`, perceptual `oklch(L C H)`, 256-palette, 16-color, and `NO_COLOR` automatic downsampling, plus 24-bit RGB alpha scrim blending.
- **Modern Terminal Protocols**:
  - **Synchronized Output (`DECSET 2026`)**: Tear-free atomic frame commits (`\x1b[?2026h` ... `\x1b[?2026l`).
  - **Extended SGR & OSC 8**: `dim`, `italic`, `strikethrough`, `single` / `double` / `curly` / `dotted` / `dashed` underlines (`4:1..5`), colored underlines (`58;2;R;G;B`), and clickable hyperlinks (`{link=https://...}...{/link}`).
  - **Universal Clipboard (`OSC 52`)**: `screen.copyToClipboard(text)` works seamlessly across local terminals, tmux, and remote SSH sessions.
  - **Bracketed Paste (`?2004h`)**: Multi-line pastes arrive atomically via `paste` events without firing accidental `Enter` submissions.
  - **Kitty Keyboard (`CSI u`) & `modifyOtherKeys`**: Lossless modifier decoding (`Ctrl+Shift`, `Alt+Arrow`, key repeat/release).
- **Unicode 16.0 Grapheme Engine**: Built on `Intl.Segmenter` and binary-searched Unicode 16.0 East Asian Width, Emoji Presentation, and Combining Mark tables so ZWJ emoji sequences (`👨‍👩‍👧‍👦`), CJK glyphs, and combining accents align and edit cleanly.
- **Pure-TS Flexbox & CSS-Style Grid**: Cell-accurate `FlexBox` (`hstack`, `vstack`) and `GridBox` (`gridLayout`) containers with `flex` weights, `minWidth` / `maxWidth`, `fr` tracks, spans, and responsive terminal breakpoints.
- **Fine-Grained Reactive Signals**: Glitch-free `signal`, `computed`, `effect`, `batch`, and `bind(widget, ...)` that update only affected widgets, coalesce frame renders via `screen.requestRender()`, and auto-dispose on widget destruction.
- **2027 Widget & Chart Suite**: `TextInput` (undo/redo, word jump, ghost completion, validation), `CommandPalette` (`Ctrl+P` fuzzy launcher), `Modal` (focus-trapped scrim), `Toast`, `SplitPane`, `Tabs`, `VirtualList` (100,000+ rows in `O(viewport)`), `TreeView`, `MarkdownView`, `DiffView` (split & unified), `ImageBox` (TrueColor half-block `▀`/`▄` + Kitty/iTerm2 encoders), and 9 high-resolution Braille/block chart widgets.
- **100% Drop-In Classic Compatibility**: Existing `screen`, `box`, `list`, `table`, `listtable`, `form`, `textbox`, `textarea`, `checkbox`, `progressbar`, and `log` applications continue to work out of the box.

---

## Installation

```bash
npm install neo-neo-bblessed
# or
bun add neo-neo-bblessed
```

Run the interactive showcase locally from the repository:

```bash
git clone https://github.com/MrLesk/neo-neo-bblessed.git
cd neo-neo-bblessed
npm install
npm run demo
```

---

## Subpath Exports

Import everything from the root package or pull focused tree-shakeable subpaths:

| Import Path                 | Contents                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `neo-neo-bblessed`          | Full screen compositor, all classic & 2027 widgets, charts, layout, signals, and themes                                      |
| `neo-neo-bblessed/layout`   | `FlexBox`, `GridBox`, `flexbox`, `gridbox`, `hstack`, `vstack`, `gridLayout`, `solveFlexLayout`, `solveGridLayout`           |
| `neo-neo-bblessed/reactive` | `signal`, `computed`, `effect`, `batch`, `untrack`, `isSignal`, `bind`                                                       |
| `neo-neo-bblessed/charts`   | `Sparkline`, `LineChart`, `BarChart`, `StackedBar`, `Gauge`, `Donut`, `Heatmap`, `DataGrid`, `BrailleCanvas`                 |
| `neo-neo-bblessed/themes`   | `obsidian`, `tokyoNight`, `catppuccinMocha`, `nord`, `paperLight`, `highContrast`, `createTheme`, `applyTheme`, `cycleTheme` |
| `neo-neo-bblessed/testing`  | `createTestScreen` deterministic headless unit/component TUI harness                                                         |
| `neo-neo-bblessed/terminal` | Optional `Terminal` PTY widget (uses optional `@xterm/headless` + `node-pty` peer dependencies)                              |

---

## Quickstart

```ts
import {
  screen,
  box,
  vstack,
  hstack,
  textinput,
  sparkline,
  commandpalette,
  toast,
  signal,
  computed,
  bind,
  obsidian,
  cycleTheme,
  applyTheme,
} from 'neo-neo-bblessed';

const scr = screen({
  smartCSR: true,
  fullUnicode: true,
  theme: obsidian,
});

const requests = signal([120, 145, 132, 168, 190, 175, 210, 240]);
const latest = computed(() => requests()[requests().length - 1] ?? 0);

const root = vstack({ parent: scr, width: '100%', height: '100%', gap: 1 });

const header = box({
  parent: root,
  height: 3,
  border: 'rounded',
  tags: true,
});

bind(header, {
  content: () =>
    ` {#38bdf8-fg}{bold}Service Pulse{/bold}{/#38bdf8-fg} | Latest: {bold}${latest()} req/s{/bold} | ` +
    `{link=https://github.com/MrLesk/neo-neo-bblessed}{curly-ul}Docs{/curly-ul}{/link}`,
});

const body = hstack({
  parent: root,
  flex: 1,
  gap: 1,
  responsive: [{ maxWidth: 70, direction: 'column' }],
});

const chart = sparkline({
  parent: body,
  flex: 2,
  border: 'rounded',
  label: ' Throughput ',
  color: '#38bdf8',
  showStats: true,
});
bind(chart, { data: requests });

const cmd = textinput({
  parent: root,
  label: ' Filter / Command ',
  placeholder: 'Type metric value and press Enter...',
});

cmd.on('submit', value => {
  const num = Number(value);
  if (Number.isFinite(num)) {
    requests.update(list => [...list.slice(1), num]);
    cmd.clear();
    toast(scr, {
      title: 'Recorded',
      message: `${num} req/s`,
      variant: 'success',
    });
  }
});

const palette = commandpalette({
  parent: scr,
  commands: [
    {
      id: 'theme.next',
      title: 'Cycle TrueColor Theme',
      shortcut: 'Ctrl+T',
      action: () => applyTheme(scr, cycleTheme(scr.theme)),
    },
  ],
});

scr.key(['C-p'], () => palette.toggle());
scr.key(['C-c'], () => {
  scr.destroy();
  process.exit(0);
});

cmd.focus();
scr.render();
```

---

## Core Capabilities

### 1. Flexbox & CSS-Style Grid Layouts

Eliminate manual coordinate arithmetic with cell-accurate containers that use largest-remainder rounding so columns and rows always sum to the exact terminal width without 1-cell gaps:

```ts
import { hstack, vstack, gridLayout } from 'neo-neo-bblessed/layout';
import { box } from 'neo-neo-bblessed';

// Responsive Flexbox row that stacks vertically when terminal width <= 72 columns
const shell = hstack({
  parent: scr,
  width: '100%',
  height: '100%',
  gap: 1,
  responsive: [{ maxWidth: 72, direction: 'column', gap: 1 }],
});

const sidebar = vstack({
  parent: shell,
  width: 26,
  minWidth: 20,
  border: 'rounded',
});
const main = gridLayout({
  parent: shell,
  flex: 1,
  columns: ['1fr', '2fr'],
  rows: [6, '1fr'],
  gap: 1,
});

box({
  parent: main,
  columnSpan: 2,
  border: 'rounded',
  content: 'Spanning Header',
});
box({ parent: main, border: 'rounded', content: 'Left Track (1fr)' });
box({ parent: main, border: 'rounded', content: 'Right Track (2fr)' });
```

Also supports auto-fit responsive grids via `minColumnWidth: 28`, automatically reflowing column counts on terminal `SIGWINCH` resize.

### 2. Fine-Grained Reactive Signals

```ts
import {
  signal,
  computed,
  effect,
  batch,
  bind,
} from 'neo-neo-bblessed/reactive';

const cpu = signal(34);
const mem = signal(62);
const headline = computed(() => `CPU ${cpu()}% | MEM ${mem()}%`);

// Automatically updates statusBox.setContent(...) and schedules a single coalesced microtask render.
// Automatically disposes when statusBox.destroy() is called.
bind(statusBox, {
  content: headline,
  borderFg: () => (cpu() > 85 ? '#f87171' : '#38bdf8'),
});

batch(() => {
  cpu.set(91);
  mem.set(64);
});
```

### 3. TrueColor, OKLCH, Extended SGR, Borders & Hyperlinks

Widget `style` objects and inline `{...}` tags support full 24-bit color and modern SGR styling:

```ts
box({
  parent: scr,
  border: 'rounded', // 'line' | 'rounded' | 'heavy' | 'double' | 'dashed' | 'bg'
  tags: true,
  style: {
    fg: '#f1f5f9',
    bg: 'oklch(0.21 0.03 255)',
    underline: 'curly',
    underlineColor: '#38bdf8',
  },
  content: [
    '{#38bdf8-fg}{bold}TrueColor Hex{/bold}{/#38bdf8-fg}',
    '{oklch(0.75 0.16 160)-fg}Perceptual OKLCH{/}',
    '{dim}Dimmed{/dim}  {italic}Italic{/italic}  {strikethrough}Deprecated{/strikethrough}',
    '{curly-ul}{#f87171-ul}Diagnostic Wave{/#f87171-ul}{/curly-ul}',
    '{link=https://github.com/MrLesk/neo-neo-bblessed}Clickable OSC 8 Link{/link}',
  ].join('\n'),
});
```

### 4. Semantic TrueColor Themes

Six built-in presets (`obsidian`, `tokyoNight`, `catppuccinMocha`, `nord`, `paperLight`, `highContrast`) plus custom theme derivation:

```ts
import { createTheme, applyTheme, tokyoNight } from 'neo-neo-bblessed/themes';

const midnight = createTheme(tokyoNight, {
  accent: '#22d3ee',
  borderFocus: '#22d3ee',
});

applyTheme(scr, midnight);
```

### 5. 2027 UX & Developer Widgets

- **`textinput`**: Grapheme-safe cursor (`Intl.Segmenter`), `Alt+Left/Right` word jump, `Ctrl+W` delete word, `Ctrl+Z` / `Ctrl+Y` undo/redo, inline `ghostText` completion (`Tab`), validation states, password masking, and native Bracketed Paste handling.
- **`commandpalette`**: Fuzzy subsequence launcher with match-character highlighting, categories, and shortcut badges.
- **`modal`**: Alpha-blended TrueColor dim backdrop scrim with `Tab` / `Shift+Tab` focus containment and automatic focus restoration on `Escape`.
- **`toast`**: Non-blocking stacked corner notifications (`info`, `success`, `warning`, `danger`) with auto-dismiss timers.
- **`splitpane`**: Horizontal or vertical two-pane container with draggable mouse divider, `minFirst` / `minSecond` constraints, and pane collapse toggles.
- **`tabs`**: Interactive `underline` or `pills` tab bar with badges, mouse hit-testing, and keyboard navigation.
- **`virtuallist`**: `O(viewport)` virtualized scrolling for 100,000+ rows at 60fps with custom `renderItem` callbacks.
- **`treeview`**: Collapsible nested hierarchy built on virtualized rows (`Left`/`Right`/`Space` expand & collapse).
- **`markdownview`**: Renders headings, fenced code blocks with syntax highlighting, GFM pipe tables, GitHub-style callout alerts (`> [!TIP]`), task lists, and clickable OSC 8 links.
- **`diffview`**: Unified and side-by-side split diff viewer with LCS diffing, line numbers, and intra-line change highlights.
- **`image` / `ImageBox`**: Zero-dependency TrueColor half-block (`▀`/`▄`) 2x vertical pixel renderer plus `encodeKittyRgbaImage` and `encodeITerm2InlineImage` helpers.

### 6. High-Resolution Braille & Block Charts

Every chart adapts reactively on terminal resize and renders full 24-bit hex/OKLCH colors:

- **`sparkline`**: Single or multi-row 1/8th-block (`▁▂▃▄▅▆▇█`) trendlines with min/max/current stats.
- **`linechart`**: Multi-series 2x4 sub-cell Braille (`⣿`) line & area plots with automatic nice-tick Y axes.
- **`barchart`** & **`stackedbar`**: Smooth sub-character horizontal (`▏▎▍▌▋▊▉█`) bar and segmented distribution charts.
- **`gauge`** & **`donut`**: Threshold-colored smooth meters and Braille ring charts with center KPI readouts.
- **`heatmap`** & **`datagrid`**: 2D activity matrices and keyboard-navigable tabular grids.
- **`braillecanvas`**: Direct sub-cell drawing surface (`setPixel`, `drawLine`, `drawRect`, `drawCircle`, `fillPolygon`, `setText`).

---

## First-Class Testing

### Fast Deterministic Headless Unit Tests (`neo-neo-bblessed/testing`)

Test components, keyboard flows, Bracketed Paste, SGR mouse clicks/drags, terminal resizes, and exact 24-bit cell styles in memory without touching `process.stdin` or `process.stdout`:

```ts
import { createTestScreen } from 'neo-neo-bblessed/testing';
import { textinput } from 'neo-neo-bblessed';

const t = createTestScreen({ cols: 60, rows: 10 });
const input = textinput({ parent: t.screen, width: 30 });
input.focus();
t.render();

t.typeText('hello 👨‍👩‍👧‍👦');
t.press('Backspace');
expect(input.getValue()).toBe('hello ');

t.paste('2027');
expect(input.getValue()).toBe('hello 2027');

t.destroy();
```

### Real-PTY End-to-End Verification (`@microsoft/tui-test`)

For full terminal emulator integration tests across real OS PTYs (verifying rendered 24-bit SGR attributes, curly underlines, OSC 8 links, OSC 52 clipboard writes, mouse clicks, and `SIGWINCH` resizes), pair `neo-neo-bblessed` with `@microsoft/tui-test` (see [`test/e2e/tui-test.e2e.test.ts`](./test/e2e/tui-test.e2e.test.ts)).

---

## Credits & Lineage

**neo-neo-bblessed** stands on the shoulders of open-source terminal pioneers and carries forward their work under the MIT License:

- [**Christopher Jeffrey (`chjj/blessed`)**](https://github.com/chjj/blessed) for creating the original `blessed` curses-like terminal engine and terminfo compiler.
- **Iuri Matias (`neo-blessed`)** for community maintenance and protocol fixes.
- [**Eirik Brandtzæg (`eirikb/neo-neo-blessed`)**](https://github.com/eirikb/neo-neo-blessed) for modernizing the package for ESM and bundler environments.
- [**Alex Gavrilescu (`MrLesk`)**](https://github.com/MrLesk) for the 2.0 standalone architecture, zero-dependency core, TrueColor/OKLCH compositor, Flexbox/Grid layout engine, reactive Signals, 2027 widget suite, and Braille visualization library.

---

## License

Released under the [MIT License](./LICENSE).
