import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { ChartModel, IChartPoint } from '../../models/elements/chart.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { ElementActionService } from '../../services/element-action.service';

import { createElementTestId } from '../../utils/element-test-id';

type ChartKind = 'line' | 'bar' | 'pie' | 'area' | 'donut' | 'horizontalBar';

interface ITick {
  value: number;
  label: string;
  pos: number;
}

interface IColumnMark {
  index: number;
  point: IChartPoint;
  /** Band the column owns; the whole band is its hover target. */
  bandX: number;
  bandWidth: number;
  x: number;
  width: number;
  y: number;
  height: number;
  path: string;
  valueLabel: string;
  showValue: boolean;
  valueY: number;
  axisLabel: string;
  showAxisLabel: boolean;
}

interface IRowMark {
  index: number;
  point: IChartPoint;
  rowY: number;
  rowHeight: number;
  y: number;
  height: number;
  x: number;
  width: number;
  path: string;
  label: string;
  valueLabel: string;
  valueX: number;
}

interface ILineMark {
  index: number;
  point: IChartPoint;
  x: number;
  y: number;
  axisLabel: string;
  showAxisLabel: boolean;
}

interface ISlice {
  /** Index in `points()`, or -1 for the folded "Other" slice. */
  index: number;
  label: string;
  value: number;
  share: number;
  color: string;
  path: string;
}

interface IHover {
  label: string;
  value: number;
  share: number | null;
  color: string;
  x: number;
  y: number;
}

/** Slices past this many are folded into "Other": a donut stops being readable beyond it. */
const MAX_SLICES = 6;
const CATEGORICAL_SLOTS = 8;
const BAR_MAX_THICKNESS = 24;
const AXIS_FONT = 11;

/**
 * SVG chart drawn in real pixels: the plot is measured, so text stays 11px whatever the
 * width, ticks land on round numbers and labels that do not fit are shortened or thinned
 * instead of overlapping. Single-series charts use one brand colour and no legend; parts of
 * a whole (pie, donut) use the categorical palette with a legend that carries values and
 * shares, because colour alone must never be the only way to tell slices apart.
 */
@Component({
  selector: 'chart-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgTemplateOutlet, DynamicTextPipe, UiTranslatePipe],

  templateUrl: './chart-element.html',

  styleUrl: './chart-element.scss',
})
export class ChartElement implements OnInit, AfterViewInit {
  model = input.required<ChartModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-chart', 'chart');

  dataSourceLoaded = signal<boolean>(false);

  /** Index of the hovered or keyboard-focused item in `points()`, -1 for "Other". */
  activeIndex = signal<number | null>(null);

  private plotWidth = signal<number>(480);

  private dataVersion = signal<number>(0);

  private elementActionService = inject(ElementActionService);

  private hostRef = inject(ElementRef<HTMLElement>);

  private destroyRef = inject(DestroyRef);

  private plotRef = viewChild<ElementRef<HTMLElement>>('chartRoot');

  private measureContext: CanvasRenderingContext2D | null = null;

  private fontFamily = 'system-ui, sans-serif';

  private numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

