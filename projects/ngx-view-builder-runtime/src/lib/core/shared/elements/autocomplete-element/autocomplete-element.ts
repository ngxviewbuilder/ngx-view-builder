import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { NgClass } from '@angular/common';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { DynamicTableModel } from '../../models/elements/dynamic-table.model';

import { AutocompleteModel } from '../../models/elements/autocomplete.model';

import { ElementActionService } from '../../services/element-action.service';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';

import { DataService } from '../../services/data.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';

import { DataSourceService } from '../../services/data-source.service';

import { StateService } from '../../services/state.service';

import { IOption } from '../../interfaces/element/select-input.interface';

import { filterOptionsByCondition } from '../../utils/helpers/filter-options-by';
import { buildElementRowRuntimeContext } from '../../utils/row-scope';

import { Subscription } from 'rxjs';

import { cloneDeep, get, isEqual } from 'lodash-es';

import { createElementTestId } from '../../utils/element-test-id';
interface IAutocompleteOption {
  label: string;

  value: unknown;

  visibleIf?: string;

  /** The record a search data source returned, kept for matching and whole-object values. */
  raw?: unknown;
}

/** Where a wrapped search response usually keeps its list, tried in order. */
const SEARCH_ITEM_PATHS = [
  'items',
  'data.items',
  'data.rows',
  'data.records',
  'data.results',
  'data.content',
  'records',
  'rows',
  'results',
  'content',
  'result',
  'data',
];

@Component({
  selector: 'autocomplete-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, DynamicTextPipe, NgClass, UiTranslatePipe],

  templateUrl: './autocomplete-element.html',

  styleUrl: './autocomplete-element.scss',
})
export class AutocompleteElement implements OnInit, OnDestroy {
  model = input.required<AutocompleteModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-autocomplete', 'autocomplete');

  @ViewChild('container')
  containerRef?: ElementRef<HTMLElement>;

  inputValue = signal<string>('');

  isOpen = signal<boolean>(false);

  highlightedIndex = signal<number>(0);

  dataSourceLoaded = signal<boolean>(false);

  isEditorView = signal<boolean>(StateService.isEditor());

  useCompactStyle = signal<boolean>(false);

  isLoading = signal<boolean>(false);

  private dataVersion = signal<number>(0);

  private blurTimer: ReturnType<typeof setTimeout> | null = null;

  private lazySearchTimer: ReturnType<typeof setTimeout> | null = null;

  private lazySearchSubscription: Subscription | null = null;

  private lazySearchRequestId = 0;

  private lazyLastRemoteQuery = '';

  private lazyLocalBaseQuery = signal<string>('');

  private lazyLocalResultComplete = signal<boolean>(false);

  /** Raw records from the last search data source answer. */
  private searchItems = signal<unknown[]>([]);

  /** The query that answer belongs to. Empty until the first answer arrives. */
  private searchBaseQuery = signal<string>('');

  /** True when that answer came back shorter than the result limit, i.e. it holds every match. */
  private searchComplete = signal<boolean>(false);

  /**
   * The option picked last. A primitive value keeps no label of its own, and the next
   * search replaces the list it came from, so without this the input would fall back to
   * showing a bare id.
   */
  private selectedSearchOption: IAutocompleteOption | null = null;

