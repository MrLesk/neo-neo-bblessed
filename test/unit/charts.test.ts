import { PassThrough } from 'stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import blessed, {
  allocateProportionalWidths,
  barchart,
  BrailleCanvas,
  braillecanvas,
  computeNiceTicks,
  datagrid,
  donut,
  gauge,
  heatmap,
  linechart,
  padTaggedText,
  renderHorizontalSmoothBar,
  renderMultiRowSparkline,
  sparkline,
  stackedbar,
  stripBlessedTags,
  visibleWidth,
} from '../../lib/blessed.js';

describe('neo-neo-blessed canvas & chart primitives', () => {
  it('calculates visible widths accurately across color tags and wide glyphs', () => {
    const tagged = '{cyan-fg}█▓▒{/cyan-fg} {bold}Ready{/bold}';
    expect(stripBlessedTags(tagged)).toBe('█▓▒ Ready');
    expect(visibleWidth(tagged)).toBe(9);
    const padded = padTaggedText(tagged, 12, 'right');
    expect(visibleWidth(padded)).toBe(12);
    expect(stripBlessedTags(padded)).toBe('   █▓▒ Ready');
  });

  it('allocates proportional widths that always sum to exact totalWidth', () => {
    expect(allocateProportionalWidths([1, 1, 1], 10)).toEqual([4, 3, 3]);
    expect(allocateProportionalWidths([50, 1, 0, 1], 20)).toEqual([
      18, 1, 0, 1,
    ]);
    expect(allocateProportionalWidths([0, 0], 15)).toEqual([0, 0]);
  });

  it('renders sub-character horizontal bars and multi-row sparklines', () => {
    const bar = stripBlessedTags(renderHorizontalSmoothBar(0.5, 10));
    expect(bar.length).toBe(10);
    expect(bar.startsWith('█████')).toBe(true);

    const rows = renderMultiRowSparkline([0, 4, 8, 16], 4, 2);
    expect(rows.length).toBe(2);
    expect(visibleWidth(rows[0] ?? '')).toBe(4);
    expect(visibleWidth(rows[1] ?? '')).toBe(4);
  });

  it('draws sub-cell Braille lines, ring slices, and text overlays', () => {
    const canvas = new BrailleCanvas(10, 5);
    expect(canvas.pixelWidth).toBe(20);
    expect(canvas.pixelHeight).toBe(20);
    canvas.drawLine(0, 0, 19, 19, 'cyan');
    expect(canvas.hasPixel(0, 0)).toBe(true);
    expect(canvas.hasPixel(19, 19)).toBe(true);

    canvas.drawRingSlice(10, 10, 8, 4, 0, Math.PI, 'green');
    canvas.drawText(3, 2, '75%', 'yellow');
    const output = stripBlessedTags(canvas.toString());
    expect(output).toContain('75%');
    expect(output.split('\n').length).toBe(5);
  });

  it('computes nice axis ticks across ranges', () => {
    const ticks = computeNiceTicks(0, 43, 5);
    expect(ticks[0]).toBe(0);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(43);
  });
});

