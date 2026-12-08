/**
 * keys.ts - terminal key, Bracketed Paste, Kitty Keyboard Protocol, and modifyOtherKeys parser
 * Copyright (c) 2010-2015, Joyent, Inc. and other contributors (MIT License)
 * Copyright (c) 2026, neo-neo-bblessed contributors (MIT License)
 */

import { StringDecoder } from 'string_decoder';
import { segmentGraphemes } from './unicode.js';

export interface KeypressEvent {
  name?: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  super?: boolean;
  repeat?: boolean;
  eventType?: 'press' | 'repeat' | 'release';
  sequence?: string;
  code?: string;
  [key: string]: any;
}

export interface KeypressStream {
  _keypressDecoder?: StringDecoder;
  _inBracketedPaste?: boolean;
  _bracketedPasteBuffer?: string;
  _bracketedPasteTail?: string;
  encoding?: string;
  listeners(event: string): Function[];
  listenerCount?(event: string): number;
  on(event: string, listener: Function): this;
  once(event: string, listener: Function): this;
  removeListener(event: string, listener: Function): this;
  removeAllListeners(event?: string): this;
  emit(event: string, ...args: any[]): boolean;
}

const PASTE_START = '\x1b[200~';
const PASTE_END = '\x1b[201~';

function hasInputListeners(stream: KeypressStream): boolean {
  const count = (ev: string) =>
    stream.listenerCount
      ? stream.listenerCount(ev)
      : stream.listeners(ev).length;
  return count('keypress') > 0 || count('paste') > 0;
}

export function emitKeypressEvents(stream: KeypressStream): void {
  if (stream._keypressDecoder) return;
  stream._keypressDecoder = new StringDecoder('utf8');
  stream._inBracketedPaste = false;
  stream._bracketedPasteBuffer = '';
  stream._bracketedPasteTail = '';

  function onData(b: Buffer | string): void {
    if (hasInputListeners(stream)) {
      const r = typeof b === 'string' ? b : stream._keypressDecoder!.write(b);
      if (r) emitKeys(stream, r);
    } else {
      stream.removeListener('data', onData);
      stream.on('newListener', onNewListener);
    }
  }

  function onNewListener(event: string): void {
    if (event === 'keypress' || event === 'paste') {
      stream.on('data', onData);
      stream.removeListener('newListener', onNewListener);
    }
  }

  if (hasInputListeners(stream)) {
    stream.on('data', onData);
  } else {
    stream.on('newListener', onNewListener);
  }
}

const KITTY_FUNCTIONAL_CODEPOINTS: Record<number, string> = {
  27: 'escape',
  13: 'return',
  9: 'tab',
  127: 'backspace',
  8: 'backspace',
  32: 'space',
  57348: 'insert',
  57349: 'delete',
  57350: 'left',
  57351: 'right',
  57352: 'up',
  57353: 'down',
  57354: 'pageup',
  57355: 'pagedown',
  57356: 'home',
  57357: 'end',
  57364: 'f1',
  57365: 'f2',
  57366: 'f3',
  57367: 'f4',
  57368: 'f5',
  57369: 'f6',
  57370: 'f7',
  57371: 'f8',
  57372: 'f9',
  57373: 'f10',
  57374: 'f11',
  57375: 'f12',
};

const CSI_CODE_MAP: Record<
  string,
  { name: string; shift?: boolean; ctrl?: boolean }
