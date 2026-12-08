/**
 * Core TypeScript definitions for neo-neo-blessed
 * These interfaces define the fundamental types used throughout the library
 */

import { EventEmitter } from 'events';
import { Readable, Writable } from 'stream';

// ==============================================
// Core Base Interfaces
// ==============================================

export interface Position {
  top?: number | string;
  left?: number | string;
  right?: number | string;
  bottom?: number | string;
  width?: number | string;
  height?: number | string;
}

export interface Padding {
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
}

export type BorderType =
  | 'line'
  | 'rounded'
  | 'heavy'
  | 'double'
  | 'dashed'
  | 'ascii'
  | 'bg'
  | string;

export interface Border {
  type?: BorderType;
  fg?: string | number;
  bg?: string | number;
  ch?: string;
  top?: boolean | string;
  left?: boolean | string;
  right?: boolean | string;
  bottom?: boolean | string;
  [key: string]: any;
}

export interface Style {
  fg?: string | number | ((el?: any) => string | number);
  bg?: string | number | ((el?: any) => string | number);
  bold?: boolean | ((el?: any) => boolean);
  dim?: boolean | ((el?: any) => boolean);
  italic?: boolean | ((el?: any) => boolean);
  underline?:
    | boolean
    | 'single'
    | 'double'
    | 'curly'
    | 'dotted'
    | 'dashed'
    | ((el?: any) => any);
  underlineColor?: string | number | ((el?: any) => string | number);
  blink?: boolean | ((el?: any) => boolean);
  inverse?: boolean | ((el?: any) => boolean);
  invisible?: boolean | ((el?: any) => boolean);
  strikethrough?: boolean | ((el?: any) => boolean);
  link?: string | null | ((el?: any) => string | null);
  transparent?: boolean;
  border?: Style;
  label?: Style;
  focus?: Style;
  hover?: Style;
  scrollbar?: Style;
  track?: Style;
  [key: string]: any;
}

// ==============================================
// Event System Interfaces
// ==============================================

export interface EventEmitterInterface extends EventEmitter {
  _events?: { [type: string]: Function | Function[] };
  _maxListeners?: number;

  on(event: string, listener: Function): this;
  off(event: string, listener: Function): this;
  emit(event: string, ...args: any[]): boolean;
  once(event: string, listener: Function): this;
  removeAllListeners(type?: string): this;
  listeners(type: string): Function[];
  _emit(type: string, args: any[]): any;
}

// ==============================================
// Core Node Interface - Base for all widgets
// ==============================================

export interface NodeOptions {
  screen?: ScreenInterface;
  parent?: NodeInterface;
  children?: NodeInterface[];
  data?: { [key: string]: any };
  [key: string]: any;
}

export interface NodeInterface extends EventEmitterInterface {
  type: string;
  options: NodeOptions;
  screen: ScreenInterface;
  parent: any;
  children: any[];
  data: { [key: string]: any };
  uid: number;
  index: number;
  detached: boolean;

  // Tree manipulation methods
  insert(element: NodeInterface, i?: number): void;
  append(element: NodeInterface): void;
  prepend(element: NodeInterface): void;
  insertBefore(element: NodeInterface, other: NodeInterface): void;
  insertAfter(element: NodeInterface, other: NodeInterface): void;
  remove(element: NodeInterface): NodeInterface;
  detach(): NodeInterface;
  free(): void;
  destroy(): void;

  // Tree traversal
  get(name: string, def?: any): any;
  set(name: string, value: any): any;
}

// ==============================================
// Element Interface - Visual elements
// ==============================================

export interface ElementOptions extends NodeOptions, Position {
  style?: Style;
  border?: Border | BorderType | false;
  padding?: Padding | number;
  margin?: Padding | number;
  content?: string;
  tags?: boolean;
  hidden?: boolean;
  visible?: boolean;
  scrollable?: boolean;
  clickable?: boolean;
  keyable?: boolean;
  mouse?: boolean;
  keys?: boolean;
  vi?: boolean;
  autoFocus?: boolean;
  draggable?: boolean;
  shadow?: boolean;
  [key: string]: any;
}

