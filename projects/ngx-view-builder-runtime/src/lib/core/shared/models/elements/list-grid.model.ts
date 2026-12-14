import { get } from 'lodash-es';
import { EventEmitter } from '../../events/event-emitter';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { IDataSourceChangedEvent } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { DataService } from '../../services/data.service';
import { ListGridLayout, ListGridSortDirection } from './list-grid.types';

export type { ListGridLayout, ListGridSortDirection } from './list-grid.types';

export class ListGridModel extends ElementBaseModel {
  layout: ListGridLayout = 'grid';

  gridColumns = 3;

  gap?: string;

  minCardWidth?: string;

  itemsPath?: string;

  totalPath = '';

  emptyMessage?: string;

  cardTemplateName?: string;

  cardTemplate?: string;

  lazyLoad = false;

  paginator = false;

  infinityScroll = false;

  paginatorVariant: 'simple' | 'numbers' | 'pager' | 'full' = 'pager';

  paginatorStyle: 'default' | 'compact' | 'segmented' = 'default';

  paginatorMaxButtons = 7;

  pageSize = 10;

  showPageSizeSelector = false;

  pageSizeOptions = '10,25,50,100';

  showRecordCount = false;

  stickyHeader = false;

  showQuickSearch = false;

  quickSearchPlaceholder = '';

  quickSearchParamName = 'quickSearch';

  quickSearchCondition = '%-%';

  quickSearchCaseMode = 'caseInsensitiveLatin';

  searchDebounceMs = 260;

  showSortControl = false;

  sortField = '';

  orderDirection: ListGridSortDirection = 'asc';

  @IgnoreInJson()
  items: Record<string, unknown>[] = [];

  @IgnoreInJson()
  dataSourceLoaded = false;

  @IgnoreInJson()
  onDataSourceChanged = new EventEmitter<IDataSourceChangedEvent>();

  @IgnoreInJson()
  afterDataSourceLoad = new EventEmitter<void>();

  constructor(
    data: Partial<ListGridModel>,
    private dataService?: DataService,
  ) {
    super();
    if (data) {
      const incoming = data as Record<string, unknown>;
      const { columns: legacyColumns, ...rest } = incoming;
      Object.assign(this, rest);
      const parsedLegacyColumns = Number(legacyColumns);
      if (Number.isFinite(parsedLegacyColumns) && parsedLegacyColumns > 0) {
        this.gridColumns = Math.floor(parsedLegacyColumns);
      }
    }
    this.itemsPath = this.normalizeOptionalText(this.itemsPath);
    this.totalPath = String(this.totalPath ?? '').trim();
    this.emptyMessage = this.normalizeOptionalText(this.emptyMessage);
    this.cardTemplateName = this.normalizeOptionalText(this.cardTemplateName);
    this.cardTemplate = this.normalizeOptionalText(this.cardTemplate);
    this.lazyLoad = Boolean(this.lazyLoad);
    this.paginator = Boolean(this.paginator);
    this.infinityScroll = Boolean(this.infinityScroll);
    const paginatorVariant = String(this.paginatorVariant ?? 'pager')
      .trim()
      .toLowerCase();
    this.paginatorVariant =
      paginatorVariant === 'simple' || paginatorVariant === 'numbers' || paginatorVariant === 'full'
        ? paginatorVariant
        : 'pager';
    const paginatorStyle = String(this.paginatorStyle ?? 'default')
      .trim()
      .toLowerCase();
    this.paginatorStyle =
      paginatorStyle === 'compact' || paginatorStyle === 'segmented' ? paginatorStyle : 'default';
    this.paginatorMaxButtons = this.normalizePositiveInteger(this.paginatorMaxButtons, 7);
    this.pageSize = this.normalizePositiveInteger(this.pageSize, 10);
    this.showPageSizeSelector = Boolean(this.showPageSizeSelector);
    this.pageSizeOptions = String(this.pageSizeOptions ?? '10,25,50,100').trim();
    this.showRecordCount = Boolean(this.showRecordCount);
    this.stickyHeader = Boolean(this.stickyHeader);
    this.showQuickSearch = Boolean(this.showQuickSearch);
    this.quickSearchPlaceholder = String(this.quickSearchPlaceholder ?? '').trim();
    this.quickSearchParamName =
      String(this.quickSearchParamName ?? 'quickSearch').trim() || 'quickSearch';
    this.quickSearchCondition = String(this.quickSearchCondition ?? '%-%').trim() || '%-%';
    this.quickSearchCaseMode =
      String(this.quickSearchCaseMode ?? 'caseInsensitiveLatin').trim() || 'caseInsensitiveLatin';
    this.searchDebounceMs = this.normalizePositiveInteger(this.searchDebounceMs, 260);
    this.showSortControl = Boolean(this.showSortControl);
    this.sortField = String(this.sortField ?? '').trim();
    this.orderDirection = this.normalizeSortDirection(this.orderDirection);
    this.dataSourceLoaded = !this.hasActiveItemsDataSource();
    this.onDataSourceChanged.add((event) => {
      if (!this.shouldConsumeItemsDataSourceEvent(event)) {
        this.dataSourceLoaded = !this.hasActiveItemsDataSource();
        this.afterDataSourceLoad.fire();
        return;
      }
      const rows = this.resolveRowsFromSource(event?.result);
      this.items = rows;
      this.value = [...rows];
      this.dataSourceLoaded = true;
      if (this.dataPath) {
        void this.dataService?.setValue(this.dataPath, [...rows]);
      }
      this.afterDataSourceLoad.fire();
    });
  }

