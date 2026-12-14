import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/**
 * How the table splits its properties across the sidebar tabs:
 *
 * - `general` is what the element is called.
 * - `texts` holds every string the end user reads, grouped by the feature it belongs to.
 * - `dataSet` is where values come from and where they are written back.
 * - `behavior` holds the feature switches and how the table acts: search, export,
 *   selection, details, inline edit, pagination, virtual scroll.
 * - `columns` is the column schema.
 * - `events` holds the action handlers.
 * - `restrictions` and `logic` hold state and conditions.
 * - `design` is only what the table looks like: size, surfaces, placement, templates.
 *
 * Inside a tab, `section` groups related fields under one heading and `order` sorts
 * the fields within that one section.
 */
export const tableProperties: Record<string, PropertyModel> = {
  // ---------------------------------------------------------------------------
  // general
  // ---------------------------------------------------------------------------
  name: reusableProperties.name(100, { section: 'identity' }),
  label: reusableProperties.label(200, { section: 'identity' }),
  description: reusableProperties.description(300, { section: 'identity' }),

  // ---------------------------------------------------------------------------
  // texts: grouped by the feature that owns the string
  // ---------------------------------------------------------------------------

  // texts / content
  emptyMessage: new PropertyModel({
    order: 100,
    label: 'Empty message',
    type: 'text',
    category: 'texts',
    section: 'content',
  }),
  loadingLabel: new PropertyModel({
    order: 200,
    label: 'Loading label',
    type: 'text',
    category: 'texts',
    section: 'content',
    hiddenIf: '!lazyLoad || !lazyLoad.value',
  }),

  // texts / header controls
  quickSearchPlaceholder: new PropertyModel({
    order: 300,
    label: 'Quick search placeholder',
    type: 'text',
    category: 'texts',
    section: 'headerControls',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value',
  }),
  columnSettingsDialogTitle: new PropertyModel({
    order: 400,
    label: 'Column settings dialog title',
    type: 'text',
    category: 'texts',
    section: 'headerControls',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !showHeaderControls || !showHeaderControls.value',
  }),

  // texts / selection
  selectAllLabel: new PropertyModel({
    order: 500,
    label: 'Select all label',
    type: 'text',
    category: 'texts',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
  selectLabel: new PropertyModel({
    order: 600,
    label: 'Select label',
    type: 'text',
    category: 'texts',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
  selectRowLabel: new PropertyModel({
    order: 700,
    label: 'Select row label',
    type: 'text',
    category: 'texts',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
  selectionActionsLabel: new PropertyModel({
    order: 800,
    label: 'Selection actions label',
    type: 'text',
    category: 'texts',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),

  // texts / details
  expandLabel: new PropertyModel({
    order: 900,
    label: 'Expand label',
    type: 'text',
    category: 'texts',
    section: 'details',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  collapseLabel: new PropertyModel({
    order: 1000,
    label: 'Collapse label',
    type: 'text',
    category: 'texts',
    section: 'details',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  expandedEmptyMessage: new PropertyModel({
    order: 1100,
    label: 'Expanded empty message',
    type: 'text',
    category: 'texts',
    section: 'details',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  // Also used by the "Show in details" columns, so it is not gated on expandableRows.
  detailsPanelTitle: new PropertyModel({
    order: 1200,
    label: 'Details panel title',
    type: 'text',
    category: 'texts',
    section: 'details',
    hiddenIf: 'expandedDisplayMode && expandedDisplayMode.value == "inline"',
  }),

  // texts / pagination
  prevLabel: new PropertyModel({
    order: 1300,
    label: 'Prev label',
    type: 'text',
    category: 'texts',
    section: 'pagination',
    hiddenIf: '!paginator || !paginator.value',
  }),
  nextLabel: new PropertyModel({
    order: 1400,
    label: 'Next label',
    type: 'text',
    category: 'texts',
    section: 'pagination',
    hiddenIf: '!paginator || !paginator.value',
  }),

  // texts / actions
  actionsLabel: new PropertyModel({
    order: 1500,
    label: 'Actions label',
    type: 'text',
    category: 'texts',
    section: 'actions',
    hiddenIf:
      '(!rowActions || !rowActions.value || rowActions.value.length == 0) && (!expandedRowActions || !expandedRowActions.value || expandedRowActions.value.length == 0)',
  }),
  showActionsHeaderLabel: new PropertyModel({
    order: 1600,
    label: 'Show actions header label',
    type: 'checkbox',
    category: 'texts',
    section: 'actions',
    hiddenIf:
      '(!rowActions || !rowActions.value || rowActions.value.length == 0) && (!expandedRowActions || !expandedRowActions.value || expandedRowActions.value.length == 0)',
  }),

  // ---------------------------------------------------------------------------
  // dataSet: only bindings, meaning sources, paths and request shape
  //
  // The table binds through the standard element `dataSource` mapper only. The
  // old `tableDataSourceName` picker plus its own `refreshOnChange`/`refreshPaths`
  // pair duplicated what the mapper already offers (source, use-as, react to
  // change, listen fields), so they are no longer configurable. The model still
  // reads `tableDataSourceName` when an older page provides it.
  // ---------------------------------------------------------------------------

  // dataSet / main source
  dataSource: new PropertyModel({
    order: 100,
    label: 'Data source',
    type: 'sourceMapper',
    category: 'dataSet',
    section: 'source',
  }),
  tableItemsPath: new PropertyModel({
    order: 200,
    label: 'Items path (optional)',
    type: 'text',
    category: 'dataSet',
    section: 'source',
  }),

  // dataSet / request
  lazyLoad: new PropertyModel({
    order: 300,
    label: 'Lazy load',
    type: 'checkbox',
    category: 'dataSet',
    section: 'request',
    applyConditions: [
      'tableTotalPath',
      'orderClause',
      'orderDirection',
      'pageSize',
      'dataSource',
      'params',
      'quickSearchParamName',
      'quickSearchCondition',
      'quickSearchCaseMode',
      'detailedSearchCaseMode',
      'searchDebounceMs',
      'loadingLabel',
    ],
  }),
  params: new PropertyModel({
    order: 400,
    label: 'Request params',
    type: 'tableRequestParams',
    category: 'dataSet',
    section: 'request',
    hiddenIf: '!lazyLoad || !lazyLoad.value',
  }),
  tableTotalPath: new PropertyModel({
    order: 500,
    label: 'Total path (lazy)',
    type: 'text',
    category: 'dataSet',
    section: 'request',
    hiddenIf: '!lazyLoad || !lazyLoad.value',
  }),
  orderClause: new PropertyModel({
    order: 600,
    label: 'Order clause',
    type: 'text',
    category: 'dataSet',
    section: 'request',
    hiddenIf: '!lazyLoad || !lazyLoad.value',
  }),
  orderDirection: new PropertyModel({
    order: 700,
    label: 'Order direction',
    type: 'select',
    category: 'dataSet',
    section: 'request',
    hiddenIf: '!lazyLoad || !lazyLoad.value',
    choices: [
      { label: 'ASC', value: 'asc' },
      { label: 'DESC', value: 'desc' },
    ],
  }),

  // dataSet / search request shape
  quickSearchParamName: new PropertyModel({
    order: 800,
    label: 'Quick search param name',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value || !lazyLoad || !lazyLoad.value',
  }),
  quickSearchCondition: new PropertyModel({
    order: 900,
    label: 'Quick search condition',
    type: 'select',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value || !lazyLoad || !lazyLoad.value',
    choices: [
      { label: 'contains (%-%)', value: '%-%' },
      { label: 'not contains (!%-%)', value: '!%-%' },
      { label: 'starts with (%-)', value: '%-' },
      { label: 'ends with (-%)', value: '-%' },
      { label: 'equals (=)', value: '=' },
      { label: 'not equals (!=)', value: '!=' },
    ],
  }),
  quickSearchCaseMode: new PropertyModel({
    order: 1000,
    label: 'Quick search case mode',
    type: 'select',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value || !lazyLoad || !lazyLoad.value',
    choices: [
      { label: 'Case insensitive latin', value: 'caseInsensitiveLatin' },
      { label: 'Case sensitive', value: 'caseSensitive' },
      { label: 'Uppercase', value: 'uppercase' },
      { label: 'Lowercase', value: 'lowercase' },
    ],
  }),
  searchDebounceMs: new PropertyModel({
    order: 1100,
    label: 'Quick search debounce (ms)',
    type: 'number',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value || !lazyLoad || !lazyLoad.value',
  }),
  detailedSearchCaseMode: new PropertyModel({
    order: 1200,
    label: 'Detailed search case mode',
    type: 'select',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showDetailedSearch || !showDetailedSearch.value || !lazyLoad || !lazyLoad.value',
    choices: [
      { label: 'Case insensitive latin', value: 'caseInsensitiveLatin' },
      { label: 'Case sensitive', value: 'caseSensitive' },
      { label: 'Uppercase', value: 'uppercase' },
      { label: 'Lowercase', value: 'lowercase' },
    ],
  }),

  // dataSet / saved filters storage
  savedFiltersDataSourceName: new PropertyModel({
    order: 1300,
    label: 'Saved filters datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf:
      '!enableSavedFilters || !enableSavedFilters.value || !savedFiltersMode || savedFiltersMode.value != "dataSource"',
  }),
  savedFiltersItemsPath: new PropertyModel({
    order: 1400,
    label: 'Saved filters items path',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf:
      '!enableSavedFilters || !enableSavedFilters.value || !savedFiltersMode || savedFiltersMode.value != "dataSource" || !savedFiltersDataSourceName || !savedFiltersDataSourceName.value',
  }),
  saveFilterDataSourceName: new PropertyModel({
    order: 1500,
    label: 'Save filter datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf:
      '!enableSavedFilters || !enableSavedFilters.value || !savedFiltersMode || savedFiltersMode.value != "dataSource"',
  }),
  deleteFilterDataSourceName: new PropertyModel({
    order: 1600,
    label: 'Delete filter datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf:
      '!enableSavedFilters || !enableSavedFilters.value || !savedFiltersMode || savedFiltersMode.value != "dataSource"',
  }),
  savedFilterIdKey: new PropertyModel({
    order: 1700,
    label: 'Saved filter id key',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
  }),
  savedFilterNameKey: new PropertyModel({
    order: 1800,
    label: 'Saved filter name key',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
  }),
  savedFilterDescriptionKey: new PropertyModel({
    order: 1900,
    label: 'Saved filter description key',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
  }),
  savedFilterCodeKey: new PropertyModel({
    order: 2000,
    label: 'Saved filter code key',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
  }),
  savedFilterPayloadKey: new PropertyModel({
    order: 2100,
    label: 'Saved filter payload key',
    type: 'text',
    category: 'dataSet',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
  }),

  // dataSet / column settings storage
  columnSettingsStorageKey: new PropertyModel({
    order: 2200,
    label: 'Column settings storage key',
    type: 'text',
    category: 'dataSet',
    section: 'columnSettings',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !columnSettingsMode || columnSettingsMode.value != "localStorage"',
  }),
  columnSettingsDataSourceName: new PropertyModel({
    order: 2300,
    label: 'Column settings datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'columnSettings',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !columnSettingsMode || columnSettingsMode.value != "dataSource"',
  }),
  columnSettingsDataSourcePath: new PropertyModel({
    order: 2400,
    label: 'Column settings datasource path',
    type: 'text',
    category: 'dataSet',
    section: 'columnSettings',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !columnSettingsMode || columnSettingsMode.value != "dataSource"',
  }),
  saveColumnSettingsDataSourceName: new PropertyModel({
    order: 2500,
    label: 'Save column settings datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'columnSettings',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !columnSettingsMode || columnSettingsMode.value != "dataSource"',
  }),
  resetColumnSettingsDataSourceName: new PropertyModel({
    order: 2600,
    label: 'Reset column settings datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'columnSettings',
    hiddenIf:
      '!showColumnSettings || !showColumnSettings.value || !columnSettingsMode || columnSettingsMode.value != "dataSource"',
  }),

  // dataSet / details source
  expandedItemsPath: new PropertyModel({
    order: 2700,
    label: 'Expanded rows path',
    type: 'text',
    category: 'dataSet',
    section: 'details',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  expandedDataSourceName: new PropertyModel({
    order: 2800,
    label: 'Expanded datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'details',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  expandedDataSourceItemsPath: new PropertyModel({
    order: 2900,
    label: 'Expanded datasource items path',
    type: 'text',
    category: 'dataSet',
    section: 'details',
    hiddenIf:
      '!expandableRows || !expandableRows.value || !expandedDataSourceName || !expandedDataSourceName.value',
  }),

  // dataSet / inline editing target
  inlineEditSaveDataSourceName: new PropertyModel({
    order: 3000,
    label: 'Inline save datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'inlineEdit',
    hiddenIf: '!enableInlineEdit || !enableInlineEdit.value',
  }),

  // dataSet / legacy header dropdown (permanently hidden)
  headerMenuItemsPath: new PropertyModel({
    order: 3100,
    label: 'Header dropdown items path',
    type: 'text',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuDataSourceName: new PropertyModel({
    order: 3200,
    label: 'Header dropdown datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuDataSourceItemsPath: new PropertyModel({
    order: 3300,
    label: 'Header dropdown datasource items path',
    type: 'text',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuLabelKey: new PropertyModel({
    order: 3400,
    label: 'Header dropdown label key',
    type: 'text',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuValueKey: new PropertyModel({
    order: 3500,
    label: 'Header dropdown value key',
    type: 'text',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),

  // ---------------------------------------------------------------------------
  // behavior: what the table can do, not how it looks
  // ---------------------------------------------------------------------------

  // behavior / header controls
  showHeaderControls: new PropertyModel({
    order: 100,
    label: 'Show header controls',
    type: 'checkbox',
    category: 'behavior',
    section: 'headerControls',
    applyConditions: [
      'showQuickSearch',
      'quickSearchOnType',
      'showDetailedSearch',
      'showExport',
      'showColumnSettings',
      'quickSearchPlaceholder',
      'headerTemplate',
      'headerCenterElementsPosition',
      'headerActions',
      'headerActionsPosition',
      'headerActionsDisplayMode',
      'exportFileName',
      'exportAllPageSize',
      'exportUseColumnPicker',
      'enableSavedFilters',
      'flatHeaderSurface',
    ],
  }),
  showQuickSearch: new PropertyModel({
    order: 200,
    label: 'Show quick search',
    type: 'checkbox',
    category: 'behavior',
    section: 'headerControls',
    applyConditions: [
      'quickSearchOnType',
      'quickSearchPlaceholder',
      'quickSearchParamName',
      'quickSearchCondition',
      'quickSearchCaseMode',
      'searchDebounceMs',
    ],
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  quickSearchOnType: new PropertyModel({
    order: 250,
    label: 'Search while typing',
    type: 'checkbox',
    category: 'behavior',
    section: 'headerControls',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showQuickSearch || !showQuickSearch.value',
  }),
  showDetailedSearch: new PropertyModel({
    order: 300,
    label: 'Show detailed search',
    type: 'checkbox',
    category: 'behavior',
    section: 'headerControls',
    applyConditions: ['detailedSearchCaseMode', 'enableSavedFilters'],
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  showColumnSettings: new PropertyModel({
    order: 400,
    label: 'Show column settings',
    type: 'checkbox',
    category: 'behavior',
    section: 'headerControls',
    applyConditions: [
      'columnSettingsMode',
      'columnSettingsStorageKey',
      'columnSettingsDataSourceName',
      'columnSettingsDataSourcePath',
      'saveColumnSettingsDataSourceName',
      'resetColumnSettingsDataSourceName',
      'columnSettingsDialogTitle',
    ],
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  columnSettingsMode: new PropertyModel({
    order: 500,
    label: 'Column settings save mode',
    type: 'select',
    category: 'behavior',
    section: 'headerControls',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showColumnSettings || !showColumnSettings.value',
    choices: [
      { label: 'Disabled', value: 'none' },
      { label: 'Local storage', value: 'localStorage' },
      { label: 'Data source', value: 'dataSource' },
      { label: 'Host application', value: 'host' },
    ],
  }),

  // behavior / export
  showExport: new PropertyModel({
    order: 600,
    label: 'Show export buttons',
    type: 'checkbox',
    category: 'behavior',
    section: 'export',
    applyConditions: ['exportFileName', 'exportAllPageSize', 'exportUseColumnPicker'],
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  exportUseColumnPicker: new PropertyModel({
    order: 700,
    label: 'Export column picker dialog',
    type: 'checkbox',
    category: 'behavior',
    section: 'export',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showExport || !showExport.value',
  }),
  exportFileName: new PropertyModel({
    order: 800,
    label: 'Export file name',
    type: 'text',
    category: 'behavior',
    section: 'export',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showExport || !showExport.value',
  }),
  exportAllPageSize: new PropertyModel({
    order: 900,
    label: 'Export all page size',
    type: 'number',
    category: 'behavior',
    section: 'export',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showExport || !showExport.value',
  }),

  // behavior / saved filters
  enableSavedFilters: new PropertyModel({
    order: 1000,
    label: 'Enable saved filters',
    type: 'checkbox',
    category: 'behavior',
    section: 'savedFilters',
    applyConditions: [
      'savedFiltersMode',
      'savedFiltersDataSourceName',
      'savedFiltersItemsPath',
      'saveFilterDataSourceName',
      'deleteFilterDataSourceName',
      'savedFilterIdKey',
      'savedFilterNameKey',
      'savedFilterDescriptionKey',
      'savedFilterCodeKey',
      'savedFilterPayloadKey',
    ],
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !showDetailedSearch || !showDetailedSearch.value',
  }),
  savedFiltersMode: new PropertyModel({
    order: 1100,
    label: 'Saved filters mode',
    type: 'select',
    category: 'behavior',
    section: 'savedFilters',
    hiddenIf: '!enableSavedFilters || !enableSavedFilters.value',
    choices: [
      { label: 'Local storage', value: 'localStorage' },
      { label: 'Data source', value: 'dataSource' },
      { label: 'Host application', value: 'host' },
    ],
  }),

  // behavior / selection
  enableSelection: new PropertyModel({
    order: 1200,
    label: 'Enable multi select',
    type: 'checkbox',
    category: 'behavior',
    section: 'selection',
    applyConditions: [
      'selectionKey',
      'autoSelectCondition',
      'selectionItemTemplate',
      'selectionActions',
      'selectionActionsLabel',
      'selectAllLabel',
      'selectLabel',
      'selectRowLabel',
    ],
  }),
  selectionKey: new PropertyModel({
    order: 1300,
    label: 'Selection key path',
    type: 'text',
    category: 'behavior',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
  autoSelectCondition: new PropertyModel({
    order: 1400,
    label: 'Auto select if',
    type: 'text',
    category: 'behavior',
    section: 'selection',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),

  // behavior / details
  expandableRows: new PropertyModel({
    order: 1500,
    label: 'Expandable rows',
    type: 'checkbox',
    category: 'behavior',
    section: 'details',
    // Only the nested-table properties are still gated behind this switch.
    applyConditions: [
      'expandedItemsPath',
      'expandedDataSourceName',
      'expandedDataSourceItemsPath',
      'expandedTemplate',
      'expandedEmptyMessage',
      'expandedColumnsConfig',
      'expandedRowActions',
      'expandLabel',
      'collapseLabel',
    ],
  }),
  // The runtime opens the details view when rows are expandable OR when any column is
  // marked "Show in details", so these stay reachable in both cases.
  expandedDisplayMode: new PropertyModel({
    order: 1600,
    label: 'Expanded display mode',
    type: 'select',
    category: 'behavior',
    section: 'details',
    applyConditions: ['detailsPanelTitle'],
    choices: [
      { label: 'Side panel', value: 'sidePanel' },
      { label: 'Inline row', value: 'inline' },
    ],
  }),
  rowClickOpensDetails: new PropertyModel({
    order: 1700,
    label: 'Open details on row click',
    type: 'checkbox',
    category: 'behavior',
    section: 'details',
  }),
  showExpandChevron: new PropertyModel({
    order: 1800,
    label: 'Show expand chevron in first column',
    type: 'checkbox',
    category: 'behavior',
    section: 'details',
    applyConditions: ['alwaysShowExpandChevron'],
  }),
  alwaysShowExpandChevron: new PropertyModel({
    order: 1900,
    label: 'Always show expand chevron',
    type: 'checkbox',
    category: 'behavior',
    section: 'details',
    hiddenIf: '!showExpandChevron || !showExpandChevron.value',
  }),

  // behavior / inline editing
  enableInlineEdit: new PropertyModel({
    order: 2000,
    label: 'Enable inline edit',
    type: 'checkbox',
    category: 'behavior',
    section: 'inlineEdit',
    applyConditions: [
      'inlineEditStartMode',
      'inlineEditSaveDataSourceName',
      'inlineEditCancelOnReload',
    ],
  }),
  inlineEditStartMode: new PropertyModel({
    order: 2100,
    label: 'Inline edit start mode',
    type: 'select',
    category: 'behavior',
    section: 'inlineEdit',
    hiddenIf: '!enableInlineEdit || !enableInlineEdit.value',
    choices: [
      { label: 'Action button', value: 'action' },
      { label: 'Double click row', value: 'doubleClick' },
    ],
  }),
  inlineEditCancelOnReload: new PropertyModel({
    order: 2200,
    label: 'Cancel edit on reload',
    type: 'checkbox',
    category: 'behavior',
    section: 'inlineEdit',
    hiddenIf: '!enableInlineEdit || !enableInlineEdit.value',
  }),

  // behavior / pagination
  paginator: new PropertyModel({
    order: 2300,
    label: 'Paginator',
    type: 'checkbox',
    category: 'behavior',
    section: 'pagination',
    applyConditions: [
      'pageSize',
      'showPageSizeSelector',
      'pageSizeOptions',
      'paginatorStyle',
      'paginatorVariant',
      'paginatorAlign',
      'paginatorMaxButtons',
      'prevLabel',
      'nextLabel',
      'flatFooterSurface',
    ],
  }),
  pageSize: new PropertyModel({
    order: 2400,
    label: 'Page size',
    type: 'number',
    category: 'behavior',
    section: 'pagination',
    hiddenIf: '(!paginator || !paginator.value) && (!lazyLoad || !lazyLoad.value)',
  }),
  showPageSizeSelector: new PropertyModel({
    order: 2500,
    label: 'Show page size selector',
    type: 'checkbox',
    category: 'behavior',
    section: 'pagination',
    hiddenIf: '!paginator || !paginator.value',
    applyConditions: ['pageSizeOptions'],
  }),
  pageSizeOptions: new PropertyModel({
    order: 2600,
    label: 'Page size options',
    type: 'text',
    category: 'behavior',
    section: 'pagination',
    hiddenIf:
      '!paginator || !paginator.value || !showPageSizeSelector || !showPageSizeSelector.value',
  }),

  // behavior / performance
  virtualScroll: new PropertyModel({
    order: 2700,
    label: 'Virtual scroll',
    type: 'checkbox',
    category: 'behavior',
    section: 'performance',
    applyConditions: [
      'virtualScrollViewportHeight',
      'virtualScrollRowHeight',
      'virtualScrollBuffer',
    ],
  }),
  virtualScrollViewportHeight: new PropertyModel({
    order: 2800,
    label: 'Virtual scroll viewport height',
    type: 'number',
    category: 'behavior',
    section: 'performance',
    hiddenIf: '!virtualScroll || !virtualScroll.value',
  }),
  virtualScrollRowHeight: new PropertyModel({
    order: 2900,
    label: 'Virtual row height',
    type: 'number',
    category: 'behavior',
    section: 'performance',
    hiddenIf: '!virtualScroll || !virtualScroll.value',
  }),
  virtualScrollBuffer: new PropertyModel({
    order: 3000,
    label: 'Virtual buffer rows',
    type: 'number',
    category: 'behavior',
    section: 'performance',
    hiddenIf: '!virtualScroll || !virtualScroll.value',
  }),

  // behavior / legacy header dropdown (permanently hidden)
  headerMenuEnabled: new PropertyModel({
    order: 3100,
    label: 'Header dropdown',
    type: 'checkbox',
    category: 'behavior',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuPlaceholder: new PropertyModel({
    order: 3200,
    label: 'Header dropdown placeholder',
    type: 'text',
    category: 'behavior',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  headerMenuOptions: new PropertyModel({
    order: 3300,
    label: 'Header dropdown static options',
    type: 'options',
    category: 'behavior',
    section: 'advanced',
    hiddenIf: 'true',
  }),

  // ---------------------------------------------------------------------------
  // columns
  // ---------------------------------------------------------------------------
  columnsConfig: new PropertyModel({
    order: 100,
    label: 'Columns',
    type: 'tableColumns',
    category: 'columns',
    section: 'columns',
  }),
  expandedColumnsConfig: new PropertyModel({
    order: 200,
    label: 'Expanded columns',
    type: 'tableColumns',
    category: 'columns',
    section: 'columns',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),

  // ---------------------------------------------------------------------------
  // restrictions
  // ---------------------------------------------------------------------------
  hidden: reusableProperties.hidden(100, { section: 'state' }),

  // ---------------------------------------------------------------------------
  // logic
  // ---------------------------------------------------------------------------
  visibleIf: reusableProperties.visibleIf(100, { section: 'logicVisibility' }),

  // ---------------------------------------------------------------------------
  // events: the handler lists, each followed by the settings that only affect it
  // ---------------------------------------------------------------------------
  rowActions: new PropertyModel({
    order: 100,
    label: 'Row actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
    actionsRenderAsControls: true,
    applyConditions: ['rowActionVisibilityPath', 'rowActionsDisplayMode', 'actionsLabel'],
  }),
  rowActionVisibilityPath: new PropertyModel({
    order: 200,
    label: 'Row action visibility path',
    type: 'text',
    category: 'events',
    section: 'actions',
    hiddenIf: '!rowActions || !rowActions.value || rowActions.value.length == 0',
  }),
  rowClickActions: new PropertyModel({
    order: 300,
    label: 'Row click actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
  }),
  rowExpandActions: new PropertyModel({
    order: 400,
    label: 'Row expand actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  expandedRowActions: new PropertyModel({
    order: 500,
    label: 'Expanded row actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
    actionsRenderAsControls: true,
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  selectionActions: new PropertyModel({
    order: 600,
    label: 'Selection actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
    actionsRenderAsControls: true,
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
  headerActions: new PropertyModel({
    order: 700,
    label: 'Header actions',
    type: 'eventActions',
    category: 'events',
    section: 'actions',
    actionsRenderAsControls: true,
    applyConditions: ['headerActionsPosition', 'headerActionsDisplayMode'],
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  headerMenuActions: new PropertyModel({
    order: 800,
    label: 'Header dropdown actions',
    type: 'eventActions',
    category: 'events',
    section: 'advanced',
    actionsRenderAsControls: true,
    hiddenIf: 'true',
  }),

  // ---------------------------------------------------------------------------
  // design: appearance only
  // ---------------------------------------------------------------------------

  // design / layout
  width: reusableProperties.width(100, { section: 'layout' }),
  tabletWidth: reusableProperties.tabletWidth(200, { section: 'layout' }),
  mobileWidth: reusableProperties.mobileWidth(300, { section: 'layout' }),
  responsiveMode: new PropertyModel({
    order: 400,
    label: 'Responsive mode',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Auto', value: 'auto' },
      { label: 'Stack on mobile', value: 'stack' },
    ],
  }),
  stickyHeader: new PropertyModel({
    order: 500,
    label: 'Sticky header',
    type: 'checkbox',
    category: 'design',
    section: 'layout',
  }),

  // design / surface
  flatHeaderSurface: new PropertyModel({
    order: 600,
    label: 'Flat header surface',
    type: 'checkbox',
    category: 'design',
    section: 'surface',
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  flatFooterSurface: new PropertyModel({
    order: 700,
    label: 'Flat footer surface',
    type: 'checkbox',
    category: 'design',
    section: 'surface',
    hiddenIf: '!paginator || !paginator.value',
  }),

  // design / appearance
  tableStyle: new PropertyModel({
    order: 800,
    label: 'Table style',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Default', value: 'default' },
      { label: 'Grid', value: 'grid' },
      { label: 'Striped', value: 'striped' },
    ],
  }),
  rowHover: new PropertyModel({
    order: 900,
    label: 'Row hover',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),

  // design / header display
  headerCenterElementsPosition: new PropertyModel({
    order: 1000,
    label: 'Header added elements position',
    type: 'select',
    category: 'design',
    section: 'headerDisplay',
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Center', value: 'center' },
      { label: 'Right', value: 'right' },
    ],
  }),
  headerActionsPosition: new PropertyModel({
    order: 1100,
    label: 'Header actions position',
    type: 'select',
    category: 'design',
    section: 'headerDisplay',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !headerActions || !headerActions.value || headerActions.value.length == 0',
    choices: [
      { label: 'Left', value: 'start' },
      { label: 'Center', value: 'center' },
      { label: 'Right', value: 'end' },
    ],
  }),
  headerActionsDisplayMode: new PropertyModel({
    order: 1200,
    label: 'Header actions display',
    type: 'select',
    category: 'design',
    section: 'headerDisplay',
    hiddenIf:
      '!showHeaderControls || !showHeaderControls.value || !headerActions || !headerActions.value || headerActions.value.length == 0',
    choices: [
      { label: 'Buttons', value: 'buttons' },
      { label: 'Dropdown', value: 'dropdown' },
    ],
  }),

  // design / row actions display
  rowActionsDisplayMode: new PropertyModel({
    order: 1300,
    label: 'Row actions display',
    type: 'select',
    category: 'design',
    section: 'rowDisplay',
    applyConditions: ['rowActionsDropdownButtonStyle'],
    hiddenIf: '!rowActions || !rowActions.value || rowActions.value.length == 0',
    choices: [
      { label: 'Dropdown menu', value: 'dropdown' },
      { label: 'Icon buttons', value: 'iconButtons' },
      { label: 'Buttons (icon + text)', value: 'buttons' },
    ],
  }),
  rowActionsDropdownButtonStyle: new PropertyModel({
    order: 1400,
    label: 'Row actions dropdown button style',
    type: 'select',
    category: 'design',
    section: 'rowDisplay',
    hiddenIf:
      "!rowActions || !rowActions.value || rowActions.value.length == 0 || !rowActionsDisplayMode || rowActionsDisplayMode.value != 'dropdown'",
    choices: [
      { label: 'Borderless', value: 'borderless' },
      { label: 'Default', value: 'default' },
    ],
  }),

  // design / paginator display
  paginatorStyle: new PropertyModel({
    order: 1500,
    label: 'Paginator style',
    type: 'select',
    category: 'design',
    section: 'paginatorDisplay',
    hiddenIf: '!paginator || !paginator.value',
    choices: [
      { label: 'Default', value: 'default' },
      { label: 'Compact', value: 'compact' },
      { label: 'Segmented', value: 'segmented' },
    ],
  }),
  paginatorVariant: new PropertyModel({
    order: 1600,
    label: 'Paginator variant',
    type: 'select',
    category: 'design',
    section: 'paginatorDisplay',
    applyConditions: ['paginatorMaxButtons'],
    hiddenIf: '!paginator || !paginator.value',
    choices: [
      { label: 'Full (first/prev/numbers/next/last)', value: 'full' },
      { label: 'Pager (prev/numbers/next)', value: 'pager' },
      { label: 'Numbers only', value: 'numbers' },
      { label: 'Simple (prev/next)', value: 'simple' },
    ],
  }),
  paginatorAlign: new PropertyModel({
    order: 1700,
    label: 'Paginator align',
    type: 'select',
    category: 'design',
    section: 'paginatorDisplay',
    hiddenIf: '!paginator || !paginator.value',
    choices: [
      { label: 'End', value: 'end' },
      { label: 'Center', value: 'center' },
      { label: 'Start', value: 'start' },
    ],
  }),
  paginatorMaxButtons: new PropertyModel({
    order: 1800,
    label: 'Paginator max buttons',
    type: 'number',
    category: 'design',
    section: 'paginatorDisplay',
    hiddenIf: "!paginator || !paginator.value || paginatorVariant.value == 'simple'",
  }),

  // design / templates
  headerTemplate: new PropertyModel({
    order: 1900,
    label: 'Header center template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
    hiddenIf: '!showHeaderControls || !showHeaderControls.value',
  }),
  rowTemplateName: createTemplatesLibraryProperty({
    order: 2000,
    label: 'Row template ref',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  rowTemplate: new PropertyModel({
    order: 2100,
    label: 'Row template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
  }),
  expandedTemplate: new PropertyModel({
    order: 2200,
    label: 'Expanded content template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
    hiddenIf: '!expandableRows || !expandableRows.value',
  }),
  selectionItemTemplate: new PropertyModel({
    order: 2300,
    label: 'Selected item template',
    type: 'textarea',
    category: 'design',
    section: 'templates',
    hiddenIf: '!enableSelection || !enableSelection.value',
  }),
};
