/**
 * examples/showcase.ts - Interactive 2027 flagship showcase for neo-neo-bblessed v2.0
 *
 * Run with:
 *   npm run demo
 *
 * Shortcuts:
 *   1-4         Switch tabs (Telemetry, Explorer, Code Diff, Docs & Links)
 *   Ctrl+P / /  Open Fuzzy Command Palette
 *   t           Cycle 24-bit TrueColor themes live
 *   m           Open Focus-Trapped Modal + TextInput demo
 *   d           Toggle Split / Unified DiffView mode
 *   c           Copy telemetry summary via OSC 52 clipboard
 *   Space       Pause / resume live telemetry stream
 *   q / Ctrl+C  Quit
 */

import blessed from '../lib/blessed.js';

const isSmokeTest = process.argv.includes('--smoke');

const screen = blessed.screen({
  smartCSR: true,
  fullUnicode: true,
  syncOutput: !isSmokeTest,
  bracketedPaste: !isSmokeTest,
  title: 'neo-neo-bblessed 2.0 Showcase',
  theme: blessed.obsidian,
});

// Reactive state powered by fine-grained Signals
const tickCount = blessed.signal(0);
const paused = blessed.signal(false);
const activeThemeName = blessed.signal(blessed.obsidian.label);
const throughputRps = blessed.signal(14_820);
const cpuLoad = blessed.signal(42);
const p50Series = blessed.signal<number[]>([
  11, 12, 11, 13, 12, 14, 13, 12, 11, 12, 13, 12, 14, 15, 13, 12, 11, 13,
]);
const p99Series = blessed.signal<number[]>([
  28, 31, 29, 35, 33, 38, 34, 30, 29, 32, 36, 33, 41, 39, 35, 31, 29, 34,
]);

const statusSummary = blessed.computed(() => {
  const mode = paused() ? 'PAUSED' : 'LIVE';
  return `${mode} | ${throughputRps().toLocaleString()} req/s | CPU ${cpuLoad()}% | Theme: ${activeThemeName()}`;
});

// Root vertical Flexbox shell
const root = blessed.vstack({
  parent: screen,
  width: '100%',
  height: '100%',
  gap: 0,
});

// Top TrueColor header bar
const header = blessed.box({
  parent: root,
  height: 2,
  tags: true,
  style: {
    fg: blessed.obsidian.text,
    bg: blessed.obsidian.surface,
  },
});

function updateHeaderContent(): void {
  const theme = blessed.getScreenTheme(screen);
  header.style.fg = theme.text;
  header.style.bg = theme.surface;
  header.setContent(
    ` {${theme.accent}-bg}{${theme.bg}-fg}{bold} neo-neo-bblessed 2.0 {/bold}{/${theme.bg}-fg}{/${theme.accent}-bg}` +
      `  {bold}24-bit TrueColor TUI Engine{/bold}  ` +
      `{${theme.textMuted}-fg}${statusSummary()}{/${theme.textMuted}-fg}\n` +
      ` {${theme.textMuted}-fg}[1-4] Tabs  [Ctrl+P or /] Command Palette  [t] Cycle Theme  [m] Modal  [d] Diff Mode  [c] OSC 52 Copy  [q] Quit{/${theme.textMuted}-fg}`
  );
}

blessed.effect(() => {
  statusSummary();
  updateHeaderContent();
  screen.requestRender();
});

// Main multi-tab workspace
const mainTabs = blessed.tabs({
  parent: root,
  flex: 1,
  tabs: [
    { id: 'telemetry', label: '1 Telemetry' },
    { id: 'explorer', label: '2 Explorer & 100k VirtualList', badge: '100k' },
    { id: 'diff', label: '3 Split Diff' },
    { id: 'docs', label: '4 Markdown & Protocols' },
  ],
});

// ============================================================================
// Tab 1: Telemetry Dashboard (GridBox + Flexbox + Braille Charts)
// ============================================================================
const telemetryRoot = blessed.vstack({
  parent: mainTabs.getPanel('telemetry'),
  width: '100%',
  height: '100%',
  gap: 1,
});

