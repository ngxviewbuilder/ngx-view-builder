export interface IChartPoint {
  label: string;

  value: number;
}

export type ChartType = 'line' | 'bar' | 'pie' | 'area' | 'donut' | 'horizontalBar';

export type ChartLegendLayout = 'vertical' | 'horizontal';