export interface ElementInterface extends NodeInterface {
  // Position properties (absolute coordinates)
  aleft: number;
  aright: number;
  atop: number;
  abottom: number;

  // Dimensions
  width: number;
  height: number;

  // Inner dimensions (excluding border/padding)
  iwidth: number;
  iheight: number;
  innerWidth: number;
  innerHeight: number;
  ileft: number;
  iright: number;
  itop: number;
  ibottom: number;

  // Relative position
  rleft: number;
  rright: number;
  rtop: number;
  rbottom: number;

  // Content and styling
  content: string;
  hidden: boolean;
  visible: boolean;
  style: Style;
  border?: Border | any;
  padding?: Padding | any;
  margin?: Padding | any;

  // Focus state
  focused: boolean;

  // Core methods
  hide(): any;
  show(): any;
  toggle(): any;
  focus(): any;
  blur(): any;
  setFront(): void;
  setBack(): void;
  setLabel(options: string | { text: string; side?: string }): void;
  removeLabel(): void;
  setHover(options: string | { text: string }): void;
  removeHover(): void;

  // Content methods
  setContent(content: string, noClear?: boolean, noTags?: boolean): any;
  getContent(): string;
  setText(content: string, noClear?: boolean): any;
  getText(): string;
  insertText(text: string, attr?: any): any;
  deleteText(start: number, end: number): any;

  // Rendering
  render(): any;
  _render(): any;
  parseContent(noTags?: boolean): any;
  _getCoords(get?: boolean, noscroll?: boolean): any;
  clearPos(get?: boolean): any;
  lpos?: any;

  // Positioning
  enableMouse(): void;
  enableKeys(): void;
  enableInput(): void;
  onScreenEvent(type: string, listener: Function): void;
  onceScreenEvent?(type: string, listener: Function): void;
  removeScreenEvent(type: string, listener: Function): void;
  free(): void;
  kill?(): void;
  destroy(): void;

  // Screenshot
  screenshot(xi?: number, xl?: number, yi?: number, yl?: number): string;

  // Style methods
  sattr(style?: Style, fg?: any, bg?: any): number;
  [key: string]: any;
}

// ==============================================
// Box Interface - Container widgets
// ==============================================

export interface BoxOptions extends ElementOptions {
  label?: string;
  hoverText?: string;
  [key: string]: any;
}

export interface BoxInterface extends ElementInterface {
  // Additional box-specific functionality would go here
}

// ==============================================
// Program Interface - Terminal control
// ==============================================

export interface ProgramOptions {
  input?: Readable;
  output?: Writable;
  log?: string;
  dump?: string;
  term?: string;
  terminal?: string;
  debug?: boolean;
  resizeTimeout?: number;
  [key: string]: any;
}

export interface ProgramInterface extends EventEmitterInterface {
  input: Readable;
  output: Writable;

  // Terminal state
  terminal: string;
  isAlt: boolean;
  x: number;
  y: number;
  savedX: number;
  savedY: number;
  cols: number;
  rows: number;
  scrollTop: number;
  scrollBottom: number;

  // Terminal control
  write(text: string): boolean;
  flush(): void;
  clear(): boolean;
  reset(): boolean;

  // Cursor control
  cup(row: number, col: number): boolean;
  cursorPos(): { x: number; y: number };
  hideCursor(): boolean;
  showCursor(): boolean;
  saveCursor(key?: string): any;
  restoreCursor(key?: string, hide?: boolean): any;
  lsaveCursor(key?: string): void;
  lrestoreCursor(key?: string, hide?: boolean): void;
  copyToClipboard(text: string): boolean;
  enableBracketedPaste(): any;
  disableBracketedPaste(): any;
  enableKittyKeyboard(flags?: number): any;
  disableKittyKeyboard(): any;
  enableSyncOutput(): any;
  disableSyncOutput(): any;