  private compactFormat = new Intl.NumberFormat(undefined, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });

  points = computed<IChartPoint[]>(() => {
    this.dataVersion();

    const source = Array.isArray(this.model()?.points) ? this.model().points : [];

    const normalized = source
      .map((point, index) => {
        const label = String(point?.label ?? `Item ${index + 1}`).trim() || `Item ${index + 1}`;
        const value = Number(point?.value);
        return { label, value: Number.isFinite(value) ? value : 0 } as IChartPoint;
      })
      .filter((point) => point.label.length > 0);

    return this.mergeDuplicateLabels() ? this.sumPointsByLabel(normalized) : normalized;
  });

  chartType = computed<ChartKind>(() => {
    const normalized = String(this.model()?.chartType ?? 'bar')
      .trim()
      .toLowerCase();
    if (['line', 'pie', 'area', 'donut'].includes(normalized)) {
      return normalized as ChartKind;
    }
    return normalized === 'horizontalbar' ? 'horizontalBar' : 'bar';
  });

  /** Marks only look and act clickable when a click action is configured. */
  isClickable = computed<boolean>(() => {
    const events = this.model()?.events;
    return (
      Array.isArray(events) &&
      events.some((action) => {
        const trigger = (action as { trigger?: string } | null)?.trigger ?? 'click';
        return trigger === 'click' || trigger === 'always';
      })
    );
  });

  isCircular = computed<boolean>(() => ['pie', 'donut'].includes(this.chartType()));

  legendLayout = computed<'vertical' | 'horizontal'>(() =>
    String((this.model() as Record<string, unknown> | null)?.['legendLayout'] ?? '')
      .trim()
      .toLowerCase() === 'horizontal'
      ? 'horizontal'
      : 'vertical',
  );

  /** A legend only means something when colours tell items apart, i.e. pie and donut. */
  showLegend = computed<boolean>(() => this.isCircular() && this.model().showLegend !== false);

  width = computed<number>(() => Math.max(160, Math.round(this.plotWidth())));

  height = computed<number>(() => this.resolveChartHeightPixels());

  /* ------------------------------------------------------------------ */
  /* Cartesian scale (bar, line, area)                                   */
  /* ------------------------------------------------------------------ */

  private domain = computed(() => {
    const values = this.points().map((point) => point.value);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    return this.niceScale(min, max === min ? min + 1 : max);
  });

  private yTicksRaw = computed(() => {
    const { min, max, step } = this.domain();
    const ticks: number[] = [];
    for (let value = min; value <= max + step / 2; value += step) {
      ticks.push(Number(value.toFixed(10)));
    }
    return ticks;
  });

  plot = computed(() => {
    const tickLabelWidth = Math.max(
      ...this.yTicksRaw().map((value) => this.measure(this.formatTick(value))),
      8,
    );
    const left = Math.ceil(tickLabelWidth) + 10;
    const right = this.chartType() === 'line' || this.chartType() === 'area' ? 16 : 4;
    const top = 18;
    const bottom = this.height() - 26;
    return { left, right: this.width() - right, top, bottom };
  });

  private scaleY(value: number): number {
    const { min, max } = this.domain();
    const plot = this.plot();
    return plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
  }

  baselineY = computed<number>(() => this.scaleY(0));

  yTicks = computed<ITick[]>(() =>
    this.yTicksRaw().map((value) => ({
      value,
      label: this.formatTick(value),
      pos: this.scaleY(value),
    })),
  );

  columns = computed<IColumnMark[]>(() => {
    const points = this.points();
    if (!points.length || this.chartType() !== 'bar') {
      return [];
    }
    const plot = this.plot();
    const band = (plot.right - plot.left) / points.length;
    const thickness = Math.max(4, Math.min(BAR_MAX_THICKNESS, band * 0.62));
    const labelStep = this.labelStep(points.map((point) => point.label), band);
    // Values ride the columns only while there are few of them; past that the axis and the
    // tooltip carry them, a number on every bar is noise nobody reads.
    const showValues =
      points.length <= 6 &&
      points.every((point) => this.measure(this.formatValue(point.value)) <= band - 2);
    const baseline = this.baselineY();
    return points.map((point, index) => {
      const bandX = plot.left + band * index;
      const x = bandX + (band - thickness) / 2;
      const valueY = this.scaleY(point.value);
      const y = Math.min(valueY, baseline);
      const height = Math.abs(baseline - valueY);
      return {
        index,
        point,
        bandX,
        bandWidth: band,
        x,
        width: thickness,
        y,
        height,
        path: this.columnPath(x, thickness, baseline, valueY),
        valueLabel: this.formatValue(point.value),
        showValue: showValues,
        valueY: point.value < 0 ? valueY + 13 : valueY - 6,
        axisLabel: this.truncate(point.label, Math.max(band * labelStep - 6, 24)),
        showAxisLabel: index % labelStep === 0,
      };
    });
  });

  lineMarks = computed<ILineMark[]>(() => {
    const points = this.points();
    const kind = this.chartType();
    if (!points.length || (kind !== 'line' && kind !== 'area')) {
      return [];
    }
    const plot = this.plot();
    const span = plot.right - plot.left;
    const step = points.length > 1 ? span / (points.length - 1) : 0;
    const labelStep = this.labelStep(
      points.map((point) => point.label),
      points.length > 1 ? step : span,
    );
    return points.map((point, index) => ({
      index,
      point,
      x: points.length > 1 ? plot.left + step * index : plot.left + span / 2,
      y: this.scaleY(point.value),
      axisLabel: this.truncate(point.label, Math.max(step * labelStep - 6, 40)),
      showAxisLabel: index % labelStep === 0 || index === points.length - 1,
    }));
  });

  linePath = computed<string>(() =>
    this.lineMarks()
      .map((mark, index) => `${index === 0 ? 'M' : 'L'} ${mark.x} ${mark.y}`)
      .join(' '),
  );

  areaPath = computed<string>(() => {
    const marks = this.lineMarks();
    if (!marks.length) {
      return '';
    }
    const baseline = this.baselineY();
    return `${this.linePath()} L ${marks[marks.length - 1].x} ${baseline} L ${marks[0].x} ${baseline} Z`;
  });

  lastLineMark = computed<ILineMark | null>(() => {
    const marks = this.lineMarks();
    return marks.length ? marks[marks.length - 1] : null;
  });

  /* ------------------------------------------------------------------ */
  /* Horizontal bars                                                      */
  /* ------------------------------------------------------------------ */

  rows = computed<IRowMark[]>(() => {
    const points = this.points();
    if (!points.length || this.chartType() !== 'horizontalBar') {
      return [];
    }
    const width = this.width();
    const labelWidth = Math.min(
      Math.max(...points.map((point) => this.measure(point.label, 12))) + 12,
      Math.round(width * 0.38),
    );
    const valueWidth = Math.max(...points.map((point) => this.measure(this.formatValue(point.value)))) + 10;
    const left = labelWidth;
    const right = width - valueWidth;
    const rowHeight = 32;
    const thickness = 16;
    const values = points.map((point) => point.value);
    const min = Math.min(0, ...values);
    const max = Math.max(0, ...values);
    const range = max - min || 1;
    const scaleX = (value: number) => left + ((value - min) / range) * (right - left);
    const zero = scaleX(0);
    return points.map((point, index) => {
      const rowY = index * rowHeight;
      const y = rowY + (rowHeight - thickness) / 2;
      const end = scaleX(point.value);
      const x = Math.min(zero, end);
      return {
        index,
        point,
        rowY,
        rowHeight,
        y,
        height: thickness,
        x,
        width: Math.abs(end - zero),
        path: this.rowPath(zero, end, y, thickness),
        label: this.truncate(point.label, labelWidth - 12, 12),
        valueLabel: this.formatValue(point.value),
        valueX: Math.max(zero, end) + 6,
      };
    });
  });

  rowsHeight = computed<number>(() => Math.max(this.rows().length * 32, 32));

  /* ------------------------------------------------------------------ */
  /* Pie and donut                                                        */
  /* ------------------------------------------------------------------ */

  pieTotal = computed<number>(() =>
    this.points().reduce((sum, point) => sum + Math.max(point.value, 0), 0),
  );

  slices = computed<ISlice[]>(() => {
    const total = this.pieTotal();
    if (!this.isCircular() || total <= 0) {
      return [];
    }
    const positive = this.points()
      .map((point, index) => ({ index, label: point.label, value: Math.max(point.value, 0) }))
      .filter((entry) => entry.value > 0);
    const ranked = [...positive].sort((a, b) => b.value - a.value);
    const shown = ranked.length > MAX_SLICES ? ranked.slice(0, MAX_SLICES - 1) : ranked;
    const folded = ranked.length > MAX_SLICES ? ranked.slice(MAX_SLICES - 1) : [];
    // Colours follow the item, in data order, so re-sorting never repaints a slice.
    const slotOrder = [...shown].sort((a, b) => a.index - b.index).map((entry) => entry.index);
    const entries: Array<Omit<ISlice, 'path' | 'share'>> = shown.map((entry) => ({
      index: entry.index,
      label: entry.label,
      value: entry.value,
      color: `var(--nvb-chart-${(slotOrder.indexOf(entry.index) % CATEGORICAL_SLOTS) + 1})`,
    }));
    if (folded.length) {
      entries.push({
        index: -1,
        label: 'Other',
        value: folded.reduce((sum, entry) => sum + entry.value, 0),
        color: 'var(--nvb-chart-other)',
      });
    }
    const { cx, cy, outer, inner } = this.pieGeometry();
    let angle = -90;
    return entries.map((entry) => {
      const sweep = (entry.value / total) * 360;
      const path = this.arcPath(cx, cy, outer, inner, angle, angle + sweep);
      angle += sweep;
      return { ...entry, share: entry.value / total, path };
    });
  });

  pieGeometry = computed(() => {
    const size = this.pieSize();
    const outer = size / 2 - 2;
    return {
      size,
      cx: size / 2,
      cy: size / 2,
      outer,
      inner: this.chartType() === 'donut' ? outer * 0.62 : 0,
    };
  });

  pieSize = computed<number>(() => {
    const height = this.height();
    const width = this.width();
    const legendBeside = this.legendBeside();
    return Math.max(120, Math.min(height, legendBeside ? width * 0.45 : width));
  });

  /** The legend sits beside a pie when there is room, otherwise underneath. */
  legendBeside = computed<boolean>(
    () => this.showLegend() && this.legendLayout() === 'vertical' && this.width() >= 420,
  );

  activeSlice = computed<ISlice | null>(() => {
    const active = this.activeIndex();
    return active === null ? null : (this.slices().find((slice) => slice.index === active) ?? null);
  });

  /* ------------------------------------------------------------------ */
  /* Hover and keyboard                                                   */
  /* ------------------------------------------------------------------ */

  hover = computed<IHover | null>(() => {
    const active = this.activeIndex();
    if (active === null) {
      return null;
    }
    const kind = this.chartType();
    if (kind === 'bar') {
      const column = this.columns()[active];
      return column
        ? {
            label: column.point.label,
            value: column.point.value,
            share: null,
            color: 'var(--nvb-chart-single)',
            x: column.x + column.width / 2,
            y: column.y,
          }
        : null;
    }
    if (kind === 'line' || kind === 'area') {
      const mark = this.lineMarks()[active];
      return mark
        ? {
            label: mark.point.label,
            value: mark.point.value,
            share: null,
            color: 'var(--nvb-chart-single)',
            x: mark.x,
            y: mark.y,
          }
        : null;
    }
    if (kind === 'horizontalBar') {
      const row = this.rows()[active];
      return row
        ? {
            label: row.point.label,
            value: row.point.value,
            share: null,
            color: 'var(--nvb-chart-single)',
            x: row.x + row.width,
            y: row.y,
          }
        : null;
    }
    return null;
  });

  /** Tooltip position clamped inside the chart, flipped left near the right edge. */
  tooltipStyle = computed(() => {
    const hover = this.hover();
    if (!hover) {
      return null;
    }
    const flip = hover.x > this.width() - 150;
    return {
      left: `${hover.x}px`,
      top: `${Math.max(hover.y, 8)}px`,
      transform: flip ? 'translate(calc(-100% - 12px), -50%)' : 'translate(12px, -50%)',
    };
  });

  /**
   * The chart's name for a screen reader. The title arrives already resolved, the
   * same way the visible heading is, so `{source}` in it is read as its value.
   */
  ariaSummaryFor(resolvedTitle: string | null | undefined): string {
    const title = String(resolvedTitle ?? '').trim();
    const count = this.points().length;
    const hint = this.isClickable() ? ' Use arrow keys to move, Enter to select.' : '';
    return `${title ? `${title}. ` : ''}${count} ${count === 1 ? 'item' : 'items'}.${hint}`;
  }

  constructor() {
    // Follows the model rather than subscribing once: a host that sets a new pageJson keeps
    // this component and hands it a new model, whose reloads would otherwise go unheard.
    effect((onCleanup) => {
      const model = this.model();
      untracked(() => {
        this.dataSourceLoaded.set(!model.dataSource || Boolean(model.dataSourceLoaded));
        this.dataVersion.update((value) => value + 1);
      });
      onCleanup(
        model.afterDataSourceLoad.add(() => {
          this.dataSourceLoaded.set(true);
          this.dataVersion.update((value) => value + 1);
        }),
      );
    });
  }

  ngOnInit(): void {
    this.dataSourceLoaded.set(!this.model().dataSource || Boolean(this.model().dataSourceLoaded));
  }

  ngAfterViewInit(): void {
    const host = this.hostRef.nativeElement as HTMLElement;
    const family = getComputedStyle(host).fontFamily;
    if (family) {
      this.fontFamily = family;
    }
    const target = this.plotRef()?.nativeElement ?? host;
    if (typeof ResizeObserver === 'undefined') {
      this.plotWidth.set(target.clientWidth || 480);
      return;
    }
    // The content box of the card is the drawing width: padding is already excluded.
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0 && Math.abs(width - this.plotWidth()) > 0.5) {
        this.plotWidth.set(width);
      }
    });
    observer.observe(target);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /** Line and area: the pointer only needs to be nearest to an X, not on the line. */
  onLinePointerMove(event: PointerEvent): void {
    const marks = this.lineMarks();
    if (!marks.length) {
      return;
    }
    const svg = event.currentTarget as SVGElement;
    const x = event.clientX - svg.getBoundingClientRect().left;
    let nearest = 0;
    marks.forEach((mark, index) => {
      if (Math.abs(mark.x - x) < Math.abs(marks[nearest].x - x)) {
        nearest = index;
      }
    });
    this.activeIndex.set(nearest);
  }

  setActive(index: number | null): void {
    this.activeIndex.set(index);
  }

  onPlotKeydown(event: KeyboardEvent): void {
    const count = this.isCircular() ? this.slices().length : this.points().length;
    if (!count) {
      return;
    }
    const current = this.isCircular()
      ? this.slices().findIndex((slice) => slice.index === this.activeIndex())
      : (this.activeIndex() ?? -1);
    let next = current;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = current < 0 ? 0 : Math.min(count - 1, current + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = current < 0 ? 0 : Math.max(0, current - 1);
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = count - 1;
    } else if ((event.key === 'Enter' || event.key === ' ') && current >= 0) {
      event.preventDefault();
      const index = this.isCircular() ? this.slices()[current].index : current;
      if (index >= 0) {
        this.runClick(index);
      }
      return;
    } else if (event.key === 'Escape') {
      this.activeIndex.set(null);
      return;
    } else {
      return;
    }
    event.preventDefault();
    this.activeIndex.set(this.isCircular() ? this.slices()[next].index : next);
  }

  onPointClick(index: number, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (index >= 0) {
      this.runClick(index);
    }
  }

  onLineClick(event: MouseEvent): void {
    const index = this.activeIndex();
    if (index !== null && index >= 0) {
      this.onPointClick(index, event);
    }
  }

  formatValue(value: number): string {
    return this.numberFormat.format(value);
  }

  formatShare(share: number): string {
    const pct = share * 100;
    return `${pct < 10 && pct > 0 ? pct.toFixed(1) : Math.round(pct)}%`;
  }

  /* ------------------------------------------------------------------ */
  /* Internals                                                            */
  /* ------------------------------------------------------------------ */

  private runClick(index: number): void {
    const point = this.points()[index];
    if (!point || !this.isClickable()) {
      return;
    }
    const runtimeContext: Record<string, unknown> = {
      item: point,
      row: point,
      index,
      value: point.value,
    };
    const elementName = String(this.model().name ?? '').trim();
    if (elementName) {
      runtimeContext[elementName] = point.value;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      runtimeContext,
    );
  }

  /**
   * Two rows for the same label are two facts about one thing, not two things:
   * `Audi 500` and `Audi 100` belong on a single `Audi 600` bar. Turned off with
   * `mergeDuplicateLabels: false` when the raw sequence matters.
   */
  private mergeDuplicateLabels(): boolean {
    const configured = (this.model() as Record<string, unknown> | null)?.['mergeDuplicateLabels'];
    return configured === undefined || configured === null ? true : Boolean(configured);
  }

  private sumPointsByLabel(points: IChartPoint[]): IChartPoint[] {
    const totals = new Map<string, IChartPoint>();
    points.forEach((point) => {
      const existing = totals.get(point.label);
      if (existing) {
        // The first occurrence keeps its position, so the chart order stays stable.
        existing.value += point.value;
        return;
      }
      totals.set(point.label, { label: point.label, value: point.value });
    });
    return Array.from(totals.values());
  }

  /** Round axis bounds and a 1, 2, 2.5 or 5 step, about five ticks. */
  private niceScale(min: number, max: number): { min: number; max: number; step: number } {
    const rawStep = (max - min) / 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep || 1)));
    const residual = rawStep / magnitude;
    const nice = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 2.5 ? 2.5 : residual <= 5 ? 5 : 10;
    const step = nice * magnitude;
    return {
      min: Math.floor(min / step) * step,
      max: Math.ceil(max / step) * step,
      step,
    };
  }

  private formatTick(value: number): string {
    return Math.abs(value) >= 10_000 ? this.compactFormat.format(value) : this.numberFormat.format(value);
  }

  /** Every n-th category label, so labels never collide on a crowded axis. */
  private labelStep(labels: string[], band: number): number {
    const widest = Math.min(Math.max(...labels.map((label) => this.measure(label)), 0), 120);
    return Math.max(1, Math.ceil((widest + 8) / Math.max(band, 1)));
  }

  /** Column with a 4px rounded data end and a square foot on the baseline. */
  private columnPath(x: number, width: number, baseline: number, valueY: number): string {
    const height = Math.abs(baseline - valueY);
    if (height < 0.5) {
      return '';
    }
    const radius = Math.min(4, width / 2, height);
    if (valueY <= baseline) {
      return [
        `M ${x} ${baseline}`,
        `V ${valueY + radius}`,
        `Q ${x} ${valueY} ${x + radius} ${valueY}`,
        `H ${x + width - radius}`,
        `Q ${x + width} ${valueY} ${x + width} ${valueY + radius}`,
        `V ${baseline}`,
        'Z',
      ].join(' ');
    }
    return [
      `M ${x} ${baseline}`,
      `V ${valueY - radius}`,
      `Q ${x} ${valueY} ${x + radius} ${valueY}`,
      `H ${x + width - radius}`,
      `Q ${x + width} ${valueY} ${x + width} ${valueY - radius}`,
      `V ${baseline}`,
      'Z',
    ].join(' ');
  }

  private rowPath(zero: number, end: number, y: number, height: number): string {
    const length = Math.abs(end - zero);
    if (length < 0.5) {
      return '';
    }
    const radius = Math.min(4, height / 2, length);
    const dir = end >= zero ? 1 : -1;
    const tip = end - dir * radius;
    return [
      `M ${zero} ${y}`,
      `H ${tip}`,
      `Q ${end} ${y} ${end} ${y + radius}`,
      `V ${y + height - radius}`,
      `Q ${end} ${y + height} ${tip} ${y + height}`,
      `H ${zero}`,
      'Z',
    ].join(' ');
  }

  private arcPath(
    cx: number,
    cy: number,
    outer: number,
    inner: number,
    startDeg: number,
    endDeg: number,
  ): string {
    // A full circle cannot be drawn as one arc, so a single 100% slice is split in two.
    if (endDeg - startDeg >= 359.999) {
      const mid = startDeg + 180;
      return `${this.arcPath(cx, cy, outer, inner, startDeg, mid)} ${this.arcPath(cx, cy, outer, inner, mid, endDeg - 0.001)}`;
    }
    const large = endDeg - startDeg > 180 ? 1 : 0;
    const p = (radius: number, deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return `${cx + radius * Math.cos(rad)} ${cy + radius * Math.sin(rad)}`;
    };
    if (inner <= 0) {
      return `M ${cx} ${cy} L ${p(outer, startDeg)} A ${outer} ${outer} 0 ${large} 1 ${p(outer, endDeg)} Z`;
    }
    return [
      `M ${p(outer, startDeg)}`,
      `A ${outer} ${outer} 0 ${large} 1 ${p(outer, endDeg)}`,
      `L ${p(inner, endDeg)}`,
      `A ${inner} ${inner} 0 ${large} 0 ${p(inner, startDeg)}`,
      'Z',
    ].join(' ');
  }

  private measure(text: string, size = AXIS_FONT): number {
    if (!this.measureContext && typeof document !== 'undefined') {
      this.measureContext = document.createElement('canvas').getContext('2d');
    }
    if (!this.measureContext) {
      return String(text).length * size * 0.6;
    }
    this.measureContext.font = `${size}px ${this.fontFamily}`;
    return this.measureContext.measureText(String(text)).width;
  }

  private truncate(text: string, maxWidth: number, size = AXIS_FONT): string {
    if (this.measure(text, size) <= maxWidth) {
      return text;
    }
    let low = 0;
    let high = text.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (this.measure(`${text.slice(0, mid)}…`, size) <= maxWidth) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return low > 0 ? `${text.slice(0, low).trimEnd()}…` : '…';
  }

  private resolveChartHeightPixels(): number {
    const raw = String(this.model()?.chartHeight ?? '').trim();
    const parsed = Number.parseFloat(raw);
    if (!raw || raw.endsWith('%') || !Number.isFinite(parsed) || parsed <= 0) {
      return 220;
    }
    return Math.max(140, Math.round(parsed));
  }
}
