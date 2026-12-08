/**
 * commandpalette.ts - Cmd+K / Ctrl+P fuzzy command launcher with subsequence scoring and highlighted matches.
 */

import boxFactory from './box.js';
import { TextInput } from './textinput.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { sliceByDisplayWidth, stringDisplayWidth } from '../unicode.js';

const Box = boxFactory.Box;

export interface CommandItem {
  id: string;
  title: string;
  category?: string;
  shortcut?: string;
  keywords?: string[];
  disabled?: boolean;
  action?: () => void;
}

export interface FuzzyMatchResult {
  score: number;
  positions: number[];
}

export function fuzzyMatch(
  query: string,
  candidate: string
): FuzzyMatchResult | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 1, positions: [] };

  const lower = candidate.toLowerCase();
  const positions: number[] = [];
  let qIdx = 0;
  let score = 0;
  let consecutive = 0;

  for (let i = 0; i < lower.length && qIdx < q.length; i++) {
    if (lower[i] === q[qIdx]) {
      positions.push(i);
      score += 10;
      if (i === 0) score += 18;
      else if (/[\s\-_/:.]/.test(candidate[i - 1])) score += 14;
      if (consecutive > 0) score += 8 * consecutive;
      consecutive++;
      qIdx++;
    } else {
      consecutive = 0;
    }
  }

  if (qIdx < q.length) return null;
  // Prefer compact matches
  score -= Math.max(0, candidate.length - q.length) * 0.25;
  return { score, positions };
}

export interface CommandPaletteOptions {
  commands?: CommandItem[];
  placeholder?: string;
  paletteWidth?: number | string;
  maxResults?: number;
  [key: string]: any;
}

interface RankedCommand {
  item: CommandItem;
  score: number;
  titlePositions: number[];
}

export class CommandPalette extends Box {
  type = 'commandpalette';
  commands: CommandItem[];
  maxResults: number;
  card: any;
  searchInput: TextInput;
  resultsBox: any;
  selectedIndex = 0;
  private ranked: RankedCommand[] = [];
  private priorFocused: any = null;

  constructor(options: CommandPaletteOptions = {}) {
    const screen = options.screen || options.parent?.screen;
    const theme = getScreenTheme(screen);

    super({
      parent: options.parent || screen,
      screen,
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      hidden: options.hidden !== false,
      clickable: true,
      mouse: true,
      style: {
        bg: '#000000',
        transparent: true,
      },
    });

    this.commands = options.commands ? [...options.commands] : [];
    this.maxResults = options.maxResults ?? 10;
    const totalHeight = this.maxResults + 5;

    this.card = new Box({
      parent: this,
      top: 3,
      left: 'center',
      width: options.paletteWidth ?? 68,
      height: totalHeight,
      border: 'rounded',
      shadow: true,
      tags: true,
      label: ` {bold}Command Palette{/bold} `,
      style: {
        fg: theme.text,
        bg: theme.surfaceElevated,
        border: { fg: theme.borderFocus },
        label: { fg: theme.accent },
      },
    });

    this.searchInput = new TextInput({
      parent: this.card,
      top: 0,
      left: 1,
      right: 1,
      height: 1,
      border: false,
      placeholder: options.placeholder ?? 'Type a command or search...',
      style: {
        fg: theme.text,
        bg: theme.surfaceAlt,
      },
    });

    this.resultsBox = new Box({
      parent: this.card,
      top: 2,
      left: 0,
      right: 0,
      bottom: 0,
      tags: true,
      mouse: true,
      clickable: true,
      wrap: false,
      style: {
        fg: theme.text,
        bg: theme.surfaceElevated,
      },
    });

    this.bindPaletteEvents();
    this.recomputeResults();
  }

  setCommands(commands: CommandItem[]): void {
    this.commands = [...commands];
    this.selectedIndex = 0;
    this.recomputeResults();
  }

  private bindPaletteEvents(): void {
    this.searchInput.on('change', () => {
      this.selectedIndex = 0;
      this.recomputeResults();
      this.screen?.requestRender?.();
    });

    this.searchInput.on('cancel', () => {
      this.close();
    });

    this.searchInput.on('submit', () => {
      this.executeSelected();
    });

    this.searchInput.on('keypress', (_ch: string, key: any) => {
      if (key?.name === 'down' || (key?.ctrl && key?.name === 'n')) {
        if (this.ranked.length > 0) {
          this.selectedIndex = (this.selectedIndex + 1) % this.ranked.length;
          this.renderResultsList();
          this.screen?.requestRender?.();
        }
        return;
      }
      if (key?.name === 'up' || (key?.ctrl && key?.name === 'p')) {
        if (this.ranked.length > 0) {
          this.selectedIndex =
            (this.selectedIndex - 1 + this.ranked.length) % this.ranked.length;
          this.renderResultsList();
          this.screen?.requestRender?.();
        }
      }
    });

    this.resultsBox.on('click', (data: any) => {
      if (!this.resultsBox.lpos || typeof data?.y !== 'number') return;
      const row = data.y - this.resultsBox.lpos.yi;
      if (row >= 0 && row < this.ranked.length) {
        this.selectedIndex = row;
        this.executeSelected();
      }
    });

    this.on('click', (data: any) => {
      const pos = this.card.lpos;
      if (
        pos &&
        data &&
        data.x >= pos.xi &&
        data.x < pos.xl &&
        data.y >= pos.yi &&
        data.y < pos.yl
      ) {
        return;
      }
      this.close();
    });
  }