> = {
  OP: { name: 'f1' },
  OQ: { name: 'f2' },
  OR: { name: 'f3' },
  OS: { name: 'f4' },
  '[11~': { name: 'f1' },
  '[12~': { name: 'f2' },
  '[13~': { name: 'f3' },
  '[14~': { name: 'f4' },
  '[[A': { name: 'f1' },
  '[[B': { name: 'f2' },
  '[[C': { name: 'f3' },
  '[[D': { name: 'f4' },
  '[[E': { name: 'f5' },
  '[15~': { name: 'f5' },
  '[17~': { name: 'f6' },
  '[18~': { name: 'f7' },
  '[19~': { name: 'f8' },
  '[20~': { name: 'f9' },
  '[21~': { name: 'f10' },
  '[23~': { name: 'f11' },
  '[24~': { name: 'f12' },
  '[A': { name: 'up' },
  '[B': { name: 'down' },
  '[C': { name: 'right' },
  '[D': { name: 'left' },
  '[E': { name: 'clear' },
  '[F': { name: 'end' },
  '[H': { name: 'home' },
  OA: { name: 'up' },
  OB: { name: 'down' },
  OC: { name: 'right' },
  OD: { name: 'left' },
  OE: { name: 'clear' },
  OF: { name: 'end' },
  OH: { name: 'home' },
  '[1~': { name: 'home' },
  '[2~': { name: 'insert' },
  '[3~': { name: 'delete' },
  '[4~': { name: 'end' },
  '[5~': { name: 'pageup' },
  '[6~': { name: 'pagedown' },
  '[[5~': { name: 'pageup' },
  '[[6~': { name: 'pagedown' },
  '[7~': { name: 'home' },
  '[8~': { name: 'end' },
  '[a': { name: 'up', shift: true },
  '[b': { name: 'down', shift: true },
  '[c': { name: 'right', shift: true },
  '[d': { name: 'left', shift: true },
  '[e': { name: 'clear', shift: true },
  '[2$': { name: 'insert', shift: true },
  '[3$': { name: 'delete', shift: true },
  '[5$': { name: 'pageup', shift: true },
  '[6$': { name: 'pagedown', shift: true },
  '[7$': { name: 'home', shift: true },
  '[8$': { name: 'end', shift: true },
  Oa: { name: 'up', ctrl: true },
  Ob: { name: 'down', ctrl: true },
  Oc: { name: 'right', ctrl: true },
  Od: { name: 'left', ctrl: true },
  Oe: { name: 'clear', ctrl: true },
  '[2^': { name: 'insert', ctrl: true },
  '[3^': { name: 'delete', ctrl: true },
  '[5^': { name: 'pageup', ctrl: true },
  '[6^': { name: 'pagedown', ctrl: true },
  '[7^': { name: 'home', ctrl: true },
  '[8^': { name: 'end', ctrl: true },
  '[Z': { name: 'tab', shift: true },
};

