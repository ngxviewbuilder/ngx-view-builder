import { ElementTypesEnum } from '../../enums/element-types.enum';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { TextInputModel } from './text-input.model';
import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { get } from 'lodash-es';
import { DataService } from '../../services/data.service';

export class DynamicTableModel extends ElementBaseModel {
  useCompactStyle = true;

  override columns: TextInputModel[] = [
    new TextInputModel({
      name: 'column1',
      label: 'Col 1',
      type: ElementTypesEnum.TEXT,
      parentElement: this,
    }),
    new TextInputModel({
      name: 'column2',
      label: 'Col 2',
      type: ElementTypesEnum.TEXT,
      parentElement: this,
    }),
    new TextInputModel({
      name: 'column3',
      label: 'Col 3',
      type: ElementTypesEnum.TEXT,
      parentElement: this,
    }),
  ];

  itemsPath?: string;

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(
    data?: Partial<DynamicTableModel>,
    private dataService?: DataService,
  ) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.useCompactStyle = true;
    this.onDataSourceChanged.add((event) => {
      const rows = this.resolveRowsFromSource(event?.result);
      this.value = rows;
      this.dataSourceLoaded = true;
      if (this.dataPath) {
        void this.dataService?.setValue(this.dataPath, rows);
      }
      this.afterDataSourceLoad.fire();
    });
  }

  private resolveRowsFromSource(source: unknown): Record<string, unknown>[] {
    if (Array.isArray(source)) {
      return this.normalizeRows(source);
    }
    const configuredPath = String(this.itemsPath ?? '').trim();
    if (configuredPath) {
      const valueFromConfiguredPath = get(source as Record<string, unknown>, configuredPath);
      return this.normalizeRows(valueFromConfiguredPath);
    }
    if (source && typeof source === 'object') {
      const sourceObject = source as Record<string, unknown>;
      if (Array.isArray(sourceObject['items'])) {
        return this.normalizeRows(sourceObject['items']);
      }
      if (Array.isArray(sourceObject['data'])) {
        return this.normalizeRows(sourceObject['data']);
      }
      if (Array.isArray(sourceObject['rows'])) {
        return this.normalizeRows(sourceObject['rows']);
      }
      if (Array.isArray(sourceObject['result'])) {
        return this.normalizeRows(sourceObject['result']);
      }
    }
    return this.normalizeRows(source);
  }

  private normalizeRows(source: unknown): Record<string, unknown>[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.filter((item) => item && typeof item === 'object') as Record<string, unknown>[];
  }
}
