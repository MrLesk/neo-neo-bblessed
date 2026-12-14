/**
 * markdownview.ts - Zero-dependency TrueColor terminal Markdown renderer with tables, code highlighting, alerts, and OSC 8 links.
 */

import scrollableBox from './scrollablebox.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { sliceByDisplayWidth, stringDisplayWidth } from '../unicode.js';

const ScrollableBox = scrollableBox.ScrollableBox;

export interface MarkdownViewOptions {
  markdown?: string;
  [key: string]: any;
}

const CODE_KEYWORDS = new Set([
  'import',
  'export',
  'from',
  'const',
  'let',
  'var',
  'function',
  'async',
  'await',
  'return',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'class',
  'extends',
  'new',
  'interface',
  'type',
  'true',
  'false',
  'null',
  'undefined',
]);

function escapeTags(raw: string): string {
  return raw.replace(/\{/g, '{open}').replace(/\}/g, '{close}');
}

function highlightCodeLine(line: string, theme: Theme): string {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return `{${theme.textMuted}-fg}{italic}${escapeTags(line)}{/italic}{/${theme.textMuted}-fg}`;
  }

  const tokenRe =
    /("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;
  let lastIndex = 0;
  let out = '';
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(line))) {
    if (match.index > lastIndex) {
      out += escapeTags(line.slice(lastIndex, match.index));
    }
    const tok = match[0];
    if (tok[0] === '"' || tok[0] === "'" || tok[0] === '`') {
      out += `{${theme.success}-fg}${escapeTags(tok)}{/${theme.success}-fg}`;
    } else if (/^\d/.test(tok)) {
      out += `{${theme.warning}-fg}${escapeTags(tok)}{/${theme.warning}-fg}`;
    } else if (CODE_KEYWORDS.has(tok)) {
      out += `{${theme.info}-fg}{bold}${escapeTags(tok)}{/bold}{/${theme.info}-fg}`;
    } else {
      out += escapeTags(tok);
    }
    lastIndex = match.index + tok.length;
  }

  if (lastIndex < line.length) {
    out += escapeTags(line.slice(lastIndex));
  }
  return out;
}

function formatInlineMarkdown(text: string, theme: Theme): string {
  // Tokenize inline code, links, bold, italic, and strikethrough safely
  const inlineRe =
    /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|~~[^~]+~~|\*[^*]+\*)/g;
  let last = 0;
  let out = '';
  let m: RegExpExecArray | null;

  while ((m = inlineRe.exec(text))) {
    if (m.index > last) {
      out += escapeTags(text.slice(last, m.index));
    }
    const seg = m[0];
    if (seg.startsWith('`') && seg.endsWith('`')) {
      const inner = escapeTags(seg.slice(1, -1));
      out += `{${theme.surfaceElevated}-bg}{${theme.accent}-fg} ${inner} {/${theme.accent}-fg}{/${theme.surfaceElevated}-bg}`;
    } else if (seg.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(seg);
      if (linkMatch) {
        const label = escapeTags(linkMatch[1]);
        const url = linkMatch[2].trim();
        out += `{link=${url}}{${theme.accent}-fg}{underline}${label}{/underline}{/${theme.accent}-fg}{/link}`;
      } else {
        out += escapeTags(seg);
      }
    } else if (seg.startsWith('**') && seg.endsWith('**')) {
      out += `{bold}${escapeTags(seg.slice(2, -2))}{/bold}`;
    } else if (seg.startsWith('~~') && seg.endsWith('~~')) {
      out += `{${theme.textMuted}-fg}{strikethrough}${escapeTags(seg.slice(2, -2))}{/strikethrough}{/${theme.textMuted}-fg}`;
    } else if (seg.startsWith('*') && seg.endsWith('*')) {
      out += `{italic}${escapeTags(seg.slice(1, -1))}{/italic}`;
    } else {
      out += escapeTags(seg);
    }
    last = m.index + seg.length;
  }

  if (last < text.length) {
    out += escapeTags(text.slice(last));
  }
  return out;
}