const metaKeyCodeReAnywhere = /(?:\x1b)([a-zA-Z0-9])/;
const metaKeyCodeRe = new RegExp('^' + metaKeyCodeReAnywhere.source + '$');
const kittyCsiUReAnywhere = /\x1b\[(\d+)(?::(\d+))?(?:;(\d+)(?::(\d+))?)?u/;
const kittyCsiURe = new RegExp('^' + kittyCsiUReAnywhere.source + '$');
const modifyOtherKeysReAnywhere = /\x1b\[27;(\d+);(\d+)~/;
const modifyOtherKeysRe = new RegExp(
  '^' + modifyOtherKeysReAnywhere.source + '$'
);

const functionKeyCodeReAnywhere = new RegExp(
  '(?:\x1b+)(O|N|\\[|\\[\\[)(?:' +
    [
      '(\\d+)(?:;(\\d+)(?::(\\d+))?)?([~^$])',
      '(?:M([@ #!a`])(.)(.))',
      '(?:1;)?(\\d+)?(?::(\\d+))?([a-zA-Z])',
    ].join('|') +
    ')'
);
const functionKeyCodeRe = new RegExp('^' + functionKeyCodeReAnywhere.source);

const escapeCodeReAnywhere = new RegExp(
  [
    kittyCsiUReAnywhere.source,
    modifyOtherKeysReAnywhere.source,
    functionKeyCodeReAnywhere.source,
    metaKeyCodeReAnywhere.source,
    /\x1b./.source,
  ].join('|')
);

function consumeBracketedPaste(stream: KeypressStream, input: string): string {
  let remaining = (stream._bracketedPasteTail || '') + input;
  stream._bracketedPasteTail = '';
  let nonPasteOut = '';

  while (remaining.length > 0) {
    if (stream._inBracketedPaste) {
      const endIdx = remaining.indexOf(PASTE_END);
      if (endIdx !== -1) {
        stream._bracketedPasteBuffer =
          (stream._bracketedPasteBuffer || '') + remaining.slice(0, endIdx);
        const payload = stream._bracketedPasteBuffer;
        stream._bracketedPasteBuffer = '';
        stream._inBracketedPaste = false;
        stream.emit('paste', payload);
        remaining = remaining.slice(endIdx + PASTE_END.length);
        continue;
      }

      // Hold back trailing prefix of PASTE_END across chunk boundaries
      let holdLen = 0;
      const maxCheck = Math.min(PASTE_END.length - 1, remaining.length);
      for (let len = maxCheck; len >= 1; len--) {
        if (PASTE_END.startsWith(remaining.slice(-len))) {
          holdLen = len;
          break;
        }
      }

      if (holdLen > 0) {
        stream._bracketedPasteBuffer =
          (stream._bracketedPasteBuffer || '') +
          remaining.slice(0, remaining.length - holdLen);
        stream._bracketedPasteTail = remaining.slice(-holdLen);
      } else {
        stream._bracketedPasteBuffer =
          (stream._bracketedPasteBuffer || '') + remaining;
      }
      remaining = '';
    } else {
      const startIdx = remaining.indexOf(PASTE_START);
      if (startIdx === -1) {
        nonPasteOut += remaining;
        remaining = '';
      } else {
        nonPasteOut += remaining.slice(0, startIdx);
        stream._inBracketedPaste = true;
        stream._bracketedPasteBuffer = '';
        remaining = remaining.slice(startIdx + PASTE_START.length);
      }
    }
  }

  return nonPasteOut;
}

function decodeCodepointKey(
  sequence: string,
  codepoint: number,
  shiftedCp: number | undefined,
  modifierRaw: number,
  eventRaw: number
): { ch?: string; key?: KeypressEvent; isRelease: boolean } {
  const mod = Math.max(0, modifierRaw - 1);
  const shift = Boolean(mod & 1);
  const meta = Boolean(mod & 2) || Boolean(mod & 8);
  const ctrl = Boolean(mod & 4);
  const sup = Boolean(mod & 8);
  const eventType: 'press' | 'repeat' | 'release' =
    eventRaw === 3 ? 'release' : eventRaw === 2 ? 'repeat' : 'press';

  const key: KeypressEvent = {
    sequence,
    name: undefined,
    ctrl,
    meta,
    shift,
    super: sup,
    repeat: eventType === 'repeat',
    eventType,
  };

  let ch: string | undefined;

  if (KITTY_FUNCTIONAL_CODEPOINTS[codepoint]) {
    key.name = KITTY_FUNCTIONAL_CODEPOINTS[codepoint];
    if (codepoint === 32 && !ctrl && !meta) {
      ch = ' ';
    }
  } else if (codepoint >= 32 && codepoint <= 0x10ffff) {
    const effectiveCp = shift && shiftedCp ? shiftedCp : codepoint;
    const glyph = String.fromCodePoint(effectiveCp);
    const baseGlyph = String.fromCodePoint(codepoint);
    if (/^[a-zA-Z]$/.test(baseGlyph)) {
      key.name = baseGlyph.toLowerCase();
    } else {
      key.name = baseGlyph;
    }
    if (!ctrl && !meta) {
      ch = glyph;
    }
  }

  return {
    ch,
    key: key.name ? key : undefined,
    isRelease: eventType === 'release',
  };
}

function emitKeys(stream: KeypressStream, raw: string | Buffer): void {
  let s: string;
  if (Buffer.isBuffer(raw)) {
    if (raw[0] > 127 && raw[1] === undefined) {
      const buf = Buffer.from(raw);
      buf[0] -= 128;
      s = '\x1b' + buf.toString((stream.encoding as BufferEncoding) || 'utf-8');
    } else {
      s = raw.toString((stream.encoding as BufferEncoding) || 'utf-8');
    }
  } else {
    s = raw;
  }

  if (
    stream._inBracketedPaste ||
    s.includes(PASTE_START) ||
    s.includes(PASTE_END)
  ) {
    s = consumeBracketedPaste(stream, s);
    if (!s) return;
  }

  if (isMouse(s)) return;

  let buffer: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = escapeCodeReAnywhere.exec(s))) {
    buffer = buffer.concat(segmentGraphemes(s.slice(0, match.index)));
    buffer.push(match[0]);
    s = s.slice(match.index + match[0].length);
  }
  buffer = buffer.concat(segmentGraphemes(s));

  for (const token of buffer) {
    // 1. Kitty Keyboard Protocol CSI u
    const kittyMatch = kittyCsiURe.exec(token);
    if (kittyMatch) {
      const cp = parseInt(kittyMatch[1], 10);
      const shiftedCp = kittyMatch[2] ? parseInt(kittyMatch[2], 10) : undefined;
      const modRaw = kittyMatch[3] ? parseInt(kittyMatch[3], 10) : 1;
      const evRaw = kittyMatch[4] ? parseInt(kittyMatch[4], 10) : 1;
      const decoded = decodeCodepointKey(token, cp, shiftedCp, modRaw, evRaw);
      if (decoded.isRelease) {
        if (decoded.key) stream.emit('keyrelease', decoded.ch, decoded.key);
      } else if (decoded.key || decoded.ch) {
        stream.emit('keypress', decoded.ch, decoded.key);
      }
      continue;
    }

    // 2. xterm modifyOtherKeys CSI 27;mod;cp ~
    const mokMatch = modifyOtherKeysRe.exec(token);
    if (mokMatch) {
      const modRaw = parseInt(mokMatch[1], 10) || 1;
      const cp = parseInt(mokMatch[2], 10);
      const decoded = decodeCodepointKey(token, cp, undefined, modRaw, 1);
      if (decoded.key || decoded.ch) {
        stream.emit('keypress', decoded.ch, decoded.key);
      }
      continue;
    }

    let ch: string | undefined;
    let key: KeypressEvent | undefined = {
      sequence: token,
      name: undefined,
      ctrl: false,
      meta: false,
      shift: false,
    };
    let parts: RegExpExecArray | null;

    if (token === '\r') {
      key.name = 'return';
    } else if (token === '\n') {
      key.name = 'enter';
    } else if (token === '\t') {
      key.name = 'tab';
    } else if (
      token === '\b' ||
      token === '\x7f' ||
      token === '\x1b\x7f' ||
      token === '\x1b\b'
    ) {
      key.name = 'backspace';
      key.meta = token.charAt(0) === '\x1b';
    } else if (token === '\x1b' || token === '\x1b\x1b') {
      key.name = 'escape';
      key.meta = token.length === 2;
    } else if (token === ' ' || token === '\x1b ') {
      key.name = 'space';
      key.meta = token.length === 2;
    } else if (token.length === 1 && token <= '\x1a') {
      key.name = String.fromCharCode(
        token.charCodeAt(0) + 'a'.charCodeAt(0) - 1
      );
      key.ctrl = true;
    } else if (token.length === 1 && token >= 'a' && token <= 'z') {
      key.name = token;
    } else if (token.length === 1 && token >= 'A' && token <= 'Z') {
      key.name = token.toLowerCase();
      key.shift = true;
    } else if ((parts = metaKeyCodeRe.exec(token))) {
      key.name = parts[1].toLowerCase();
      key.meta = true;
      key.shift = /^[A-Z]$/.test(parts[1]);
    } else if ((parts = functionKeyCodeRe.exec(token))) {
      const code =
        (parts[1] || '') +
        (parts[2] || '') +
        (parts[5] || '') +
        (parts[11] || '');
      const modifier = Number(parts[3] || parts[9] || 1) - 1;
      const eventRaw = Number(parts[4] || parts[10] || 1);

      key.ctrl = Boolean(modifier & 4);
      key.meta = Boolean(modifier & 10);
      key.shift = Boolean(modifier & 1);
      key.code = code;

      const mapped = CSI_CODE_MAP[code];
      if (mapped) {
        key.name = mapped.name;
        if (mapped.shift) key.shift = true;
        if (mapped.ctrl) key.ctrl = true;
      } else {
        key.name = 'undefined';
      }

      if (eventRaw === 3) {
        key.eventType = 'release';
        stream.emit('keyrelease', undefined, key);
        continue;
      }
      if (eventRaw === 2) {
        key.repeat = true;
        key.eventType = 'repeat';
      }
    }

    if (key.name === undefined) {
      key = undefined;
    }

    if (segmentGraphemes(token).length === 1) {
      ch = token;
    }

    if (key || ch) {
      stream.emit('keypress', ch, key);
    }
  }
}

function isMouse(s: string): boolean {
  return (
    /\x1b\[M/.test(s) ||
    /\x1b\[M([\x00\u0020-\uffff]{3})/.test(s) ||
    /\x1b\[(\d+;\d+;\d+)M/.test(s) ||
    /\x1b\[<(\d+;\d+;\d+)([mM])/.test(s) ||
    /\x1b\[<(\d+;\d+;\d+;\d+)&w/.test(s) ||
    /\x1b\[24([0135])~\[(\d+),(\d+)\]\r/.test(s) ||
    /\x1b\[(O|I)/.test(s)
  );
}

export default { emitKeypressEvents };
