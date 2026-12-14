import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { get } from 'lodash-es';
import { Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { IValueMutationEvent } from '../../interfaces/event.interface';
import {
  ITableExtendedParam,
  ITableRequestPayload,
} from '../../interfaces/element/table.interface';
import { IElementDataSource } from '../../interfaces/structure.interface';
import { ListGridModel } from '../../models/elements/list-grid.model';
import { DataService } from '../../services/data.service';
import { DataSourceService } from '../../services/data-source.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { StateService } from '../../services/state.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { NvbSelect } from '../../components/nvb-select/nvb-select';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

@Component({
  selector: 'list-grid-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DynamicTextPipe, NvbTemplateHtmlPipe, CommonModule, FormsModule, ElementWrapper, NvbSelect, NvbStyleOutlet, UiTranslatePipe],
  templateUrl: './list-grid-element.html',
  styleUrl: './list-grid-element.scss',
})
export class ListGridElement implements OnInit, OnDestroy {
  readonly templateScopeId = `nvb-list-grid-template-${Math.random().toString(36).slice(2, 11)}`;
  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;
  model = input.required<ListGridModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-list-grid', 'list-grid');
  listGridShellRef = viewChild<ElementRef<HTMLElement>>('listGridShellRef');
  stickyHeaderRef = viewChild<ElementRef<HTMLElement>>('stickyHeaderRef');
  infiniteSentinelRef = viewChild<ElementRef<HTMLElement>>('infiniteSentinelRef');
  loading = signal<boolean>(false);
  initialLoadCompleted = signal<boolean>(false);
  remoteRows = signal<Record<string, unknown>[]>([]);
  remoteTotalRecords = signal<number>(0);
  pageIndex = signal<number>(0);
  quickSearchTerm = signal<string>('');
  sortDirection = signal<'asc' | 'desc'>('asc');
  isEditorView = signal<boolean>(false);
  configVersion = signal<number>(0);
  pageSizeOverride = signal<number | null>(null);
  stickyHeaderPinned = signal<boolean>(false);

  private dataVersion = signal<number>(0);
  private stableItemIds = new WeakMap<Record<string, unknown>, string>();
  private stableItemIdCounter = 0;
  private dataSubscription: Subscription | null = null;
  private searchDebounceHandle: ReturnType<typeof setTimeout> | null = null;
  private infiniteScrollObserver: IntersectionObserver | null = null;
  private propertyChangedHandler: ((event: unknown) => void) | null = null;
  private stickyHeaderResizeObserver: ResizeObserver | null = null;
  private stickyHeaderSyncFrame: number | null = null;

  private dataService = inject(DataService);
  private dataSourceService = inject(DataSourceService);
  private elementActionService = inject(ElementActionService);
  private eventService = inject(EventService);
  private templateEngineService = inject(TemplateEngineService);

  private readonly stickyHeaderGlobalScrollHandler = () => {
    this.scheduleStickyHeaderSync();
  };

  private readonly stickyHeaderObserverEffect = effect(() => {
    const headerElement = this.stickyHeaderRef()?.nativeElement ?? null;
    const stickyEnabled = this.stickyHeaderEnabled();
    this.syncStickyHeaderObserver(stickyEnabled ? headerElement : null);
  });

  readonly hasDataSource = computed<boolean>(() => {
    this.configVersion();
    return String(this.model().dataSource?.name ?? '').trim().length > 0;
  });

  readonly lazyLoadEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().lazyLoad);
  });

  readonly paginatorEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().paginator);
  });

  readonly stickyHeaderEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().stickyHeader);
  });

  readonly infinityScrollEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().infinityScroll);
  });

  readonly quickSearchEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().showQuickSearch);
  });

  readonly configuredSortField = computed<string>(() => {
    this.configVersion();
    return String(this.model().sortField ?? '').trim();
  });

  readonly sortControlEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().showSortControl);
  });

  readonly sortAvailable = computed<boolean>(() => this.configuredSortField().length > 0);

  readonly pageSize = computed<number>(() => {
    this.configVersion();
    const override = this.pageSizeOverride();
    const value = Number(override ?? this.model().pageSize ?? 10);
    if (!Number.isFinite(value) || value <= 0) {
      return 10;
    }
    return Math.floor(value);
  });

  readonly showPageSizeSelector = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().showPageSizeSelector);
  });

  readonly pageSizeOptions = computed<number[]>(() => {
    this.configVersion();
    const options = this.parsePageSizeOptions(this.model().pageSizeOptions);
    const currentPageSize = this.pageSize();
    if (!options.includes(currentPageSize)) {
      options.push(currentPageSize);
    }
    return [...new Set(options)].sort((left, right) => left - right);
  });

  readonly paginatorVariant = computed<'simple' | 'numbers' | 'pager' | 'full'>(() => {
    this.configVersion();
    const variant = String(this.model().paginatorVariant ?? 'pager')
      .trim()
      .toLowerCase();
    if (variant === 'simple' || variant === 'numbers' || variant === 'full') {
      return variant;
    }
    return 'pager';
  });

  readonly paginatorStyle = computed<'default' | 'compact' | 'segmented'>(() => {
    this.configVersion();
    const style = String(this.model().paginatorStyle ?? 'default')
      .trim()
      .toLowerCase();
    if (style === 'compact' || style === 'segmented') {
      return style;
    }
    return 'default';
  });

  readonly paginatorMaxButtons = computed<number>(() => {
    this.configVersion();
    const rawMax = Number(this.model().paginatorMaxButtons ?? 7);
    return Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : 7;
  });

  readonly showNumericPaginator = computed<boolean>(() => {
    const variant = this.paginatorVariant();
    return variant === 'numbers' || variant === 'pager' || variant === 'full';
  });

  readonly showPrevNextPaginator = computed<boolean>(() => {
    const variant = this.paginatorVariant();
    return variant === 'simple' || variant === 'pager' || variant === 'full';
  });

  readonly showFirstLastPaginator = computed<boolean>(() => this.paginatorVariant() === 'full');

  readonly showPageMeta = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model().showRecordCount);
  });

  readonly useIconOnlyPaginatorNav = computed<boolean>(() => {
    const style = this.paginatorStyle();
    return style === 'compact' || style === 'segmented' || this.paginatorVariant() === 'pager';
  });

  readonly sourceItems = computed<Record<string, unknown>[]>(() => {
    this.dataVersion();
    if (this.hasDataSource()) {
      return this.remoteRows();
    }
    return this.resolveItems();
  });

  readonly filteredItems = computed<Record<string, unknown>[]>(() => {
    let items = [...this.sourceItems()];
    if (!this.shouldQueryServer()) {
      const quickSearch = String(this.quickSearchTerm() ?? '')
        .trim()
        .toLowerCase();
      if (quickSearch) {
        items = items.filter((item) =>
          this.templateEngineService.stringifyValue(item).toLowerCase().includes(quickSearch),
        );
      }
      const sortField = this.configuredSortField();
      if (sortField) {
        const directionFactor = this.sortDirection() === 'desc' ? -1 : 1;
        items = [...items].sort((left, right) => {
          const leftValue = get(left, sortField);
          const rightValue = get(right, sortField);
          return this.compareSortValues(leftValue, rightValue) * directionFactor;
        });
      }
    }
    return items;
  });

  readonly totalRecords = computed<number>(() => {
    if (this.shouldQueryServer()) {
      return this.remoteTotalRecords();
    }
    return this.filteredItems().length;
  });

  readonly totalPages = computed<number>(() => {
    if (!this.usesPagedView()) {
      return 1;
    }
    const total = this.totalRecords();
    if (total <= 0) {
      return 1;
    }
    return Math.max(1, Math.ceil(total / this.pageSize()));
  });

  readonly visiblePageNumbers = computed<number[]>(() => {
    if (!this.paginatorEnabled() || this.infinityScrollEnabled() || !this.showNumericPaginator()) {
      return [];
    }
    const totalPages = this.totalPages();
    const maxButtons = this.paginatorMaxButtons();
    if (totalPages <= maxButtons) {
      return Array.from({ length: totalPages }, (_, index) => index);
    }
    const currentPage = this.pageIndex();
    const halfWindow = Math.floor(maxButtons / 2);
    const tentativeStart = Math.max(0, currentPage - halfWindow);
    const start = Math.min(tentativeStart, Math.max(0, totalPages - maxButtons));
    return Array.from({ length: maxButtons }, (_, index) => start + index);
  });

  readonly items = computed<Record<string, unknown>[]>(() => {
    const items = this.filteredItems();
    if (this.infinityScrollEnabled()) {
      if (this.shouldQueryServer()) {
        return items;
      }
      const visibleCount = (this.pageIndex() + 1) * this.pageSize();
      return items.slice(0, visibleCount);
    }
    if (!this.paginatorEnabled() || this.shouldQueryServer()) {
      return items;
    }
    const safePageIndex = Math.min(this.pageIndex(), Math.max(this.totalPages() - 1, 0));
    const start = safePageIndex * this.pageSize();
    return items.slice(start, start + this.pageSize());
  });

  readonly normalizedCardTemplate = computed<string | null>(() => {
    this.configVersion();
    return this.normalizeCardTemplate(
      this.templateEngineService.resolveTemplateContentByName(
        this.resolveTemplateName(),
        this.resolveTemplateMarkupFallback(),
      ),
    );
  });

  readonly hasCustomTemplate = computed<boolean>(() => this.normalizedCardTemplate() !== null);
  readonly styleOutletKey = computed<string>(() => {
    this.configVersion();
    const elementName = String(this.model()?.name ?? '').trim();
    return `list-grid:${elementName || this.templateScopeId}:template-css`;
  });

  readonly templateCss = computed<string>(() => {
    const template = this.normalizedCardTemplate();
    if (!template) {
      return '';
    }
    const scopedCss = this.templateEngineService.resolveTemplateCss(
      template,
      this.templateScopeSelector,
    );
    const componentScopedCss = this.templateEngineService.resolveTemplateCss(
      template,
      '.nvb-list-grid',
    );
    return [scopedCss, componentScopedCss]
      .map((cssText) => String(cssText ?? '').trim())
      .filter((cssText, index, all) => cssText.length > 0 && all.indexOf(cssText) === index)
      .join('\n\n');
  });

  readonly renderedCards = computed<string[]>(() => {
    const template = this.normalizedCardTemplate();
    return this.items().map((item, index) => {
      const absoluteIndex = this.resolveAbsoluteItemIndex(index);
      if (!template) {
        return this.renderDefaultCard(item, absoluteIndex);
      }
      return this.renderTemplate(template, item, absoluteIndex);
    });
  });

  readonly showTemplatePreview = computed<boolean>(() => {
    return this.isEditorView() && this.hasCustomTemplate() && this.sourceItems().length === 0;
  });

  readonly previewCards = computed<string[]>(() => {
    if (!this.showTemplatePreview()) {
      return [];
    }
    const template = this.normalizedCardTemplate();
    if (!template) {
      return [];
    }
    const count = this.resolvePreviewCardCount();
    return Array.from({ length: count }, (_value, index) => {
      return this.renderTemplate(template, this.buildPreviewItem(index), index);
    });
  });

  readonly showLoadingSkeleton = computed<boolean>(() => {
    return this.loading() && !this.initialLoadCompleted() && !this.showTemplatePreview();
  });

  readonly showPaginatorFooter = computed<boolean>(() => {
    if (!this.paginatorEnabled() || this.infinityScrollEnabled()) {
      return false;
    }
    return true;
  });

  readonly canLoadMoreInfinity = computed<boolean>(() => {
    if (!this.infinityScrollEnabled()) {
      return false;
    }
    return this.pageIndex() < this.totalPages() - 1;
  });

  private readonly infiniteSentinelEffect = effect(() => {
    const sentinel = this.infiniteSentinelRef()?.nativeElement ?? null;
    const enabled = this.infinityScrollEnabled();
    if (!enabled || !sentinel || typeof IntersectionObserver !== 'function') {
      this.disconnectInfiniteObserver();
      return;
    }
    this.disconnectInfiniteObserver();
    this.infiniteScrollObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          queueMicrotask(() => this.loadNextInfinityPage());
        }
      },
      {
        root: null,
        rootMargin: '0px 0px 260px 0px',
        threshold: 0,
      },
    );
    this.infiniteScrollObserver.observe(sentinel);
  });

  ngOnInit(): void {
    this.isEditorView.set(StateService.isEditor() && !StateService.isPreview());
    this.syncSortDirectionFromModel();
    this.bumpDataVersion();
    if (typeof document !== 'undefined') {
      document.addEventListener('scroll', this.stickyHeaderGlobalScrollHandler, true);
    }
    if (this.hasDataSource()) {
      this.loadRemoteData(true);
    } else {
      this.initialLoadCompleted.set(true);
    }
    this.propertyChangedHandler = (event: unknown) => {
      const payload =
        event && typeof event === 'object'
          ? ((event as Record<string, unknown>)['payload'] as Record<string, unknown> | undefined)
          : undefined;
      const currentElementName = String(this.model()?.name ?? '').trim();
      const targetElementName = String(
        payload?.['elementName'] ?? payload?.['elementNameOrPath'] ?? '',
      ).trim();
      if (payload && targetElementName && targetElementName !== currentElementName) {
        return;
      }
      this.configVersion.update((value) => value + 1);
      this.handlePropertyChanged(String(payload?.['key'] ?? payload?.['propertyKey'] ?? '').trim());
    };
    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);
    this.dataService.onDataMutated.add(this.onDataMutatedHandler);
  }

  ngOnDestroy(): void {
    this.dataSubscription?.unsubscribe();
    if (this.searchDebounceHandle) {
      clearTimeout(this.searchDebounceHandle);
      this.searchDebounceHandle = null;
    }
    this.disconnectInfiniteObserver();
    this.stopStickyHeaderObserver();
    if (typeof document !== 'undefined') {
      document.removeEventListener('scroll', this.stickyHeaderGlobalScrollHandler, true);
    }
    if (this.stickyHeaderSyncFrame !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.stickyHeaderSyncFrame);
      this.stickyHeaderSyncFrame = null;
    }
    if (this.propertyChangedHandler) {
      this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);
      this.propertyChangedHandler = null;
    }
    this.dataService.onDataMutated.remove(this.onDataMutatedHandler);
  }

  private syncStickyHeaderObserver(headerElement: HTMLElement | null): void {
    this.stopStickyHeaderObserver();
    if (!headerElement || typeof ResizeObserver !== 'function') {
      this.stickyHeaderPinned.set(false);
      return;
    }
    this.syncStickyHeaderPinnedState(headerElement);
    this.stickyHeaderResizeObserver = new ResizeObserver(() => {
      this.syncStickyHeaderPinnedState(headerElement);
    });
    this.stickyHeaderResizeObserver.observe(headerElement);
  }

  private stopStickyHeaderObserver(): void {
    this.stickyHeaderResizeObserver?.disconnect();
    this.stickyHeaderResizeObserver = null;
    this.stickyHeaderPinned.set(false);
  }

  private scheduleStickyHeaderSync(): void {
    if (this.stickyHeaderSyncFrame !== null) {
      return;
    }
    if (typeof requestAnimationFrame !== 'function') {
      this.syncStickyHeaderPinnedState();
      return;
    }
    this.stickyHeaderSyncFrame = requestAnimationFrame(() => {
      this.stickyHeaderSyncFrame = null;
      this.syncStickyHeaderPinnedState();
    });
  }

  private syncStickyHeaderPinnedState(headerElement?: HTMLElement | null): void {
    const target = headerElement ?? this.stickyHeaderRef()?.nativeElement ?? null;
    if (!this.stickyHeaderEnabled() || !target) {
      this.stickyHeaderPinned.set(false);
      return;
    }
    const shellElement = this.listGridShellRef()?.nativeElement ?? null;
    const top = Number(target.getBoundingClientRect().top);
    const shellBottom = Number(shellElement?.getBoundingClientRect().bottom ?? Number.NaN);
    const headerHeight = Number(target.getBoundingClientRect().height);
    const canRemainPinned =
      !Number.isFinite(shellBottom) || shellBottom > Math.max(headerHeight + 1, 1);
    this.stickyHeaderPinned.set(Number.isFinite(top) && top <= 0.5 && canRemainPinned);
  }

  layoutStyle(): Record<string, string | null> {
    const gap = this.normalizeSize(this.model().gap) ?? '12px';
    const layout = String(this.model().layout ?? 'grid')
      .trim()
      .toLowerCase();
    if (layout === 'list') {
      return {
        display: 'grid',
        'grid-template-columns': '1fr',
        gap,
      };
    }
    const columns = Number(
      (this.model() as unknown as Record<string, unknown>)['gridColumns'] ??
        (this.model() as unknown as Record<string, unknown>)['columns'],
    );
    const maxColumns = Number.isFinite(columns) && columns > 0 ? Math.floor(columns) : 3;
    const minCardWidth = this.resolveResponsiveMinCardWidth(maxColumns);
    const responsiveMinWidth =
      maxColumns > 1
        ? `max(${minCardWidth}, calc((100% - (${Math.max(maxColumns - 1, 0)} * ${gap})) / ${maxColumns}))`
        : minCardWidth;
    const gridTemplateColumns = `repeat(auto-fit, minmax(min(100%, ${responsiveMinWidth}), 1fr))`;
    return {
      display: 'grid',
      'grid-template-columns': gridTemplateColumns,
      gap,
    };
  }

  private resolveResponsiveMinCardWidth(maxColumns: number): string {
    const configured = this.normalizeSize(this.model().minCardWidth);
    if (configured) {
      return configured;
    }
    if (maxColumns >= 5) {
      return '260px';
    }
    if (maxColumns === 4) {
      return '240px';
    }
    return '220px';
  }

  resolveItemValueAttribute(item: Record<string, unknown>, index: number): string {
    const candidate = item?.['value'] ?? item?.['id'] ?? item?.['key'] ?? index;
    return String(candidate ?? index);
  }

  quickSearchPlaceholder(): string {
    return (
      String(this.model().quickSearchPlaceholder ?? '').trim() || 'listGrid.search.placeholder'
    );
  }

  sortDirectionLabel(): string {
    return this.sortDirection() === 'desc' ? 'listGrid.sort.desc' : 'listGrid.sort.asc';
  }

  pageMeta(): string {
    const total = this.totalRecords();
    if (total <= 0) {
      return '0 / 0';
    }
    if (!this.usesPagedView()) {
      return `${total} / ${total}`;
    }
    if (this.infinityScrollEnabled()) {
      return `1-${Math.min(this.items().length, total)} / ${total}`;
    }
    const start = this.pageIndex() * this.pageSize() + 1;
    const end = Math.min(start + this.items().length - 1, total);
    return `${start}-${end} / ${total}`;
  }

  trackItem(item: Record<string, unknown>, index: number): string {
    const explicitId = item?.['id'] ?? item?.['key'] ?? item?.['name'] ?? item?.['value'];
    if (explicitId !== null && explicitId !== undefined) {
      const serialized = String(explicitId).trim();
      if (serialized) {
        return `key:${serialized}`;
      }
    }
    const existingStableId = this.stableItemIds.get(item);
    if (existingStableId) {
      return existingStableId;
    }
    const nextStableId = `item:${this.stableItemIdCounter++}:${index}`;
    this.stableItemIds.set(item, nextStableId);
    return nextStableId;
  }

  async onCardClick(
    item: Record<string, unknown>,
    index: number,
    event: MouseEvent,
  ): Promise<void> {
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      item,
      row: item,
      index,
      value: item,
    } as Record<string, unknown>;
    const mappedRuntimeContext = this.templateEngineService.applyTemplateFieldMap(
      runtimeContext,
      this.resolveTemplateFieldMap(),
    );
    const handled = await this.templateEngineService.handleTemplateClickEvent(
      event,
      mappedRuntimeContext,
      this.model(),
    );
    if (handled) {
      return;
    }
    if (elementName) {
      mappedRuntimeContext[elementName] = item;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      mappedRuntimeContext,
    );
  }

  onQuickSearchInput(value: string): void {
    this.quickSearchTerm.set(String(value ?? ''));
    this.pageIndex.set(0);
    this.scheduleSearchReload();
  }

  applyQuickSearch(): void {
    this.pageIndex.set(0);
    this.scheduleSearchReload(true);
  }

  clearQuickSearch(): void {
    if (!this.quickSearchTerm()) {
      return;
    }
    this.quickSearchTerm.set('');
    this.pageIndex.set(0);
    this.scheduleSearchReload(true);
  }

  toggleSortDirection(): void {
    if (!this.sortAvailable()) {
      return;
    }
    this.sortDirection.set(this.sortDirection() === 'asc' ? 'desc' : 'asc');
    this.pageIndex.set(0);
    if (this.shouldQueryServer()) {
      this.loadRemoteData(true);
    } else {
      this.bumpDataVersion();
    }
  }

  firstPage(): void {
    this.setPageIndex(0);
  }

  previousPage(): void {
    this.setPageIndex(this.pageIndex() - 1);
  }

  nextPage(): void {
    this.setPageIndex(this.pageIndex() + 1);
  }

  lastPage(): void {
    this.setPageIndex(this.totalPages() - 1);
  }

  goToPage(pageIndex: number): void {
    this.setPageIndex(pageIndex);
  }

  setPageSize(nextPageSize: number | string): void {
    const normalizedPageSize = this.normalizePageSizeValue(nextPageSize);
    if (normalizedPageSize === this.pageSize()) {
      return;
    }
    this.pageSizeOverride.set(normalizedPageSize);
    this.pageIndex.set(0);
    if (this.shouldQueryServer()) {
      this.loadRemoteData(true, 'replace');
      return;
    }
    this.bumpDataVersion();
  }

  private setPageIndex(nextPageIndex: number): void {
    const safePageIndex = Math.max(0, Math.min(Math.floor(nextPageIndex), this.totalPages() - 1));
    if (safePageIndex === this.pageIndex()) {
      return;
    }
    this.pageIndex.set(safePageIndex);
    if (this.shouldQueryServer()) {
      this.loadRemoteData(true, 'replace');
      return;
    }
    this.bumpDataVersion();
  }

  private loadNextInfinityPage(): void {
    if (!this.infinityScrollEnabled() || !this.canLoadMoreInfinity() || this.loading()) {
      return;
    }
    const nextPage = this.pageIndex() + 1;
    this.pageIndex.set(nextPage);
    if (this.shouldQueryServer()) {
      this.loadRemoteData(true, 'append');
      return;
    }
    this.bumpDataVersion();
  }

  private disconnectInfiniteObserver(): void {
    this.infiniteScrollObserver?.disconnect();
    this.infiniteScrollObserver = null;
  }

  private handlePropertyChanged(key: string): void {
    this.syncSortDirectionFromModel();
    if (this.searchDebounceHandle) {
      clearTimeout(this.searchDebounceHandle);
      this.searchDebounceHandle = null;
    }
    if (
      key === 'dataSource' ||
      key === 'itemsPath' ||
      key === 'totalPath' ||
      key === 'lazyLoad' ||
      key === 'pageSize' ||
      key === 'paginator' ||
      key === 'infinityScroll' ||
      key === 'sortField' ||
      key === 'orderDirection' ||
      key === 'dataPath'
    ) {
      if (key === 'pageSize') {
        this.pageSizeOverride.set(null);
      }
      this.pageIndex.set(0);
    }
    if (key === 'dataSource' && !this.hasActiveDataSourceName()) {
      this.remoteRows.set([]);
      this.remoteTotalRecords.set(0);
      this.loading.set(false);
      this.initialLoadCompleted.set(true);
      this.bumpDataVersion();
      return;
    }
    const requiresRemoteReload =
      this.hasActiveDataSourceName() &&
      (key === 'dataSource' ||
        key === 'itemsPath' ||
        key === 'totalPath' ||
        key === 'lazyLoad' ||
        key === 'dataPath' ||
        (this.shouldQueryServer() &&
          (key === 'pageSize' ||
            key === 'paginator' ||
            key === 'infinityScroll' ||
            key === 'sortField' ||
            key === 'orderDirection' ||
            key === 'quickSearchParamName' ||
            key === 'quickSearchCondition' ||
            key === 'quickSearchCaseMode' ||
            key === 'searchDebounceMs')));
    if (requiresRemoteReload) {
      this.loadRemoteData(true, 'replace');
      return;
    }
    this.bumpDataVersion();
  }

  private readonly onDataMutatedHandler = (event: IValueMutationEvent): void => {
    if (event?.sender === this.model()) {
      return;
    }
    this.bumpDataVersion();
    const changedPath = String(event?.dataPath ?? '').trim();
    if (!changedPath || this.isInternalListGridPath(changedPath)) {
      return;
    }
    if (!this.hasDataSource()) {
      if (this.matchesDataPath(changedPath)) {
        this.pageIndex.set(0);
      }
      return;
    }
    if (!this.shouldRefreshDataSource(changedPath)) {
      return;
    }
    this.pageIndex.set(0);
    this.loadRemoteData(true);
  };

  private bumpDataVersion(): void {
    this.dataVersion.update((value) => value + 1);
  }

  private hasActiveDataSourceName(): boolean {
    return String(this.model().dataSource?.name ?? '').trim().length > 0;
  }

  private usesPagedView(): boolean {
    return this.paginatorEnabled() || this.infinityScrollEnabled();
  }

  private syncSortDirectionFromModel(): void {
    this.sortDirection.set(
      String(this.model().orderDirection ?? 'asc')
        .trim()
        .toLowerCase() === 'desc'
        ? 'desc'
        : 'asc',
    );
  }

  private shouldQueryServer(): boolean {
    return this.hasDataSource() && this.lazyLoadEnabled();
  }

  private scheduleSearchReload(immediate = false): void {
    if (!this.shouldQueryServer()) {
      return;
    }
    if (this.searchDebounceHandle) {
      clearTimeout(this.searchDebounceHandle);
      this.searchDebounceHandle = null;
    }
    if (immediate) {
      this.loadRemoteData(true, 'replace');
      return;
    }
    const debounceMsRaw = Number(this.model()?.searchDebounceMs ?? 260);
    const debounceMs = Number.isFinite(debounceMsRaw) && debounceMsRaw >= 0 ? debounceMsRaw : 260;
    this.searchDebounceHandle = setTimeout(() => {
      this.searchDebounceHandle = null;
      this.loadRemoteData(true, 'replace');
    }, debounceMs);
  }

  private loadRemoteData(forceReload = false, mode: 'replace' | 'append' = 'replace'): void {
    const sourceRef = this.model().dataSource as IElementDataSource | undefined;
    if (!sourceRef?.name) {
      this.remoteRows.set([]);
      this.remoteTotalRecords.set(0);
      this.initialLoadCompleted.set(true);
      return;
    }
    const requestPayload = this.buildDataSourceRequestPayload();
    this.updateListGridRuntimeState(requestPayload);
    this.loading.set(true);
    this.dataSubscription?.unsubscribe();
    this.dataSubscription = this.dataSourceService
      .getData$(
        sourceRef,
        forceReload,
        this.model(),
        this.buildListGridRuntimeContext(requestPayload),
      )
      .subscribe({
        next: (result) => {
          this.model().setItemsFromSource(result);
          const rows = this.normalizeRows(this.model().items);
          const mergedRows = mode === 'append' ? [...this.remoteRows(), ...rows] : [...rows];
          this.remoteRows.set(mergedRows);
          this.remoteTotalRecords.set(this.resolveRemoteTotal(result, rows, mergedRows));
          this.model().dataSourceLoaded = true;
          this.initialLoadCompleted.set(true);
          this.loading.set(false);
          this.syncRowsToDataPath(mergedRows);
          this.bumpDataVersion();
        },
        error: () => {
          if (mode === 'append' && this.pageIndex() > 0) {
            this.pageIndex.update((value) => Math.max(0, value - 1));
            this.model().dataSourceLoaded = true;
            this.initialLoadCompleted.set(true);
            this.loading.set(false);
            this.bumpDataVersion();
            return;
          }
          this.remoteRows.set([]);
          this.remoteTotalRecords.set(0);
          this.model().dataSourceLoaded = true;
          this.initialLoadCompleted.set(true);
          this.loading.set(false);
          this.syncRowsToDataPath([]);
          this.bumpDataVersion();
        },
      });
  }

  private buildDataSourceRequestPayload(): ITableRequestPayload {
    return {
      pagingParams: {
        cnt: null,
        orderClause: this.buildOrderClause(),
        pageSize: this.pageSize(),
        skipRows: this.usesPagedView() ? this.pageIndex() * this.pageSize() : 0,
        totalCountUsed: false,
      },
      params: [],
      extendedParams: this.buildExtendedParams(),
    };
  }

  private buildExtendedParams(): ITableExtendedParam[] {
    const quickSearch = String(this.quickSearchTerm() ?? '').trim();
    if (!quickSearch) {
      return [];
    }
    return [
      {
        paramName:
          String(this.model()?.quickSearchParamName ?? 'quickSearch').trim() || 'quickSearch',
        paramValue: {
          condition: String(this.model()?.quickSearchCondition ?? '%-%').trim() || '%-%',
          value: quickSearch,
          upperLower:
            String(this.model()?.quickSearchCaseMode ?? 'caseInsensitiveLatin').trim() || undefined,
        },
      },
    ];
  }

  private buildOrderClause(): string {
    const sortField = this.configuredSortField();
    if (!sortField) {
      return '';
    }
    return `${sortField} ${this.sortDirection() === 'desc' ? 'DESC' : 'ASC'}`;
  }

  private buildListGridRuntimeContext(
    requestPayload: ITableRequestPayload,
  ): Record<string, unknown> {
    const gridName = String(this.model()?.name ?? 'listGrid').trim() || 'listGrid';
    const data = (this.dataService.getData() ?? {}) as Record<string, unknown>;
    const root = (get(data, '__listGrid') as Record<string, unknown>) ?? {};
    const node = (get(root, gridName) as Record<string, unknown>) ?? {};
    return {
      ...data,
      __listGrid: {
        ...root,
        [gridName]: {
          ...node,
          request: requestPayload,
        },
        request: requestPayload,
      },
    };
  }

  private updateListGridRuntimeState(requestPayload: ITableRequestPayload): void {
    const gridName = String(this.model()?.name ?? 'listGrid').trim() || 'listGrid';
    const basePath = `__listGrid.${gridName}`;
    const options = { sender: this.model() };
    void this.dataService.setValue(`${basePath}.page`, this.pageIndex() + 1, options);
    void this.dataService.setValue(`${basePath}.size`, this.pageSize(), options);
    void this.dataService.setValue(`${basePath}.sortField`, this.configuredSortField(), options);
    void this.dataService.setValue(`${basePath}.sortDirection`, this.sortDirection(), options);
    void this.dataService.setValue(`${basePath}.quickSearch`, this.quickSearchTerm(), options);
    void this.dataService.setValue(`${basePath}.request`, requestPayload, options);
    void this.dataService.setValue('__listGrid.request', requestPayload, options);
  }

  private syncRowsToDataPath(rows: Record<string, unknown>[]): void {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    void this.dataService.setValue(dataPath, [...rows], { sender: this.model() });
  }

  private resolveItems(): Record<string, unknown>[] {
    const fromItems = this.normalizeRows(this.model().items);
    if (fromItems.length > 0) {
      return fromItems;
    }

    const fromValue = this.normalizeRows(this.model().value as unknown);
    if (fromValue.length > 0) {
      return fromValue;
    }

    const dataPath = String(this.model().dataPath ?? '').trim();
    if (!dataPath) {
      return [];
    }

    const rawAtDataPath = this.dataService.getValue(dataPath);
    return this.resolveRowsFromUnknown(rawAtDataPath);
  }

  private resolveRowsFromUnknown(source: unknown): Record<string, unknown>[] {
    if (Array.isArray(source)) {
      return this.normalizeRows(source);
    }
    const configuredPath = String(this.model().itemsPath ?? '').trim();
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

  private shouldRefreshDataSource(changedPath: string): boolean {
    if (this.model().dataSource?.refreshOnChange === false) {
      return false;
    }
    const configuredRefreshPaths = Array.isArray(this.model().dataSource?.refreshPaths)
      ? this.model().dataSource?.refreshPaths
      : [];
    const watchedPaths = configuredRefreshPaths
      .map((path) =>
        String(path ?? '')
          .trim()
          .replace(/^\{/, '')
          .replace(/\}$/, ''),
      )
      .filter((path) => path.length > 0);
    if (watchedPaths.length === 0) {
      return false;
    }
    return watchedPaths.some((path) => this.isPathMatch(path, changedPath));
  }

  private matchesDataPath(changedPath: string): boolean {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return false;
    }
    return this.isPathMatch(dataPath, changedPath);
  }

  private isPathMatch(watchedPath: string, changedPath: string): boolean {
    const watched = String(watchedPath ?? '')
      .trim()
      .replace(/^\{/, '')
      .replace(/\}$/, '');
    const changed = String(changedPath ?? '').trim();
    if (!watched || !changed) {
      return false;
    }
    return (
      changed === watched ||
      changed.startsWith(`${watched}.`) ||
      changed.startsWith(`${watched}[`) ||
      watched.startsWith(`${changed}.`) ||
      watched.startsWith(`${changed}[`)
    );
  }

  private isInternalListGridPath(changedPath: string): boolean {
    const normalized = String(changedPath ?? '').trim();
    const gridName = String(this.model()?.name ?? '').trim();
    if (normalized === '__listGrid.request' || normalized.startsWith('__listGrid.request.')) {
      return true;
    }
    if (!gridName) {
      return false;
    }
    return (
      normalized === `__listGrid.${gridName}` || normalized.startsWith(`__listGrid.${gridName}.`)
    );
  }

  private extractTotal(result: unknown, fallback: number): number {
    const explicitTotal = this.extractExplicitTotal(result);
    return explicitTotal ?? fallback;
  }

  private extractExplicitTotal(result: unknown): number | null {
    const configuredPath = String(this.model()?.totalPath ?? '').trim();
    const candidates: unknown[] = [];
    if (configuredPath) {
      candidates.push(get(result as Record<string, unknown>, configuredPath));
    }
    candidates.push(
      get(result as Record<string, unknown>, 'total'),
      get(result as Record<string, unknown>, 'totalCount'),
      get(result as Record<string, unknown>, 'totalRecords'),
      get(result as Record<string, unknown>, 'count'),
      get(result as Record<string, unknown>, 'cnt'),
      get(result as Record<string, unknown>, 'paging.total'),
      get(result as Record<string, unknown>, 'paging.totalCount'),
      get(result as Record<string, unknown>, 'paging.totalRecords'),
      get(result as Record<string, unknown>, 'paging.count'),
      get(result as Record<string, unknown>, 'paging.cnt'),
    );
    for (const candidate of candidates) {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }
    return null;
  }

  private resolveRemoteTotal(
    result: unknown,
    currentPageRows: Record<string, unknown>[],
    loadedRows: Record<string, unknown>[],
  ): number {
    const explicitTotal = this.extractExplicitTotal(result);
    if (explicitTotal !== null) {
      return explicitTotal;
    }
    if (!this.shouldQueryServer()) {
      return loadedRows.length;
    }
    if (!this.usesPagedView()) {
      return loadedRows.length;
    }
    const currentOffset = this.pageIndex() * this.pageSize();
    const resolvedLoadedLength = Math.max(
      loadedRows.length,
      currentOffset + currentPageRows.length,
    );
    if (currentPageRows.length >= this.pageSize()) {
      return resolvedLoadedLength + 1;
    }
    return resolvedLoadedLength;
  }

  private parsePageSizeOptions(rawValue: unknown): number[] {
    const normalized = String(rawValue ?? '10,25,50,100').trim();
    const tokens = normalized
      .split(/[,\s;|]+/g)
      .map((entry) => Number(entry))
      .filter((entry) => Number.isFinite(entry) && entry > 0)
      .map((entry) => Math.floor(entry));
    if (tokens.length === 0) {
      return [10, 25, 50, 100];
    }
    return [...new Set(tokens)];
  }

  private normalizePageSizeValue(nextPageSize: number | string): number {
    const value = Number(nextPageSize);
    if (!Number.isFinite(value) || value <= 0) {
      return this.pageSize();
    }
    return Math.floor(value);
  }

  private compareSortValues(left: unknown, right: unknown): number {
    if (left === right) {
      return 0;
    }
    if (left === null || left === undefined || left === '') {
      return -1;
    }
    if (right === null || right === undefined || right === '') {
      return 1;
    }
    const leftText = String(left).trim();
    const rightText = String(right).trim();
    const leftNumber = Number(leftText);
    const rightNumber = Number(rightText);
    if (leftText && rightText && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
      return leftNumber - rightNumber;
    }
    // No locale argument, so sorting follows the runtime locale instead of pinning
    // every view to one alphabet.
    return leftText.localeCompare(rightText, undefined, {
      numeric: true,
      sensitivity: 'base',
    });
  }

  private resolveAbsoluteItemIndex(index: number): number {
    if (!this.paginatorEnabled()) {
      return index;
    }
    return this.pageIndex() * this.pageSize() + index;
  }

  private normalizeRows(source: unknown): Record<string, unknown>[] {
    if (!Array.isArray(source)) {
      return [];
    }
    return source.map((entry, index) => this.normalizeItem(entry, index));
  }

  private normalizeItem(value: unknown, index: number): Record<string, unknown> {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return {
      index,
      value,
      label: String(value ?? ''),
    };
  }

  private normalizeCardTemplate(source: unknown): string | null {
    if (typeof source !== 'string') {
      return null;
    }
    const normalized = source.trim();
    if (!normalized) {
      return null;
    }
    const lowered = normalized.toLowerCase();
    if (lowered === 'null' || lowered === 'undefined') {
      return null;
    }
    return normalized;
  }

  private resolveTemplateName(): string {
    const target = this.model() as unknown as Record<string, unknown>;
    const cardTemplateName = String(target['cardTemplateName'] ?? '').trim();
    if (cardTemplateName) {
      return cardTemplateName;
    }
    const templateName = String(target['templateName'] ?? '').trim();
    if (templateName) {
      return templateName;
    }
    const legacyRef = String(target['cardTemplateRef'] ?? target['templateRef'] ?? '').trim();
    if (legacyRef) {
      return legacyRef;
    }
    return '';
  }

  private resolveTemplateMarkupFallback(): string {
    const target = this.model() as unknown as Record<string, unknown>;
    const cardTemplate = String(target['cardTemplate'] ?? '').trim();
    if (cardTemplate) {
      return cardTemplate;
    }
    const template = String(target['template'] ?? '').trim();
    if (template) {
      return template;
    }
    const legacyTemplate = String(
      target['cardTemplateHtml'] ?? target['templateHtml'] ?? target['templateMarkup'] ?? '',
    ).trim();
    if (legacyTemplate) {
      return legacyTemplate;
    }
    return '';
  }

  private renderTemplate(template: string, item: Record<string, unknown>, index: number): string {
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      item,
      row: item,
      index,
      value: item,
    } as Record<string, unknown>;
    return this.templateEngineService.renderTemplate(
      template,
      this.templateEngineService.applyTemplateFieldMap(
        runtimeContext,
        this.resolveTemplateFieldMap(),
      ),
    );
  }

  private resolveTemplateFieldMap(): Record<string, unknown> | null {
    const target = this.model() as unknown as Record<string, unknown>;
    const cardFieldMap = target['cardTemplateFieldMap'];
    if (cardFieldMap && typeof cardFieldMap === 'object' && !Array.isArray(cardFieldMap)) {
      return cardFieldMap as Record<string, unknown>;
    }
    const fieldMap = target['templateFieldMap'];
    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private renderDefaultCard(item: Record<string, unknown>, index: number): string {
    const fallback = this.templateEngineService.escapeHtml(
      this.templateEngineService.stringifyValue(item),
    );
    return `<pre data-row-index="${index}">${fallback}</pre>`;
  }

  private resolvePreviewCardCount(): number {
    const layout = String(this.model().layout ?? 'grid')
      .trim()
      .toLowerCase();
    if (layout === 'list') {
      return 1;
    }
    const configuredColumns = Number(
      (this.model() as unknown as Record<string, unknown>)['gridColumns'] ??
        (this.model() as unknown as Record<string, unknown>)['columns'],
    );
    if (!Number.isFinite(configuredColumns) || configuredColumns <= 0) {
      return 2;
    }
    return Math.max(1, Math.min(Math.floor(configuredColumns), 3));
  }

  private buildPreviewItem(index: number): Record<string, unknown> {
    const position = index + 1;
    return {
      id: position,
      index,
      label: `Item ${position}`,
      value: `Value ${position}`,
      key: `item-${position}`,
      name: 'John',
      lastname: 'Smith',
      title: `Item ${position}`,
      subtitle: `Category ${position}`,
      description: `Preview description ${position}`,
      text: `Preview text ${position}`,
      status: 'Active',
    };
  }

  private normalizeSize(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }
    return normalized;
  }
}
