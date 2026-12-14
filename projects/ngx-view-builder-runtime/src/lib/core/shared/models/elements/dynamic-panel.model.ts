import { get } from 'lodash-es';
import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { DataService } from '../../services/data.service';

export class DynamicPanelModel extends ElementBaseModel {
  itemsPath?: string;

  hideHeader = false;

  contentDisplay: 'flex' | 'grid' = 'flex';

  gridColumnCount?: number;

  gridMinColumnWidth = '';

  headerTemplateName = '';

  headerTemplate = '';

  /**
   * Shows only the rows this condition is true for, e.g. `row.stage == 'Won'`. `row` is the
   * row's own data and `index` its position; the rest of the view's data is in scope too.
   * Empty shows every row. Rows that are filtered out keep their data and their place.
   */
  itemsFilter?: string;

  /** Puts a search box above the rows that hides rows not containing the typed text. */
  showQuickSearch?: boolean;

  quickSearchPlaceholder?: string;

  /** Shown when rows exist but the filter or the search hides all of them. */
  noMatchesMessage?: string;

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(
    data: Partial<DynamicPanelModel>,
    protected dataService?: DataService,
  ) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.hideHeader = Boolean(this.hideHeader);
    const normalizedDisplay = String(this.contentDisplay ?? 'flex')
      .trim()
      .toLowerCase();
    this.contentDisplay = normalizedDisplay === 'grid' ? 'grid' : 'flex';
    const parsedColumnCount = Number(this.gridColumnCount);
    this.gridColumnCount =
      Number.isFinite(parsedColumnCount) && parsedColumnCount > 0
        ? Math.floor(parsedColumnCount)
        : undefined;
    this.gridMinColumnWidth = this.normalizeOptionalText(this.gridMinColumnWidth);
    this.headerTemplateName = this.normalizeOptionalText(this.headerTemplateName);
    this.headerTemplate = String(this.headerTemplate ?? '');
    this.onDataSourceChanged.add((event) => {
      const value = this.resolveValueFromSource(event?.result);
      this.value = value;
      this.dataSourceLoaded = true;
      if (this.dataPath) {
        void this.dataService?.setValue(this.dataPath, value);
      }
      this.afterDataSourceLoad.fire();
    });
  }

  /** What a data source answer becomes: the rows of the panel. */
  protected resolveValueFromSource(source: unknown): unknown {
    return this.resolveRowsFromSource(source);
  }

  protected resolveRowsFromSource(source: unknown): Record<string, unknown>[] {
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

  private normalizeOptionalText(value: unknown): string {
    return String(value ?? '').trim();
  }
}