const kpiGrid = blessed.gridLayout({
  parent: telemetryRoot,
  height: 6,
  minColumnWidth: 26,
  gap: 1,
});

const rpsSpark = blessed.sparkline({
  parent: kpiGrid,
  border: 'rounded',
  label: ' Throughput (req/s) ',
  data: p50Series().map(v => v * 1100),
  color: '#38bdf8',
  showStats: true,
});

const cpuGauge = blessed.gauge({
  parent: kpiGrid,
  border: 'rounded',
  label: ' Compositor Budget ',
  percent: cpuLoad(),
  thresholds: [
    { upTo: 65, color: '#34d399' },
    { upTo: 85, color: '#fbbf24' },
    { upTo: 100, color: '#f87171' },
  ],
});

const protocolCard = blessed.box({
  parent: kpiGrid,
  border: 'rounded',
  label: ' Active 2027 Protocols ',
  tags: true,
  padding: { left: 1, right: 1 },
  content:
    '{#34d399-fg}●{/#34d399-fg} TrueColor SGR + OKLCH\n' +
    '{#38bdf8-fg}●{/#38bdf8-fg} DECSET 2026 Sync Output\n' +
    '{#818cf8-fg}●{/#818cf8-fg} {curly-ul}{#f472b6-ul}Curly Underlines{/#f472b6-ul}{/curly-ul} & {link=https://github.com/MrLesk/neo-neo-bblessed}{#38bdf8-fg}OSC 8{/#38bdf8-fg}{/link}',
});

const chartsRow = blessed.hstack({
  parent: telemetryRoot,
  flex: 1,
  gap: 1,
  responsive: [{ maxWidth: 78, direction: 'column', gap: 1 }],
});

const latencyChart = blessed.linechart({
  parent: chartsRow,
  flex: 2,
  border: 'rounded',
  label: ' Sub-Cell Braille Latency Stream (ms) ',
  labels: Array.from({ length: 18 }, (_, i) => `${i * 5}s`),
  series: [
    { title: 'p50', data: p50Series(), color: '#38bdf8' },
    { title: 'p99', data: p99Series(), color: '#f472b6' },
  ],
});

const serviceBars = blessed.barchart({
  parent: chartsRow,
  flex: 1,
  border: 'rounded',
  label: ' Subsystem Frame Time (us) ',
  showValues: true,
  items: [
    { label: 'Flex/Grid', value: 140, color: '#38bdf8' },
    { label: 'Signals', value: 65, color: '#34d399' },
    { label: 'Unicode 16', value: 92, color: '#818cf8' },
    { label: 'SGR Diff', value: 185, color: '#fbbf24' },
    { label: 'Braille', value: 120, color: '#f472b6' },
  ],
});

// ============================================================================
// Tab 2: Draggable SplitPane + TreeView + 100,000-Row VirtualList
// ============================================================================
const explorerSplit = blessed.splitpane({
  parent: mainTabs.getPanel('explorer'),
  width: '100%',
  height: '100%',
  ratio: 0.34,
  minFirst: 22,
  minSecond: 30,
});

const projectTree = blessed.treeview({
  parent: explorerSplit.firstPane,
  width: '100%',
  height: '100%',
  border: 'rounded',
  label: ' Architecture Tree ',
  nodes: [
    {
      id: 'lib',
      label: 'lib',
      icon: '📁',
      expanded: true,
      children: [
        { id: 'style-attr', label: 'style-attr.ts', icon: '🎨', badge: '24b' },
        { id: 'layout', label: 'layout.ts', icon: '📐', badge: 'flex/grid' },
        { id: 'reactive', label: 'reactive.ts', icon: '⚡', badge: 'signals' },
        { id: 'themes', label: 'themes.ts', icon: '🌗', badge: '6 presets' },
        { id: 'unicode', label: 'unicode.ts', icon: '🌐', badge: 'U16' },
        { id: 'testing', label: 'testing.ts', icon: '🧪', badge: 'harness' },
        {
          id: 'widgets',
          label: 'widgets',
          icon: '📦',
          expanded: true,
          children: [
            { id: 'textinput', label: 'textinput.ts', icon: '⌨' },
            { id: 'commandpalette', label: 'commandpalette.ts', icon: '⌘' },
            { id: 'modal', label: 'modal.ts', icon: '🪟' },
            { id: 'toast', label: 'toast.ts', icon: '🔔' },
            { id: 'splitpane', label: 'splitpane.ts', icon: '◫' },
            { id: 'tabs', label: 'tabs.ts', icon: '🗂' },
            { id: 'virtuallist', label: 'virtuallist.ts', icon: '📜' },
            { id: 'treeview', label: 'treeview.ts', icon: '🌲' },
            { id: 'markdownview', label: 'markdownview.ts', icon: '📝' },
            { id: 'diffview', label: 'diffview.ts', icon: '±' },
          ],
        },
      ],
    },
  ],
});

