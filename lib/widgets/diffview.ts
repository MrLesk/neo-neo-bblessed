/**
 * diffview.ts - TrueColor Unified and Split side-by-side DiffView with LCS diffing, line numbers, and intra-line highlights.
 */

import scrollableBox from './scrollablebox.js';
import { getScreenTheme, type Theme } from '../themes.js';
import { sliceByDisplayWidth } from '../unicode.js';

const ScrollableBox = scrollableBox.ScrollableBox;

export type DiffDisplayMode = 'unified' | 'split';

export interface DiffLineEntry {
  kind: 'context' | 'add' | 'del' | 'header';
  oldLine?: number;
  newLine?: number;
  text: string;
  pairedText?: string;
}

export interface DiffViewOptions {
  before?: string;
  after?: string;
  patch?: string;
  fileName?: string;
  mode?: DiffDisplayMode;
  [key: string]: any;
}

function escapeTags(s: string): string {
  return s.replace(/\{/g, '{open}').replace(/\}/g, '{close}');
}

export function computeLineDiff(
  before: string,
  after: string
): DiffLineEntry[] {
  const a = (before ?? '').replace(/\r\n/g, '\n').split('\n');
  const b = (after ?? '').replace(/\r\n/g, '\n').split('\n');
  const n = a.length;
  const m = b.length;

  // Bounded LCS matrix (falls back to linear prefix/suffix + hunk for massive files)
  if (n * m > 400_000) {
    const simple: DiffLineEntry[] = [];
    for (let i = 0; i < n; i++) {
      simple.push({ kind: 'del', oldLine: i + 1, text: a[i] });
    }
    for (let j = 0; j < m; j++) {
      simple.push({ kind: 'add', newLine: j + 1, text: b[j] });
    }
    return simple;
  }

  const dp = new Int32Array((n + 1) * (m + 1));
  const stride = m + 1;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
      } else {
        const down = dp[(i + 1) * stride + j];
        const right = dp[i * stride + (j + 1)];
        dp[i * stride + j] = down >= right ? down : right;
      }
    }
  }

  const entries: DiffLineEntry[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      entries.push({
        kind: 'context',
        oldLine: i + 1,
        newLine: j + 1,
        text: a[i],
      });
      i++;
      j++;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
      entries.push({ kind: 'del', oldLine: i + 1, text: a[i] });
      i++;
    } else {
      entries.push({ kind: 'add', newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < n) {
    entries.push({ kind: 'del', oldLine: i + 1, text: a[i] });
    i++;
  }
  while (j < m) {
    entries.push({ kind: 'add', newLine: j + 1, text: b[j] });
    j++;
  }

  return entries;
}

export function parseUnifiedPatch(patch: string): DiffLineEntry[] {
  const lines = (patch ?? '').replace(/\r\n/g, '\n').split('\n');
  const out: DiffLineEntry[] = [];
  let oldNum = 1;
  let newNum = 1;

  for (const line of lines) {
    if (
      line.startsWith('diff ') ||
      line.startsWith('index ') ||
      line.startsWith('--- ') ||
      line.startsWith('+++ ')
    ) {
      continue;
    }
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
    if (hunk) {
      oldNum = parseInt(hunk[1], 10);
      newNum = parseInt(hunk[2], 10);
      out.push({ kind: 'header', text: line });
      continue;
    }
    if (line.startsWith('+')) {
      out.push({ kind: 'add', newLine: newNum++, text: line.slice(1) });
    } else if (line.startsWith('-')) {
      out.push({ kind: 'del', oldLine: oldNum++, text: line.slice(1) });
    } else if (line.startsWith(' ')) {
      out.push({
        kind: 'context',
        oldLine: oldNum++,
        newLine: newNum++,
        text: line.slice(1),
      });
    } else if (line.length > 0) {
      out.push({ kind: 'context', text: line });
    }
  }
  return out;
}

function highlightIntraLineSpan(
  primary: string,
  counterpart: string | undefined,
  maxCols: number,
  baseBg: string,
  emBg: string,
  fg: string
): string {
  const { text: clipped, width: clippedCols } = sliceByDisplayWidth(
    primary,
    maxCols
  );
  const pad = ' '.repeat(Math.max(0, maxCols - clippedCols));
  if (!counterpart) {
    return `{${baseBg}-bg}{${fg}-fg}${escapeTags(clipped + pad)}{/${fg}-fg}{/${baseBg}-bg}`;
  }

  let prefix = 0;
  const minLen = Math.min(clipped.length, counterpart.length);
  while (prefix < minLen && clipped[prefix] === counterpart[prefix]) {
    prefix++;
  }
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    clipped[clipped.length - 1 - suffix] ===
      counterpart[counterpart.length - 1 - suffix]
  ) {
    suffix++;
  }

  const head = escapeTags(clipped.slice(0, prefix));
  const mid = escapeTags(clipped.slice(prefix, clipped.length - suffix));
  const tail = escapeTags(clipped.slice(clipped.length - suffix) + pad);

  if (!mid) {
    return `{${baseBg}-bg}{${fg}-fg}${head}${tail}{/${fg}-fg}{/${baseBg}-bg}`;
  }

  return (
    `{${baseBg}-bg}{${fg}-fg}${head}{/${fg}-fg}{/${baseBg}-bg}` +
    `{${emBg}-bg}{${fg}-fg}{bold}${mid}{/bold}{/${fg}-fg}{/${emBg}-bg}` +
    `{${baseBg}-bg}{${fg}-fg}${tail}{/${fg}-fg}{/${baseBg}-bg}`
  );
}

