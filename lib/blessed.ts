/**
 * neo-neo-bblessed - a 2027 zero-dependency TrueColor terminal UI framework for Node.js & Bun
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * Copyright (c) 2025-2026, neo-neo-bblessed contributors (MIT License).
 */

import program from './program.js';
import tput, { sprintf, tryRead } from './tput.js';
import widget from './widget.js';

export { default as program } from './program.js';
export { default as tput } from './tput.js';

// Core classic widgets
export const screen: any = (widget as any).screen;
export const box: any = (widget as any).box;
export const text: any = (widget as any).text;
export const line: any = (widget as any).line;
export const list: any = (widget as any).list;
export const scrollablebox: any = (widget as any).scrollablebox;
export const scrollabletext: any = (widget as any).scrollabletext;
export const log: any = (widget as any).log;
export const textbox: any = (widget as any).textbox;
export const textarea: any = (widget as any).textarea;
export const bigtext: any = (widget as any).bigtext;
export const form: any = (widget as any).form;
export const input: any = (widget as any).input;
export const button: any = (widget as any).button;
export const progressbar: any = (widget as any).progressbar;
export const filemanager: any = (widget as any).filemanager;
export const checkbox: any = (widget as any).checkbox;
export const radioset: any = (widget as any).radioset;
export const radiobutton: any = (widget as any).radiobutton;
export const prompt: any = (widget as any).prompt;
export const question: any = (widget as any).question;
export const message: any = (widget as any).message;
export const loading: any = (widget as any).loading;
export const listbar: any = (widget as any).listbar;
export const table: any = (widget as any).table;
export const listtable: any = (widget as any).listtable;
export const layout: any = (widget as any).layout;
export const image: any = (widget as any).image;
export const imagebox: any = (widget as any).imagebox;
export const terminal: any = (widget as any).terminal;

// High-resolution Braille & block data-visualization widgets
export const braillecanvas: any = (widget as any).braillecanvas;
export const sparkline: any = (widget as any).sparkline;
export const barchart: any = (widget as any).barchart;
export const stackedbar: any = (widget as any).stackedbar;
export const linechart: any = (widget as any).linechart;
export const gauge: any = (widget as any).gauge;
export const donut: any = (widget as any).donut;
export const heatmap: any = (widget as any).heatmap;
export const datagrid: any = (widget as any).datagrid;

// 2027 Layout, UX & Developer widgets
export const flexbox: any = (widget as any).flexbox;
export const gridbox: any = (widget as any).gridbox;
export const hstack: any = (widget as any).hstack;
export const vstack: any = (widget as any).vstack;
export const gridLayout: any = (widget as any).gridLayout;
export const textinput: any = (widget as any).textinput;
export const modal: any = (widget as any).modal;
export const toast: any = (widget as any).toast;
export const commandpalette: any = (widget as any).commandpalette;
export const splitpane: any = (widget as any).splitpane;
export const tabs: any = (widget as any).tabs;
export const virtuallist: any = (widget as any).virtuallist;
export const treeview: any = (widget as any).treeview;
export const markdownview: any = (widget as any).markdownview;
export const diffview: any = (widget as any).diffview;

export {
  BrailleCanvas,
  HORIZONTAL_BLOCKS,
  VERTICAL_BLOCKS,
  SHADE_BLOCKS,
  allocateProportionalWidths,
  computeNiceTicks,
  formatCompactNumber,
  interpolateHexColor,
  padTaggedText,
  renderGradientHorizontalBar,
  renderHorizontalSmoothBar,
  renderMultiRowSparkline,
  renderSparklineRow,
  resampleSeries,
  stripBlessedTags,
  truncateTaggedText,
  visibleWidth,
  wrapColorTag,
} from './canvas.js';

export {
  FlexBox,
  GridBox,
  solveFlexLayout,
  solveGridLayout,
  type FlexBoxOptions,
  type GridBoxOptions,
} from './layout.js';

export {
  signal,
  computed,
  effect,
  batch,
  untrack,
  isSignal,
  bind,
  type ReadonlySignal,
  type WritableSignal,
  type DisposeFn,
} from './reactive.js';

export {
  themes,
  themeList,
  obsidian,
  tokyoNight,
  catppuccinMocha,
  nord,
  paperLight,
  highContrast,
  resolveTheme,
  getScreenTheme,
  createTheme,
  cycleTheme,
  applyTheme,
  type Theme,
  type ThemeName,
} from './themes.js';

import * as canvas from './canvas.js';
import * as colors from './colors.js';
import * as unicode from './unicode.js';
import * as helpers from './helpers.js';
import * as reactive from './reactive.js';
import * as themesModule from './themes.js';
import * as layoutModule from './layout.js';
import './events.js';

function blessed() {
  return blessed.program.apply(null, arguments);
}

blessed.program = blessed.Program = program;
blessed.tput = blessed.Tput = tput;
blessed.widget = widget;
blessed.colors = colors;
blessed.unicode = unicode;
blessed.helpers = helpers;
blessed.canvas = canvas;
blessed.reactive = reactive;
blessed.themes = themesModule.themes;
blessed.applyTheme = themesModule.applyTheme;
blessed.cycleTheme = themesModule.cycleTheme;
blessed.createTheme = themesModule.createTheme;
blessed.signal = reactive.signal;
blessed.computed = reactive.computed;
blessed.effect = reactive.effect;
blessed.batch = reactive.batch;
blessed.bind = reactive.bind;
blessed.solveFlexLayout = layoutModule.solveFlexLayout;
blessed.solveGridLayout = layoutModule.solveGridLayout;

(blessed.helpers as any).sprintf = sprintf;
(blessed.helpers as any).tryRead = tryRead;
blessed.helpers.merge(blessed, blessed.helpers);
blessed.helpers.merge(blessed, themesModule);
blessed.helpers.merge(blessed, reactive);
blessed.helpers.merge(blessed, blessed.widget);

export default blessed;
