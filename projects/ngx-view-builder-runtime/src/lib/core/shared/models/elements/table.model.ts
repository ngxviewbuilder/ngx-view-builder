import {
  ITableColumnConfig,
  ITableColumnElementConfig,
  ITableCustomParam,
  ITableRowActionConfig,
  TableInlineEditorType,
  TableInlineEditStartMode,
  TableStatusTone,
} from '../../interfaces/element/table.interface';
import {
  ElementActionTrigger,
  ElementActionType,
} from '../../interfaces/element/element-action.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { createUuid } from '../../utils/create-uuid';

export class TableModel extends ElementBaseModel {
  lazyLoad = false;

  paginator = true;

  paginatorVariant: 'simple' | 'numbers' | 'pager' | 'full' = 'full';

  paginatorStyle: 'default' | 'compact' | 'segmented' = 'default';

  paginatorMaxButtons = 7;

  pageSize = 10;

  showPageSizeSelector = true;

  pageSizeOptions = '10,25,50,100';

  orderClause = '';

  orderDirection: 'asc' | 'desc' = 'asc';

  tableStyle: 'default' | 'grid' | 'striped' = 'default';

  showHeaderControls = true;

  showQuickSearch = true;

  /**
   * Searches on every keystroke (debounced) instead of waiting for the search button or
   * Enter. Off by default: a table backed by a real query should not run one per letter.
   */
  quickSearchOnType = false;

  showDetailedSearch = true;

  showExport = true;

  showColumnSettings = false;

  columnSettingsMode: 'none' | 'localStorage' | 'dataSource' | 'host' = 'none';

  columnSettingsStorageKey = '';

  columnSettingsDataSourceName = '';

  columnSettingsDataSourcePath = '';

  saveColumnSettingsDataSourceName = '';

  resetColumnSettingsDataSourceName = '';

  columnSettingsDialogTitle = '';

  exportUseColumnPicker = true;

  rowHover = true;

  virtualScroll = false;

  virtualScrollViewportHeight = 420;

  virtualScrollRowHeight = 52;

  virtualScrollBuffer = 6;

  enableInlineEdit = false;

  inlineEditStartMode: TableInlineEditStartMode = 'action';

  inlineEditSaveDataSourceName = '';

  inlineEditCancelOnReload = true;

  quickSearchPlaceholder = '';

  quickSearchParamName = 'quickSearch';

  quickSearchCondition = '%-%';

  quickSearchCaseMode = 'caseInsensitiveLatin';

  detailedSearchCaseMode = 'caseInsensitiveLatin';

  searchDebounceMs = 260;

  headerTemplate = '';

  rowTemplateName = '';

  rowTemplate = '';

  headerCenterElements: string[] = [];

  headerCenterElementsPosition: 'left' | 'center' | 'right' = 'center';

  headerMenuEnabled = false;

  headerMenuPlaceholder = '';

  headerMenuItemsPath = '';

  headerMenuDataSourceName = '';

  headerMenuDataSourceItemsPath = '';

  headerMenuOptions: Record<string, unknown>[] = [];

  headerMenuLabelKey = 'label';

  headerMenuValueKey = 'value';

  headerActionsPosition: 'start' | 'center' | 'end' = 'end';

  headerActionsDisplayMode: 'buttons' | 'dropdown' = 'buttons';

  headerActionsDropdownPlaceholder = '';

  headerActionsDropdownTrigger: 'blur' | 'change' = 'blur';

  flatHeaderSurface = true;

  stickyHeader = false;

  exportFileName = '';

  exportAllPageSize = 10000;

  flatFooterSurface = true;

  paginatorAlign: 'start' | 'center' | 'end' = 'end';

  responsiveMode: 'auto' | 'stack' = 'auto';

  enableSelection = false;

  selectionKey = 'id';

  autoSelectCondition = '';

  selectionItemTemplate = '';

  expandableRows = false;

  rowClickOpensDetails = false;

  showExpandChevron = true;

  alwaysShowExpandChevron = false;

  expandedItemsPath = '';

  expandedTemplate = '';

  expandedEmptyMessage = '';

  detailsPanelTitle = '';

  expandedDisplayMode: 'sidePanel' | 'inline' = 'sidePanel';

  expandedDataSourceName = '';

  expandedDataSourceItemsPath = '';

  emptyMessage = 'No records';

  actionsLabel = '';

  showActionsHeaderLabel = true;

  prevLabel = '';

  nextLabel = '';

  loadingLabel = '';

  selectAllLabel = '';

  selectLabel = '';

  selectRowLabel = '';

  expandLabel = '';

  collapseLabel = '';