function renderMarkdownTable(
  rawRows: string[],
  maxWidth: number,
  theme: Theme
): string[] {
  const parsedRows = rawRows.map(r =>
    r
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map(cell => cell.trim())
  );

  const dataRows = parsedRows.filter(
    row => !row.every(cell => /^:?-{2,}:?$/.test(cell))
  );
  if (dataRows.length === 0) return [];

  const colCount = Math.max(...dataRows.map(r => r.length));
  const widths = new Array<number>(colCount).fill(3);

  for (const row of dataRows) {
    for (let c = 0; c < colCount; c++) {
      const cell = row[c] ?? '';
      widths[c] = Math.max(widths[c], stringDisplayWidth(cell));
    }
  }

  const borderBudget = colCount * 3 + 1;
  const totalNatural = widths.reduce((a, b) => a + b, 0) + borderBudget;
  if (totalNatural > maxWidth && maxWidth > borderBudget + colCount * 3) {
    const targetSum = maxWidth - borderBudget;
    const natSum = widths.reduce((a, b) => a + b, 0);
    for (let c = 0; c < colCount; c++) {
      widths[c] = Math.max(3, Math.floor((widths[c] * targetSum) / natSum));
    }
  }

  const borderFg = theme.border;
  const top =
    `{${borderFg}-fg}┌` +
    widths.map(w => '─'.repeat(w + 2)).join('┬') +
    `┐{/${borderFg}-fg}`;
  const mid =
    `{${borderFg}-fg}├` +
    widths.map(w => '─'.repeat(w + 2)).join('┼') +
    `┤{/${borderFg}-fg}`;
  const bot =
    `{${borderFg}-fg}└` +
    widths.map(w => '─'.repeat(w + 2)).join('┴') +
    `┘{/${borderFg}-fg}`;

  const out: string[] = [top];

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    const cells: string[] = [];
    for (let c = 0; c < colCount; c++) {
      const { text: rawCell, width: rawCellCols } = sliceByDisplayWidth(
        row[c] ?? '',
        widths[c]
      );
      const pad = ' '.repeat(Math.max(0, widths[c] - rawCellCols));
      const formatted =
        r === 0
          ? `{${theme.accent}-fg}{bold}${escapeTags(rawCell)}${pad}{/bold}{/${theme.accent}-fg}`
          : `${formatInlineMarkdown(rawCell, theme)}${pad}`;
      cells.push(` ${formatted} `);
    }
    out.push(
      `{${borderFg}-fg}│{/${borderFg}-fg}` +
        cells.join(`{${borderFg}-fg}│{/${borderFg}-fg}`) +
        `{${borderFg}-fg}│{/${borderFg}-fg}`
    );
    if (r === 0 && dataRows.length > 1) {
      out.push(mid);
    }
  }

  out.push(bot);
  return out;
}

