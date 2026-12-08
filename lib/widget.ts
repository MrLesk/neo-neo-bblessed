/**
 * widget.ts - high-level widget registry for neo-neo-bblessed
 * Copyright (c) 2013-2015, Christopher Jeffrey and contributors (MIT License).
 * Copyright (c) 2025-2026, neo-neo-bblessed contributors (MIT License).
 */

import node from './widgets/node.js';
import screen from './widgets/screen.js';
import element from './widgets/element.js';
import box from './widgets/box.js';
import text from './widgets/text.js';
import line from './widgets/line.js';
import scrollablebox from './widgets/scrollablebox.js';
import scrollabletext from './widgets/scrollabletext.js';
import bigtext from './widgets/bigtext.js';
import list from './widgets/list.js';
import form from './widgets/form.js';
import input from './widgets/input.js';
import textarea from './widgets/textarea.js';
import textbox from './widgets/textbox.js';
import button from './widgets/button.js';
import progressbar from './widgets/progressbar.js';
import filemanager from './widgets/filemanager.js';
import checkbox from './widgets/checkbox.js';
import radioset from './widgets/radioset.js';
import radiobutton from './widgets/radiobutton.js';
import prompt from './widgets/prompt.js';
import question from './widgets/question.js';
import message from './widgets/message.js';
import loading from './widgets/loading.js';
import listbar from './widgets/listbar.js';
import log from './widgets/log.js';
import table from './widgets/table.js';
import listtable from './widgets/listtable.js';
import terminal from './widgets/terminal.js';
import image from './widgets/image.js';
import layout from './widgets/layout.js';
import braillecanvas from './widgets/braillecanvas.js';
import sparkline from './widgets/sparkline.js';
import barchart from './widgets/barchart.js';
import stackedbar from './widgets/stackedbar.js';
import linechart from './widgets/linechart.js';
import gauge from './widgets/gauge.js';
import donut from './widgets/donut.js';
import heatmap from './widgets/heatmap.js';
import datagrid from './widgets/datagrid.js';
import { flexbox, gridbox, hstack, vstack, gridLayout } from './layout.js';
import textinput from './widgets/textinput.js';
import modal from './widgets/modal.js';
import toast from './widgets/toast.js';
import commandpalette from './widgets/commandpalette.js';
import splitpane from './widgets/splitpane.js';
import tabs from './widgets/tabs.js';
import virtuallist from './widgets/virtuallist.js';
import treeview from './widgets/treeview.js';
import markdownview from './widgets/markdownview.js';
import diffview from './widgets/diffview.js';

const widget: Record<string, any> = {};

widget.classes = [
  'Node',
  'Screen',
  'Element',
  'Box',
  'Text',
  'Line',
  'ScrollableBox',
  'ScrollableText',
  'BigText',
  'List',
  'Form',
  'Input',
  'Textarea',
  'Textbox',
  'Button',
  'ProgressBar',
  'FileManager',
  'Checkbox',
  'RadioSet',
  'RadioButton',
  'Prompt',
  'Question',
  'Message',
  'Loading',
  'Listbar',
  'Log',
  'Table',
  'ListTable',
  'Terminal',
  'Image',
  'Layout',
  'BrailleCanvas',
  'Sparkline',
  'BarChart',
  'StackedBar',
  'LineChart',
  'Gauge',
  'Donut',
  'Heatmap',
  'DataGrid',
  'FlexBox',
  'GridBox',
  'TextInput',
  'Modal',
  'Toast',
  'CommandPalette',
  'SplitPane',
  'Tabs',
  'VirtualList',
  'TreeView',
  'MarkdownView',
  'DiffView',
];

const widgetMap: Record<string, any> = {
  node,
  screen,
  element,
  box,
  text,
  line,
  scrollablebox,
  scrollabletext,
  bigtext,
  list,
  form,
  input,
  textarea,
  textbox,
  button,
  progressbar,
  filemanager,
  checkbox,
  radioset,
  radiobutton,
  prompt,
  question,
  message,
  loading,
  listbar,
  log,
  table,
  listtable,
  terminal,
  image,
  layout,
  braillecanvas,
  sparkline,
  barchart,
  stackedbar,
  linechart,
  gauge,
  donut,
  heatmap,
  datagrid,
  flexbox,
  gridbox,
  textinput,
  modal,
  toast,
  commandpalette,
  splitpane,
  tabs,
  virtuallist,
  treeview,
  markdownview,
  diffview,
};

for (const name of widget.classes) {
  const file = name.toLowerCase();
  widget[name] = widget[file] = widgetMap[file];
}

widget.hstack = hstack;
widget.vstack = vstack;
widget.gridLayout = gridLayout;

widget.aliases = {
  ListBar: 'Listbar',
  ImageBox: 'Image',
  ANSIImage: 'Image',
  PNG: 'Image',
};

for (const key of Object.keys(widget.aliases)) {
  const name = widget.aliases[key];
  widget[key] = widget[name];
  widget[key.toLowerCase()] = widget[name];
}

export default widget;