describe('neo-neo-blessed visualization widgets', () => {
  let activeScreen: any;

  beforeEach(() => {
    const out = new PassThrough();
    (out as any).columns = 120;
    (out as any).rows = 40;
    activeScreen = blessed.screen({
      input: new PassThrough(),
      output: out,
      smartCSR: true,
    });
  });

  afterEach(() => {
    activeScreen?.destroy();
    activeScreen = null;
  });

  it('renders Sparkline single and multi-series data', () => {
    const widget = sparkline({
      parent: activeScreen,
      width: 30,
      height: 4,
      data: [2, 5, 8, 3, 12, 9],
      showStats: true,
    });
    const plain = stripBlessedTags(widget.content);
    expect(plain).toContain('last 9');
    expect(plain).toContain('max 12');

    widget.setData([
      { label: 'Created', data: [1, 3, 2, 5], color: 'yellow' },
      { label: 'Done', data: [2, 4, 6, 8], color: 'green' },
    ]);
    const multiPlain = stripBlessedTags(widget.content);
    expect(multiPlain).toContain('Created');
    expect(multiPlain).toContain('Done');
  });

  it('renders BarChart in both horizontal and vertical orientations', () => {
    const horiz = barchart({
      parent: activeScreen,
      width: 44,
      height: 6,
      showPercentage: true,
      data: [
        { label: 'In Progress', value: 6, color: 'cyan' },
        { label: 'Done', value: 14, color: 'green' },
      ],
    });
    const hPlain = stripBlessedTags(horiz.content);
    expect(hPlain).toContain('In Progress');
    expect(hPlain).toContain('14 (70%)');

    const vert = barchart({
      parent: activeScreen,
      width: 32,
      height: 8,
      orientation: 'vertical',
      barWidth: 4,
      data: [
        { label: 'W1', value: 3 },
        { label: 'W2', value: 9 },
        { label: 'W3', value: 6 },
      ],
    });
    const vPlain = stripBlessedTags(vert.content);
    expect(vPlain).toContain('W1');
    expect(vPlain).toContain('W2');
    expect(vPlain).toContain('9');
  });

  it('renders StackedBar segments and multi-row matrix breakdowns', () => {
    const single = stackedbar({
      parent: activeScreen,
      width: 50,
      height: 4,
      segments: [
        { label: 'Done', value: 12, color: 'green' },
        { label: 'Active', value: 4, color: 'cyan' },
        { label: 'Blocked', value: 4, color: 'red' },
      ],
    });
    const sPlain = stripBlessedTags(single.content);
    expect(sPlain).toContain('Done: 12 (60%)');
    expect(sPlain).toContain('Blocked: 4 (20%)');

    single.setRows([
      {
        label: 'High',
        segments: [
          { label: 'Done', value: 5, color: 'green' },
          { label: 'Active', value: 3, color: 'cyan' },
        ],
      },
      {
        label: 'Low',
        segments: [
          { label: 'Done', value: 2, color: 'green' },
          { label: 'Active', value: 6, color: 'cyan' },
        ],
      },
    ]);
    const mPlain = stripBlessedTags(single.content);
    expect(mPlain).toContain('High');
    expect(mPlain).toContain('Low');
  });

  it('renders LineChart, Gauge, Donut, Heatmap, and BrailleCanvas widgets', () => {
    const lc = linechart({
      parent: activeScreen,
      width: 54,
      height: 10,
      labels: ['W1', 'W2', 'W3', 'W4'],
      series: [
        { label: 'Created', data: [4, 7, 5, 8], color: 'yellow' },
        {
          label: 'Completed',
          data: [3, 6, 8, 11],
          color: 'green',
          fillArea: true,
        },
      ],
    });
    const lcPlain = stripBlessedTags(lc.content);
    expect(lcPlain).toContain('Created (8)');
    expect(lcPlain).toContain('Completed (11)');
    expect(lcPlain).toContain('W1');
    expect(lcPlain).toContain('W4');

    const arcGauge = gauge({
      parent: activeScreen,
      width: 24,
      height: 6,
      variant: 'arc',
      percent: 68,
      label: 'Completion',
    });
    expect(stripBlessedTags(arcGauge.content)).toContain('68%');
    expect(stripBlessedTags(arcGauge.content)).toContain('Completion');

    const ring = donut({
      parent: activeScreen,
      width: 48,
      height: 8,
      centerText: '20',
      slices: [
        { label: 'To Do', value: 5, color: 'gray' },
        { label: 'In Progress', value: 3, color: 'cyan' },
        { label: 'Done', value: 12, color: 'green' },
      ],
    });
    const ringPlain = stripBlessedTags(ring.content);
    expect(ringPlain).toContain('Done');
    expect(ringPlain).toContain('60%');

    const hm = heatmap({
      parent: activeScreen,
      width: 40,
      height: 8,
      rowLabels: ['Mon', 'Wed', 'Fri'],
      columnLabels: ['Oct', '', '', 'Nov'],
      matrix: [
        [0, 1, 3, 5],
        [2, 0, 4, 1],
        [1, 2, 0, 6],
      ],
    });
    const hmPlain = stripBlessedTags(hm.content);
    expect(hmPlain).toContain('Mon');
    expect(hmPlain).toContain('peak 6');

    const bc = braillecanvas({
      parent: activeScreen,
      width: 20,
      height: 5,
      onDraw: c => {
        c.drawCircle(16, 8, 5, 'cyan');
        c.drawText(1, 0, 'OK');
      },
    });
    expect(stripBlessedTags(bc.content)).toContain('OK');
  });

  it('aligns tag-rich DataGrid columns and navigates rows interactively', () => {
    const grid = datagrid({
      parent: activeScreen,
      width: 56,
      height: 7,
      columns: [
        { key: 'project', header: 'Project', flex: 1 },
        { key: 'flow', header: 'Flow' },
        { key: 'open', header: 'Open', align: 'right' },
      ],
      rows: [
        {
          project: '{cyan-fg}api{/cyan-fg}',
          flow: '{green-fg}███{/green-fg}░',
          open: 4,
        },
        {
          project: '{magenta-fg}web{/magenta-fg}',
          flow: '{green-fg}██{/green-fg}░░',
          open: 12,
        },
      ],
    });

    const selectedSpy = vi.fn();
    grid.on('selectRow', selectedSpy);
    expect(grid.selected).toBe(0);
    grid.emit('keypress', 'j', { name: 'j' });
    expect(grid.selected).toBe(1);
    grid.emit('keypress', '\r', { name: 'enter' });
    expect(selectedSpy).toHaveBeenCalledTimes(1);
    expect(selectedSpy.mock.calls[0]?.[1]).toBe(1);

    const lines = stripBlessedTags(grid.content).split('\n');
    expect(lines[0]).toContain('Project');
    expect(lines[0]).toContain('Open');
    expect(
      lines.some(line => line.includes('web') && line.includes('12'))
    ).toBe(true);
  });

  it('dynamically reflows chart dimensions during live screen.render()', () => {
    const widget = barchart({
      parent: activeScreen,
      top: 0,
      left: 0,
      width: '50%',
      height: 8,
      border: { type: 'line' },
      data: [
        { label: 'Ready', value: 8, color: 'green' },
        { label: 'Blocked', value: 2, color: 'red' },
      ],
    });
    activeScreen.render();
    const wideLineWidth = visibleWidth(widget.content.split('\n')[0] ?? '');
    expect(wideLineWidth).toBe(58);
  });
});
