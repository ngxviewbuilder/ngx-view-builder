import { get } from 'lodash-es';
import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';

export type ProgressBarVariant = 'primary' | 'success' | 'warning' | 'risk';

export type ProgressBarStyleType = 'solid' | 'soft' | 'striped' | 'segmented';

export type ProgressBarDisplayType = 'linear' | 'circular';

export type ProgressBarValueLabelMode = 'percent' | 'value' | 'fraction';

export class ProgressBarModel extends ElementBaseModel {
  min = 0;

  max = 100;

  variant: ProgressBarVariant = 'primary';

  displayType: ProgressBarDisplayType = 'linear';

  styleType: ProgressBarStyleType = 'solid';

  showValueLabel = true;

  valueLabelMode: ProgressBarValueLabelMode = 'percent';

  progressDataPath = '';

  progressValuePath = '';

  progressMaxPath = '';

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  @IgnoreInJson()
  dataService?: DataService;

  constructor(data?: Partial<ProgressBarModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService;
    this.min = this.normalizeNumber(this.min, 0);
    this.max = this.normalizeMax(this.max, this.min, 100);
    this.variant = this.normalizeVariant(this.variant);
    this.displayType = this.normalizeDisplayType(this.displayType);
    this.styleType = this.normalizeStyleType(this.styleType);
    this.showValueLabel = this.showValueLabel !== false;
    this.valueLabelMode = this.normalizeValueLabelMode(this.valueLabelMode);
    this.progressDataPath = String(this.progressDataPath ?? '').trim();
    this.progressValuePath = String(this.progressValuePath ?? '').trim();
    this.progressMaxPath = String(this.progressMaxPath ?? '').trim();
    this.defaultValue = this.normalizeInitialValue(this.defaultValue);
    this.dataSourceLoaded = !this.hasActiveValueDataSource();
    this.onDataSourceChanged.add((event) => {
      if (!this.shouldConsumeValueDataSourceEvent(event)) {
        this.dataSourceLoaded = !this.hasActiveValueDataSource();
        this.afterDataSourceLoad.fire();
        return;
      }
      this.setProgressFromSource(event.result);
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  resolveMin(): number {
    return this.min;
  }

  resolveMax(): number {
    return this.resolveProgressState().max;
  }

  resolveValue(): number {
    return this.resolveProgressState().value;
  }

  resolveProgressState(source: unknown = this.value): { min: number; max: number; value: number } {
    const min = this.resolveMin();
    const progressSource = this.resolveProgressSource(source);
    const max = this.resolveResolvedMax(progressSource, min);
    const value = this.resolveResolvedValue(progressSource, source, min, max);
    return { min, max, value };
  }

  @IgnoreInJson()
  setProgressFromSource(result: unknown): void {
    const state = this.resolveProgressState(result);
    this.max = state.max;
    this.value = state.value;

    if (this.dataPath) {
      void this.dataService?.setValue(this.dataPath, state.value, { sender: this });
    }
  }

  private normalizeInitialValue(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return this.resolveMin();
    }
    return this.normalizeValue(parsed, this.resolveMin(), this.resolveMax());
  }

  private normalizeValue(value: unknown, minValue: number, maxValue: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return minValue;
    }
    return Math.max(minValue, Math.min(maxValue, parsed));
  }

  private normalizeNumber(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return parsed;
  }

  private normalizeMax(value: unknown, minValue: number, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return Math.max(minValue, fallback);
    }
    return parsed < minValue ? minValue : parsed;
  }

  private normalizeVariant(value: unknown): ProgressBarVariant {
    const normalized = String(value ?? 'primary')
      .trim()
      .toLowerCase();
    if (normalized === 'success' || normalized === 'warning' || normalized === 'risk') {
      return normalized;
    }
    return 'primary';
  }

  private normalizeDisplayType(value: unknown): ProgressBarDisplayType {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'circular'
      ? 'circular'
      : 'linear';
  }

  private normalizeStyleType(value: unknown): ProgressBarStyleType {
    const normalized = String(value ?? 'solid')
      .trim()
      .toLowerCase();
    if (
      normalized === 'soft' ||
      normalized === 'striped' ||
      normalized === 'segmented'
    ) {
      return normalized;
    }
    return 'solid';
  }

  private normalizeValueLabelMode(value: unknown): ProgressBarValueLabelMode {
    const normalized = String(value ?? 'percent')
      .trim()
      .toLowerCase();
    if (normalized === 'value' || normalized === 'fraction') {
      return normalized;
    }
    return 'percent';
  }

  private hasActiveValueDataSource(): boolean {
    const sourceName = String(this.dataSource?.name ?? '').trim();
    const useFor = String(this.dataSource?.useFor ?? 'value')
      .trim()
      .toLowerCase();
    return sourceName.length > 0 && useFor !== 'option';
  }

  private shouldConsumeValueDataSourceEvent(
    event: IDataSourceChangedEvent | null | undefined,
  ): boolean {
    return Boolean(event?.dataSource) && this.hasActiveValueDataSource();
  }

  private resolveProgressSource(result: unknown): unknown {
    const configuredPath = String(this.progressDataPath ?? '').trim();
    if (configuredPath) {
      const configuredValue = get(result as Record<string, unknown>, configuredPath);
      if (configuredValue !== undefined) {
        return configuredValue;
      }
    }
    return result;
  }

  private resolveResolvedMax(source: unknown, minValue: number): number {
    // A scalar source (42, "42") is the progress *value*, never the maximum -
    // resolveSourceNumber would happily return it for both, which made the bar
    // sit at 100% for every value. Only a record, or an explicit max path, can
    // carry a maximum; otherwise the configured `max` stands.
    const hasConfiguredMaxPath = String(this.progressMaxPath ?? '').trim().length > 0;
    if (!hasConfiguredMaxPath && !this.isRecordSource(source)) {
      return this.normalizeMax(this.max, minValue, 100);
    }
    const resolvedMax = this.resolveSourceNumber(source, this.progressMaxPath, [
      'max',
      'total',
      'goal',
      'limit',
      'capacity',
    ]);
    if (!Number.isFinite(resolvedMax)) {
      return this.normalizeMax(this.max, minValue, 100);
    }
    return this.normalizeMax(resolvedMax, minValue, this.max);
  }

  private resolveResolvedValue(
    source: unknown,
    rawValue: unknown,
    minValue: number,
    maxValue: number,
  ): number {
    const resolvedValue = this.resolveSourceNumber(source, this.progressValuePath, [
      'value',
      'current',
      'progress',
      'amount',
      'count',
      'completed',
      'done',
    ]);
    if (Number.isFinite(resolvedValue)) {
      return this.normalizeValue(resolvedValue, minValue, maxValue);
    }
    return this.normalizeValue(rawValue, minValue, maxValue);
  }

  private isRecordSource(source: unknown): boolean {
    return Boolean(source) && typeof source === 'object' && !Array.isArray(source);
  }

  private resolveSourceNumber(
    source: unknown,
    configuredPath: string,
    candidatePaths: string[],
  ): number | null {
    if (configuredPath) {
      const value = get(source as Record<string, unknown>, configuredPath);
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    }

    if (source === null || source === undefined) {
      return null;
    }

    if (typeof source === 'number') {
      return Number.isFinite(source) ? source : null;
    }

    if (typeof source === 'string') {
      const parsed = Number(source);
      return Number.isFinite(parsed) ? parsed : null;
    }

    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      return null;
    }

    for (const path of candidatePaths) {
      const value = get(source as Record<string, unknown>, path);
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }

    return null;
  }
}