  private elementActionService = inject(ElementActionService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private expressionService = inject(ExpressionService);

  private dataSourceService = inject(DataSourceService);

  private visibleOptions = computed<IAutocompleteOption[]>(() => {
    this.dataVersion();

    return this.computeVisibleOptions();
  });

  suggestionOptions = computed<IAutocompleteOption[]>(() => {
    const options = this.visibleOptions();
    const term = this.inputValue().trim().toLowerCase();
    if (!term) {
      return [];
    }

    const maxSuggestions = this.normalizeMaxSuggestions(this.model().maxSuggestions);

    if (this.isSearchMode()) {
      return this.filterSearchOptions(options, term).slice(0, maxSuggestions);
    }

    let filtered = options;

    if (!this.model().lazyLoad || this.shouldFilterLazyOptionsLocally(term)) {
      filtered = options.filter((option) => this.optionMatchesSearch(option, term));
    }

    return filtered.slice(0, maxSuggestions);
  });

  /** An open dropdown with nothing to say would render as an empty box under the input. */
  dropdownHasContent = computed(
    () => this.isLoading() || this.suggestionOptions().length > 0 || this.canShowEmptyState(),
  );

  dataSourceLoading = computed(
    () =>
      Boolean(this.model().dataSource) &&
      !this.dataSourceLoaded() &&
      !this.model().lazyLoad &&
      !this.isSearchMode() &&
      !this.isEditorView(),
  );

  private readonly onDataSourceLoadedHandler = (): void => {
    this.dataSourceLoaded.set(true);
    this.dataVersion.update((value) => value + 1);
    this.syncInputFromModelValue();
  };
  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);
    this.syncInputFromModelValue();
  };

  ngOnInit(): void {
    const isAlreadyLoaded =
      !this.model().dataSource ||
      Boolean(this.model().dataSourceLoaded) ||
      Boolean(this.model().lazyLoad) ||
      this.isSearchMode();
    this.dataSourceLoaded.set(isAlreadyLoaded);
    this.model().afterDataSourceLoad.add(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onDataValueChangedHandler);
    this.isEditorView.set(StateService.isEditor());
    if (this.model()?.parentElement && this.model()?.parentElement instanceof DynamicTableModel) {
      this.useCompactStyle.set(this.model()?.parentElement['useCompactStyle']);
    }

    this.syncInputFromModelValue();
  }

  ngOnDestroy(): void {
    this.model().afterDataSourceLoad.remove(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.onDataValueChangedHandler);
    this.clearBlurTimer();
    this.clearLazySearchTimer();
    this.clearLazySearchSubscription();
  }

  onInput(event: Event): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.clearBlurTimer();

    const target = event.target as HTMLInputElement | null;

    if (!target) {
      return;
    }

    const rawValue = String(target.value ?? '');

    this.inputValue.set(rawValue);

    this.highlightedIndex.set(0);

    this.isOpen.set(rawValue.trim().length > 0);

    if (!this.model().forceSelection) {
      this.model().setValue(rawValue, 'input');
    }

    this.runActions('input', rawValue);

    if (this.isSearchMode()) {
      this.scheduleRemoteSearch(rawValue);
    } else if (this.model().lazyLoad && this.model().dataSource) {
      this.scheduleLazySearch(rawValue);
    }
  }

  onFocus(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.clearBlurTimer();

    this.runActions('focus', this.model().value);

    this.isOpen.set(false);
  }

  onBlur(): void {
    this.clearBlurTimer();

    this.blurTimer = setTimeout(() => {
      this.applyBlurBehavior();

      this.isOpen.set(false);

      this.runActions('blur', this.model().value);
    }, 120);
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!this.isOpen() && event.key === 'ArrowDown') {
      this.isOpen.set(true);

      return;
    }

    const options = this.suggestionOptions();

    if (!options.length) {
      if (event.key === 'Escape') {
        this.isOpen.set(false);
      }

      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();

      const nextIndex = (this.highlightedIndex() + 1) % options.length;

      this.highlightedIndex.set(nextIndex);

      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();

      const nextIndex = (this.highlightedIndex() - 1 + options.length) % options.length;

      this.highlightedIndex.set(nextIndex);

      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();

      const option = options[this.highlightedIndex()] ?? null;

      if (option) {
        this.selectOption(option);
      }

      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();

      this.isOpen.set(false);
    }
  }

  onOptionMouseDown(option: IAutocompleteOption, event: MouseEvent): void {
    event.preventDefault();

    if (this.isInteractionLocked()) {
      return;
    }

    this.clearBlurTimer();

    this.selectOption(option);
  }

  clear(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    this.clearLazySearchTimer();

    this.clearLazySearchSubscription();

    this.resetLazySearchState();

    this.resetRemoteSearchState();

    this.isLoading.set(false);

    this.inputValue.set('');

    this.isOpen.set(false);

    this.highlightedIndex.set(0);

    this.model().setValue(null, 'change');

    this.runActions('change', null);
  }

  isHighlighted(index: number): boolean {
    return this.highlightedIndex() === index;
  }

  isSelected(option: IAutocompleteOption): boolean {
    return this.isSameValue(option.value, this.model().value);
  }

  trackSuggestion(option: IAutocompleteOption, index: number): string {
    return `${String(option.value ?? '')}-${index}`;
  }

  hasSearchTerm(): boolean {
    return this.inputValue().trim().length > 0;
  }

  canShowEmptyState(): boolean {
    if (!this.hasSearchTerm()) {
      return false;
    }

    if (this.isSearchMode()) {
      // Only once an answer covering what is typed has arrived: saying "no results"
      // while the debounce is still running would be a guess.
      return this.searchAnswerCovers(this.inputValue());
    }

    if (!this.model().lazyLoad) {
      return true;
    }

    const minSearchLength = this.normalizeMinSearchLength(this.model().minSearchLength);

    return this.inputValue().trim().length >= minSearchLength;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen()) {
      return;
    }

    const container = this.containerRef?.nativeElement;

    if (!container) {
      this.isOpen.set(false);

      return;
    }

    const target = event.target as Node | null;

    const composedPath = typeof event.composedPath === 'function' ? event.composedPath() : [];

    const clickedInside =
      (target ? container.contains(target) : false) || composedPath.includes(container);

    if (!clickedInside) {
      this.applyBlurBehavior();

      this.isOpen.set(false);
    }
  }

  private selectOption(option: IAutocompleteOption): void {
    const value =
      option.value !== null && typeof option.value === 'object'
        ? cloneDeep(option.value)
        : option.value;

    if (this.isSearchMode()) {
      this.selectedSearchOption = { ...option, value };
    }

    this.inputValue.set(option.label);

    this.isOpen.set(false);

    this.highlightedIndex.set(0);

    this.model().setValue(value, 'change');

    this.runActions('change', value);
  }

  private applyBlurBehavior(): void {
    if (!this.model().forceSelection) {
      return;
    }

    const term = this.inputValue().trim();

    const previousValue = this.model().value;

    if (!term) {
      this.model().setValue(null, 'change');

      if (!Object.is(previousValue, this.model().value)) {
        this.runActions('change', this.model().value);
      }

      return;
    }

    const matched = this.visibleOptions().find(
      (option) => option.label.toLowerCase() === term.toLowerCase(),
    );

    if (matched) {
      this.inputValue.set(matched.label);

      this.model().setValue(matched.value, 'change');
    } else {
      this.inputValue.set('');

      this.model().setValue(null, 'change');
    }

    if (!Object.is(previousValue, this.model().value)) {
      this.runActions('change', this.model().value);
    }
  }

  private isSearchMode(): boolean {
    return String(this.model().searchDataSourceName ?? '').trim().length > 0;
  }

  /**
   * Queues a search data source call for what the user typed.
   *
   * Three outcomes, cheapest first: the last answer already holds every match, so the
   * list is narrowed here; the query is the one just answered, so nothing happens; or
   * the call waits out the debounce, so a word typed at speed costs one request.
   */
  private scheduleRemoteSearch(rawQuery: string): void {
    const query = String(rawQuery ?? '').trim();

    const minSearchLength = this.normalizeMinSearchLength(this.model().minSearchLength);

    this.clearLazySearchTimer();

    if (query.length < minSearchLength) {
      this.cancelRemoteSearch();

      return;
    }

    if (this.canNarrowSearchLocally(query) || this.isAnsweredQuery(query)) {
      this.cancelRemoteSearch();

      this.highlightedIndex.set(0);

      this.isOpen.set(true);

      return;
    }

    this.isLoading.set(true);

    const debounceMs = this.normalizeDebounceMs(this.model().debounceMs);

    this.lazySearchTimer = setTimeout(() => {
      this.lazySearchTimer = null;

      this.executeRemoteSearch(query);
    }, debounceMs);
  }

  private executeRemoteSearch(query: string): void {
    const sourceName = String(this.model().searchDataSourceName ?? '').trim();

    // An answer that arrived while the debounce ran may already cover this query.
    if (!sourceName || this.canNarrowSearchLocally(query)) {
      this.cancelRemoteSearch();

      return;
    }

    this.clearLazySearchSubscription();

    const requestId = ++this.lazySearchRequestId;

    this.isLoading.set(true);

    this.lazySearchSubscription = this.dataSourceService
      .getData$(sourceName, true, this.model(), this.buildLazyRuntimeContext(query))
      .subscribe({
        next: (result) => {
          if (requestId !== this.lazySearchRequestId) {
            return;
          }

          const items = this.resolveSearchItems(result);

          const resultLimit = this.resolveSearchResultLimit();

          this.searchItems.set(items);

          this.searchBaseQuery.set(query);

          this.searchComplete.set(resultLimit !== null && items.length < resultLimit);

          this.dataVersion.update((value) => value + 1);

          this.highlightedIndex.set(0);

          this.isOpen.set(this.hasSearchTerm());

          this.isLoading.set(this.lazySearchTimer !== null);
        },

        error: () => {
          if (requestId !== this.lazySearchRequestId) {
            return;
          }

          this.searchItems.set([]);

          this.searchBaseQuery.set(query);

          this.searchComplete.set(false);

          this.dataVersion.update((value) => value + 1);

          this.isLoading.set(this.lazySearchTimer !== null);
        },
      });
  }

  /** Drops a queued or running call. A late answer is ignored by its stale request id. */
  private cancelRemoteSearch(): void {
    this.clearLazySearchTimer();

    this.clearLazySearchSubscription();

    this.lazySearchRequestId += 1;

    this.isLoading.set(false);
  }

  private resetRemoteSearchState(): void {
    this.cancelRemoteSearch();

    this.searchItems.set([]);

    this.searchBaseQuery.set('');

    this.searchComplete.set(false);

    this.dataVersion.update((value) => value + 1);
  }

  /**
   * True when the last answer was shorter than the result limit and the query only
   * extends the one it answered. Such a query can only match a subset of that answer.
   */
  private canNarrowSearchLocally(query: string): boolean {
    return this.searchComplete() && this.searchAnswerCovers(query);
  }

  private isAnsweredQuery(query: string): boolean {
    const baseQuery = this.normalizeSearchText(this.searchBaseQuery());

    return Boolean(baseQuery) && this.normalizeSearchText(query) === baseQuery;
  }

  /** Whether the last answer belongs to this query or to a prefix of it. */
  private searchAnswerCovers(query: string): boolean {
    const baseQuery = this.normalizeSearchText(this.searchBaseQuery());

    return Boolean(baseQuery) && this.normalizeSearchText(query).startsWith(baseQuery);
  }

  /**
   * The answer for exactly this query is shown as the endpoint returned it, since the
   * endpoint may match on fields that are not displayed. A longer query narrows that
   * answer in the meantime, and for good when the answer was complete.
   */
  private filterSearchOptions(
    options: IAutocompleteOption[],
    term: string,
  ): IAutocompleteOption[] {
    if (this.isAnsweredQuery(term)) {
      return options;
    }

    if (!this.searchAnswerCovers(term)) {
      return [];
    }

    return options.filter((option) => this.searchOptionMatches(option, term));
  }

  private searchOptionMatches(option: IAutocompleteOption, term: string): boolean {
    if (this.optionMatchesSearch(option, term)) {
      return true;
    }

    const raw = option.raw;

    if (!raw || typeof raw !== 'object') {
      return false;
    }

    const normalizedTerm = this.normalizeSearchText(term);

    return Object.values(raw as Record<string, unknown>).some(
      (fieldValue) =>
        (typeof fieldValue === 'string' || typeof fieldValue === 'number') &&
        this.normalizeSearchText(fieldValue).includes(normalizedTerm),
    );
  }

  private computeSearchOptions(): IAutocompleteOption[] {
    return this.searchItems()
      .map((item) => this.toSearchOption(item))
      .filter((option): option is IAutocompleteOption => option !== null);
  }

  private toSearchOption(item: unknown): IAutocompleteOption | null {
    const label = this.resolveSearchLabel(item);

    if (!label) {
      return null;
    }

    const valueKey = String(this.model().searchValueKey ?? '').trim();

    const value = valueKey && item !== null && typeof item === 'object' ? get(item, valueKey) : item;

    return { label, value, raw: item };
  }

  private resolveSearchLabel(item: unknown): string {
    if (item === null || item === undefined) {
      return '';
    }

    if (typeof item !== 'object') {
      return String(item).trim();
    }

    const record = item as Record<string, unknown>;

    const labelKey = String(this.model().searchLabelKey ?? '').trim();

    const candidate = labelKey
      ? get(record, labelKey)
      : (record['label'] ?? record['name'] ?? record['title'] ?? record['text']);

    if (candidate === null || candidate === undefined) {
      return '';
    }

    return typeof candidate === 'object' ? JSON.stringify(candidate) : String(candidate).trim();
  }

  private resolveSearchItems(result: unknown): unknown[] {
    const itemsPath = String(this.model().searchItemsPath ?? '').trim();

    if (itemsPath) {
      const items = get(result, itemsPath);

      return Array.isArray(items) ? items : [];
    }

    if (Array.isArray(result)) {
      return result;
    }

    if (!result || typeof result !== 'object') {
      return [];
    }

    for (const path of SEARCH_ITEM_PATHS) {
      const items = get(result, path);

      if (Array.isArray(items)) {
        return items;
      }
    }

    return [];
  }

  private resolveSearchResultLimit(): number | null {
    const raw = this.model().searchResultLimit;

    if (raw === null || raw === undefined || String(raw).trim() === '') {
      return null;
    }

    const parsed = Number(raw);

    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
  }

  private scheduleLazySearch(rawQuery: string): void {
    const query = String(rawQuery ?? '').trim();

    const minSearchLength = this.normalizeMinSearchLength(this.model().minSearchLength);

    this.clearLazySearchTimer();

    if (query.length < minSearchLength) {
      this.clearLazySearchSubscription();

      this.resetLazySearchState();

      this.isLoading.set(false);

      this.model().options = [];

      this.dataVersion.update((value) => value + 1);

      return;
    }

    if (this.tryUseLocalLazySearch(query)) {
      return;
    }

    if (
      this.normalizeSearchText(query) === this.normalizeSearchText(this.lazyLastRemoteQuery) &&
      this.flattenOptions(this.model().options ?? []).length > 0
    ) {
      this.isLoading.set(false);
      this.highlightedIndex.set(0);
      this.isOpen.set(true);
      return;
    }

    const debounceMs = this.normalizeDebounceMs(this.model().debounceMs);

    this.lazySearchTimer = setTimeout(() => {
      this.executeLazySearch(query);
    }, debounceMs);
  }

  private executeLazySearch(query: string): void {
    if (!this.model().dataSource) {
      return;
    }

    this.clearLazySearchSubscription();

    const requestId = ++this.lazySearchRequestId;

    this.lazyLastRemoteQuery = query;

    this.isLoading.set(true);

    this.lazySearchSubscription = this.dataSourceService

      .getData$(this.model().dataSource, true, this.model(), this.buildLazyRuntimeContext(query))

      .subscribe({
        next: (result) => {
          if (requestId !== this.lazySearchRequestId) {
            return;
          }

          this.model().setOptions(result);

          this.model().dataSourceLoaded = true;

          this.dataSourceLoaded.set(true);

          this.updateLazySearchCompletionState(query);

          this.dataVersion.update((value) => value + 1);

          this.highlightedIndex.set(0);

          this.isOpen.set(true);

          this.isLoading.set(false);
        },

        error: () => {
          if (requestId !== this.lazySearchRequestId) {
            return;
          }

          this.model().options = [];

          this.resetLazySearchState();

          this.dataVersion.update((value) => value + 1);

          this.isLoading.set(false);
        },
      });
  }

  private buildLazyRuntimeContext(query: string): Record<string, unknown> {
    const elementName = String(this.model().name ?? '').trim();

    const queryContextKey = String(this.model().queryContextKey ?? '').trim() || 'query';

    const recordCount =
      (this.isSearchMode() ? this.resolveSearchResultLimit() : null) ??
      this.normalizeMaxSuggestions(this.model().maxSuggestions);

    const runtimeContext: Record<string, unknown> = {
      [queryContextKey]: query,

      query,

      filterValue: query,

      filterValueModified4Search: null,

      term: query,

      search: query,

      recordCount,

      rowLimit: recordCount,

      limit: recordCount,

      take: recordCount,

      maxSuggestions: recordCount,

      value: this.model().value,

      item: null,

      row: null,
    };

    if (elementName) {
      runtimeContext[elementName] = this.model().value;

      runtimeContext['__autocomplete'] = {
        [elementName]: {
          query,

          term: query,

          recordCount,

          value: this.model().value,
        },
      };
    }

    return (
      buildElementRowRuntimeContext(
        this.model(),
        (dataPath) => this.dataService.getValue(dataPath),
        runtimeContext,
      ) ?? runtimeContext
    );
  }

  private tryUseLocalLazySearch(query: string): boolean {
    if (!this.shouldFilterLazyOptionsLocally(query)) {
      return false;
    }

    this.clearLazySearchSubscription();
    this.isLoading.set(false);
    this.highlightedIndex.set(0);
    this.isOpen.set(true);
    this.dataVersion.update((value) => value + 1);
    return true;
  }

  private updateLazySearchCompletionState(query: string): void {
    const loadedCount = this.flattenOptions(this.model().options ?? []).length;
    const maxSuggestions = this.normalizeMaxSuggestions(this.model().maxSuggestions);

    this.lazyLocalBaseQuery.set(query);
    this.lazyLocalResultComplete.set(loadedCount < maxSuggestions);
  }

  private resetLazySearchState(): void {
    this.lazySearchRequestId += 1;
    this.lazyLastRemoteQuery = '';
    this.lazyLocalBaseQuery.set('');
    this.lazyLocalResultComplete.set(false);
  }

  private shouldFilterLazyOptionsLocally(query: string): boolean {
    if (!this.model().lazyLoad) {
      return false;
    }

    if (!this.lazyLocalResultComplete()) {
      return false;
    }

    const normalizedQuery = this.normalizeSearchText(query);
    const normalizedBaseQuery = this.normalizeSearchText(this.lazyLocalBaseQuery());

    return Boolean(normalizedBaseQuery) && normalizedQuery.startsWith(normalizedBaseQuery);
  }

  private computeVisibleOptions(): IAutocompleteOption[] {
    if (this.isSearchMode()) {
      return this.computeSearchOptions();
    }

    const flattened = this.flattenOptions(this.model().options ?? []);

    return flattened.filter(
      (option) => this.passesOptionFilters(option) && this.isOptionVisible(option),
    );
  }

  private flattenOptions(source: unknown[]): IAutocompleteOption[] {
    if (!Array.isArray(source)) {
      return [];
    }

    const result: IAutocompleteOption[] = [];

    source.forEach((entry) => {
      const option = entry as Record<string, unknown>;

      if (Array.isArray(option?.['items'])) {
        const groupItems = option['items'] as unknown[];

        groupItems.forEach((groupEntry) => {
          const groupOption = groupEntry as Record<string, unknown>;

          result.push({
            label: String(groupOption?.['label'] ?? '').trim(),

            value: groupOption?.['value'],

            visibleIf: String(groupOption?.['visibleIf'] ?? '').trim() || undefined,
          });
        });

        return;
      }

      result.push({
        label: String(option?.['label'] ?? '').trim(),

        value: option?.['value'],

        visibleIf: String(option?.['visibleIf'] ?? '').trim() || undefined,
      });
    });

    return result.filter((option) => option.label.length > 0);
  }

  private optionMatchesSearch(option: IAutocompleteOption, term: string): boolean {
    const normalizedTerm = this.normalizeSearchText(term);

    if (!normalizedTerm) {
      return true;
    }

    return this.normalizeSearchText(option.label).includes(normalizedTerm);
  }

  private normalizeSearchText(value: unknown): string {
    return String(value ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private passesOptionFilters(option: IOption): boolean {
    const filterExpression =
      String(this.model().filterOptionsBy ?? '').trim() ||
      String(this.model().dataSource?.filterOptionsBy ?? '').trim();

    const filterIfEqual = String(this.model().filterIfEqual ?? '').trim();

    const filterIfNotEqual = String(this.model().filterIfNotEqual ?? '').trim();

    if (!filterExpression && !filterIfEqual && !filterIfNotEqual) {
      return true;
    }

    const context = (this.dataService.getData() ?? {}) as Record<string, unknown>;

    const filtered = filterOptionsByCondition(
      [option as Record<string, unknown>],

      filterExpression,

      context,

      {
        valuePath: 'value',

        filterIfEqual,

        filterIfNotEqual,
      },
    );

    return filtered.length > 0;
  }

  private isOptionVisible(option: IOption): boolean {
    const rawCondition = String(option?.visibleIf ?? '').trim();

    if (!rawCondition) {
      return true;
    }

    try {
      const condition = this.normalizeOptionCondition(rawCondition);

      const result = this.expressionService.runPropertyConditionSync(
        this.dataService.getData(),

        condition,
      );

      return Boolean(result);
    } catch {
      return true;
    }
  }

  private normalizeOptionCondition(condition: string): string {
    const withoutBraces = condition.replace(/{/g, '').replace(/}/g, '').trim();

    if (!withoutBraces) {
      return '';
    }

    return this.expressionService.applyContextToExpression(withoutBraces, this.model());
  }

  private syncInputFromModelValue(): void {
    const currentValue = this.model().value;

    if (currentValue === null || currentValue === undefined) {
      this.inputValue.set('');

      return;
    }

    if (this.isSearchMode()) {
      this.inputValue.set(this.resolveSearchInputText(currentValue));

      return;
    }

    if (!this.model().forceSelection) {
      if (
        typeof currentValue === 'string' &&
        !this.visibleOptions().some((option) => this.isSameValue(option.value, currentValue))
      ) {
        this.inputValue.set(currentValue);

        return;
      }
    }

    const matchedOption = this.visibleOptions().find((option) =>
      this.isSameValue(option.value, currentValue),
    );

    if (matchedOption) {
      this.inputValue.set(matchedOption.label);

      return;
    }

    this.inputValue.set(String(currentValue));
  }

  /** What the input shows for a value in search mode, where the options come and go. */
  private resolveSearchInputText(currentValue: unknown): string {
    const matchedOption =
      this.visibleOptions().find((option) => this.isSameValue(option.value, currentValue)) ??
      (this.selectedSearchOption &&
      this.isSameValue(this.selectedSearchOption.value, currentValue)
        ? this.selectedSearchOption
        : null);

    if (matchedOption) {
      return matchedOption.label;
    }

    // A whole-object value carries its own label, which is what makes it survive a reload.
    if (typeof currentValue === 'object') {
      return this.resolveSearchLabel(currentValue);
    }

    return String(currentValue);
  }

  private runActions(trigger: ElementActionTrigger, value?: unknown): void {
    const resolvedValue = value !== undefined ? value : this.model().value;

    const elementName = String(this.model().name ?? '').trim();

    const runtimeContext: Record<string, unknown> = {
      value: resolvedValue,

      item: null,

      row: null,
    };

    if (elementName) {
      runtimeContext[elementName] = resolvedValue;
    }

    void this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      trigger,

      runtimeContext,
    );
  }

  private isInteractionLocked(): boolean {
    const model = this.model();

    if (!model) {
      return false;
    }

    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }

    if (this.dataSourceLoading()) {
      return true;
    }

    return Boolean(model.disabled) || Boolean(model.readOnly);
  }

  private isSameValue(left: unknown, right: unknown): boolean {
    if (
      (left !== null && typeof left === 'object') ||
      (right !== null && typeof right === 'object')
    ) {
      return isEqual(left, right);
    }

    return String(left ?? '') === String(right ?? '');
  }

  private clearBlurTimer(): void {
    if (!this.blurTimer) {
      return;
    }

    clearTimeout(this.blurTimer);

    this.blurTimer = null;
  }

  private clearLazySearchTimer(): void {
    if (!this.lazySearchTimer) {
      return;
    }

    clearTimeout(this.lazySearchTimer);

    this.lazySearchTimer = null;
  }

  private clearLazySearchSubscription(): void {
    if (!this.lazySearchSubscription) {
      return;
    }

    this.lazySearchSubscription.unsubscribe();

    this.lazySearchSubscription = null;
  }

  private normalizeMaxSuggestions(value: unknown): number {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return 20;
    }

    return Math.max(1, Math.min(500, Math.floor(parsed)));
  }

  private normalizeMinSearchLength(value: unknown): number {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return 1;
    }

    return Math.max(0, Math.min(10, Math.floor(parsed)));
  }

  private normalizeDebounceMs(value: unknown): number {
    const parsed = Number(value);

    if (!Number.isFinite(parsed) || String(value ?? '').trim() === '') {
      return 1000;
    }

    return Math.max(0, Math.min(10000, Math.floor(parsed)));
  }
}
