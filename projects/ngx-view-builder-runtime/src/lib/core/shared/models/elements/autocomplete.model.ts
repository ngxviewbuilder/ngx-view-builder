import { DataService } from '../../services/data.service';
import { SelectInputModel } from './select-input.model';

/** Keys this class declares with initializers of its own, see the constructor. */
const AUTOCOMPLETE_KEYS = [
  'lazyLoad',
  'searchDataSourceName',
  'searchItemsPath',
  'searchLabelKey',
  'searchValueKey',
  'searchResultLimit',
  'minSearchLength',
  'debounceMs',
  'forceSelection',
  'maxSuggestions',
  'queryContextKey',
] as const;

export class AutocompleteModel extends SelectInputModel {
  lazyLoad = false;

  /**
   * Data source queried while the user types. Kept apart from `dataSource`, which fills
   * the static option list: a search endpoint answers one query at a time and has no
   * business being loaded up front.
   */
  searchDataSourceName?: string;

  /** Path to the array inside the response, for endpoints that wrap their results. */
  searchItemsPath?: string;

  /** Path inside each result object that is shown in the dropdown. */
  searchLabelKey?: string;

  /** Path inside each result object stored as the value. Empty stores the whole object. */
  searchValueKey?: string;

  /**
   * How many records the search endpoint returns at most. A response shorter than this
   * holds every match, so typing further filters it locally instead of asking again.
   * Empty means the endpoint is asked on every (debounced) change.
   */
  searchResultLimit?: number | null;

  minSearchLength = 3;

  debounceMs = 1000;

  forceSelection = false;

  maxSuggestions = 20;

  queryContextKey = 'query';

  constructor(data: Partial<AutocompleteModel>, dataService?: DataService) {
    super(data, dataService);
    // A subclass runs its field initializers after super() returns, so the defaults above
    // have just overwritten what SelectInputModel copied in from `data`. Without putting
    // them back, every one of these settings would silently fall back to its default.
    if (data) {
      AUTOCOMPLETE_KEYS.forEach((key) => {
        if (key in data) {
          (this as Record<string, unknown>)[key] = (data as Record<string, unknown>)[key];
        }
      });
    }
    this.lazyLoad = Boolean(this.lazyLoad);
    this.forceSelection = Boolean(this.forceSelection);
    this.minSearchLength = this.normalizeInt(this.minSearchLength, 0, 10, 3);
    this.debounceMs = this.normalizeInt(this.debounceMs, 0, 10000, 1000);
    this.maxSuggestions = this.normalizeInt(this.maxSuggestions, 1, 500, 20);
    const normalizedQueryContextKey = String(this.queryContextKey ?? '').trim();
    this.queryContextKey = normalizedQueryContextKey || 'query';
    this.searchDataSourceName = String(this.searchDataSourceName ?? '').trim() || undefined;
    this.searchItemsPath = String(this.searchItemsPath ?? '').trim() || undefined;
    this.searchLabelKey = String(this.searchLabelKey ?? '').trim() || undefined;
    this.searchValueKey = String(this.searchValueKey ?? '').trim() || undefined;
    const resultLimit = Number(this.searchResultLimit);
    this.searchResultLimit =
      this.searchResultLimit !== null &&
      String(this.searchResultLimit ?? '').trim() !== '' &&
      Number.isFinite(resultLimit) &&
      resultLimit > 0
        ? Math.floor(resultLimit)
        : null;
  }

  private normalizeInt(value: unknown, min: number, max: number, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    const normalized = Math.floor(parsed);
    return Math.max(min, Math.min(max, normalized));
  }
}