const virtualEvents = Array.from({ length: 100_000 }, (_, i) => {
  const level = i % 17 === 0 ? 'WARN' : i % 5 === 0 ? 'SYNC' : 'INFO';
  return `[#${String(i + 1).padStart(6, '0')}] ${level}  Frame committed in ${(0.18 + (i % 9) * 0.04).toFixed(2)}ms (DECSET 2026)`;
});

const eventStreamList = blessed.virtuallist({
  parent: explorerSplit.secondPane,
  width: '100%',
  height: '100%',
  border: 'rounded',
  label: ' 100,000-Row O(viewport) VirtualList ',
  items: virtualEvents,
});

projectTree.on('selectNode', (node: any) => {
  blessed.toast(screen, {
    title: 'Selected Module',
    message: `${node.label}`,
    variant: 'info',
  });
});

// ============================================================================
// Tab 3: Side-by-Side & Unified TrueColor DiffView
// ============================================================================
const codeDiff = blessed.diffview({
  parent: mainTabs.getPanel('diff'),
  width: '100%',
  height: '100%',
  border: 'rounded',
  label: ' Code Review (press d to toggle split / unified) ',
  fileName: 'lib/style-attr.ts',
  mode: 'split',
  before: [
    'export function convertColor(hex: string): number {',
    '  const idx = match256Palette(hex);',
    '  return idx === -1 ? 0xffffff : idx;',
    '}',
    '',
    'export function renderFrame(buf: string): void {',
    '  process.stdout.write(buf);',
    '}',
  ].join('\n'),
  after: [
    'export function convertColor(input: string): ColorChannel {',
    '  return parseColorChannel(input); // 24-bit sRGB + OKLCH',
    '}',
    '',
    'export function renderFrame(buf: string): void {',
    '  process.stdout.write(`\\x1b[?2026h${buf}\\x1b[?2026l`);',
    '}',
  ].join('\n'),
});

// ============================================================================
// Tab 4: MarkdownView & Clickable OSC 8 Links
// ============================================================================
const docsMarkdown = blessed.markdownview({
  parent: mainTabs.getPanel('docs'),
  width: '100%',
  height: '100%',
  border: 'rounded',
  padding: { left: 1, right: 1 },
  label: ' Rich Terminal Markdown ',
  markdown: [
    '# neo-neo-bblessed 2.0 Architecture',
    '',
    '> [!TIP] Zero runtime dependencies with 100% backwards-compatible widget factories.',
    '',
    '## Core Subpath Exports',
    '',
    '| Subpath | Capability | Runtime Deps |',
    '| --- | --- | --- |',
    '| `neo-neo-bblessed` | Full widget & screen engine | `0` |',
    '| `neo-neo-bblessed/layout` | Pure-TS Flexbox & CSS Grid | `0` |',
    '| `neo-neo-bblessed/reactive` | Signals, Computed, Effects, Bind | `0` |',
    '| `neo-neo-bblessed/charts` | Sub-cell Braille & block charts | `0` |',
    '| `neo-neo-bblessed/themes` | 6 semantic TrueColor presets | `0` |',
    '| `neo-neo-bblessed/testing` | Deterministic headless harness | `0` |',
    '',
    '## Reactive Example',
    '',
    '```ts',
    'import { screen, box, signal, bind } from "neo-neo-bblessed";',
    'const count = signal(0);',
    'const card = box({ parent: scr, border: "rounded" });',
    'bind(card, { content: () => `Frames: ${count()}` });',
    '```',
    '',
    '- [x] Lossless 24-bit TrueColor (`#ffffff`, `#000080`, `oklch(...)`)',
    '- [x] Extended SGR curly colored underlines and [GitHub Repository](https://github.com/MrLesk/neo-neo-bblessed)',
    '- [x] Bracketed Paste, OSC 52 Clipboard, and Kitty Keyboard CSI-u',
  ].join('\n'),
});