  setItemsFromSource(result: unknown): void {
    const rows = this.resolveRowsFromSource(result);
    this.items = rows;
    this.value = [...rows];
  }

  private resolveRowsFromSource(source: unknown): Record<string, unknown>[] {
    if (Array.isArray(source)) {
      return this.normalizeRows(source);
    }
    const configuredPath = String(this.itemsPath ?? '').trim();
    if (configuredPath) {
      return this.normalizeRows(get(source as Record<string, unknown>, configuredPath));
    }
    if (!source || typeof source !== 'object') {
      return [];
    }
    const sourceObject = source as Record<string, unknown>;
    if (Array.isArray(sourceObject['items'])) {
      return this.normalizeRows(sourceObject['items']);
    }
    if (Array.isArray(sourceObject['data'])) {
      return this.normalizeRows(sourceObject['data']);
    }
    return [];
  }

  private normalizeRows(source: unknown): Record<string, unknown>[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((entry, index) => this.normalizeRow(entry, index));
  }

  private normalizeRow(value: unknown, index: number): Record<string, unknown> {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return { ...(value as Record<string, unknown>) };
    }
    return {
      index,
      value,
      label: String(value ?? ''),
    };
  }

  private normalizeOptionalText(value: unknown): string | undefined {
    const normalized = String(value ?? '').trim();
    return normalized || undefined;
  }

  private normalizePositiveInteger(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }
    return Math.floor(parsed);
  }

  private normalizeSortDirection(value: unknown): ListGridSortDirection {
    return String(value ?? 'asc')
      .trim()
      .toLowerCase() === 'desc'
      ? 'desc'
      : 'asc';
  }

  private hasActiveItemsDataSource(): boolean {
    return String(this.dataSource?.name ?? '').trim().length > 0;
  }

  private shouldConsumeItemsDataSourceEvent(
    event: IDataSourceChangedEvent | null | undefined,
  ): boolean {
    if (!this.hasActiveItemsDataSource()) {
      return false;
    }
    const activeName = String(this.dataSource?.name ?? '').trim();
    const eventName = String(event?.dataSource?.name ?? '').trim();
    if (!activeName || !eventName || activeName !== eventName) {
      return false;
    }
    return true;
  }
}