  columnsConfig: ITableColumnConfig[] = [
    {
      id: createUuid(),
      key: 'name',
      label: 'Name',
      showHeaderLabel: true,
      type: 'text',
      align: 'left',
      sortable: true,
      template: '',
      templateName: '',
      visibleIf: '',
      statusRules: [],
      statusShowIcon: false,
      showInTable: true,
      showInDetails: false,
      detailLabel: '',
      controlActiveIf: '',
      controlEnabledIf: '',
      cellActionsEnabled: false,
      cellActions: [],
      cellActionsDisplayMode: 'dropdown',
      cellActionsPlaceholder: '',
      editable: false,
      editorType: 'auto',
      editorPlaceholder: '',
      editorOptions: [],
      editorOptionLabelKey: 'label',
      editorOptionValueKey: 'value',
      filterControlType: 'auto',
      filterOptionsSourceType: 'static',
      filterOptions: [],
      filterOptionsPath: '',
      filterOptionsJson: '',
      filterOptionsDataSourceName: '',
      filterOptionsDataSourceItemsPath: '',
      filterOptionLabelKey: 'label',
      filterOptionValueKey: 'value',
      filterMultiValueDelimiter: '|',
      filterToggleTrueValue: 'true',
      filterToggleFalseValue: 'false',
    },
    {
      id: createUuid(),
      key: 'value',
      label: 'Value',
      showHeaderLabel: true,
      type: 'text',
      align: 'left',
      sortable: true,
      template: '',
      templateName: '',
      visibleIf: '',
      statusRules: [],
      statusShowIcon: false,
      showInTable: true,
      showInDetails: false,
      detailLabel: '',
      controlActiveIf: '',
      controlEnabledIf: '',
      cellActionsEnabled: false,
      cellActions: [],
      cellActionsDisplayMode: 'dropdown',
      cellActionsPlaceholder: '',
      editable: false,
      editorType: 'auto',
      editorPlaceholder: '',
      editorOptions: [],
      editorOptionLabelKey: 'label',
      editorOptionValueKey: 'value',
      filterControlType: 'auto',
      filterOptionsSourceType: 'static',
      filterOptions: [],
      filterOptionsPath: '',
      filterOptionsJson: '',
      filterOptionsDataSourceName: '',
      filterOptionsDataSourceItemsPath: '',
      filterOptionLabelKey: 'label',
      filterOptionValueKey: 'value',
      filterMultiValueDelimiter: '|',
      filterToggleTrueValue: 'true',
      filterToggleFalseValue: 'false',
    },
  ];

  tableDataSourceName = '';

  tableItemsPath = '';

  params: ITableCustomParam[] = [];

  refreshOnChange = true;

  refreshPaths: string[] = [];

  tableTotalPath = '';

  rowActions: ITableRowActionConfig[] = [];

  rowActionsDisplayMode: 'dropdown' | 'iconButtons' | 'buttons' = 'dropdown';

  rowActionsDropdownButtonStyle: 'default' | 'borderless' = 'borderless';

  rowClickActions: ITableRowActionConfig[] = [];

  rowExpandActions: ITableRowActionConfig[] = [];

  headerActions: ITableRowActionConfig[] = [];

  headerMenuActions: ITableRowActionConfig[] = [];

  rowActionVisibilityPath = '';

  selectionActions: ITableRowActionConfig[] = [];

  selectionActionsLabel = '';

  expandedColumnsConfig: ITableColumnConfig[] = [];

  expandedRowActions: ITableRowActionConfig[] = [];

  enableSavedFilters = false;

  savedFiltersMode: 'localStorage' | 'dataSource' | 'host' = 'localStorage';

  savedFiltersDataSourceName = '';

  savedFiltersItemsPath = '';

  saveFilterDataSourceName = '';

  deleteFilterDataSourceName = '';

  savedFilterIdKey = 'id';

  savedFilterNameKey = 'name';

  savedFilterDescriptionKey = 'description';

  savedFilterCodeKey = 'code';

  savedFilterPayloadKey = 'filters';

