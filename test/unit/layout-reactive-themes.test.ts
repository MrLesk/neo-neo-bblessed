import { describe, it, expect, afterEach } from 'vitest';
import blessed from '../../lib/blessed.js';
import {
  signal,
  computed,
  effect,
  batch,
  untrack,
  bind,
} from '../../lib/reactive.js';
import {
  hstack,
  vstack,
  gridLayout,
  solveFlexLayout,
  solveGridLayout,
} from '../../lib/layout.js';
import {
  themes,
  obsidian,
  tokyoNight,
  paperLight,
  createTheme,
  cycleTheme,
  applyTheme,
} from '../../lib/themes.js';
import { createTestScreen, type TestHarness } from '../../lib/testing.js';

describe('2027 Reactive Signals, Flexbox/Grid Layout, and Theme Engine', () => {
  let harness: TestHarness | null = null;

  afterEach(() => {
    harness?.destroy();
    harness = null;
  });

  it('evaluates diamond computed graphs glitch-free and batches effect runs', () => {
    const base = signal(2);
    let runs = 0;
    const left = computed(() => base() * 10);
    const right = computed(() => base() + 5);
    const combined = computed(() => {
      runs++;
      return left() + right();
    });

    const observed: number[] = [];
    const dispose = effect(() => {
      observed.push(combined());
    });

    expect(observed).toEqual([27]);
    expect(runs).toBe(1);

    batch(() => {
      base.set(3);
      base.set(4);
    });

    expect(observed).toEqual([27, 49]);
    expect(runs).toBe(2);

    const peeked = untrack(() => base());
    expect(peeked).toBe(4);

    dispose();
    base.set(10);
    expect(observed).toEqual([27, 49]);
  });

  it('binds signals to widgets and auto-disposes when the widget is destroyed', async () => {
    harness = createTestScreen({ cols: 50, rows: 6 });
    const counter = signal(1);
    const label = computed(() => `Count: ${counter()}`);

    const card = blessed.box({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 30,
      height: 3,
      border: 'rounded',
    });

    let evaluations = 0;
    bind(card, {
      content: () => {
        evaluations++;
        return label();
      },
    });

    harness.render();
    expect(harness.containsText('Count: 1')).toBe(true);
    expect(evaluations).toBe(1);

    counter.set(42);
    await Promise.resolve();
    harness.render();
    expect(harness.containsText('Count: 42')).toBe(true);
    expect(evaluations).toBe(2);

    card.destroy();
    counter.set(99);
    await Promise.resolve();
    expect(evaluations).toBe(2);
  });

  it('solves Flexbox cell layouts with largest-remainder precision, min/max constraints, and responsive breakpoints', () => {
    const rects = solveFlexLayout(
      [
        { basis: 20, flexGrow: 0 },
        { basis: 0, flexGrow: 1, minMain: 15 },
        { basis: 0, flexGrow: 2 },
      ],
      100,
      20,
      { direction: 'row', gap: 2 }
    );

    // 100 - 4(gaps) = 96; fixed 20 leaves 76 split 1:2 -> 25 + 51 = 76
    expect(rects[0]).toEqual({ x: 0, y: 0, width: 20, height: 20 });
    expect(rects[1]).toEqual({ x: 22, y: 0, width: 25, height: 20 });
    expect(rects[2]).toEqual({ x: 49, y: 0, width: 51, height: 20 });

    harness = createTestScreen({ cols: 100, rows: 20 });
    const row = hstack({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      gap: 2,
      responsive: [{ maxWidth: 60, direction: 'column', gap: 1 }],
    });

    const a = blessed.box({ parent: row, flex: 1, content: 'PANE_A' });
    const b = blessed.box({ parent: row, flex: 1, content: 'PANE_B' });

    harness.render();
    expect(a.position.top).toBe(0);
    expect(b.position.top).toBe(0);
    expect(b.position.left).toBeGreaterThan(45);

    // Resize below responsive breakpoint (50 cols): switches from row to column stack!
    harness.resize(50, 20);
    expect(a.position.left).toBe(0);
    expect(b.position.left).toBe(0);
    expect(b.position.top).toBeGreaterThan(8);
  });

  it('solves CSS-style Grid tracks with fixed, percentage, fr units, spans, and auto-fit minColumnWidth', () => {
    const rects = solveGridLayout([{ columnSpan: 2 }, {}, {}, {}], 92, 21, {
      columns: [20, '1fr', '2fr'],
      gap: 1,
    });

    // Cols: 92 - 2 = 90 -> [20, 23, 47] with offsets [0, 21, 45]
    // Item 0 spans col 0..1 -> width 20 + 1 + 23 = 44
    expect(rects[0].x).toBe(0);
    expect(rects[0].width).toBe(44);
    expect(rects[1].x).toBe(45);
    expect(rects[1].width).toBe(47);

    harness = createTestScreen({ cols: 90, rows: 18 });
    const grid = gridLayout({
      parent: harness.screen,
      width: '100%',
      height: '100%',
      minColumnWidth: 28,
      gap: 1,
    });
    const c1 = vstack({ parent: grid, content: 'G1' });
    const c2 = vstack({ parent: grid, content: 'G2' });
    const c3 = vstack({ parent: grid, content: 'G3' });
    harness.render();

    // 90 cols fits three >=28-col columns on row 0
    expect(c1.position.top).toBe(0);
    expect(c2.position.top).toBe(0);
    expect(c3.position.top).toBe(0);

    // Shrink to 50 cols -> auto-wraps into 1 column (3 rows)
    harness.resize(50, 18);
    expect(c2.position.top).toBeGreaterThan(0);
    expect(c3.position.top).toBeGreaterThan(c2.position.top);
  });

  it('provides 6 curated TrueColor themes and hot-swaps screen themes', () => {
    expect(Object.keys(themes)).toEqual([
      'obsidian',
      'tokyoNight',
      'catppuccinMocha',
      'nord',
      'paperLight',
      'highContrast',
    ]);
    expect(cycleTheme(obsidian)).toBe(tokyoNight);

    const custom = createTheme('paperLight', { accent: '#ff007f' });
    expect(custom.mode).toBe('light');
    expect(custom.accent).toBe('#ff007f');
    expect(custom.bg).toBe(paperLight.bg);

    harness = createTestScreen({ cols: 40, rows: 6, theme: obsidian });
    const input = blessed.textinput({
      parent: harness.screen,
      top: 0,
      left: 0,
      width: 24,
      value: 'themed',
    });
    harness.render();
    expect(input.style.bg).toBe(obsidian.surface);

    applyTheme(harness.screen, tokyoNight);
    expect(harness.screen.theme).toBe(tokyoNight);
    expect(input.style.bg).toBe(tokyoNight.surface);
  });
});
