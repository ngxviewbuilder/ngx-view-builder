import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { IProgressFlowItem, ProgressFlowMode, ProgressFlowVariant } from './progress-flow.types';

export type {
  IProgressFlowItem,
  ProgressFlowMode,
  ProgressFlowVariant,
} from './progress-flow.types';

export type ProgressFlowItemSourceMode = 'manual' | 'dataSource';

export class ProgressFlowModel extends ElementBaseModel {
  mode: ProgressFlowMode = 'stepper';

  variant: ProgressFlowVariant = 'default';

  itemSourceMode: ProgressFlowItemSourceMode = 'manual';

  stepsDataPath = '';

  stepLabelKey = '';

  stepValueKey = '';

  stepDescriptionKey = '';

  stepTemplateName?: string;

  stepTemplate?: string;

  items: IProgressFlowItem[] = [
    {
      label: 'Step 1',
      value: 'Collect data',
    },
    {
      label: 'Step 2',
      value: 'Review',
    },
    {
      label: 'Step 3',
      value: 'Done',
    },
  ];

  activeIndex = 0;

  activeStepExpression = '';

  activeStepDataPath = '';

  allowManualNavigation = true;

  showNumbers = true;

  showConnector = true;

  showContent = true;

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data?: Partial<ProgressFlowModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.items = this.normalizeItems(this.items);
    const parsedIndex = Number(this.activeIndex);
    this.activeIndex =
      Number.isFinite(parsedIndex) && parsedIndex >= 0 ? Math.floor(parsedIndex) : 0;
    this.variant = ['soft', 'underline', 'plain', 'accordion', 'side'].includes(
      String(this.variant ?? '')
        .trim()
        .toLowerCase(),
    )
      ? (String(this.variant).trim().toLowerCase() as 'soft' | 'underline' | 'plain' | 'accordion' | 'side')
      : 'default';
    const normalizedMode = String(this.mode ?? '').trim().toLowerCase();
    this.mode = normalizedMode === 'timeline' ? 'timeline' : 'stepper';
    this.activeStepExpression = String(this.activeStepExpression ?? '').trim();
    this.activeStepDataPath = String(this.activeStepDataPath ?? '').trim();
    this.allowManualNavigation = this.allowManualNavigation !== false;
    this.showNumbers = Boolean(this.showNumbers);
    this.showConnector = Boolean(this.showConnector);
    this.showContent = this.showContent !== false;
    this.itemSourceMode = this.normalizeItemSourceMode(this.itemSourceMode);
    this.stepsDataPath = String(this.stepsDataPath ?? '').trim();
    this.stepLabelKey = String(this.stepLabelKey ?? '').trim();
    this.stepValueKey = String(this.stepValueKey ?? '').trim();
    this.stepDescriptionKey = String(this.stepDescriptionKey ?? '').trim();
    this.stepTemplateName = this.normalizeOptionalText(this.stepTemplateName);
    this.stepTemplate = this.normalizeOptionalText(this.stepTemplate);
    this.dataSourceLoaded = !this.hasActiveItemsDataSource();
    this.onDataSourceChanged.add((event) => {
      if (!this.shouldConsumeItemsDataSourceEvent(event)) {
        this.dataSourceLoaded = !this.hasActiveItemsDataSource();
        this.afterDataSourceLoad.fire();
        return;
      }
      this.setItemsFromSource(event.result);
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  @IgnoreInJson()
  setItemsFromSource(result: unknown): void {
    this.items = this.normalizeSourceItems(this.resolveItemsFromSource(result));
  }

  @IgnoreInJson()
  private normalizeItems(source: unknown): IProgressFlowItem[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((item, index) => ({
      id: String(item?.id ?? '').trim() || `step${index + 1}`,
      label: String(item?.label ?? '').trim() || `Step ${index + 1}`,
      value: String(item?.value ?? '').trim(),
      visibleIf: String(item?.visibleIf ?? '').trim(),
      disabledIf: String(item?.disabledIf ?? '').trim(),
      activeIf: String(item?.activeIf ?? '').trim(),
      completedIf: String(item?.completedIf ?? '').trim(),
    }));
  }

  @IgnoreInJson()
  private normalizeSourceItems(source: unknown): IProgressFlowItem[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((item, index) => this.normalizeSourceItem(item, index));
  }

  @IgnoreInJson()
  private normalizeSourceItem(source: unknown, index: number): IProgressFlowItem {
    if (!source || typeof source !== 'object' || Array.isArray(source)) {
      const label = String(source ?? '').trim();
      return {
        id: `step${index + 1}`,
        label: label || `Step ${index + 1}`,
        value: '',
      };
    }
    const item = source as Record<string, unknown>;
    const labelKey =
      String(this.stepLabelKey ?? '').trim() ||
      String(this.dataSource?.optionLabel ?? 'label').trim() ||
      'label';
    const valueKey =
      String(this.stepValueKey ?? '').trim() ||
      String(this.dataSource?.optionValue ?? 'value').trim() ||
      'value';
    const descriptionKey = String(this.stepDescriptionKey ?? '').trim();
    const mappedValue = this.resolveMappedValue(item, valueKey);
    const id = this.firstText(item['id'], mappedValue, item['code'], `step${index + 1}`);
    const label = this.firstText(
      this.resolveMappedValue(item, labelKey),
      item['label'],
      item['title'],
      item['name'],
      `Step ${index + 1}`,
    );
    const value = this.firstText(
      this.resolveMappedValue(item, descriptionKey),
      item['description'],
      item['content'],
      item['text'],
      item['value'],
      '',
    );
    return {
      ...item,
      id,
      label,
      value,
      visibleIf: String(item['visibleIf'] ?? '').trim() || undefined,
      disabledIf: String(item['disabledIf'] ?? '').trim() || undefined,
      activeIf: String(item['activeIf'] ?? '').trim() || undefined,
      completedIf: String(item['completedIf'] ?? '').trim() || undefined,
    };
  }

  @IgnoreInJson()
  private resolveItemsFromSource(source: unknown): unknown[] {
    if (Array.isArray(source)) {
      return source;
    }
    const configuredPath = String(this.stepsDataPath ?? '').trim();
    if (configuredPath) {
      const configuredValue = this.readPath(source, configuredPath);
      if (Array.isArray(configuredValue)) {
        return configuredValue;
      }
    }
    if (!source || typeof source !== 'object') {
      return [];
    }
    const candidatePaths = [
      'steps',
      'items',
      'data.steps',
      'data.items',
      'data.rows',
      'data.records',
      'data.results',
      'records',
      'rows',
      'results',
      'result',
      'data',
    ];
    for (const path of candidatePaths) {
      const value = this.readPath(source, path);
      if (Array.isArray(value)) {
        return value;
      }
    }
    return [];
  }

  @IgnoreInJson()
  private hasActiveItemsDataSource(): boolean {
    return (
      this.normalizeItemSourceMode(this.itemSourceMode) === 'dataSource' &&
      String(this.dataSource?.name ?? '').trim().length > 0
    );
  }

  @IgnoreInJson()
  private shouldConsumeItemsDataSourceEvent(
    event: IDataSourceChangedEvent | null | undefined,
  ): boolean {
    if (!this.hasActiveItemsDataSource()) {
      return false;
    }
    const activeName = String(this.dataSource?.name ?? '').trim();
    const eventName = String(event?.dataSource?.name ?? '').trim();
    return Boolean(activeName && eventName && activeName === eventName);
  }

  @IgnoreInJson()
  private normalizeItemSourceMode(value: unknown): ProgressFlowItemSourceMode {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'datasource'
      ? 'dataSource'
      : 'manual';
  }

  @IgnoreInJson()
  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }

  @IgnoreInJson()
  private resolveMappedValue(source: Record<string, unknown>, path: string): unknown {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return undefined;
    }
    return this.readPath(source, normalizedPath);
  }

  @IgnoreInJson()
  private readPath(source: unknown, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return source;
    }
    let current: unknown = source;
    for (const segment of segments) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[segment];
    }
    return current;
  }

  @IgnoreInJson()
  private firstText(...values: unknown[]): string {
    for (const value of values) {
      const normalized = String(value ?? '').trim();
      if (normalized) {
        return normalized;
      }
    }
    return '';
  }
}