  constructor(data?: Partial<TableModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    if (!Array.isArray(this.columnsConfig) || this.columnsConfig.length === 0) {
      this.columnsConfig = [
        {
          id: createUuid(),
          key: 'name',
          label: 'Name',
          type: 'text',
          align: 'left',
          sortable: true,
          template: '',
          templateName: '',
          visibleIf: '',
          statusRules: [],
          showInTable: true,
          showInDetails: false,
          detailLabel: '',
          cellActionsEnabled: false,
          cellActions: [],
          cellActionsDisplayMode: 'dropdown',
          cellActionsPlaceholder: '',
          editable: false,
          editorType: 'auto',
          editorPlaceholder: '',
          editorOptions: [],
          editorOptionLabelKey: 'label',
          editorOptionValueKey: 'value',
          filterControlType: 'auto',
          filterOptionsSourceType: 'static',
          filterOptions: [],
          filterOptionsPath: '',
          filterOptionsJson: '',
          filterOptionsDataSourceName: '',
          filterOptionsDataSourceItemsPath: '',
          filterOptionLabelKey: 'label',
          filterOptionValueKey: 'value',
          filterMultiValueDelimiter: '|',
          filterToggleTrueValue: 'true',
          filterToggleFalseValue: 'false',
        },
      ];
    }
    if (!Array.isArray(this.rowActions)) {
      this.rowActions = [];
    }
    if (!Array.isArray(this.headerActions)) {
      this.headerActions = [];
    }
    if (!Array.isArray(this.headerMenuActions)) {
      this.headerMenuActions = [];
    }
    if (!Array.isArray(this.headerMenuOptions)) {
      this.headerMenuOptions = [];
    }
    if (!Array.isArray(this.headerCenterElements)) {
      this.headerCenterElements = [];
    }
    if (!Array.isArray(this.selectionActions)) {
      this.selectionActions = [];
    }
    if (!Array.isArray(this.rowClickActions)) {
      this.rowClickActions = [];
    }
    if (!Array.isArray(this.rowExpandActions)) {
      this.rowExpandActions = [];
    }
    if (!Array.isArray(this.expandedColumnsConfig)) {
      this.expandedColumnsConfig = [];
    }
    if (!Array.isArray(this.expandedRowActions)) {
      this.expandedRowActions = [];
    }
    this.tableDataSourceName = String(this.tableDataSourceName ?? '');
    this.tableItemsPath = String(this.tableItemsPath ?? '');
    if (!Array.isArray(this.params)) {
      this.params = [];
    }
    this.params = this.params
      .map((entry) => this.normalizeRequestParam(entry))
      .filter((entry): entry is ITableCustomParam => entry !== null)
      .slice(0, 5);
    this.refreshOnChange =
      this.refreshOnChange === undefined || this.refreshOnChange === null
        ? true
        : this.normalizeBooleanFlag(this.refreshOnChange);
    this.refreshPaths = this.normalizeStringList(this.refreshPaths);
    this.tableTotalPath = String(this.tableTotalPath ?? '');
    this.autoSelectCondition = String(this.autoSelectCondition ?? '');
    this.selectionItemTemplate = String(this.selectionItemTemplate ?? '');
    this.expandedItemsPath = String(this.expandedItemsPath ?? '');
    this.expandedTemplate = String(this.expandedTemplate ?? '');
    this.expandedEmptyMessage = String(this.expandedEmptyMessage ?? '');
    this.expandedDataSourceName = String(this.expandedDataSourceName ?? '').trim();
    this.expandedDataSourceItemsPath = String(this.expandedDataSourceItemsPath ?? '').trim();
    this.actionsLabel = String(this.actionsLabel ?? '');
    this.showActionsHeaderLabel =
      this.showActionsHeaderLabel === undefined || this.showActionsHeaderLabel === null
        ? true
        : this.normalizeBooleanFlag(this.showActionsHeaderLabel);
    this.prevLabel = String(this.prevLabel ?? '');
    this.nextLabel = String(this.nextLabel ?? '');
    this.loadingLabel = String(this.loadingLabel ?? '');
    this.selectAllLabel = String(this.selectAllLabel ?? '');
    this.selectLabel = String(this.selectLabel ?? '');
    this.selectRowLabel = String(this.selectRowLabel ?? '');
    this.expandLabel = String(this.expandLabel ?? '');
    this.collapseLabel = String(this.collapseLabel ?? '');
    this.selectionActionsLabel = String(this.selectionActionsLabel ?? '');
    this.quickSearchPlaceholder = String(this.quickSearchPlaceholder ?? '');
    this.orderClause = String(this.orderClause ?? '').trim();
    this.orderDirection =
      String(this.orderDirection ?? 'asc')
        .trim()
        .toLowerCase() === 'desc'
        ? 'desc'
        : 'asc';
    this.quickSearchParamName =
      String(this.quickSearchParamName ?? 'quickSearch').trim() || 'quickSearch';
    this.quickSearchCondition = String(this.quickSearchCondition ?? '%-%').trim() || '%-%';
    this.quickSearchCaseMode =
      String(this.quickSearchCaseMode ?? 'caseInsensitiveLatin').trim() || 'caseInsensitiveLatin';
    this.detailedSearchCaseMode =
      String(this.detailedSearchCaseMode ?? 'caseInsensitiveLatin').trim() ||
      'caseInsensitiveLatin';
    this.headerTemplate = String(this.headerTemplate ?? '');
    this.rowTemplateName = String(this.rowTemplateName ?? '').trim();
    this.rowTemplate = String(this.rowTemplate ?? '');
    this.headerCenterElements = this.headerCenterElements
      .map((entry) => String(entry ?? '').trim())
      .filter((entry, index, list) => Boolean(entry) && list.indexOf(entry) === index);
    const headerCenterElementsPosition = String(this.headerCenterElementsPosition ?? 'center')
      .trim()
      .toLowerCase();
    this.headerCenterElementsPosition =
      headerCenterElementsPosition === 'left' || headerCenterElementsPosition === 'right'
        ? headerCenterElementsPosition
        : 'center';
    this.headerMenuEnabled = Boolean(this.headerMenuEnabled);
    this.headerMenuPlaceholder = String(this.headerMenuPlaceholder ?? '');
    this.headerMenuItemsPath = String(this.headerMenuItemsPath ?? '').trim();
    this.headerMenuDataSourceName = String(this.headerMenuDataSourceName ?? '').trim();
    this.headerMenuDataSourceItemsPath = String(this.headerMenuDataSourceItemsPath ?? '').trim();
    this.headerMenuLabelKey = String(this.headerMenuLabelKey ?? 'label').trim() || 'label';
    this.headerMenuValueKey = String(this.headerMenuValueKey ?? 'value').trim() || 'value';
    const headerActionsPosition = String(this.headerActionsPosition ?? 'end')
      .trim()
      .toLowerCase();
    this.headerActionsPosition =
      headerActionsPosition === 'start' || headerActionsPosition === 'center'
        ? headerActionsPosition
        : 'end';
    this.headerActionsDisplayMode =
      String(this.headerActionsDisplayMode ?? 'buttons')
        .trim()
        .toLowerCase() === 'dropdown'
        ? 'dropdown'
        : 'buttons';
    this.headerActionsDropdownPlaceholder = String(this.headerActionsDropdownPlaceholder ?? '');
    this.headerActionsDropdownTrigger =
      String(this.headerActionsDropdownTrigger ?? 'blur')
        .trim()
        .toLowerCase() === 'change'
        ? 'change'
        : 'blur';
    this.exportFileName = String(this.exportFileName ?? '');
    this.exportUseColumnPicker =
      this.exportUseColumnPicker === undefined || this.exportUseColumnPicker === null
        ? true
        : Boolean(this.exportUseColumnPicker);
    this.showHeaderControls = Boolean(this.showHeaderControls);
    this.showQuickSearch = Boolean(this.showQuickSearch);
    this.quickSearchOnType = Boolean(this.quickSearchOnType);
    this.showDetailedSearch = Boolean(this.showDetailedSearch);
    this.showExport = Boolean(this.showExport);
    this.rowHover =
      this.rowHover === undefined || this.rowHover === null ? true : Boolean(this.rowHover);
    this.virtualScroll =
      this.virtualScroll === undefined || this.virtualScroll === null
        ? false
        : this.normalizeBooleanFlag(this.virtualScroll);
    const virtualScrollViewportHeight = Number(this.virtualScrollViewportHeight);
    this.virtualScrollViewportHeight =
      Number.isFinite(virtualScrollViewportHeight) && virtualScrollViewportHeight >= 160
        ? Math.floor(virtualScrollViewportHeight)
        : 420;
    const virtualScrollRowHeight = Number(this.virtualScrollRowHeight);
    this.virtualScrollRowHeight =
      Number.isFinite(virtualScrollRowHeight) && virtualScrollRowHeight >= 24
        ? Math.floor(virtualScrollRowHeight)
        : 52;
    const virtualScrollBuffer = Number(this.virtualScrollBuffer);
    this.virtualScrollBuffer =
      Number.isFinite(virtualScrollBuffer) && virtualScrollBuffer >= 1
        ? Math.floor(virtualScrollBuffer)
        : 6;
    this.enableInlineEdit =
      this.enableInlineEdit === undefined || this.enableInlineEdit === null
        ? false
        : this.normalizeBooleanFlag(this.enableInlineEdit);
    this.inlineEditStartMode =
      String(this.inlineEditStartMode ?? 'action')
        .trim()
        .toLowerCase() === 'doubleclick'
        ? 'doubleClick'
        : 'action';
    this.inlineEditSaveDataSourceName = String(this.inlineEditSaveDataSourceName ?? '').trim();
    this.inlineEditCancelOnReload =
      this.inlineEditCancelOnReload === undefined || this.inlineEditCancelOnReload === null
        ? true
        : this.normalizeBooleanFlag(this.inlineEditCancelOnReload);
    this.flatHeaderSurface =
      this.flatHeaderSurface === undefined || this.flatHeaderSurface === null
        ? true
        : this.normalizeBooleanFlag(this.flatHeaderSurface);
    this.stickyHeader = Boolean(this.stickyHeader);
    this.flatFooterSurface =
      this.flatFooterSurface === undefined || this.flatFooterSurface === null
        ? true
        : this.normalizeBooleanFlag(this.flatFooterSurface);
    const paginatorAlign = String(this.paginatorAlign ?? 'end')
      .trim()
      .toLowerCase();
    this.paginatorAlign =
      paginatorAlign === 'start' || paginatorAlign === 'center' ? paginatorAlign : 'end';
    const debounceMs = Number(this.searchDebounceMs);
    this.searchDebounceMs =
      Number.isFinite(debounceMs) && debounceMs >= 0 ? Math.floor(debounceMs) : 260;
    const exportAllPageSize = Number(this.exportAllPageSize);
    this.exportAllPageSize =
      Number.isFinite(exportAllPageSize) && exportAllPageSize > 0
        ? Math.floor(exportAllPageSize)
        : 10000;
    this.enableSelection = this.normalizeBooleanFlag(this.enableSelection);
    this.expandableRows = this.normalizeBooleanFlag(this.expandableRows);
    this.rowClickOpensDetails = this.normalizeBooleanFlag(this.rowClickOpensDetails);
    this.showExpandChevron = this.normalizeBooleanFlag(this.showExpandChevron);
    this.alwaysShowExpandChevron = this.normalizeBooleanFlag(this.alwaysShowExpandChevron);
    this.expandedDisplayMode =
      String(this.expandedDisplayMode ?? 'sidePanel')
        .trim()
        .toLowerCase() === 'inline'
        ? 'inline'
        : 'sidePanel';
    this.selectionKey = String(this.selectionKey ?? 'id').trim() || 'id';
    this.rowActionVisibilityPath = String(this.rowActionVisibilityPath ?? '').trim();
    const paginatorVariant = String(this.paginatorVariant ?? 'full')
      .trim()
      .toLowerCase();
    this.paginatorVariant =
      paginatorVariant === 'simple' ||
      paginatorVariant === 'numbers' ||
      paginatorVariant === 'pager'
        ? paginatorVariant
        : 'full';
    const paginatorStyle = String(this.paginatorStyle ?? 'default')
      .trim()
      .toLowerCase();
    this.paginatorStyle =
      paginatorStyle === 'compact' || paginatorStyle === 'segmented' ? paginatorStyle : 'default';
    const paginatorMaxButtons = Number(this.paginatorMaxButtons);
    this.paginatorMaxButtons =
      Number.isFinite(paginatorMaxButtons) && paginatorMaxButtons > 0
        ? Math.floor(paginatorMaxButtons)
        : 7;
    this.showPageSizeSelector =
      this.showPageSizeSelector === undefined || this.showPageSizeSelector === null
        ? true
        : this.normalizeBooleanFlag(this.showPageSizeSelector);
    this.pageSizeOptions = String(this.pageSizeOptions ?? '10,25,50,100').trim();
    const tableStyle = String(this.tableStyle ?? 'default')
      .trim()
      .toLowerCase();
    this.tableStyle = tableStyle === 'grid' || tableStyle === 'striped' ? tableStyle : 'default';
    this.rowActions = this.normalizeTableActions(this.rowActions);
    const rowActionsDisplayMode = String(this.rowActionsDisplayMode ?? 'dropdown')
      .trim()
      .toLowerCase();
    this.rowActionsDisplayMode =
      rowActionsDisplayMode === 'iconbuttons' || rowActionsDisplayMode === 'icon-buttons'
        ? 'iconButtons'
        : rowActionsDisplayMode === 'buttons'
          ? 'buttons'
          : 'dropdown';
    const rowActionsDropdownButtonStyle = String(this.rowActionsDropdownButtonStyle ?? 'borderless')
      .trim()
      .toLowerCase();
    this.rowActionsDropdownButtonStyle =
      rowActionsDropdownButtonStyle === 'default' ? 'default' : 'borderless';
    this.rowClickActions = this.normalizeTableActions(this.rowClickActions);
    this.rowExpandActions = this.normalizeTableActions(this.rowExpandActions);
    this.headerActions = this.normalizeTableActions(this.headerActions);
    this.headerMenuActions = this.normalizeTableActions(this.headerMenuActions);
    this.selectionActions = this.normalizeTableActions(this.selectionActions);
    this.expandedRowActions = this.normalizeTableActions(this.expandedRowActions);
    this.enableSavedFilters = Boolean(this.enableSavedFilters);
    const savedFiltersMode = String(this.savedFiltersMode ?? 'localStorage')
      .trim()
      .toLowerCase();
    this.savedFiltersMode =
      savedFiltersMode === 'host'
        ? 'host'
        : savedFiltersMode === 'datasource'
          ? 'dataSource'
        : 'localStorage';
    this.savedFiltersDataSourceName = String(this.savedFiltersDataSourceName ?? '').trim();
    this.savedFiltersItemsPath = String(this.savedFiltersItemsPath ?? '').trim();
    this.saveFilterDataSourceName = String(this.saveFilterDataSourceName ?? '').trim();
    this.deleteFilterDataSourceName = String(this.deleteFilterDataSourceName ?? '').trim();
    this.savedFilterIdKey = String(this.savedFilterIdKey ?? 'id').trim() || 'id';
    this.savedFilterNameKey = String(this.savedFilterNameKey ?? 'name').trim() || 'name';
    this.savedFilterDescriptionKey =
      String(this.savedFilterDescriptionKey ?? 'description').trim() || 'description';
    this.savedFilterCodeKey = String(this.savedFilterCodeKey ?? 'code').trim() || 'code';
    this.savedFilterPayloadKey =
      String(this.savedFilterPayloadKey ?? 'filters').trim() || 'filters';
    this.resetColumnSettingsDataSourceName = String(
      this.resetColumnSettingsDataSourceName ?? '',
    ).trim();
    this.detailsPanelTitle = String(this.detailsPanelTitle ?? '');
    this.headerMenuOptions = this.headerMenuOptions
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry) => ({ ...(entry as Record<string, unknown>) }));
    this.columnsConfig = this.columnsConfig.map((column) => this.normalizeColumnConfig(column));
    this.expandedColumnsConfig = this.expandedColumnsConfig.map((column) =>
      this.normalizeColumnConfig(column),
    );
  }

  private normalizeColumnConfig(column: ITableColumnConfig): ITableColumnConfig {
    return {
      ...column,
      showHeaderLabel:
        column?.showHeaderLabel === undefined || column?.showHeaderLabel === null
          ? true
          : this.normalizeBooleanFlag(column?.showHeaderLabel),
      mobileLabel: String(column?.mobileLabel ?? ''),
      formatLocale: String(column?.formatLocale ?? '').trim(),
      dateFormatPattern: String(column?.dateFormatPattern ?? '').trim(),
      dateIncludeSeconds: this.normalizeBooleanFlag(column?.dateIncludeSeconds),
      numberMinFractionDigits: this.normalizeFractionDigitsSetting(column?.numberMinFractionDigits),
      numberMaxFractionDigits: this.normalizeFractionDigitsSetting(column?.numberMaxFractionDigits),
      numberUseGrouping:
        column?.numberUseGrouping === undefined || column?.numberUseGrouping === null
          ? true
          : this.normalizeBooleanFlag(column?.numberUseGrouping),
      elementType: String(column?.elementType ?? '').trim(),
      element: this.normalizeColumnElement(column?.element),
      template: String(column?.template ?? ''),
      templateName: String(column?.templateName ?? ''),
      visibleIf: String(column?.visibleIf ?? ''),
      statusRules: this.normalizeStatusRules(column?.statusRules),
      statusShowIcon: this.normalizeBooleanFlag(column?.statusShowIcon),
      showInTable:
        column?.showInTable === undefined || column?.showInTable === null
          ? true
          : Boolean(column?.showInTable),
      showInDetails: Boolean(column?.showInDetails),
      detailLabel: String(column?.detailLabel ?? ''),
      controlActiveIf: String(column?.controlActiveIf ?? ''),
      controlEnabledIf: String(column?.controlEnabledIf ?? ''),
      cellActionsEnabled: Boolean(column?.cellActionsEnabled),
      cellActions: this.normalizeTableActions(
        Array.isArray(column?.cellActions) ? column.cellActions : [],
      ),
      cellActionsDisplayMode: this.normalizeColumnCellActionsDisplayMode(
        column?.cellActionsDisplayMode,
      ),
      cellActionsPlaceholder: String(column?.cellActionsPlaceholder ?? ''),
      editable: this.normalizeBooleanFlag(column?.editable),
      editorType: this.normalizeInlineEditorType(column?.editorType),
      editorPlaceholder: String(column?.editorPlaceholder ?? ''),
      editorOptions: this.parseRecordOptionsArray(column?.editorOptions),
      editorOptionLabelKey: String(column?.editorOptionLabelKey ?? 'label').trim() || 'label',
      editorOptionValueKey: String(column?.editorOptionValueKey ?? 'value').trim() || 'value',
      filterControlType: this.normalizeFilterControlType(column?.filterControlType),
      filterOptionsSourceType: this.normalizeFilterOptionsSourceType(
        column?.filterOptionsSourceType,
        column?.filterOptionsDataSourceName,
      ),
      filterOptions: this.parseFilterOptionsArray(column?.filterOptions, column?.filterOptionsJson),
      filterOptionsPath: String(column?.filterOptionsPath ?? ''),
      filterOptionsJson: String(column?.filterOptionsJson ?? ''),
      filterOptionsDataSourceName: String(column?.filterOptionsDataSourceName ?? '').trim(),
      filterOptionsDataSourceItemsPath: String(
        column?.filterOptionsDataSourceItemsPath ?? '',
      ).trim(),
      filterOptionLabelKey: String(column?.filterOptionLabelKey ?? 'label').trim() || 'label',
      filterOptionValueKey: String(column?.filterOptionValueKey ?? 'value').trim() || 'value',
      filterMultiValueDelimiter: String(column?.filterMultiValueDelimiter ?? '|').trim() || '|',
      filterToggleTrueValue: String(column?.filterToggleTrueValue ?? 'true'),
      filterToggleFalseValue: String(column?.filterToggleFalseValue ?? 'false'),
    };
  }

  /** Empty means "not configured" - Intl then picks the locale's own defaults. */
  private normalizeFractionDigitsSetting(value: unknown): number | string {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return '';
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return '';
    }
    return Math.max(0, Math.min(20, Math.floor(parsed)));
  }

  private normalizeColumnElement(value: unknown): ITableColumnElementConfig {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }
    return { ...(value as ITableColumnElementConfig) };
  }

  private normalizeTableActions(actions: ITableRowActionConfig[]): ITableRowActionConfig[] {
    if (!Array.isArray(actions)) {
      return [];
    }
    return actions.map((action) => ({
      ...action,
      id: String(action?.id ?? '').trim() || createUuid(),
      label: String(action?.label ?? ''),
      actionCode: String(action?.actionCode ?? '').trim(),
      icon: String(action?.icon ?? '').trim(),
      hideText: this.normalizeBooleanFlag(action?.hideText),
      trigger: (String(action?.trigger ?? 'click').trim() || 'click') as ElementActionTrigger,
      debounceMs: Number(action?.debounceMs ?? 0),
      type: (String(action?.type ?? 'navigate').trim() || 'navigate') as ElementActionType,
      validateForm: this.normalizeBooleanFlag(action?.validateForm),
      confirmEnabled: this.normalizeBooleanFlag(action?.confirmEnabled),
      confirmOnDirty: this.normalizeBooleanFlag(action?.confirmOnDirty),
      condition: String(action?.condition ?? ''),
      navigateTo: String(action?.navigateTo ?? ''),
      openInNewTab: this.normalizeBooleanFlag(action?.openInNewTab),
      beforeNavigateDataSourceName: String(action?.beforeNavigateDataSourceName ?? ''),
      dataSourceName: String(action?.dataSourceName ?? ''),
      reloadCurrentElementAfterSuccess: this.normalizeBooleanFlag(
        action?.reloadCurrentElementAfterSuccess,
      ),
      reloadOnReturnElementNames: Array.isArray(action?.reloadOnReturnElementNames)
        ? action.reloadOnReturnElementNames.map((item) => String(item ?? '').trim()).filter(Boolean)
        : String(action?.reloadOnReturnElementNames ?? ''),
      responseMode: ((String(action?.responseMode ?? 'none').trim() || 'none') as
        | 'none'
        | 'download'
        | 'setValue'),
      responseDataPath: String(action?.responseDataPath ?? ''),
      responseTargetElement: String(action?.responseTargetElement ?? ''),
      responseTargetPath: String(action?.responseTargetPath ?? ''),
      responseFileName: String(action?.responseFileName ?? ''),
      setValueTargetPath: String(action?.setValueTargetPath ?? ''),
      setValueMode: ((String(action?.setValueMode ?? 'contextPath').trim() || 'contextPath') as
        | 'contextPath'
        | 'template'
        | 'json'),
      setValueValue: String(action?.setValueValue ?? ''),
      setOptionsTargetElement: String(action?.setOptionsTargetElement ?? ''),
      setOptionsMode: ((String(action?.setOptionsMode ?? 'contextPath').trim() ||
        'contextPath') as 'contextPath' | 'template' | 'json'),
      setOptionsValue: String(action?.setOptionsValue ?? ''),
      reloadDataSourceNames: String(action?.reloadDataSourceNames ?? ''),
      reloadElementNames: Array.isArray(action?.reloadElementNames)
        ? action.reloadElementNames.map((item) => String(item ?? '').trim()).filter(Boolean)
        : String(action?.reloadElementNames ?? ''),
      confirmTitle: String(action?.confirmTitle ?? ''),
      confirmMessage: String(action?.confirmMessage ?? ''),
      confirmConfirmLabel: String(action?.confirmConfirmLabel ?? ''),
      confirmCancelLabel: String(action?.confirmCancelLabel ?? ''),
      showToastAfter: this.normalizeBooleanFlag(action?.showToastAfter),
      toastTitle: String(action?.toastTitle ?? ''),
      toastMessage: String(action?.toastMessage ?? ''),
      toastVariant: (String(action?.toastVariant ?? 'info').trim() || 'info') as
        | 'error'
        | 'warning'
        | 'info'
        | 'success',
      toastPosition: (String(action?.toastPosition ?? 'top-right').trim() || 'top-right') as
        | 'top-left'
        | 'top-center'
        | 'top-right'
        | 'bottom-left'
        | 'bottom-center'
        | 'bottom-right',
      toastAutoHide:
        action?.toastAutoHide === undefined
          ? true
          : this.normalizeBooleanFlag(action?.toastAutoHide),
      toastAutoHideMs: Number(action?.toastAutoHideMs ?? 7000),
      toastShowIcon:
        action?.toastShowIcon === undefined
          ? true
          : this.normalizeBooleanFlag(action?.toastShowIcon),
      toastIcon: String(action?.toastIcon ?? ''),
      params: Array.isArray(action?.params) ? [...action.params] : [],
    }));
  }

  private normalizeBooleanFlag(value: unknown): boolean {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return (
        normalized !== 'false' && normalized !== '0' && normalized !== 'off' && normalized !== 'no'
      );
    }
    return Boolean(value);
  }

  private normalizeRequestParam(value: unknown): ITableCustomParam | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const source = value as Record<string, unknown>;
    return {
      paramName: String(source['paramName'] ?? source['name'] ?? ''),
      paramValue: source['paramValue'] ?? source['value'] ?? '',
    };
  }

  private normalizeStringList(value: unknown): string[] {
    const rawValues = Array.isArray(value)
      ? value
      : String(value ?? '')
          .split(/[\r\n,]+/g)
          .map((entry) => entry.trim());
    return rawValues
      .map((entry) => String(entry ?? '').trim())
      .filter((entry, index, list) => Boolean(entry) && list.indexOf(entry) === index);
  }

  private normalizeStatusRules(value: unknown): ITableColumnConfig['statusRules'] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value.map((entry) => ({
      ...(entry as Record<string, unknown>),
      id: String((entry as Record<string, unknown>)?.['id'] ?? '').trim() || createUuid(),
      condition: String((entry as Record<string, unknown>)?.['condition'] ?? ''),
      label: String((entry as Record<string, unknown>)?.['label'] ?? ''),
      tone: this.normalizeStatusTone((entry as Record<string, unknown>)?.['tone']),
      icon: String((entry as Record<string, unknown>)?.['icon'] ?? '').trim(),
      rounded: this.normalizeBooleanFlag((entry as Record<string, unknown>)?.['rounded']),
    }));
  }

  private normalizeStatusTone(value: unknown): TableStatusTone {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'success') {
      return 'success';
    }
    if (normalized === 'warning' || normalized === 'warn') {
      return 'warning';
    }
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }
    if (normalized === 'info') {
      return 'info';
    }
    if (normalized === 'primary') {
      return 'primary';
    }
    return 'neutral';
  }

  private normalizeColumnCellActionsDisplayMode(
    value: unknown,
  ): 'dropdown' | 'iconButtons' | 'buttons' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'iconbuttons' || normalized === 'icon-buttons') {
      return 'iconButtons';
    }
    if (normalized === 'buttons') {
      return 'buttons';
    }
    return 'dropdown';
  }

  private normalizeInlineEditorType(value: unknown): TableInlineEditorType {
    const normalized = String(value ?? 'auto')
      .trim()
      .toLowerCase();
    if (normalized === 'text') return 'text';
    if (normalized === 'number') return 'number';
    if (normalized === 'date') return 'date';
    if (normalized === 'textarea') return 'textarea';
    if (normalized === 'checkbox') return 'checkbox';
    if (normalized === 'toggle') return 'toggle';
    if (normalized === 'select') return 'select';
    return 'auto';
  }

  private parseRecordOptionsArray(value: unknown): Record<string, unknown>[] {
    if (!Array.isArray(value)) {
      return [];
    }
    return value
      .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
      .map((entry) => ({ ...(entry as Record<string, unknown>) }));
  }

  private normalizeFilterOptionsSourceType(
    value: unknown,
    dataSourceName?: unknown,
  ): 'static' | 'datasource' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'datasource') {
      return 'datasource';
    }
    if (normalized === 'static') {
      return 'static';
    }
    return String(dataSourceName ?? '').trim() ? 'datasource' : 'static';
  }

  private parseFilterOptionsArray(
    optionsValue: unknown,
    jsonValue: unknown,
  ): Record<string, unknown>[] {
    if (Array.isArray(optionsValue)) {
      return optionsValue
        .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
        .map((entry) => ({ ...(entry as Record<string, unknown>) }));
    }
    const normalizedJson = String(jsonValue ?? '').trim();
    if (!normalizedJson) {
      return [];
    }
    try {
      const parsed = JSON.parse(normalizedJson);
      return Array.isArray(parsed)
        ? parsed
            .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
            .map((entry) => ({ ...(entry as Record<string, unknown>) }))
        : [];
    } catch {
      return [];
    }
  }

  private normalizeFilterControlType(
    value: unknown,
  ):
    | 'auto'
    | 'text'
    | 'number'
    | 'date'
    | 'dateTime'
    | 'boolean'
    | 'select'
    | 'multiSelect'
    | 'checkbox'
    | 'toggle' {
    const normalized = String(value ?? 'auto')
      .trim()
      .toLowerCase();
    if (normalized === 'text') return 'text';
    if (normalized === 'number') return 'number';
    if (normalized === 'date') return 'date';
    if (normalized === 'datetime' || normalized === 'date-time') return 'dateTime';
    if (normalized === 'boolean') return 'boolean';
    if (normalized === 'select') return 'select';
    if (normalized === 'multiselect' || normalized === 'multi-select') return 'multiSelect';
    if (normalized === 'checkbox') return 'checkbox';
    if (normalized === 'toggle' || normalized === 'togglebutton' || normalized === 'toggle-button')
      return 'toggle';
    return 'auto';
  }
}