  // Screen control
  alternateBuffer(): boolean;
  normalBuffer(): boolean;
  csr(top: number, bottom: number): boolean;

  // Input handling
  enableMouse(): void;
  disableMouse(): void;
  setMouse(opt?: any, force?: boolean): void;

  // Events
  key(keys: string | string[], callback: Function): void;
  onceKey(keys: string | string[], callback: Function): void;
  unkey(keys: string | string[], callback: Function): void;
  bindMouse(): void;
  bindKeys(): void;

  // Cleanup
  destroy(): void;
  [key: string]: any;
}

// ==============================================
// Screen Interface - Top-level container
// ==============================================

export interface ScreenOptions extends ElementOptions {
  program?: ProgramInterface;
  smartCSR?: boolean;
  fastCSR?: boolean;
  useBCE?: boolean;
  resizeTimeout?: number;
  tabSize?: number;
  autoPadding?: boolean;
  cursor?: {
    artificial?: boolean;
    shape?: string;
    blink?: boolean;
    color?: string;
  };
  log?: string;
  dump?: string;
  debug?: boolean;
  warnings?: boolean;
  [key: string]: any;
}

export interface ScreenInterface extends ElementInterface {
  program: ProgramInterface;
  autoPadding: boolean;
  fullUnicode: boolean;
  dockBorders?: boolean;
  colorDepth: 'truecolor' | '256' | '16' | 'mono';
  syncOutput: boolean;
  theme: any;

  // Focus management
  focused: any;
  grabKeys: boolean;
  lockKeys: boolean;

  // Screen state
  title: string;
  cols: number;
  rows: number;

  // Rendering
  lines: any[][];
  olines: any[][];

  // Methods
  render(): void;
  requestRender(): void;
  flushRender(): void;
  setTheme(theme: any): void;
  draw(start: number, end: number): void;
  alloc(dirty?: boolean): void;
  realloc(): void;
  cleanSides(el: any): boolean;
  deleteLine(n: number, y: number, top: number, bottom: number): void;
  insertLine(n: number, y: number, top: number, bottom: number): void;
  fillRegion(
    attr: number,
    ch: string,
    xi: number,
    xl: number,
    yi: number,
    yl: number,
    override?: boolean
  ): void;
  clearRegion(
    xi: number,
    xl: number,
    yi: number,
    yl: number,
    override?: boolean
  ): void;

  // Focus methods
  saveFocus(): ElementInterface | null;
  restoreFocus(): ElementInterface | null;
  rewindFocus(): ElementInterface | null;
  focusOffset(offset: number): ElementInterface | null;
  focusNext(): ElementInterface | null;
  focusPrevious(): ElementInterface | null;
  focusPush(element: ElementInterface): void;
  focusPop(): ElementInterface | null;

  // Input handling
  key(keys: string | string[], callback: Function): void;
  onceKey(keys: string | string[], callback: Function): void;
  unkey(keys: string | string[], callback: Function): void;
  spawn(file: string, args?: string[], options?: any): any;
  exec(file: string, args?: string[], options?: any, callback?: Function): any;
  readEditor(options?: any, callback?: Function): void;
  setEffects(
    el: ElementInterface,
    fel: ElementInterface,
    over: any,
    out: any,
    effects: any,
    temp: any
  ): void;

  // Screen control
  enter(): void;
  leave(): void;
  postEnter(): void;

  // Event binding
  bindMouse(): void;
  bindKeys(): void;

  // Cleanup
  destroy(): void;

  // Debugging
  screenshot(
    xi?: number,
    xl?: number,
    yi?: number,
    yl?: number,
    term?: any
  ): string;
  copyToClipboard(text: string): boolean;
  cursorShape(shape: string, blink?: boolean): boolean;
  cursorColor(color: string): boolean;
  cursorReset(): boolean;

  // Title
  setTitle(title: string): boolean;

  // Warnings
  _exceptionHandler: Function;
  [key: string]: any;
}