export class DiffView extends ScrollableBox {
  type = 'diffview';
  mode: DiffDisplayMode;
  fileName?: string;
  entries: DiffLineEntry[] = [];
  private lastWidth = -1;

  constructor(options: DiffViewOptions = {}) {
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
      wrap: false,
      ...options,
      style: {
        fg: theme.text,
        bg: theme.surface,
        border: { fg: theme.border },
        ...options.style,
      },
    });

    this.mode = options.mode ?? 'unified';
    this.fileName = options.fileName;

    if (options.patch != null) {
      this.entries = parseUnifiedPatch(options.patch);
    } else if (options.before != null || options.after != null) {
      this.entries = computeLineDiff(options.before ?? '', options.after ?? '');
    }

    this.on('prerender', () => {
      const w = this.getViewportWidth();
      if (w !== this.lastWidth) {
        this.rebuildDiffContent(w);
      }
    });

    this.rebuildDiffContent();
  }

  private getViewportWidth(): number {
    if (!this.detached) {
      try {
        const w = this.width - this.iwidth;
        if (Number.isFinite(w) && w > 12) return w;
      } catch {
        // Fallback width
      }
    }
    if (typeof this.options?.width === 'number') {
      return Math.max(24, this.options.width - (this.border ? 2 : 0));
    }
    return 80;
  }

  setDiff(before: string, after: string, fileName?: string): void {
    if (fileName !== undefined) this.fileName = fileName;
    this.entries = computeLineDiff(before, after);
    this.rebuildDiffContent();
    this.screen?.requestRender?.();
  }

  setPatch(patch: string, fileName?: string): void {
    if (fileName !== undefined) this.fileName = fileName;
    this.entries = parseUnifiedPatch(patch);
    this.rebuildDiffContent();
    this.screen?.requestRender?.();
  }

  setMode(mode: DiffDisplayMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.rebuildDiffContent();
    this.screen?.requestRender?.();
  }

  toggleMode(): DiffDisplayMode {
    const next = this.mode === 'unified' ? 'split' : 'unified';
    this.setMode(next);
    return next;
  }

  get stats(): { additions: number; deletions: number } {
    let additions = 0;
    let deletions = 0;
    for (const e of this.entries) {
      if (e.kind === 'add') additions++;
      else if (e.kind === 'del') deletions++;
    }
    return { additions, deletions };
  }

  applyTheme(theme: Theme = getScreenTheme(this.screen)): void {
    this.style.fg = theme.text;
    this.style.bg = theme.surface;
    if (this.border && this.style.border) {
      this.style.border.fg = theme.border;
    }
    this.rebuildDiffContent();
  }

  private getDiffPalette(theme: Theme) {
    const isLight = theme.mode === 'light';
    return {
      delBg: isLight ? '#fee2e2' : '#2d1218',
      delEmBg: isLight ? '#fecaca' : '#581c28',
      delFg: isLight ? '#991b1b' : '#fca5a5',
      addBg: isLight ? '#dcfce7' : '#0f291e',
      addEmBg: isLight ? '#bbf7d0' : '#184e35',
      addFg: isLight ? '#166534' : '#86efac',
    };
  }

  private rebuildDiffContent(explicitWidth?: number): void {
    const width = explicitWidth ?? this.getViewportWidth();
    this.lastWidth = width;
    const theme = getScreenTheme(this.screen);
    const pal = this.getDiffPalette(theme);
    const { additions, deletions } = this.stats;

    const lines: string[] = [];
    if (this.fileName) {
      lines.push(
        `{${theme.surfaceElevated}-bg} {bold}${escapeTags(this.fileName)}{/bold}  {${theme.success}-fg}+${additions}{/${theme.success}-fg} {${theme.danger}-fg}-${deletions}{/${theme.danger}-fg} {${theme.textMuted}-fg}[${this.mode}]{/${theme.textMuted}-fg} {/${theme.surfaceElevated}-bg}`
      );
    }

    if (this.mode === 'split') {
      lines.push(...this.renderSplitRows(width, theme, pal));
    } else {
      lines.push(...this.renderUnifiedRows(width, theme, pal));
    }

    this.setContent(lines.join('\n'));
  }

  private renderUnifiedRows(
    width: number,
    theme: Theme,
    pal: ReturnType<DiffView['getDiffPalette']>
  ): string[] {
    const out: string[] = [];
    const codeCols = Math.max(8, width - 12);

    for (let idx = 0; idx < this.entries.length; idx++) {
      const e = this.entries[idx];
      if (e.kind === 'header') {
        out.push(`{${theme.info}-fg}${escapeTags(e.text)}{/${theme.info}-fg}`);
        continue;
      }

      const oldStr =
        e.oldLine != null ? String(e.oldLine).padStart(4, ' ') : '    ';
      const newStr =
        e.newLine != null ? String(e.newLine).padStart(4, ' ') : '    ';

      if (e.kind === 'del') {
        const nextEntry = this.entries[idx + 1];
        const pair = nextEntry?.kind === 'add' ? nextEntry.text : undefined;
        const body = highlightIntraLineSpan(
          `- ${e.text}`,
          pair ? `- ${pair}` : undefined,
          codeCols + 2,
          pal.delBg,
          pal.delEmBg,
          pal.delFg
        );
        out.push(
          `{${theme.danger}-fg}${oldStr} ${newStr}{/${theme.danger}-fg} ${body}`
        );
      } else if (e.kind === 'add') {
        const prevEntry = this.entries[idx - 1];
        const pair = prevEntry?.kind === 'del' ? prevEntry.text : undefined;
        const body = highlightIntraLineSpan(
          `+ ${e.text}`,
          pair ? `+ ${pair}` : undefined,
          codeCols + 2,
          pal.addBg,
          pal.addEmBg,
          pal.addFg
        );
        out.push(
          `{${theme.success}-fg}${oldStr} ${newStr}{/${theme.success}-fg} ${body}`
        );
      } else {
        const clipped = sliceByDisplayWidth(`  ${e.text}`, codeCols + 2).text;
        out.push(
          `{${theme.textMuted}-fg}${oldStr} ${newStr}{/${theme.textMuted}-fg} ${escapeTags(clipped)}`
        );
      }
    }
    return out;
  }

  private renderSplitRows(
    width: number,
    theme: Theme,
    pal: ReturnType<DiffView['getDiffPalette']>
  ): string[] {
    const out: string[] = [];
    const halfWidth = Math.max(12, Math.floor((width - 3) / 2));
    const codeCols = Math.max(6, halfWidth - 6);

    let idx = 0;
    while (idx < this.entries.length) {
      const cur = this.entries[idx];
      if (cur.kind === 'header') {
        out.push(
          `{${theme.info}-fg}${escapeTags(cur.text)}{/${theme.info}-fg}`
        );
        idx++;
        continue;
      }

      if (cur.kind === 'context') {
        const lnL = String(cur.oldLine ?? '').padStart(4, ' ');
        const lnR = String(cur.newLine ?? '').padStart(4, ' ');
        const { text: body, width: bodyCols } = sliceByDisplayWidth(
          cur.text,
          codeCols
        );
        const pad = ' '.repeat(Math.max(0, codeCols - bodyCols));
        const cellText = escapeTags(body + pad);
        out.push(
          `{${theme.textMuted}-fg}${lnL}{/${theme.textMuted}-fg} ${cellText} {${theme.border}-fg}│{/${theme.border}-fg} {${theme.textMuted}-fg}${lnR}{/${theme.textMuted}-fg} ${cellText}`
        );
        idx++;
        continue;
      }

      const dels: DiffLineEntry[] = [];
      const adds: DiffLineEntry[] = [];
      while (idx < this.entries.length && this.entries[idx].kind === 'del') {
        dels.push(this.entries[idx++]);
      }
      while (idx < this.entries.length && this.entries[idx].kind === 'add') {
        adds.push(this.entries[idx++]);
      }

      const rows = Math.max(dels.length, adds.length);
      for (let r = 0; r < rows; r++) {
        const d = dels[r];
        const a = adds[r];

        const leftCell = d
          ? `{${theme.danger}-fg}${String(d.oldLine ?? '').padStart(4, ' ')}{/${theme.danger}-fg} ` +
            highlightIntraLineSpan(
              d.text,
              a?.text,
              codeCols,
              pal.delBg,
              pal.delEmBg,
              pal.delFg
            )
          : ' '.repeat(5 + codeCols);

        const rightCell = a
          ? `{${theme.success}-fg}${String(a.newLine ?? '').padStart(4, ' ')}{/${theme.success}-fg} ` +
            highlightIntraLineSpan(
              a.text,
              d?.text,
              codeCols,
              pal.addBg,
              pal.addEmBg,
              pal.addFg
            )
          : ' '.repeat(5 + codeCols);

        out.push(
          `${leftCell} {${theme.border}-fg}│{/${theme.border}-fg} ${rightCell}`
        );
      }
    }

    return out;
  }
}

export function diffview(options?: DiffViewOptions): DiffView {
  return new DiffView(options);
}
diffview.DiffView = DiffView;

export default diffview;
