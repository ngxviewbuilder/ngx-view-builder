import { readOptionField } from '../../utils/option-field';
import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';
import { ListBoxSelectionMode } from './list-box.types';

export type { ListBoxSelectionMode } from './list-box.types';

export class ListBoxModel extends ElementBaseModel {
  selectionMode: ListBoxSelectionMode = 'single';

  maxHeight = 240;

  override placeholder = 'No items';

  options: any[] = [
    { label: 'Option 1', value: '0' },
    { label: 'Option 2', value: '1' },
    { label: 'Option 3', value: '2' },
  ];

  override value: unknown = null;

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  dataService: DataService;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(data?: Partial<ListBoxModel>, dataService?: DataService) {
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

    const mode = String(this.selectionMode ?? '').trim().toLowerCase();
    this.selectionMode = mode === 'multiple' ? 'multiple' : 'single';
    const h = Number(this.maxHeight ?? 240);
    this.maxHeight = Number.isFinite(h) && h > 0 ? h : 240;
    if (!Array.isArray(this.options)) this.options = [];
  }

  @IgnoreInJson()
  setOptions(result: any): void {
    const sourceItems = this.resolveOptionItems(result);
    if (!Array.isArray(sourceItems)) return;
    const optionLabel = this.dataSource?.optionLabel ?? 'label';
    const optionValue = this.dataSource?.optionValue ?? 'value';
    this.options = sourceItems.map((res: any) => ({
      label: readOptionField(res, optionLabel),
      value: readOptionField(res, optionValue),
      visibleIf: String(res['visibleIf'] ?? '').trim() || undefined,
    }));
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
    if (!this.hasActiveOptionDataSource()) return false;
    const activeName = String(this.dataSource?.name ?? '').trim();
    const eventName = String(event?.dataSource?.name ?? '').trim();
    if (!activeName || !eventName || activeName !== eventName) return false;
    return event?.result !== undefined && event?.result !== null;
  }

  @IgnoreInJson()
  private resolveOptionItems(result: unknown): any[] {
    if (Array.isArray(result)) return result;
    if (!result || typeof result !== 'object') return [];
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
      if (Array.isArray(value)) return value;
    }
    return [];
  }

  @IgnoreInJson()
  private readPath(source: Record<string, unknown>, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((s) => s.length > 0);
    if (segments.length === 0) return undefined;
    let current: unknown = source;
    for (const segment of segments) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) return undefined;
      current = (current as Record<string, unknown>)[segment];
    }
    return current;
  }
}
