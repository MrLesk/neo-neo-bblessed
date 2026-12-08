import blessed from '../../../dist/blessed.mjs';

const screen = blessed.screen({
  smartCSR: true,
  fullUnicode: true,
  title: 'neo-neo-bblessed 2027 E2E',
  theme: blessed.obsidian,
});

const statusSignal = blessed.signal('READY');

const root = blessed.vstack({
  parent: screen,
  width: '100%',
  height: '100%',
  gap: 0,
});

const header = blessed.box({
  parent: root,
  height: 2,
  tags: true,
  content:
    ' {#ffffff-fg}{#000080-bg}{bold} NEO-2027 {/bold}{/#000080-bg}{/#ffffff-fg}  ' +
    '{curly-ul}{#ef4444-ul}CurlyCheck{/#ef4444-ul}{/curly-ul}  ' +
    '{link=https://github.com/MrLesk/neo-neo-bblessed}{#38bdf8-fg}GitHubLink{/#38bdf8-fg}{/link}',
});

const mainTabs = blessed.tabs({
  parent: root,
  flex: 1,
  tabs: [
    { id: 'input', label: 'Workspace' },
    { id: 'diff', label: 'DiffReview' },
  ],
});

const wsPanel = mainTabs.getPanel('input');
const cmdInput = blessed.textinput({
  parent: wsPanel,
  top: 1,
  left: 1,
  width: 44,
  label: ' Command ',
  placeholder: 'Enter task...',
});

const outputCard = blessed.box({
  parent: wsPanel,
  top: 5,
  left: 1,
  width: 56,
  height: 5,
  border: 'rounded',
  tags: true,
});

blessed.bind(outputCard, {
  content: () =>
    `Status: ${statusSignal()} | Theme: ${blessed.getScreenTheme(screen).label} | Cols: ${screen.cols}`,
});

cmdInput.on('submit', val => {
  statusSignal.set(`SUBMITTED:${val}`);
  screen.copyToClipboard(`clip:${val}`);
});

blessed.diffview({
  parent: mainTabs.getPanel('diff'),
  width: '100%',
  height: '100%',
  fileName: 'engine.ts',
  before: 'colorMode = "256";',
  after: 'colorMode = "truecolor-24bit";',
  mode: 'unified',
});

const palette = blessed.commandpalette({
  parent: screen,
  commands: [
    {
      id: 'theme.tokyo',
      title: 'Activate Tokyo Night Theme',
      category: 'Theme',
      action: () => {
        blessed.applyTheme(screen, blessed.tokyoNight);
        statusSignal.set('THEME_SWAPPED');
      },
    },
  ],
});

screen.on('resize', () => {
  statusSignal.set(`RESIZED:${screen.cols}x${screen.rows}`);
});

screen.key(['C-p'], () => {
  palette.toggle();
});

screen.key(['C-q'], () => {
  screen.destroy();
  process.exit(0);
});

cmdInput.focus();
screen.render();