  private recomputeResults(): void {
    const query = this.searchInput.getValue().trim();
    const matches: RankedCommand[] = [];

    for (const item of this.commands) {
      if (item.disabled) continue;
      if (!query) {
        matches.push({ item, score: 1, titlePositions: [] });
        continue;
      }
      const titleMatch = fuzzyMatch(query, item.title);
      const hay = [item.category || '', ...(item.keywords || [])].join(' ');
      const metaMatch = hay ? fuzzyMatch(query, hay) : null;

      if (titleMatch) {
        matches.push({
          item,
          score: titleMatch.score + 20,
          titlePositions: titleMatch.positions,
        });
      } else if (metaMatch) {
        matches.push({
          item,
          score: metaMatch.score,
          titlePositions: [],
        });
      }
    }

    if (query) {
      matches.sort((a, b) => b.score - a.score);
    }

    this.ranked = matches.slice(0, this.maxResults);
    if (this.selectedIndex >= this.ranked.length) {
      this.selectedIndex = Math.max(0, this.ranked.length - 1);
    }
    this.renderResultsList();
  }

  private formatHighlightedTitle(
    title: string,
    positions: number[],
    accent: string,
    maxCols: number
  ): string {
    const clipped = sliceByDisplayWidth(title, maxCols).text;
    if (positions.length === 0) {
      return clipped.replace(/\{/g, '{open}').replace(/\}/g, '{close}');
    }
    const posSet = new Set(positions);
    let out = '';
    for (let i = 0; i < clipped.length; i++) {
      const ch =
        clipped[i] === '{'
          ? '{open}'
          : clipped[i] === '}'
            ? '{close}'
            : clipped[i];
      if (posSet.has(i)) {
        out += `{${accent}-fg}{bold}${ch}{/bold}{/${accent}-fg}`;
      } else {
        out += ch;
      }
    }
    return out;
  }

  private renderResultsList(): void {
    const theme = getScreenTheme(this.screen);
    let rowWidth = 64;
    if (!this.detached && this.card) {
      try {
        const w = this.card.width - 2;
        if (Number.isFinite(w) && w > 10) rowWidth = w;
      } catch {
        // Fallback width
      }
    }

    if (this.ranked.length === 0) {
      this.resultsBox.setContent(
        `  {${theme.textMuted}-fg}No matching commands{/}`
      );
      return;
    }

    const lines: string[] = [];
    for (let i = 0; i < this.ranked.length; i++) {
      const { item, titlePositions } = this.ranked[i];
      const active = i === this.selectedIndex;
      const prefix = active ? ' ▸ ' : '   ';
      const catPrefix = item.category ? `${item.category}: ` : '';
      const shortcutText = item.shortcut ? ` ${item.shortcut} ` : '';
      const shortcutCols = stringDisplayWidth(shortcutText);
      const catCols = stringDisplayWidth(catPrefix);
      const availTitleCols = Math.max(
        8,
        rowWidth - 3 - catCols - shortcutCols - 1
      );

      const { text: plainClippedTitle, width: titleCols } = sliceByDisplayWidth(
        item.title,
        availTitleCols
      );
      const padCols = Math.max(
        1,
        rowWidth - 3 - catCols - titleCols - shortcutCols
      );

      const highlighted = this.formatHighlightedTitle(
        item.title,
        titlePositions,
        active ? theme.selectionFg : theme.accent,
        availTitleCols
      );

      const catStyled = catPrefix
        ? `{${active ? theme.selectionFg : theme.textMuted}-fg}${catPrefix}{/}`
        : '';
      const shortcutStyled = shortcutText
        ? `{${theme.textMuted}-fg}${shortcutText}{/}`
        : '';

      const lineBody = `${prefix}${catStyled}${highlighted}${' '.repeat(padCols)}${shortcutStyled}`;
      if (active) {
        lines.push(
          `{${theme.selectionBg}-bg}{${theme.selectionFg}-fg}${lineBody}{/}`
        );
      } else {
        lines.push(lineBody);
      }
    }

    this.resultsBox.setContent(lines.join('\n'));
  }

  executeSelected(): boolean {
    const current = this.ranked[this.selectedIndex];
    if (!current) return false;
    const item = current.item;
    this.close();
    if (typeof item.action === 'function') {
      item.action();
    }
    this.emit('select', item);
    return true;
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.card.style.fg = theme.text;
    this.card.style.bg = theme.surfaceElevated;
    if (this.card.style.border) this.card.style.border.fg = theme.borderFocus;
    this.resultsBox.style.fg = theme.text;
    this.resultsBox.style.bg = theme.surfaceElevated;
    this.searchInput.applyTheme(theme);
    this.renderResultsList();
  }

  open(initialQuery = ''): this {
    if (this.hidden) {
      this.priorFocused = this.screen?.focused ?? null;
    }
    this.show();
    this.setFront();
    this.searchInput.setValue(initialQuery, true);
    this.selectedIndex = 0;
    this.recomputeResults();
    this.searchInput.focus();
    this.emit('open');
    this.screen?.requestRender?.();
    return this;
  }

  close(): this {
    if (this.hidden) return this;
    this.hide();
    if (
      this.priorFocused &&
      !this.priorFocused.detached &&
      !this.priorFocused.hidden &&
      typeof this.priorFocused.focus === 'function'
    ) {
      this.priorFocused.focus();
    }
    this.priorFocused = null;
    this.emit('close');
    this.screen?.requestRender?.();
    return this;
  }

  toggle(): this {
    return this.hidden ? this.open() : this.close();
  }
}

export function commandpalette(
  options?: CommandPaletteOptions
): CommandPalette {
  return new CommandPalette(options);
}
commandpalette.CommandPalette = CommandPalette;

export default commandpalette;
