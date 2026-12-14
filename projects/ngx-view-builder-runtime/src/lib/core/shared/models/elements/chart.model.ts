import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { EventEmitter } from '../../events/event-emitter';
import { get } from 'lodash-es';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { ChartLegendLayout, ChartType, IChartPoint } from './chart.types';

export type { ChartLegendLayout, ChartType, IChartPoint } from './chart.types';

export class ChartModel extends ElementBaseModel {
  chartType: ChartType = 'bar';

  title = 'Chart';

  /**
   * Where the items live inside the data-source payload, e.g. `data.items`.
   * Replaces the old `chartDataPath` + `itemsPath` pair, which applied one path
   * after the other and so only ever expressed a single dotted path.
   */
  chartDataPath = '';

  /** @deprecated Folded into `chartDataPath` on load - kept so old views still open. */
  itemsPath = '';

  labelKey = 'label';

  valueKey = 'value';

  showLegend = true;

  legendLayout: ChartLegendLayout = 'vertical';

  /** Items sharing a label become one item whose value is their sum. */
  mergeDuplicateLabels = true;

  chartHeight = '220px';

  points: IChartPoint[] = [
    {
      label: 'A',
      value: 30,
    },
    {
      label: 'B',
      value: 60,
    },
    {
      label: 'C',
      value: 40,
    },
  ];

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data?: Partial<ChartModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.points)) {
      this.points = [];
    }
    this.migrateLegacyItemsPath();
    this.onDataSourceChanged.add((event) => {
      this.setPointsFromSource(event.result);
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  /**
   * `chartDataPath` and `itemsPath` were applied one after the other, so the pair
   * could only ever express a single dotted path into the payload. They are
   * joined here into `chartDataPath`, which keeps views built with the old pair
   * working while the editor now offers one field.
   */
  @IgnoreInJson()
  private migrateLegacyItemsPath(): void {
    const legacyItemsPath = String(this.itemsPath ?? '').trim();
    if (!legacyItemsPath) {
      return;
    }
    const dataPath = String(this.chartDataPath ?? '').trim();
    this.chartDataPath = dataPath ? `${dataPath}.${legacyItemsPath}` : legacyItemsPath;
    this.itemsPath = '';
  }

  @IgnoreInJson()
  setPointsFromSource(result: unknown): void {
    this.migrateLegacyItemsPath();
    let source: unknown = result;
    const chartDataPath = String(this.chartDataPath ?? '').trim();
    if (chartDataPath) {
      source = get(result as Record<string, unknown>, chartDataPath);
    }
    const sourceArray = this.normalizeSourceArray(source);
    const labelKey = String(this.labelKey ?? 'label').trim() || 'label';
    const valueKey = String(this.valueKey ?? 'value').trim() || 'value';
    this.points = sourceArray
      .map((entry, index) => this.mapSourceEntryToPoint(entry, index, labelKey, valueKey))
      .filter((point): point is IChartPoint => point !== null);
    this.value = [...this.points];
  }

  private normalizeSourceArray(source: unknown): unknown[] {
    if (Array.isArray(source)) {
      return source;
    }
    if (!source || typeof source !== 'object') {
      return [];
    }
    const objectSource = source as Record<string, unknown>;
    return Object.keys(objectSource).map((key) => ({
      label: key,
      value: objectSource[key],
    }));
  }

  private mapSourceEntryToPoint(
    entry: unknown,
    index: number,
    labelKey: string,
    valueKey: string,
  ): IChartPoint | null {
    if (entry && typeof entry === 'object') {
      const sourceEntry = entry as Record<string, unknown>;
      const labelValue =
        sourceEntry[labelKey] ?? sourceEntry['label'] ?? sourceEntry['name'] ?? `Item ${index + 1}`;
      const rawValue = sourceEntry[valueKey] ?? sourceEntry['value'] ?? sourceEntry['count'] ?? 0;
      const parsedValue = Number(rawValue);
      return {
        label: String(labelValue ?? `Item ${index + 1}`).trim() || `Item ${index + 1}`,
        value: Number.isFinite(parsedValue) ? parsedValue : 0,
      };
    }
    const parsedValue = Number(entry);
    if (!Number.isFinite(parsedValue) && entry === null) {
      return null;
    }
    return {
      label: `Item ${index + 1}`,
      value: Number.isFinite(parsedValue) ? parsedValue : 0,
    };
  }
}