// ============================================================================
// Focus-Trapped Modal + TextInput Demo
// ============================================================================
const demoModal = blessed.modal({
  parent: screen,
  title: 'Quick Note & Clipboard Export',
  footer:
    'Tab: autocomplete / cycle focus  |  Enter: copy via OSC 52  |  Esc: close',
  modalWidth: 62,
  modalHeight: 13,
  content: 'Type a command below (try typing "theme" and pressing Tab):',
});

const modalInput = blessed.textinput({
  parent: demoModal.card,
  top: 2,
  left: 0,
  right: 0,
  label: ' Note / Command ',
  placeholder: 'Type message or ZWJ emoji...',
  ghostText: (val: string) => {
    const suggestions = [
      'theme --preset tokyoNight',
      'export --clipboard osc52',
      'benchmark --rows 100000',
    ];
    return val ? (suggestions.find(s => s.startsWith(val)) ?? null) : null;
  },
});

modalInput.on('submit', (val: string) => {
  const payload = val || 'neo-neo-bblessed 2.0';
  screen.copyToClipboard(payload);
  demoModal.close();
  blessed.toast(screen, {
    title: 'Copied via OSC 52',
    message: payload,
    variant: 'success',
  });
});

// ============================================================================
// Cycle Theme & Fuzzy Command Palette
// ============================================================================
function rotateTheme(): void {
  const next = blessed.cycleTheme(screen.theme);
  blessed.applyTheme(screen, next);
  activeThemeName.set(next.label);
  for (const el of [
    rpsSpark,
    cpuGauge,
    protocolCard,
    latencyChart,
    serviceBars,
    codeDiff,
    docsMarkdown,
    projectTree,
    eventStreamList,
  ]) {
    if (el.style) {
      el.style.fg = next.text;
      el.style.bg = next.surface;
      if (el.style.border) el.style.border.fg = next.border;
    }
  }
  updateHeaderContent();
  blessed.toast(screen, {
    title: 'Theme Activated',
    message: `${next.label} (${next.mode})`,
    variant: 'info',
  });
}

const palette = blessed.commandpalette({
  parent: screen,
  commands: [
    {
      id: 'tab.1',
      title: 'Go to Telemetry Dashboard',
      category: 'Navigation',
      shortcut: '1',
      action: () => mainTabs.selectTab('telemetry'),
    },
    {
      id: 'tab.2',
      title: 'Go to Explorer & 100k VirtualList',
      category: 'Navigation',
      shortcut: '2',
      action: () => mainTabs.selectTab('explorer'),
    },
    {
      id: 'tab.3',
      title: 'Go to Split Diff Viewer',
      category: 'Navigation',
      shortcut: '3',
      action: () => mainTabs.selectTab('diff'),
    },
    {
      id: 'tab.4',
      title: 'Go to Markdown & Protocol Docs',
      category: 'Navigation',
      shortcut: '4',
      action: () => mainTabs.selectTab('docs'),
    },
    {
      id: 'theme.cycle',
      title: 'Cycle TrueColor Theme Preset',
      category: 'Appearance',
      shortcut: 't',
      action: () => rotateTheme(),
    },
    {
      id: 'diff.toggle',
      title: 'Toggle Split / Unified Diff Mode',
      category: 'Developer',
      shortcut: 'd',
      action: () => {
        mainTabs.selectTab('diff');
        const mode = codeDiff.toggleMode();
        blessed.toast(screen, {
          title: 'Diff Mode',
          message: `Switched to ${mode} view`,
          variant: 'info',
        });
      },
    },
    {
      id: 'modal.open',
      title: 'Open Focus-Trapped Modal & TextInput',
      category: 'UX',
      shortcut: 'm',
      action: () => demoModal.open(),
    },
    {
      id: 'clipboard.copy',
      title: 'Copy Live Telemetry Summary (OSC 52)',
      category: 'Terminal',
      shortcut: 'c',
      action: () => {
        const text = statusSummary();
        screen.copyToClipboard(text);
        blessed.toast(screen, {
          title: 'OSC 52 Clipboard',
          message: 'Telemetry summary copied',
          variant: 'success',
        });
      },
    },
    {
      id: 'stream.toggle',
      title: 'Pause / Resume Live Telemetry Stream',
      category: 'Telemetry',
      shortcut: 'Space',
      action: () => paused.update(p => !p),
    },
  ],
});

