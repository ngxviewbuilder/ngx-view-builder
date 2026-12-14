import { readOptionField } from '../../utils/option-field';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { EventEmitter } from '../../events/event-emitter';
import { IOption, SelectGroup } from '../../interfaces/element/select-input.interface';
import { IDataSourceChangedEvent, ValueChangeTrigger } from '../../interfaces/event.interface';
import { DataSourceModel } from '../structure/data-source.model';
import { ElementBaseModel } from '../structure/element-base.model';
import { DataService } from '../../services/data.service';

export class SelectInputModel extends ElementBaseModel {
  strictOptions = true;

  optionTemplateName?: string;

  isGrouped: boolean;

  optionTemplate?: string;

  showSearch: boolean = true;

  filterOptionsBy?: string;

  filterIfEqual?: string;

  filterIfNotEqual?: string;

  options: any[] = [
    {
      label: 'Opt 1',
      value: '0',
    },
    {
      label: 'Opt 2',
      value: '1',
    },
    {
      label: 'Opt 3',
      value: '2',
    },
  ];

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  dataService: DataService;

  @IgnoreInJson()
  dataSourceModel: DataSourceModel;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data: Partial<SelectInputModel>, dataService?: DataService) {
    super();
    if (data) Object.assign(this, data);
    this.optionTemplateName = String(this.optionTemplateName ?? '').trim() || undefined;
    this.optionTemplate = String(this.optionTemplate ?? '').trim() || undefined;
    this.showSearch = this.showSearch !== false;
    this.dataService = dataService;
    this.dataSourceLoaded = !this.hasActiveOptionDataSource();
    this.onDataSourceChanged.add((event) => {
      if (!this.shouldConsumeOptionDataSourceEvent(event)) {
        this.dataSourceLoaded = !this.hasActiveOptionDataSource();
        this.afterDataSourceLoad.fire();
        return;
      }
      if (this.dataSource?.useFor === 'option') {
        this.setOptions(event.result);
      }
      this.dataSourceLoaded = true;
      this.afterDataSourceLoad.fire();
    });
  }

  @IgnoreInJson()
  setValue(value: unknown, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const isEmpty =
      value === null ||
      value === undefined ||
      (typeof value === 'string' && value.trim().length === 0);
    if (isEmpty) {
      const oldValue = this.value;
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
    } else {
      this.dataService.onValueChanging.fire({
        dataPath: this.dataPath,
        newValue: value,
        oldValue: this.value,
        sender: this,
        trigger,
      });
      this.value = value;
    }
  }

  @IgnoreInJson()
  setOptions(result: unknown): void {
    const sourceItems = this.resolveOptionItems(result);
    if (!Array.isArray(sourceItems)) {
      return;
    }
    const optionLabel = this.dataSource?.optionLabel ?? 'label';
    const optionValue = this.dataSource?.optionValue ?? 'value';
    if (this.hasGroupedItems(sourceItems)) {
      this.options = sourceItems
        .map((group) => this.normalizeGroupOption(group, optionLabel, optionValue))
        .filter((group): group is SelectGroup => group !== null);
      return;
    }
    this.options = sourceItems.map((item: IOption) =>
      this.normalizeLeafOption(item, optionLabel, optionValue),
    );
  }
  @IgnoreInJson()
  private hasActiveOptionDataSource(): boolean {
    return (
      String(this.dataSource?.name ?? '').trim().length > 0 &&
      String(this.dataSource?.useFor ?? '').trim() === 'option'
    );
  }
  @IgnoreInJson()
  private shouldConsumeOptionDataSourceEvent(
    event: IDataSourceChangedEvent | null | undefined,
  ): boolean {
    if (!this.hasActiveOptionDataSource()) {
      return false;
    }
    const activeName = String(this.dataSource?.name ?? '').trim();
    const eventName = String(event?.dataSource?.name ?? '').trim();
    if (!activeName || !eventName || activeName !== eventName) {
      return false;
    }
    return event?.result !== undefined && event?.result !== null;
  }
  @IgnoreInJson()
  private resolveOptionItems(result: unknown): IOption[] {
    if (Array.isArray(result)) {
      return result as IOption[];
    }
    if (!result || typeof result !== 'object') {
      return [];
    }
    const candidatePaths = [
      'items',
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
      const value = this.readPath(result as Record<string, unknown>, path);
      if (Array.isArray(value)) {
        return value as IOption[];
      }
    }
    return [];
  }
  @IgnoreInJson()
  private hasGroupedItems(sourceItems: IOption[]): boolean {
    return sourceItems.some((item) => Array.isArray(item?.items));
  }
  @IgnoreInJson()
  private normalizeGroupOption(
    group: IOption,
    optionLabel: string,
    optionValue: string,
  ): SelectGroup | null {
    const groupItems = Array.isArray(group?.items) ? group.items : [];
    const normalizedItems = groupItems.map((item) =>
      this.normalizeLeafOption(item, optionLabel, optionValue),
    );
    if (normalizedItems.length === 0) {
      return null;
    }
    return {
      ...(group ?? {}),
      label: String(group?.label ?? readOptionField(group, optionLabel) ?? '').trim(),
      items: normalizedItems,
    };
  }
  @IgnoreInJson()
  private normalizeLeafOption(item: IOption, optionLabel: string, optionValue: string): IOption {
    const normalizedLabel = String(
      readOptionField(item, optionLabel) ?? item?.label ?? item?.value ?? readOptionField(item, optionValue) ?? '',
    ).trim();
    const normalizedValue =
      readOptionField(item, optionValue) ??
      item?.value ??
      (normalizedLabel.length > 0 ? normalizedLabel : undefined);

    return {
      ...(item ?? {}),
      label: normalizedLabel,
      value: normalizedValue,
      visibleIf: String(item?.['visibleIf'] ?? '').trim() || undefined,
    };
  }
  @IgnoreInJson()
  private readPath(source: Record<string, unknown>, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((segment) => segment.length > 0);
    if (segments.length === 0) {
      return undefined;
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
}
