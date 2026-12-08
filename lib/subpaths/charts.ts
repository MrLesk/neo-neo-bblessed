import braillecanvas from '../widgets/braillecanvas.js';
import sparkline from '../widgets/sparkline.js';
import barchart from '../widgets/barchart.js';
import stackedbar from '../widgets/stackedbar.js';
import linechart from '../widgets/linechart.js';
import gauge from '../widgets/gauge.js';
import donut from '../widgets/donut.js';
import heatmap from '../widgets/heatmap.js';
import datagrid from '../widgets/datagrid.js';

export * from '../canvas.js';
export type {
  BrailleDrawCallback,
  BrailleCanvasOptions,
} from '../widgets/braillecanvas.js';
export type {
  SparklineSeries,
  SparklineOptions,
} from '../widgets/sparkline.js';
export type { BarChartItem, BarChartOptions } from '../widgets/barchart.js';
export type {
  StackedBarSegment,
  StackedBarRow,
  StackedBarOptions,
} from '../widgets/stackedbar.js';
export type {
  LineChartSeries,
  LineChartOptions,
} from '../widgets/linechart.js';
export type { GaugeThreshold, GaugeOptions } from '../widgets/gauge.js';
export type { DonutSlice, DonutOptions } from '../widgets/donut.js';
export type { HeatmapOptions } from '../widgets/heatmap.js';
export type {
  DataGridColumn,
  DataGridRow,
  DataGridOptions,
} from '../widgets/datagrid.js';

export {
  braillecanvas,
  sparkline,
  barchart,
  stackedbar,
  linechart,
  gauge,
  donut,
  heatmap,
  datagrid,
};

export const BrailleCanvasWidget: any = braillecanvas.BrailleCanvas;
export const Sparkline: any = sparkline.Sparkline;
export const BarChart: any = barchart.BarChart;
export const StackedBar: any = stackedbar.StackedBar;
export const LineChart: any = linechart.LineChart;
export const Gauge: any = gauge.Gauge;
export const Donut: any = donut.Donut;
export const Heatmap: any = heatmap.Heatmap;
export const DataGrid: any = datagrid.DataGrid;