// Global shortcuts (inactive while modal or command palette holds focus)
function overlayOpen(): boolean {
  return demoModal.isOpen || !palette.hidden;
}

screen.key(['C-p'], () => {
  if (demoModal.isOpen) return;
  palette.toggle();
});

screen.key(['/'], () => {
  if (overlayOpen()) return;
  palette.open();
});

screen.key(['1', '2', '3', '4'], (_ch: string, key: any) => {
  if (overlayOpen()) return;
  const idx = parseInt(key.name, 10) - 1;
  mainTabs.selectTab(idx);
});

screen.key(['t'], () => {
  if (overlayOpen()) return;
  rotateTheme();
});

screen.key(['m'], () => {
  if (overlayOpen()) return;
  demoModal.open();
});

screen.key(['d'], () => {
  if (overlayOpen()) return;
  mainTabs.selectTab('diff');
  codeDiff.toggleMode();
});

screen.key(['c'], () => {
  if (overlayOpen()) return;
  screen.copyToClipboard(statusSummary());
  blessed.toast(screen, {
    title: 'OSC 52 Clipboard',
    message: 'Copied status snapshot',
    variant: 'success',
  });
});

screen.key(['space'], () => {
  if (overlayOpen()) return;
  paused.update(p => !p);
});

screen.key(['q', 'C-c'], () => {
  if (overlayOpen() && !isSmokeTest) return;
  clearInterval(timer);
  screen.destroy();
  process.exit(0);
});

const timer = setInterval(() => {
  if (paused()) return;
  const n = tickCount() + 1;
  tickCount.set(n);

  const nextP50 = Math.max(
    8,
    Math.min(
      24,
      Math.round(13 + Math.sin(n * 0.45) * 3.5 + Math.cos(n * 0.2) * 2)
    )
  );
  const nextP99 = Math.max(
    22,
    Math.min(
      52,
      Math.round(34 + Math.sin(n * 0.35 + 1.1) * 7 + Math.cos(n * 0.6) * 3)
    )
  );

  const next50Arr = [...p50Series().slice(1), nextP50];
  const next99Arr = [...p99Series().slice(1), nextP99];
  p50Series.set(next50Arr);
  p99Series.set(next99Arr);

  const nextRps = Math.round(14_500 + Math.sin(n * 0.4) * 1850);
  const nextCpu = Math.max(
    18,
    Math.min(92, Math.round(46 + Math.sin(n * 0.3) * 22))
  );

  blessed.batch(() => {
    throughputRps.set(nextRps);
    cpuLoad.set(nextCpu);
  });

  rpsSpark.setData(next50Arr.map(v => v * 1100));
  cpuGauge.setPercent(nextCpu);
  latencyChart.setData([
    { title: 'p50', data: next50Arr, color: '#38bdf8' },
    { title: 'p99', data: next99Arr, color: '#f472b6' },
  ]);
  screen.requestRender();
}, 450);

if (typeof timer.unref === 'function') {
  timer.unref();
}

screen.render();

if (isSmokeTest) {
  clearInterval(timer);
  setTimeout(() => {
    screen.destroy();
    process.exit(0);
  }, 50);
}