export function renderMarkdownToTags(
  markdown: string,
  width: number,
  theme: Theme
): string {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  const innerWidth = Math.max(16, width);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = /^```(\w*)/.exec(line.trim());
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'code';
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;

      const boxWidth = Math.max(12, innerWidth - 2);
      const headerLabel = ` ${lang} `;
      const ruleLen = Math.max(
        1,
        boxWidth - stringDisplayWidth(headerLabel) - 2
      );
      out.push(
        `{${theme.border}-fg}╭─{/${theme.border}-fg}{${theme.textMuted}-fg}${escapeTags(headerLabel)}{/${theme.textMuted}-fg}{${theme.border}-fg}${'─'.repeat(ruleLen)}╮{/${theme.border}-fg}`
      );
      for (const cl of codeLines) {
        const { text: clipped, width: clippedCols } = sliceByDisplayWidth(
          cl,
          boxWidth - 2
        );
        const pad = ' '.repeat(Math.max(0, boxWidth - 2 - clippedCols));
        out.push(
          `{${theme.border}-fg}│{/${theme.border}-fg}{${theme.surfaceAlt}-bg} ${highlightCodeLine(clipped, theme)}${pad} {/${theme.surfaceAlt}-bg}{${theme.border}-fg}│{/${theme.border}-fg}`
        );
      }
      out.push(
        `{${theme.border}-fg}╰${'─'.repeat(boxWidth)}╯{/${theme.border}-fg}`
      );
      continue;
    }

    // Pipe table
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i]);
        i++;
      }
      out.push(...renderMarkdownTable(tableLines, innerWidth, theme));
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line.trim())) {
      out.push(
        `{${theme.border}-fg}${'─'.repeat(innerWidth)}{/${theme.border}-fg}`
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const title = formatInlineMarkdown(headingMatch[2].trim(), theme);
      if (level === 1) {
        out.push(
          `{${theme.accent}-fg}{bold}${title}{/bold}{/${theme.accent}-fg}`
        );
        out.push(
          `{${theme.borderFocus}-fg}${'━'.repeat(Math.min(innerWidth, stringDisplayWidth(headingMatch[2].trim()) + 2))}{/${theme.borderFocus}-fg}`
        );
      } else if (level === 2) {
        out.push(
          `{${theme.info}-fg}{bold}▍ ${title}{/bold}{/${theme.info}-fg}`
        );
      } else {
        out.push(`{${theme.text}-fg}{bold}${title}{/bold}{/${theme.text}-fg}`);
      }
      i++;
      continue;
    }

    // Blockquote / GitHub Alert
    if (line.trimStart().startsWith('>')) {
      const body = line.trimStart().replace(/^>\s?/, '');
      const alertMatch =
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i.exec(body);
      if (alertMatch) {
        const kind = alertMatch[1].toUpperCase();
        const color =
          kind === 'TIP'
            ? theme.success
            : kind === 'WARNING' || kind === 'CAUTION'
              ? theme.warning
              : kind === 'IMPORTANT'
                ? theme.danger
                : theme.info;
        const rest = alertMatch[2]
          ? ` ${formatInlineMarkdown(alertMatch[2], theme)}`
          : '';
        out.push(`{${color}-fg}{bold}┃ ${kind}{/bold}{/${color}-fg}${rest}`);
      } else {
        out.push(
          `{${theme.accent}-fg}┃{/${theme.accent}-fg} {${theme.textMuted}-fg}${formatInlineMarkdown(body, theme)}{/${theme.textMuted}-fg}`
        );
      }
      i++;
      continue;
    }

    // Task / Bullet / Numbered list items
    const taskMatch = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.+)$/.exec(line);
    if (taskMatch) {
      const indent = taskMatch[1];
      const done = taskMatch[2].toLowerCase() === 'x';
      const box = done
        ? `{${theme.success}-fg}☑{/${theme.success}-fg}`
        : `{${theme.textMuted}-fg}☐{/${theme.textMuted}-fg}`;
      out.push(`${indent}${box} ${formatInlineMarkdown(taskMatch[3], theme)}`);
      i++;
      continue;
    }

    const bulletMatch = /^(\s*)[-*+]\s+(.+)$/.exec(line);
    if (bulletMatch) {
      out.push(
        `${bulletMatch[1]}{${theme.accent}-fg}•{/${theme.accent}-fg} ${formatInlineMarkdown(bulletMatch[2], theme)}`
      );
      i++;
      continue;
    }

    const numMatch = /^(\s*)(\d+\.)\s+(.+)$/.exec(line);
    if (numMatch) {
      out.push(
        `${numMatch[1]}{${theme.accent}-fg}${numMatch[2]}{/${theme.accent}-fg} ${formatInlineMarkdown(numMatch[3], theme)}`
      );
      i++;
      continue;
    }

    out.push(formatInlineMarkdown(line, theme));
    i++;
  }

  return out.join('\n');
}

export class MarkdownView extends ScrollableBox {
  type = 'markdownview';
  markdown: string;
  private lastRenderedWidth = -1;

  constructor(options: MarkdownViewOptions = {}) {
    const theme = getScreenTheme(options.screen || options.parent?.screen);
    super({
      tags: true,
      keys: true,
      vi: true,
      mouse: true,
      keyable: true,
      clickable: true,
      scrollable: true,
      alwaysScroll: true,
      wrap: true,
      ...options,
      style: {
        fg: theme.text,
        bg: theme.surface,
        border: { fg: theme.border },
        ...options.style,
      },
    });

    this.markdown = options.markdown ?? options.content ?? '';
    this.on('prerender', () => {
      const w = this.getInnerRenderWidth();
      if (w !== this.lastRenderedWidth) {
        this.refreshMarkdown(w);
      }
    });
    this.refreshMarkdown();
  }

  private getInnerRenderWidth(): number {
    const reserved = this.iwidth + (this.scrollbar ? 1 : 0);
    if (!this.detached) {
      try {
        const w = this.width - reserved;
        if (Number.isFinite(w) && w > 8) return w;
      } catch {
        // Fallback width
      }
    }
    if (typeof this.options?.width === 'number') {
      return Math.max(16, this.options.width - reserved);
    }
    return 72;
  }

  setMarkdown(markdown: string): void {
    this.markdown = markdown ?? '';
    this.refreshMarkdown();
    this.screen?.requestRender?.();
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.surface;
    if (this.border && this.style.border) {
      this.style.border.fg = theme.border;
    }
    this.refreshMarkdown();
  }

  refreshMarkdown(explicitWidth?: number): void {
    const w = explicitWidth ?? this.getInnerRenderWidth();
    this.lastRenderedWidth = w;
    const theme = getScreenTheme(this.screen);
    this.setContent(renderMarkdownToTags(this.markdown, w, theme));
  }
}

export function markdownview(options?: MarkdownViewOptions): MarkdownView {
  return new MarkdownView(options);
}
markdownview.MarkdownView = MarkdownView;

export default markdownview;
