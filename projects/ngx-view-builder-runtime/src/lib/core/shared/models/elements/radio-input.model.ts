import { readOptionField } from '../../utils/option-field';
import { ElementBaseModel } from '../structure/element-base.model';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import {
  IElementChangingEvent,
  IElementChangedEvent,
  IDataSourceChangedEvent,
  ValueChangeTrigger,
} from '../../interfaces/event.interface';
import { EventEmitter } from '../../events/event-emitter';
import { DataSourceModel } from '../structure/data-source.model';
import { IOption } from '../../interfaces/element/select-input.interface';

export class RadioInputModel extends ElementBaseModel {
  strictOptions = true;

  filterOptionsBy?: string;

  filterIfEqual?: string;

  filterIfNotEqual?: string;

  options: any[] = [
    {
      label: 'Opt 1',
      value: 'opt1',
    },
    {
      label: 'Opt 2',
      value: 'opt2',
    },
    {
      label: 'Opt 3',
      value: 'opt3',
    },
  ];

  showInline: boolean;

  @IgnoreInJson()
  dataSourceLoaded: boolean = false;

  @IgnoreInJson()
  dataService: DataService;

  @IgnoreInJson()
  dataSourceModel: DataSourceModel;

  @IgnoreInJson()
  onElementChanging = new EventEmitter<IElementChangingEvent>();

  @IgnoreInJson()
  onElementChanged = new EventEmitter<IElementChangedEvent>();

  @IgnoreInJson()
  onOptionChanged = new EventEmitter<Record<string, unknown>[]>();

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data: Partial<RadioInputModel>, dataService?: DataService) {
    super();
    if (data) Object.assign(this, data);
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
  setOptions(result: any): void {
    const sourceItems = this.resolveOptionItems(result);
    if (!Array.isArray(sourceItems)) {
      return;
    }
    const optionLabel = this.dataSource?.optionLabel ?? 'label';
    const optionValue = this.dataSource?.optionValue ?? 'value';
    this.options = sourceItems.map((res: IOption) => {
      return {
        label: readOptionField(res, optionLabel),
        value: readOptionField(res, optionValue),
        visibleIf: String(res['visibleIf'] ?? '').trim() || undefined,
      };
    });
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
