import { toTestIdToken } from '../../utils/element-test-id';
import {
  createTableColumnFocusPayload,
  resolveTableColumnIdentity,
  TableColumnFocusPayload as TableColumnFocusPayloadOf,
} from '../../utils/table-column-focus';
import { CommonModule } from '@angular/common';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { FormsModule } from '@angular/forms';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { firstValueFrom, Subscription } from 'rxjs';
import { cloneDeep, get, isEqual, set } from 'lodash-es';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import {
  ITableColumnConfig,
  ITableCustomParam,
  ITableExtendedParam,
  ITableRequestParamTuple,
  ITableRequestPayload,
  ITableRowActionConfig,
  TableColumnCellActionsDisplayMode,
  TableColumnType,
  TableFilterControlType,
  TableInlineEditorType,
  TableInlineEditStartMode,
  ITableStatusRule,
  TableStatusTone,
} from '../../interfaces/element/table.interface';
import { TableModel } from '../../models/elements/table.model';
import { DataService } from '../../services/data.service';
import { DataSourceService } from '../../services/data-source.service';
import { LocaleFormatService } from '../../services/locale-format.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { createUuid } from '../../utils/create-uuid';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { ElementFocusService } from '../../services/element-focus.service';
import { StateService } from '../../services/state.service';
import { StructureService } from '../../services/structure.service';
import { ExpressionService } from '../../services/expression.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { cloneValue } from '../../utils/value-utils';
import { NvbSelect } from '../../components/nvb-select/nvb-select';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { RuntimeLazyElementOutlet } from '../../../runtime/components/runtime-lazy-element-outlet/runtime-lazy-element-outlet';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { ElementTypesEnum } from '../../enums/element-types.enum';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import {
  INgxViewBuilderTableSavedFilter,
  INgxViewBuilderTableFiltersEvent,
  INgxViewBuilderTableSavedFiltersEvent,
  INgxViewBuilderTableColumnSetting,
  INgxViewBuilderTableSettingsEvent,
  INgxViewBuilderDataSourceReloadedEvent,
  NgxViewBuilderApiService,
} from '../../services/ngx-view-builder-api.service';
import { IValueMutationEvent } from '../../interfaces/event.interface';
import { IElementDataSource } from '../../interfaces/structure.interface';
import { ModelService } from '../../services/model.service';
import { RendererService } from '../../services/renderer.service';
import { resolveEffectiveLockState } from '../../utils/parent-interaction-state';
import {
  IElementRowContext,
  resolveElementRowContext,
  setElementRowContext,
} from '../../utils/element-row-context';
import { ELEMENT_ROW_SCOPE_PATH_KEY } from '../../utils/row-scope';
import { buildXlsx, XlsxCellValue, XlsxDateTime } from '../../utils/xlsx-writer';
import { resolveFixedViewport } from '../../utils/fixed-viewport';

type SortDirection = 'asc' | 'desc' | '';

/** Where a hosted cell element is rendered: a table cell or a details-panel item. */
type TableCellElementScope = 'cell' | 'detail';

type TableColumnFocusPayload = TableColumnFocusPayloadOf<TableModel>;

interface ITableStatusBadge {
  label: string;

  tone: TableStatusTone;

  icon: string | null;

  rounded: boolean;
}

interface ITableHeaderMenuOption {
  label: string;

  value: string;

  item: Record<string, unknown>;
}

interface ITableHeaderActionDropdownOption {
  value: string;

  label: string;

  action: ITableRowActionConfig;
}

interface ITableHeaderCenterDropIntent {
  accepted: boolean;

  type: string | null;

  existingElementName: string | null;

  sourceModel: Record<string, unknown> | null;
}

interface ITableHeaderCenterAddOption {
  type: string;

  labelKey: string;

  fallbackLabel: string;
}

interface ITableExpandedRowPanelContext {
  key: string;

  row: Record<string, unknown>;

  rowIndex: number;
}

type TableExportScope = 'current' | 'all' | 'selected';

type TableExportFormat = 'excel' | 'csv' | 'pdf';

const EXPORT_FORMAT_STORAGE_KEY = 'nvb-table-export-format';

type TableSearchOperator = '%-%' | '!%-%' | '%-' | '-%' | '=' | '!=' | '>' | '>=' | '<' | '<=';

interface ITableSearchOperatorOption {
  value: TableSearchOperator;

  label: string;
}

interface ITableDetailedFilterOption {
  label: string;

  value: string;
}

interface ITableDetailedFilter {
  id: string;

  key: string;

  operator: TableSearchOperator;

  value: unknown;

  type: TableColumnType;

  controlType: TableFilterControlType;

  options: ITableDetailedFilterOption[];

  column?: ITableColumnConfig;
}

interface ITableDetailedDateDay {
  key: string;

  iso: string;

  day: number;

  outsideMonth: boolean;

  isToday: boolean;

  isSelected: boolean;
}

interface ITableSavedFilterEntry {
  id: string;

  name: string;

  description: string;

  code: string;

  filters: ITableDetailedFilter[];
}

interface ITableColumnSettingsRow extends INgxViewBuilderTableColumnSetting {
  width?: string;
}

interface ITableRenderedRow {
  row: Record<string, unknown>;

  visibleIndex: number;
}

interface ITableInlineEditorOption {
  label: string;

  rawValue: unknown;
}

const TABLE_SEARCH_OPERATORS: Record<
  'text' | 'number' | 'date' | 'boolean',
  ITableSearchOperatorOption[]
> = {
  text: [
    { value: '%-%', label: 'table.search.op.contains' },
    { value: '!%-%', label: 'table.search.op.notContains' },
    { value: '%-', label: 'table.search.op.startsWith' },
    { value: '-%', label: 'table.search.op.endsWith' },
    { value: '=', label: 'table.search.op.equals' },
    { value: '!=', label: 'table.search.op.notEquals' },
  ],
  number: [
    { value: '=', label: 'table.search.op.equals' },
    { value: '!=', label: 'table.search.op.notEquals' },
    { value: '>', label: 'table.search.op.greaterThan' },
    { value: '>=', label: 'table.search.op.greaterOrEqual' },
    { value: '<', label: 'table.search.op.lessThan' },
    { value: '<=', label: 'table.search.op.lessOrEqual' },
  ],
  date: [
    { value: '=', label: 'table.search.op.equals' },
    { value: '!=', label: 'table.search.op.notEquals' },
    { value: '>', label: 'table.search.op.after' },
    { value: '>=', label: 'table.search.op.onOrAfter' },
    { value: '<', label: 'table.search.op.before' },
    { value: '<=', label: 'table.search.op.onOrBefore' },
  ],
  boolean: [
    { value: '=', label: 'table.search.op.equals' },
    { value: '!=', label: 'table.search.op.notEquals' },
  ],
};

const TABLE_HEADER_CENTER_ALLOWED_TYPES_ORDER: string[] = [
  ElementTypesEnum.BUTTON,
  ElementTypesEnum.SELECT,
  ElementTypesEnum.AUTOCOMPLETE,
  ElementTypesEnum.MULTI_SELECT,
  ElementTypesEnum.TEXT,
  ElementTypesEnum.NUMBER,
  ElementTypesEnum.RADIO,
  ElementTypesEnum.CHECKBOX,
  ElementTypesEnum.SINGLE_CHECKBOX,
  ElementTypesEnum.TOGGLE_SWITCH,
  ElementTypesEnum.DATEPICKER,
];

const TABLE_HEADER_CENTER_ALLOWED_TYPES = new Set<string>(TABLE_HEADER_CENTER_ALLOWED_TYPES_ORDER);

const TABLE_HEADER_CENTER_LABELS: Record<string, string> = {
  [ElementTypesEnum.BUTTON]: 'Button',
  [ElementTypesEnum.SELECT]: 'Select',
  [ElementTypesEnum.AUTOCOMPLETE]: 'Autocomplete',
  [ElementTypesEnum.MULTI_SELECT]: 'Multi-select',
  [ElementTypesEnum.TEXT]: 'Text input',
  [ElementTypesEnum.NUMBER]: 'Number input',
  [ElementTypesEnum.RADIO]: 'Radio',
  [ElementTypesEnum.CHECKBOX]: 'Checkbox',
  [ElementTypesEnum.SINGLE_CHECKBOX]: 'Single checkbox',
  [ElementTypesEnum.TOGGLE_SWITCH]: 'Toggle switch',
  [ElementTypesEnum.DATEPICKER]: 'Date picker',
};

const TABLE_HEADER_CENTER_COPY_ONLY_TYPES = new Set<string>([ElementTypesEnum.DIALOG]);

/**
 * Cell element types that only display a value. A click on one of these is a
 * click on the row - see `isDisplayOnlyCellElement()`.
 */
const TABLE_DISPLAY_ONLY_CELL_ELEMENT_TYPES = new Set<string>(
  [
    ElementTypesEnum.BADGE,
    ElementTypesEnum.STATS_CARD,
    ElementTypesEnum.MESSAGE_CARD,
    ElementTypesEnum.CUSTOM_HTML,
    ElementTypesEnum.HTML_SNIPPET,
    ElementTypesEnum.RICH_TEXT_VIEWER,
    ElementTypesEnum.PROGRESS_BAR,
    ElementTypesEnum.IMAGE,
    ElementTypesEnum.ICON,
    ElementTypesEnum.AVATAR,
    ElementTypesEnum.DIVIDER,
    ElementTypesEnum.SPACER,
    ElementTypesEnum.PAGE_TITLE,
  ].map((type) => String(type).toLowerCase()),
);

import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

@Component({
  selector: 'table-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [DynamicTextPipe, NvbTemplateHtmlPipe, 
    NvbSelect,
    NvbIcon,
    CommonModule,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    FormsModule,
    ElementWrapper,
    UiTranslatePipe,
    RuntimeLazyElementOutlet,
    NvbStyleOutlet,
  ],
  templateUrl: './table-element.html',
  styleUrl: './table-element.scss',
})
export class TableElement implements OnInit, OnDestroy {
  model = input.required<TableModel>();

  readonly templateScopeId = `nvb-table-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  tableShellRef = viewChild<ElementRef<HTMLElement>>('tableShellRef');

  stickyHeaderRef = viewChild<ElementRef<HTMLElement>>('stickyHeaderRef');

  tableScrollerRef = viewChild<ElementRef<HTMLElement>>('tableScrollerRef');

  mainHeaderRowRef = viewChild<ElementRef<HTMLTableRowElement>>('mainHeaderRowRef');

  stickyHeaderOffset = signal<number>(0);

  stickyHeaderPinned = signal<boolean>(false);

  stickyHeaderScrollLeft = signal<number>(0);

  stickyHeaderTableWidth = signal<number>(0);

  stickyHeaderCellWidths = signal<number[]>([]);

  stickyHeaderEnabled = computed<boolean>(() =>
    this.coerceBooleanValue(this.model()?.stickyHeader),
  );

  stickyHeaderActiveOffset = computed<number>(() =>
    this.stickyHeaderEnabled() && this.stickyHeaderPinned() ? this.stickyHeaderOffset() : 0,
  );

  stickyHeaderCloneVisible = computed<boolean>(() => {
    if (!this.stickyHeaderEnabled() || !this.stickyHeaderPinned() || this.virtualScrollEnabled()) {
      return false;
    }
    return this.stickyHeaderCellWidths().some((width) => Number.isFinite(width) && width > 0);
  });

  private stickyHeaderResizeObserver: ResizeObserver | null = null;

  private stickyHeaderSyncFrame: number | null = null;

  private readonly stickyHeaderGlobalScrollHandler = () => {
    this.scheduleStickyHeaderSync();
  };

  private readonly stickyHeaderObserverEffect = effect(() => {
    const headerElement = this.stickyHeaderRef()?.nativeElement ?? null;
    const headerRowElement = this.mainHeaderRowRef()?.nativeElement ?? null;
    const scrollerElement = this.tableScrollerRef()?.nativeElement ?? null;
    const stickyEnabled = this.stickyHeaderEnabled();
    this.syncStickyHeaderObserver(
      stickyEnabled ? headerElement : null,
      stickyEnabled ? headerRowElement : null,
      stickyEnabled ? scrollerElement : null,
    );
  });

  loading = signal<boolean>(false);

  initialLoadCompleted = signal<boolean>(false);

  showLoadingOverlay = signal<boolean>(false);

  private skeletonVisible = signal<boolean>(false);

  rows = signal<Record<string, unknown>[]>([]);

  visibleRows = signal<Record<string, unknown>[]>([]);

  showInitialSkeleton = computed<boolean>(() => this.skeletonVisible());

  initialSkeletonRows = computed<number[]>(() => {
    const count = this.resolveInitialSkeletonRowCount();
    return Array.from({ length: count }, (_, index) => index);
  });

  totalRecords = signal<number>(0);

  pageIndex = signal<number>(0);

  sortField = signal<string>('');

  sortDirection = signal<SortDirection>('');

  openActionMenuRow = signal<number | null>(null);
  rowActionMenuPosition = signal<'bottom' | 'top'>('bottom');
  rowActionMenuStyle = signal<Record<string, string>>({});

  openSelectionActionMenu = signal<boolean>(false);
  selectionActionMenuPosition = signal<'bottom' | 'top'>('bottom');
  selectionActionMenuStyle = signal<Record<string, string>>({});

  selectedRowKeys = signal<string[]>([]);

  expandedRowKeys = signal<string[]>([]);

  virtualScrollStartIndex = signal<number>(0);

  virtualScrollEndIndex = signal<number>(0);

  expandedDataRows = signal<Record<string, unknown>[]>([]);

  expandedDataRowsKey = signal<string | null>(null);

  expandedDataRowsLoading = signal<boolean>(false);

  expandedDataRowsError = signal<string>('');

  activeRowKey = signal<string | null>(null);

  /** Last row the user clicked, so `selectedRow` works without a selection column. */
  clickedRowKey = signal<string | null>(null);

  /** The search the rows are filtered by. Changes only when a search is applied. */
  quickSearchTerm = signal<string>('');

  /** What is typed in the quick search box, applied by the search button or Enter. */
  quickSearchDraft = signal<string>('');

  showDetailedSearchPanel = signal<boolean>(false);

  detailedFilters = signal<ITableDetailedFilter[]>([]);

  openDetailedFilterMultiSelectId = signal<string | null>(null);

  openDetailedFilterDatePickerId = signal<string | null>(null);

  detailedFilterDateViewMonth = signal<Date>(new Date());

  exportScope = signal<TableExportScope>('current');

  openExportMenu = signal<boolean>(false);

  headerCenterAddMenuOpen = signal<boolean>(false);

  /** Where the add-element menu floats: fixed to the viewport, so no tab or panel clips it. */
  headerAddMenuPosition = signal<{ top: number; left: number; maxHeight: number } | null>(null);

  exportMenuPosition = signal<'bottom' | 'top'>('bottom');
  exportMenuStyle = signal<Record<string, string>>({});

  openExportDialog = signal<boolean>(false);

  exportSelectedColumnKeys = signal<string[]>([]);

  exportBusy = signal<boolean>(false);

  /** Last used format is remembered per browser; Excel is what most people want first. */
  exportFormat = signal<TableExportFormat>('excel');

  exportFileNameDraft = signal<string>('');

  readonly exportFormatOptions: Array<{
    value: TableExportFormat;
    icon: string;
    labelKey: string;
    label: string;
    hintKey: string;
    hint: string;
    extension: string;
  }> = [
    {
      value: 'excel',
      icon: 'table_view',
      labelKey: 'table.export.format.excel',
      label: 'Excel',
      hintKey: 'table.export.format.excel.hint',
      hint: 'Excel, Numbers, Google Sheets',
      extension: 'xlsx',
    },
    {
      value: 'csv',
      icon: 'description',
      labelKey: 'table.export.format.csv',
      label: 'CSV',
      hintKey: 'table.export.format.csv.hint',
      hint: 'Plain text, for imports',
      extension: 'csv',
    },
    {
      value: 'pdf',
      icon: 'picture_as_pdf',
      labelKey: 'table.export.format.pdf',
      label: 'PDF',
      hintKey: 'table.export.format.pdf.hint',
      hint: 'Print-ready document',
      extension: 'pdf',
    },
  ];

  headerActionDropdownValue = signal<string>('');

  headerMenuValue = signal<string>('');

  headerMenuDataSourceOptions = signal<Record<string, unknown>[]>([]);

  headerMenuDataSourceLoading = signal<boolean>(false);

  openSavedFiltersDialog = signal<boolean>(false);

  savedFilterDialogTab = signal<'create' | 'list'>('create');

  savedFilterName = signal<string>('');

  savedFilterDescription = signal<string>('');

  savedFilterCode = signal<string>('');

  savedFilters = signal<ITableSavedFilterEntry[]>([]);

  savedFiltersLoading = signal<boolean>(false);

  savedFilterBusy = signal<boolean>(false);

  openColumnSettingsDialog = signal<boolean>(false);

  columnSettingsState = signal<ITableColumnSettingsRow[]>([]);

  columnSettingsDraft = signal<ITableColumnSettingsRow[]>([]);

  configVersion = signal<number>(0);

  readonly columnSettingsWidthMin = 120;

  readonly columnSettingsWidthMax = 720;

  readonly columnSettingsWidthStep = 10;

  readonly columnSettingsWidthDefault = 240;

  editingRowKey = signal<string | null>(null);

  editingRowDraft = signal<Record<string, unknown> | null>(null);

  editingOriginalRow = signal<Record<string, unknown> | null>(null);

  editingRowSaving = signal<boolean>(false);

  pageSizeOverride = signal<number | null>(null);

  pageSize = computed<number>(() => {
    this.configVersion();
    const override = this.pageSizeOverride();
    const value = Number(override ?? this.model()?.pageSize ?? 10);
    if (!Number.isFinite(value) || value <= 0) {
      return 10;
    }
    return Math.floor(value);
  });

  showPageSizeSelector = computed<boolean>(() => {
    this.configVersion();
    const rawValue = this.model()?.showPageSizeSelector;
    return rawValue === undefined || rawValue === null ? true : this.coerceBooleanValue(rawValue);
  });

  pageSizeOptions = computed<number[]>(() => {
    this.configVersion();
    const options = this.parsePageSizeOptions(this.model()?.pageSizeOptions);
    const currentPageSize = this.pageSize();
    if (!options.includes(currentPageSize)) {
      options.push(currentPageSize);
    }
    return [...new Set(options)].sort((left, right) => left - right);
  });

  tableStyle = computed<'default' | 'grid' | 'striped'>(() => {
    this.configVersion();
    const style = String(this.model()?.tableStyle ?? 'default')
      .trim()
      .toLowerCase();
    if (style === 'grid' || style === 'striped') {
      return style;
    }
    return 'default';
  });

  dataColumns = computed<ITableColumnConfig[]>(() => {
    this.configVersion();
    const isEditorMode = this.isEditor();
    const runtimeData = this.dataService.buildRuntimeContext();
    const selectedKeys = this.selectedRowKeys();
    const loadedRows = this.rows();
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    const settingsMap = new Map(
      this.columnSettingsState().map((setting) => [String(setting.key).trim(), setting]),
    );
    return columns
      .filter((column) => String(column?.key ?? '').trim().length > 0)
      .slice()
      .sort((left, right) => {
        const leftIndex = columns.indexOf(left);
        const rightIndex = columns.indexOf(right);
        // In the builder the columnsConfig order is the authority: a column moved in the
        // properties panel has to show immediately, and saved user settings
        // (columnSettingsState) must not overwrite it, the same as with visible below.
        if (isEditorMode) {
          return leftIndex - rightIndex;
        }
        const leftKey = String(left?.key ?? '').trim();
        const rightKey = String(right?.key ?? '').trim();
        const leftOrder = settingsMap.get(leftKey)?.order ?? leftIndex;
        const rightOrder = settingsMap.get(rightKey)?.order ?? rightIndex;
        return leftOrder - rightOrder;
      })
      .filter((column, columnIndex) => {
        const columnKey = String(column?.key ?? '').trim();
        // `showInTable: false` is the column's own definition, not a user setting -
        // it must hold even when another column bound to the same row field
        // contributed a `visible: true` entry under the shared key.
        if (!isEditorMode && column?.showInTable === false) {
          return false;
        }
        if (!isEditorMode && settingsMap.get(columnKey)?.visible === false) {
          return false;
        }
        return !this.isColumnHiddenByCondition(
          column,
          columnIndex,
          runtimeData,
          loadedRows,
          selectedKeys,
        );
      })
      .map((column) => {
        const columnKey = String(column?.key ?? '').trim();
        const override = settingsMap.get(columnKey);
        return {
          ...column,
          width: override?.width ?? column?.width,
        } as ITableColumnConfig;
      });
  });

  detailColumns = computed<ITableColumnConfig[]>(() => {
    this.configVersion();
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    return columns.filter((column) => {
      const key = String(column?.key ?? '').trim();
      if (!key) {
        return false;
      }
      return Boolean(column?.showInDetails);
    });
  });

  headerControlsEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model()?.showHeaderControls ?? true);
  });

  quickSearchEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.headerControlsEnabled() && Boolean(this.model()?.showQuickSearch ?? true);
  });

  detailedSearchEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.headerControlsEnabled() && Boolean(this.model()?.showDetailedSearch ?? true);
  });

  exportEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.headerControlsEnabled() && Boolean(this.model()?.showExport ?? true);
  });

  columnSettingsEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.headerControlsEnabled() && Boolean(this.model()?.showColumnSettings ?? false);
  });

  columnSettingsMode = computed<'none' | 'localStorage' | 'dataSource' | 'host'>(() => {
    this.configVersion();
    const mode = String(this.model()?.columnSettingsMode ?? 'none')
      .trim()
      .toLowerCase();
    if (mode === 'localstorage') {
      return 'localStorage';
    }
    if (mode === 'datasource') {
      return 'dataSource';
    }
    if (mode === 'host') {
      return 'host';
    }
    return 'none';
  });

  exportUsesColumnPicker = computed<boolean>(() => {
    this.configVersion();
    if (!this.exportEnabled()) {
      return false;
    }
    const configured = this.model()?.exportUseColumnPicker;
    return configured === undefined || configured === null ? true : Boolean(configured);
  });

  exportColumns = computed<ITableColumnConfig[]>(() => {
    this.configVersion();
    const seen = new Set<string>();
    const resolved: ITableColumnConfig[] = [];
    const pushUnique = (column: ITableColumnConfig): void => {
      const key = String(column?.key ?? '').trim();
      if (!key || seen.has(key)) {
        return;
      }
      seen.add(key);
      resolved.push(column);
    };
    this.dataColumns().forEach((column) => pushUnique(column));
    this.detailColumns().forEach((column) => pushUnique(column));
    return resolved;
  });

  selectedExportColumns = computed<ITableColumnConfig[]>(() => {
    const selected = new Set(this.exportSelectedColumnKeys());
    const columns = this.exportColumns();
    if (selected.size === 0) {
      return [];
    }
    return columns.filter((column) => selected.has(String(column?.key ?? '').trim()));
  });

  exportCurrentCount = computed<number>(() => this.visibleRows().length);

  exportAllCount = computed<number>(() => {
    if (this.model().lazyLoad && this.hasDataSource()) {
      return this.totalRecords();
    }
    return this.applySearchFilters(this.rows()).length;
  });

  exportSelectedCount = computed<number>(() =>
    this.selectionEnabled() ? this.resolveSelectionState().selectedRows.length : 0,
  );

  /** Whether "all rows" means all rows or all rows left after search and filters. */
  exportHasFilters = computed<boolean>(
    () => this.quickSearchTerm().trim().length > 0 || this.detailedFilters().length > 0,
  );

  exportRowCount = computed<number>(() => {
    switch (this.exportScope()) {
      case 'selected':
        return this.exportSelectedCount();
      case 'current':
        return this.exportCurrentCount();
      default:
        return this.exportAllCount();
    }
  });

  exportExtension = computed<string>(
    () => this.exportFormatOptions.find((option) => option.value === this.exportFormat())?.extension ?? 'xlsx',
  );

  allExportColumnsSelected = computed<boolean>(() => {
    const columns = this.exportColumns();
    if (columns.length === 0) {
      return false;
    }
    const selected = new Set(this.exportSelectedColumnKeys());
    return columns.every((column) => selected.has(String(column?.key ?? '').trim()));
  });

  savedFiltersEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.detailedSearchEnabled() && Boolean(this.model()?.enableSavedFilters);
  });

  savedFiltersMode = computed<'localStorage' | 'dataSource' | 'host'>(() => {
    this.configVersion();
    const normalized = String(this.model()?.savedFiltersMode ?? 'localStorage')
      .trim()
      .toLowerCase();
    if (normalized === 'datasource') {
      return 'dataSource';
    }
    if (normalized === 'host') {
      return 'host';
    }
    return 'localStorage';
  });

  rowHoverEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.model()?.rowHover !== false;
  });

  flatHeaderSurface = computed<boolean>(() => {
    this.configVersion();
    const value = this.model()?.flatHeaderSurface as unknown;
    if (typeof value === 'string') {
      return value.trim().toLowerCase() !== 'false';
    }
    return value === undefined || value === null ? true : Boolean(value);
  });

  headerActionsPosition = computed<'start' | 'center' | 'end'>(() => {
    this.configVersion();
    const normalized = String(this.model()?.headerActionsPosition ?? 'end')
      .trim()
      .toLowerCase();
    return normalized === 'start' || normalized === 'center' ? normalized : 'end';
  });

  headerActionsDisplayMode = computed<'buttons' | 'dropdown'>(() => {
    this.configVersion();
    return String(this.model()?.headerActionsDisplayMode ?? 'buttons')
      .trim()
      .toLowerCase() === 'dropdown'
      ? 'dropdown'
      : 'buttons';
  });

  headerActionsDropdownTrigger = computed<'blur' | 'change'>(() => {
    this.configVersion();
    return String(this.model()?.headerActionsDropdownTrigger ?? 'blur')
      .trim()
      .toLowerCase() === 'change'
      ? 'change'
      : 'blur';
  });

  flatFooterSurface = computed<boolean>(() => {
    this.configVersion();
    const value = this.model()?.flatFooterSurface as unknown;
    if (typeof value === 'string') {
      return value.trim().toLowerCase() !== 'false';
    }
    return value === undefined || value === null ? true : Boolean(value);
  });

  paginatorAlign = computed<'start' | 'center' | 'end'>(() => {
    this.configVersion();
    const align = String(this.model()?.paginatorAlign ?? 'end')
      .trim()
      .toLowerCase();
    if (align === 'start' || align === 'center') {
      return align;
    }
    return 'end';
  });

  headerActions = computed<ITableRowActionConfig[]>(() => {
    this.configVersion();
    return Array.isArray(this.model()?.headerActions) ? this.model().headerActions : [];
  });

  headerActionDropdownOptions = computed<ITableHeaderActionDropdownOption[]>(() => {
    this.configVersion();
    return this.visibleHeaderActions().map((action, index) => ({
      value: this.resolveHeaderActionDropdownOptionValue(action, index),
      label: this.resolveActionLabel(action),
      action,
    }));
  });

  hasHeaderActions = computed<boolean>(() => this.headerActions().length > 0);

  headerMenuEnabled = computed<boolean>(() => {
    this.configVersion();
    return this.headerControlsEnabled() && Boolean(this.model()?.headerMenuEnabled);
  });

  headerMenuOptions = computed<ITableHeaderMenuOption[]>(() => {
    this.configVersion();
    this.headerMenuValue();
    return this.resolveHeaderMenuOptions();
  });

  hasHeaderMenu = computed<boolean>(
    () => this.headerMenuEnabled() && this.headerMenuOptions().length > 0,
  );

  customHeaderTemplateHtml = computed<string | null>(() => {
    this.configVersion();
    const template = String(this.model()?.headerTemplate ?? '').trim();
    if (!template) {
      return null;
    }
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      quickSearch: this.quickSearchTerm(),
      filters: this.detailedFilters(),
      table: {
        name: String(this.model()?.name ?? '').trim(),
        quickSearch: this.quickSearchTerm(),
        filters: this.detailedFilters(),
        sortField: this.sortField(),
        sortDirection: this.sortDirection(),
        page: this.pageIndex() + 1,
        pageSize: this.pageSize(),
      },
      ...this.buildSelectionRuntimeContext(),
    } as Record<string, unknown>;
    try {
      return this.templateEngineService.renderTemplate(template, runtimeContext);
    } catch {
      return null;
    }
  });

  rowTemplateSource = computed<string>(() => {
    this.configVersion();
    return this.templateEngineService.resolveTemplateContentByName(
      String(this.model()?.rowTemplateName ?? '').trim(),
      String(this.model()?.rowTemplate ?? '').trim(),
    );
  });

  rowTemplateEnabled = computed<boolean>(() => Boolean(this.rowTemplateSource()));

  rowTemplateColspan = computed<number>(() => Math.max(this.dataColumns().length, 1));

  templateCss = computed<string>(() => {
    this.configVersion();
    const seen = new Set<string>();
    const scopedBlocks: string[] = [];
    const scopeSelectors = [
      this.templateScopeSelector,
      '.nvb-table',
      '.nvb-table-detail-panel',
    ];
    this.collectConfiguredTemplateSources().forEach((template) => {
      const normalizedTemplate = String(template ?? '').trim();
      if (!normalizedTemplate || seen.has(normalizedTemplate)) {
        return;
      }
      seen.add(normalizedTemplate);
      scopeSelectors.forEach((selector) => {
        const scopedCss = this.templateEngineService.resolveTemplateCss(
          normalizedTemplate,
          selector,
        );
        const normalizedCss = String(scopedCss ?? '').trim();
        if (!normalizedCss || scopedBlocks.includes(normalizedCss)) {
          return;
        }
        scopedBlocks.push(normalizedCss);
      });
    });
    return scopedBlocks.join('\n\n');
  });

  styleOutletKey = computed<string>(() => {
    this.configVersion();
    const elementName = String(this.model()?.name ?? '').trim();
    return `table:${elementName || this.templateScopeId}:template-css`;
  });

  hasCustomHeaderTemplate = computed<boolean>(() => this.customHeaderTemplateHtml() !== null);

  headerCenterElementNames = computed<string[]>(() => {
    this.configVersion();
    const list = Array.isArray(this.model()?.headerCenterElements)
      ? this.model().headerCenterElements
      : [];
    const seen = new Set<string>();
    const normalized: string[] = [];
    list.forEach((entry) => {
      const value = String(entry ?? '').trim();
      if (!value || seen.has(value)) {
        return;
      }
      seen.add(value);
      normalized.push(value);
    });
    return normalized;
  });

  headerCenterElements = computed<ElementBaseModel[]>(() => {
    this.configVersion();
    return this.headerCenterElementNames()
      .map((name) => this.structureService.getElement(name))
      .filter((model): model is ElementBaseModel => Boolean(model));
  });

  hasHeaderCenterElements = computed<boolean>(() => this.headerCenterElementNames().length > 0);

  showHeaderCenterControls = computed<boolean>(
    () => this.hasHeaderCenterElements() || StateService.isEditor(),
  );

  headerCenterElementsPosition = computed<'left' | 'center' | 'right'>(() => {
    this.configVersion();
    const normalized = String(this.model()?.headerCenterElementsPosition ?? 'center')
      .trim()
      .toLowerCase();
    if (normalized === 'left' || normalized === 'right') {
      return normalized;
    }
    return 'center';
  });

  showHeaderCenterInLeft = computed<boolean>(
    () => this.showHeaderCenterControls() && this.headerCenterElementsPosition() === 'left',
  );

  showHeaderCenterInCenter = computed<boolean>(
    () => this.showHeaderCenterControls() && this.headerCenterElementsPosition() === 'center',
  );

  showHeaderCenterInRight = computed<boolean>(
    () => this.showHeaderCenterControls() && this.headerCenterElementsPosition() === 'right',
  );

  headerCenterAddOptions: ITableHeaderCenterAddOption[] =
    TABLE_HEADER_CENTER_ALLOWED_TYPES_ORDER.map((type) => ({
      type,
      labelKey: `element.${type}`,
      fallbackLabel: TABLE_HEADER_CENTER_LABELS[type] ?? type,
    }));

  showHeaderCenterArea = computed<boolean>(
    () => this.hasCustomHeaderTemplate() || this.showHeaderCenterInCenter(),
  );

  headerCenterDropActive = signal<boolean>(false);

  headerCenterDropAllowed = signal<boolean>(false);

  showToolbar = computed<boolean>(() => {
    if (!this.headerControlsEnabled()) {
      return false;
    }
    return (
      this.quickSearchEnabled() ||
      this.detailedSearchEnabled() ||
      this.exportEnabled() ||
      this.columnSettingsEnabled() ||
      this.hasCustomHeaderTemplate() ||
      this.hasHeaderCenterElements() ||
      StateService.isEditor()
    );
  });

  hasRowActions = computed<boolean>(() => {
    this.configVersion();
    const actions = Array.isArray(this.model()?.rowActions) ? this.model().rowActions : [];
    return actions.length > 0 || (this.inlineEditEnabled() && this.hasInlineEditableColumns());
  });

  virtualScrollEnabled = computed<boolean>(() => {
    this.configVersion();
    return (
      Boolean(this.model()?.virtualScroll) &&
      !this.showInitialSkeleton() &&
      !this.expandedUsesInline()
    );
  });

  virtualScrollViewportHeight = computed<number>(() => {
    this.configVersion();
    const value = Number(this.model()?.virtualScrollViewportHeight ?? 420);
    if (!Number.isFinite(value) || value < 160) {
      return 420;
    }
    return Math.floor(value);
  });

  virtualScrollRowHeight = computed<number>(() => {
    this.configVersion();
    const value = Number(this.model()?.virtualScrollRowHeight ?? 52);
    if (!Number.isFinite(value) || value < 24) {
      return 52;
    }
    return Math.floor(value);
  });

  virtualScrollBuffer = computed<number>(() => {
    this.configVersion();
    const value = Number(this.model()?.virtualScrollBuffer ?? 6);
    if (!Number.isFinite(value) || value < 1) {
      return 6;
    }
    return Math.floor(value);
  });

  renderedRows = computed<ITableRenderedRow[]>(() => {
    const rows = this.visibleRows();
    if (!this.virtualScrollEnabled()) {
      return rows.map((row, visibleIndex) => ({ row, visibleIndex }));
    }
    const start = Math.max(0, this.virtualScrollStartIndex());
    const end = Math.max(start, Math.min(rows.length, this.virtualScrollEndIndex()));
    if (rows.length > 0 && end <= start) {
      const fallbackCount =
        Math.ceil(this.virtualScrollViewportHeight() / this.virtualScrollRowHeight()) +
        this.virtualScrollBuffer() * 2;
      return rows
        .slice(0, Math.min(rows.length, Math.max(1, fallbackCount)))
        .map((row, visibleIndex) => ({
          row,
          visibleIndex,
        }));
    }
    return rows.slice(start, end).map((row, offset) => ({
      row,
      visibleIndex: start + offset,
    }));
  });

  virtualTopSpacerHeight = computed<number>(() => {
    if (!this.virtualScrollEnabled()) {
      return 0;
    }
    return this.virtualScrollStartIndex() * this.virtualScrollRowHeight();
  });

  virtualBottomSpacerHeight = computed<number>(() => {
    if (!this.virtualScrollEnabled()) {
      return 0;
    }
    const remaining = Math.max(this.visibleRows().length - this.virtualScrollEndIndex(), 0);
    return remaining * this.virtualScrollRowHeight();
  });

  rowActionsDisplayMode = computed<'dropdown' | 'iconButtons' | 'buttons'>(() => {
    this.configVersion();
    const mode = String(this.model()?.rowActionsDisplayMode ?? 'dropdown')
      .trim()
      .toLowerCase();
    if (mode === 'iconbuttons' || mode === 'icon-buttons') {
      return 'iconButtons';
    }
    if (mode === 'buttons') {
      return 'buttons';
    }
    return 'dropdown';
  });

  rowActionsDropdownButtonStyle = computed<'default' | 'borderless'>(() => {
    this.configVersion();
    const style = String(this.model()?.rowActionsDropdownButtonStyle ?? 'borderless')
      .trim()
      .toLowerCase();
    return style === 'default' ? 'default' : 'borderless';
  });

  selectionActions = computed<ITableRowActionConfig[]>(() => {
    this.configVersion();
    const actions = Array.isArray(this.model()?.selectionActions)
      ? this.model().selectionActions
      : [];
    return actions;
  });

  hasSelectionActions = computed<boolean>(() => {
    this.configVersion();
    if (!Boolean(this.model()?.enableSelection)) {
      return false;
    }
    return this.selectionActions().length > 0;
  });

  selectedRowsCount = computed<number>(() => {
    this.configVersion();
    if (!Boolean(this.model()?.enableSelection)) {
      return 0;
    }
    return this.selectedRowKeys().length;
  });

  showActionsHeaderLabel = computed<boolean>(() => {
    this.configVersion();
    const rawValue = this.model()?.showActionsHeaderLabel;
    return rawValue === undefined || rawValue === null ? true : this.coerceBooleanValue(rawValue);
  });

  selectionEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model()?.enableSelection);
  });

  inlineEditEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model()?.enableInlineEdit) && !this.isEditor();
  });

  inlineEditStartMode = computed<TableInlineEditStartMode>(() => {
    this.configVersion();
    const mode = String(this.model()?.inlineEditStartMode ?? 'action')
      .trim()
      .toLowerCase();
    return mode === 'doubleclick' ? 'doubleClick' : 'action';
  });

  inlineEditSaveDataSourceName = computed<string>(() => {
    this.configVersion();
    return String(this.model()?.inlineEditSaveDataSourceName ?? '').trim();
  });

  inlineEditCancelOnReload = computed<boolean>(() => {
    this.configVersion();
    const rawValue = this.model()?.inlineEditCancelOnReload;
    return rawValue === undefined || rawValue === null ? true : this.coerceBooleanValue(rawValue);
  });

  hasInlineEditableColumns = computed<boolean>(() => {
    if (this.rowTemplateEnabled()) {
      return false;
    }
    return this.dataColumns().some((column) => this.isInlineEditableColumn(column));
  });

  expansionEnabled = computed<boolean>(() => {
    this.configVersion();
    return Boolean(this.model()?.expandableRows);
  });

  rowDetailsEnabled = computed<boolean>(() => {
    return this.expansionEnabled() || this.detailColumns().length > 0;
  });

  expandedDisplayMode = computed<'sidePanel' | 'inline'>(() => {
    this.configVersion();
    const configuredMode = String(this.model()?.expandedDisplayMode ?? 'sidePanel')
      .trim()
      .toLowerCase();
    if (configuredMode === 'inline') {
      return 'inline';
    }
    return 'sidePanel';
  });

  expandedUsesSidePanel = computed<boolean>(() => {
    return this.rowDetailsEnabled() && this.expandedDisplayMode() !== 'inline';
  });

  expandedUsesInline = computed<boolean>(() => {
    return this.rowDetailsEnabled() && this.expandedDisplayMode() === 'inline';
  });

  private readonly virtualScrollSyncEffect = effect(() => {
    this.virtualScrollEnabled();
    this.visibleRows().length;
    this.virtualScrollViewportHeight();
    this.virtualScrollRowHeight();
    this.virtualScrollBuffer();
    this.tableScrollerRef();
    queueMicrotask(() => this.syncVirtualScrollWindow());
  });

  showExpandChevronColumn = computed<boolean>(() => {
    this.configVersion();
    return this.rowDetailsEnabled() && this.coerceBooleanValue(this.model()?.showExpandChevron);
  });

  alwaysShowExpandChevron = computed<boolean>(() => {
    this.configVersion();
    return (
      this.showExpandChevronColumn() &&
      this.coerceBooleanValue(this.model()?.alwaysShowExpandChevron)
    );
  });

  expandedRowPanelContext = computed<ITableExpandedRowPanelContext | null>(() => {
    if (!this.expandedUsesSidePanel()) {
      return null;
    }
    return this.findExpandedRowContext();
  });

  editorExpandedPreviewContext = computed<ITableExpandedRowPanelContext | null>(() => {
    this.configVersion();
    if (!this.isEditor() || !this.rowDetailsEnabled()) {
      return null;
    }
    const tableIdentity =
      String(this.model()?.uuid ?? '').trim() || String(this.model()?.name ?? '').trim() || 'table';
    return {
      key: `${tableIdentity}|editor-expanded-preview`,
      row: {},
      rowIndex: -1,
    };
  });

  activeExpandedPanelContext = computed<ITableExpandedRowPanelContext | null>(() => {
    if (!this.expandedUsesSidePanel()) {
      return null;
    }
    return this.expandedRowPanelContext() ?? this.editorExpandedPreviewContext();
  });

  expandedDataColumns = computed<ITableColumnConfig[]>(() => {
    this.configVersion();
    const columns = Array.isArray(this.model()?.expandedColumnsConfig)
      ? this.model().expandedColumnsConfig
      : [];
    const filteredExpandedColumns = columns.filter(
      (column) => String(column?.key ?? '').trim().length > 0,
    );
    if (filteredExpandedColumns.length > 0 || this.isEditor()) {
      return filteredExpandedColumns;
    }
    return this.dataColumns();
  });

  expandedRowActions = computed<ITableRowActionConfig[]>(() => {
    this.configVersion();
    return Array.isArray(this.model()?.expandedRowActions) ? this.model().expandedRowActions : [];
  });

  hasExpandedRowActions = computed<boolean>(() => this.expandedRowActions().length > 0);

  allVisibleSelected = computed<boolean>(() => {
    if (!this.selectionEnabled()) {
      return false;
    }
    const rows = this.visibleRows();
    if (rows.length === 0) {
      return false;
    }
    const selected = new Set(this.selectedRowKeys());
    return rows.every((row, rowIndex) =>
      selected.has(this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex))),
    );
  });

  totalPages = computed<number>(() => {
    if (!this.model().paginator) {
      return 1;
    }
    const pageSize = this.pageSize();
    const total = this.totalRecords();
    if (total <= 0) {
      return 1;
    }
    return Math.max(1, Math.ceil(total / pageSize));
  });

  paginatorVariant = computed<'simple' | 'numbers' | 'pager' | 'full'>(() => {
    this.configVersion();
    const variant = String(this.model()?.paginatorVariant ?? 'full')
      .trim()
      .toLowerCase();
    if (variant === 'simple' || variant === 'numbers' || variant === 'pager') {
      return variant;
    }
    return 'full';
  });

  paginatorStyle = computed<'default' | 'compact' | 'segmented'>(() => {
    this.configVersion();
    const style = String(this.model()?.paginatorStyle ?? 'default')
      .trim()
      .toLowerCase();
    return style === 'compact' || style === 'segmented' ? style : 'default';
  });

  showNumericPaginator = computed<boolean>(() => {
    const variant = this.paginatorVariant();
    return variant === 'numbers' || variant === 'pager' || variant === 'full';
  });

  showPrevNextPaginator = computed<boolean>(() => {
    const variant = this.paginatorVariant();
    return variant === 'simple' || variant === 'pager' || variant === 'full';
  });

  showFirstLastPaginator = computed<boolean>(() => this.paginatorVariant() === 'full');

  showPageMeta = computed<boolean>(
    () => this.paginatorVariant() !== 'pager' && this.totalRecords() > 0,
  );

  useIconOnlyPaginatorNav = computed<boolean>(() => {
    const style = this.paginatorStyle();
    return style === 'compact' || style === 'segmented' || this.paginatorVariant() === 'pager';
  });

  visiblePageNumbers = computed<number[]>(() => {
    this.configVersion();
    if (!this.showNumericPaginator()) {
      return [];
    }
    const totalPages = this.totalPages();
    if (totalPages <= 0) {
      return [];
    }
    const rawMax = Number(this.model()?.paginatorMaxButtons ?? 7);
    const maxButtons = Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : 7;
    if (maxButtons >= totalPages) {
      return Array.from({ length: totalPages }).map((_, index) => index);
    }
    const halfWindow = Math.floor(maxButtons / 2);
    const currentPage = this.pageIndex();
    const total = totalPages;
    const startMax = Math.max(0, total - maxButtons);
    const tentativeStart = Math.max(0, currentPage - halfWindow);
    const start = Math.min(tentativeStart, startMax);
    const end = Math.min(total, start + maxButtons);
    const pages: number[] = [];
    for (let page = start; page < end; page += 1) {
      pages.push(page);
    }
    return pages;
  });

  pageMeta = computed(() => {
    const total = this.totalRecords();
    if (total <= 0) {
      return '';
    }
    const pageSize = this.pageSize();
    const start = this.pageIndex() * pageSize + 1;
    const end = Math.min(start + this.visibleRows().length - 1, total);
    return `${start}-${end} / ${total}`;
  });

  isEditor = computed<boolean>(() => StateService.isEditor());

  focusedColumn = signal<ITableColumnConfig | null>(null);

  focusedHeaderCenterElementName = signal<string>('');

  private dataSourceService = inject(DataSourceService);

  private localeFormatService = inject(LocaleFormatService);

  private actionService = inject(ElementActionService);

  private dataService = inject(DataService);

  private structureService = inject(StructureService);

  private eventService = inject(EventService);

  private ngxViewBuilderApi = inject(NgxViewBuilderApiService);

  private elementFocusService = inject(ElementFocusService);

  private expressionService = inject(ExpressionService);

  private templateEngineService = inject(TemplateEngineService);

  private modelService = inject(ModelService);

  private rendererService = inject(RendererService);

  private dataSubscription: Subscription | null = null;

  private expandedDataSubscription: Subscription | null = null;

  private onElementFocusHandler: ((event: any) => void) | null = null;

  private onPropertyChangedHandler: ((event: any) => void) | null = null;

  private onDataValueChangedHandler: ((event: any) => void) | null = null;

  private onDataMutationHandler: ((event: IValueMutationEvent) => void) | null = null;

  private onDataSourceReloadedHandler:
    | ((event: INgxViewBuilderDataSourceReloadedEvent) => void)
    | null = null;

  private onTableSettingsChangedHandler:
    | ((event: INgxViewBuilderTableSettingsEvent) => void)
    | null = null;

  private onTableFiltersChangedHandler: ((event: INgxViewBuilderTableFiltersEvent) => void) | null =
    null;

  private onTableSavedFiltersChangedHandler:
    | ((event: INgxViewBuilderTableSavedFiltersEvent) => void)
    | null = null;

  private quickSearchDebounceHandle: ReturnType<typeof setTimeout> | null = null;

  private loadingShowDelayHandle: ReturnType<typeof setTimeout> | null = null;

  private loadingHideHandle: ReturnType<typeof setTimeout> | null = null;

  /** Per-row element models of `element` columns, keyed by scope|rowKey|columnKey. */
  private readonly cellElementModels = new Map<string, ElementBaseModel>();

  private readonly cellElementSubscriptions = new Map<string, Subscription>();

  private readonly stableRowIds = new WeakMap<Record<string, unknown>, string>();

  private stableRowIdCounter = 0;

  private readonly initialSkeletonWidthPattern = [96, 88, 74, 91, 79, 84];

  private readonly initialSkeletonShowDelayMs = 150;

  private readonly initialSkeletonMinVisibleMs = 400;

  private skeletonShownAt = 0;

  ngOnInit(): void {
    this.initHeaderCenterExtensions();
    this.onElementFocusHandler = (event) => {
      const payload = event.payload as any;
      if (payload?.propertyType === 'tableColumn') {
        this.focusedHeaderCenterElementName.set('');
        if (payload?.__tableParent === this.model()) {
          this.focusedColumn.set(payload as ITableColumnConfig);
        } else {
          this.focusedColumn.set(null);
        }
        return;
      }
      this.focusedColumn.set(null);
      const focusedName = String(payload?.name ?? '').trim();
      if (focusedName && this.headerCenterElementNames().includes(focusedName)) {
        this.focusedHeaderCenterElementName.set(focusedName);
        return;
      }
      this.focusedHeaderCenterElementName.set('');
    };
    this.onPropertyChangedHandler = (event) => {
      const payload = event?.payload as any;
      const currentElementName = String(this.model()?.name ?? '').trim();
      const targetElementName = String(
        payload?.elementName ?? payload?.elementNameOrPath ?? '',
      ).trim();
      const isHeaderCenterElementTarget =
        targetElementName.length > 0 && this.headerCenterElementNames().includes(targetElementName);
      if (
        payload &&
        targetElementName &&
        targetElementName !== currentElementName &&
        !isHeaderCenterElementTarget
      ) {
        return;
      }
      this.configVersion.update((value) => value + 1);
      this.ensureFocusedColumnExists();
      const key = String(payload?.key ?? payload?.propertyKey ?? '').trim();
      if (key === 'enableSelection' && !this.selectionEnabled()) {
        this.selectedRowKeys.set([]);
        this.openSelectionActionMenu.set(false);
      }
      if (key === 'enableInlineEdit' && !this.inlineEditEnabled()) {
        this.clearInlineEditState();
      }
      if (key === 'expandableRows' && !this.rowDetailsEnabled()) {
        this.expandedRowKeys.set([]);
        this.resetExpandedDataState();
      }
      if (
        key === 'expandableRows' ||
        key === 'expandedDisplayMode' ||
        key === 'expandedItemsPath' ||
        key === 'expandedDataSourceName' ||
        key === 'expandedDataSourceItemsPath' ||
        key === 'expandedTemplate' ||
        key === 'expandedColumnsConfig'
      ) {
        this.resetExpandedDataState();
        this.reloadExpandedDataForCurrentRow();
      }
      if (
        key === 'tableDataSourceName' ||
        key === 'tableItemsPath' ||
        key === 'tableTotalPath' ||
        key === 'orderClause' ||
        key === 'orderDirection' ||
        key === 'lazyLoad' ||
        key === 'pageSize' ||
        key === 'virtualScroll' ||
        key === 'virtualScrollViewportHeight' ||
        key === 'virtualScrollRowHeight' ||
        key === 'virtualScrollBuffer' ||
        key === 'params' ||
        key === 'quickSearchParamName' ||
        key === 'quickSearchCondition' ||
        key === 'quickSearchCaseMode' ||
        key === 'detailedSearchCaseMode'
      ) {
        if (key === 'pageSize') {
          this.pageSizeOverride.set(null);
        }
        this.pageIndex.set(0);
        this.loadTableData(true);
        return;
      }
      if (
        key === 'columnsConfig' ||
        key === 'showColumnSettings' ||
        key === 'columnSettingsMode' ||
        key === 'columnSettingsStorageKey' ||
        key === 'columnSettingsDataSourceName' ||
        key === 'columnSettingsDataSourcePath' ||
        key === 'saveColumnSettingsDataSourceName'
      ) {
        this.syncColumnSettingsState();
        void this.initializeColumnSettings();
      }
      if (
        key === 'headerActions' ||
        key === 'headerActionsPosition' ||
        key === 'headerActionsDisplayMode' ||
        key === 'headerActionsDropdownTrigger'
      ) {
        this.headerActionDropdownValue.set('');
      }
      if (key === 'autoSelectCondition' || key === 'selectionKey') {
        this.applyAutoSelectionByCondition(this.rows());
      }
      if (key === 'selectionItemTemplate') {
        this.syncSelectionContext();
      }
      // A column edit can change which element a cell hosts or how it is
      // configured; drop the cached models so applyClientState rebuilds them.
      this.resetCellElementModels();
      this.applyClientState();
    };
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
    this.onDataValueChangedHandler = () => {
      this.configVersion.update((value) => value + 1);
      this.refreshDetailedFilterDataSourceOptions();
    };
    this.onDataMutationHandler = (event) => {
      const changedPath = String(event?.dataPath ?? '').trim();
      if (this.mirrorCellElementValueToRow(changedPath)) {
        return;
      }
      if (!this.shouldRefreshDataSource(changedPath)) {
        return;
      }
      this.pageIndex.set(0);
      this.loadTableData(true);
    };
    this.onDataSourceReloadedHandler = (event) => {
      const eventSourceName = String(event?.sourceName ?? '').trim();
      const sourceName = this.resolveTableSourceName();
      if (sourceName && sourceName === eventSourceName) {
        // A reload aimed at this table has already fetched the rows; refetching them here
        // would send a second identical request for the same paging state. Only after the
        // first load, because the paging state the reload requested with is published by
        // that load - before it, a refetch is what makes the request correct.
        const tableName = String(this.model()?.name ?? '').trim();
        const contextElementName = String(event?.contextElementName ?? '').trim();
        if (
          this.initialLoadCompleted() &&
          tableName &&
          contextElementName === tableName &&
          event?.result !== undefined
        ) {
          this.dataSubscription?.unsubscribe();
          this.applyLoadedTableResult(event.result);
          return;
        }
        this.loadTableData(true);
        return;
      }
      const columnSettingsSourceName = String(
        this.model()?.columnSettingsDataSourceName ?? '',
      ).trim();
      if (
        this.columnSettingsMode() === 'dataSource' &&
        columnSettingsSourceName &&
        columnSettingsSourceName === eventSourceName
      ) {
        void this.loadColumnSettingsFromDataSource();
      }
      const expandedSourceName = this.resolveExpandedDataSourceName();
      if (expandedSourceName && expandedSourceName === eventSourceName) {
        this.reloadExpandedDataForCurrentRow();
      }
    };
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.dataService.onDataMutated.add(this.onDataMutationHandler);
    this.dataSourceService.onDataSourceReloaded.add(this.onDataSourceReloadedHandler);
    this.onTableSettingsChangedHandler = (event) => {
      if (!this.matchesTableSettingsEvent(event)) {
        return;
      }
      this.applyColumnSettingsState(event.settings);
    };
    this.ngxViewBuilderApi.onTableSettingsChanged.add(this.onTableSettingsChangedHandler);
    this.onTableFiltersChangedHandler = (event) => {
      if (!this.matchesTableFiltersEvent(event)) {
        return;
      }
      const nextFilters = this.normalizeDetailedFilterPayload(event.filters);
      const currentSnapshot = JSON.stringify(
        this.detailedFiltersAsApiPayload(this.detailedFilters()),
      );
      const nextSnapshot = JSON.stringify(this.detailedFiltersAsApiPayload(nextFilters));
      if (currentSnapshot === nextSnapshot) {
        return;
      }
      this.applyDetailedFiltersState(nextFilters, event.source === 'host');
    };
    this.ngxViewBuilderApi.onTableFiltersChanged.add(this.onTableFiltersChangedHandler);
    this.onTableSavedFiltersChangedHandler = (event) => {
      if (!this.matchesTableSavedFiltersEvent(event)) {
        return;
      }
      this.savedFilters.set(this.normalizeSavedFiltersFromApi(event.filters));
    };
    this.ngxViewBuilderApi.onTableSavedFiltersChanged.add(this.onTableSavedFiltersChangedHandler);
    if (typeof document !== 'undefined') {
      document.addEventListener('scroll', this.stickyHeaderGlobalScrollHandler, true);
    }
    this.syncColumnSettingsState();
    void this.initializeColumnSettings();
    this.initializeAppliedTableFilters();
    void this.loadSavedFilters(true);
    this.loadTableData(true);
  }

  ngOnDestroy(): void {
    this.dataSubscription?.unsubscribe();
    this.expandedDataSubscription?.unsubscribe();
    this.resetCellElementModels();
    this.stopStickyHeaderObserver();
    this.clearLoadingTimers();
    if (this.quickSearchDebounceHandle) {
      clearTimeout(this.quickSearchDebounceHandle);
      this.quickSearchDebounceHandle = null;
    }
    if (this.onElementFocusHandler) {
      this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    }
    if (this.onPropertyChangedHandler) {
      this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    }
    if (this.onDataValueChangedHandler) {
      this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    }
    if (this.onDataMutationHandler) {
      this.dataService.onDataMutated.remove(this.onDataMutationHandler);
    }
    if (this.onDataSourceReloadedHandler) {
      this.dataSourceService.onDataSourceReloaded.remove(this.onDataSourceReloadedHandler);
    }
    if (this.onTableSettingsChangedHandler) {
      this.ngxViewBuilderApi.onTableSettingsChanged.remove(this.onTableSettingsChangedHandler);
    }
    if (this.onTableFiltersChangedHandler) {
      this.ngxViewBuilderApi.onTableFiltersChanged.remove(this.onTableFiltersChangedHandler);
    }
    if (this.onTableSavedFiltersChangedHandler) {
      this.ngxViewBuilderApi.onTableSavedFiltersChanged.remove(
        this.onTableSavedFiltersChangedHandler,
      );
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('scroll', this.stickyHeaderGlobalScrollHandler, true);
    }
    if (this.stickyHeaderSyncFrame !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.stickyHeaderSyncFrame);
      this.stickyHeaderSyncFrame = null;
    }
  }

  private syncStickyHeaderObserver(
    headerElement: HTMLElement | null,
    headerRowElement: HTMLTableRowElement | null,
    scrollerElement: HTMLElement | null,
  ): void {
    this.stopStickyHeaderObserver();
    if (!headerElement || typeof ResizeObserver !== 'function') {
      this.stickyHeaderOffset.set(0);
      this.stickyHeaderPinned.set(false);
      this.stickyHeaderScrollLeft.set(0);
      this.stickyHeaderTableWidth.set(0);
      this.stickyHeaderCellWidths.set([]);
      return;
    }
    this.syncStickyHeaderLayout(headerElement, headerRowElement, scrollerElement);
    this.stickyHeaderResizeObserver = new ResizeObserver(() => {
      this.syncStickyHeaderLayout(headerElement, headerRowElement, scrollerElement);
    });
    this.stickyHeaderResizeObserver.observe(headerElement);
    if (headerRowElement) {
      this.stickyHeaderResizeObserver.observe(headerRowElement);
    }
    if (scrollerElement) {
      this.stickyHeaderResizeObserver.observe(scrollerElement);
    }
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
      this.syncStickyHeaderLayout();
      return;
    }
    this.stickyHeaderSyncFrame = requestAnimationFrame(() => {
      this.stickyHeaderSyncFrame = null;
      this.syncStickyHeaderLayout();
    });
  }

  private syncStickyHeaderLayout(
    headerElement?: HTMLElement | null,
    headerRowElement?: HTMLTableRowElement | null,
    scrollerElement?: HTMLElement | null,
  ): void {
    const resolvedHeader = headerElement ?? this.stickyHeaderRef()?.nativeElement ?? null;
    const resolvedHeaderRow = headerRowElement ?? this.mainHeaderRowRef()?.nativeElement ?? null;
    const resolvedScroller = scrollerElement ?? this.tableScrollerRef()?.nativeElement ?? null;
    if (resolvedHeader) {
      this.updateStickyHeaderOffset(resolvedHeader);
    }
    this.updateStickyHeaderCloneMetrics(resolvedHeaderRow, resolvedScroller);
    this.syncStickyHeaderPinnedState(resolvedHeader);
  }

  private updateStickyHeaderOffset(headerElement: HTMLElement): void {
    const nextOffset = Number(headerElement.getBoundingClientRect().height);
    this.stickyHeaderOffset.set(Number.isFinite(nextOffset) && nextOffset > 0 ? nextOffset : 0);
  }

  private updateStickyHeaderCloneMetrics(
    headerRowElement?: HTMLTableRowElement | null,
    scrollerElement?: HTMLElement | null,
  ): void {
    const row = headerRowElement ?? this.mainHeaderRowRef()?.nativeElement ?? null;
    const scroller = scrollerElement ?? this.tableScrollerRef()?.nativeElement ?? null;
    if (!row || !scroller) {
      this.stickyHeaderCellWidths.set([]);
      this.stickyHeaderTableWidth.set(0);
      this.stickyHeaderScrollLeft.set(0);
      return;
    }
    const cellWidths = Array.from(row.children).map((cell) => {
      const width = Number((cell as HTMLElement).getBoundingClientRect().width);
      return Number.isFinite(width) && width > 0 ? Math.round(width) : 0;
    });
    this.stickyHeaderCellWidths.set(cellWidths);
    const scrollWidth = Number(scroller.scrollWidth);
    this.stickyHeaderTableWidth.set(
      Number.isFinite(scrollWidth) && scrollWidth > 0 ? scrollWidth : 0,
    );
    this.stickyHeaderScrollLeft.set(Math.max(0, Math.floor(scroller.scrollLeft)));
  }

  private syncStickyHeaderPinnedState(headerElement?: HTMLElement | null): void {
    const target = headerElement ?? this.stickyHeaderRef()?.nativeElement ?? null;
    if (!this.stickyHeaderEnabled() || !target) {
      this.stickyHeaderPinned.set(false);
      return;
    }
    const shellElement = this.tableShellRef()?.nativeElement ?? null;
    const top = Number(target.getBoundingClientRect().top);
    const shellBottom = Number(shellElement?.getBoundingClientRect().bottom ?? Number.NaN);
    const offset = this.stickyHeaderOffset();
    const canRemainPinned =
      !Number.isFinite(shellBottom) || shellBottom > Math.max(offset + 1, target.offsetHeight + 1);
    this.stickyHeaderPinned.set(Number.isFinite(top) && top <= 0.5 && canRemainPinned);
  }

  onSort(column: ITableColumnConfig): void {
    if (!column?.sortable) {
      return;
    }
    const field = String(column.key ?? '').trim();
    if (!field) {
      return;
    }
    if (this.sortField() !== field) {
      this.sortField.set(field);
      this.sortDirection.set('asc');
    } else if (this.sortDirection() === 'asc') {
      this.sortDirection.set('desc');
    } else if (this.sortDirection() === 'desc') {
      this.sortDirection.set('');
      this.sortField.set('');
    } else {
      this.sortDirection.set('asc');
    }
    this.pageIndex.set(0);
    if (this.model().lazyLoad && this.hasDataSource()) {
      this.loadTableData(true);
      return;
    }
    this.applyClientState();
  }

  onColumnHeaderClick(column: ITableColumnConfig, columnIndex: number, event: MouseEvent): void {
    if (this.isEditor()) {
      event.preventDefault();
      event.stopPropagation();
      this.focusColumn(column, columnIndex);
      return;
    }
    this.onSort(column);
  }

  onColumnHeaderFocus(column: ITableColumnConfig, columnIndex: number): void {
    if (!this.isEditor()) {
      return;
    }
    this.focusColumn(column, columnIndex);
  }

  onExpandedColumnHeaderClick(
    column: ITableColumnConfig,
    columnIndex: number,
    event: MouseEvent,
  ): void {
    if (!this.isEditor()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.focusColumn(column, columnIndex, 'expandedColumnsConfig');
  }

  onExpandedColumnHeaderFocus(column: ITableColumnConfig, columnIndex: number): void {
    if (!this.isEditor()) {
      return;
    }
    this.focusColumn(column, columnIndex, 'expandedColumnsConfig');
  }

  isColumnFocused(column: ITableColumnConfig, columnIndex: number): boolean {
    const focused = this.focusedColumn() as TableColumnFocusPayload | null;
    if (!focused) {
      return false;
    }
    return (
      focused.__columnCollection === 'columnsConfig' &&
      focused.__columnId === this.resolveColumnIdentity(column, columnIndex, 'columnsConfig')
    );
  }

  isExpandedColumnFocused(column: ITableColumnConfig, columnIndex: number): boolean {
    const focused = this.focusedColumn() as TableColumnFocusPayload | null;
    if (!focused) {
      return false;
    }
    return (
      focused.__columnCollection === 'expandedColumnsConfig' &&
      focused.__columnId ===
        this.resolveColumnIdentity(column, columnIndex, 'expandedColumnsConfig')
    );
  }

  quickSearchPlaceholder(): string {
    const configured = String(this.model()?.quickSearchPlaceholder ?? '').trim();
    if (configured) {
      return configured;
    }
    return 'table.search.quickPlaceholder';
  }

  onQuickSearchValueChange(value: string): void {
    this.quickSearchDraft.set(String(value ?? ''));
    if (!this.model()?.quickSearchOnType) {
      return;
    }
    this.quickSearchTerm.set(this.quickSearchDraft());
    this.pageIndex.set(0);
    this.scheduleSearchReload();
  }

  applyQuickSearch(): void {
    this.quickSearchTerm.set(this.quickSearchDraft());
    this.pageIndex.set(0);
    this.scheduleSearchReload(true);
  }

  clearQuickSearch(): void {
    const wasApplied = Boolean(this.quickSearchTerm());
    if (!wasApplied && !this.quickSearchDraft()) {
      return;
    }
    this.quickSearchDraft.set('');
    this.quickSearchTerm.set('');
    // A draft nobody applied never filtered anything, so there is nothing to reload.
    if (!wasApplied) {
      return;
    }
    this.pageIndex.set(0);
    this.scheduleSearchReload(true);
  }

  toggleDetailedSearch(): void {
    if (this.isEditor()) {
      return;
    }
    const next = !this.showDetailedSearchPanel();
    this.showDetailedSearchPanel.set(next);
    if (!next) {
      this.openDetailedFilterMultiSelectId.set(null);
      this.openDetailedFilterDatePickerId.set(null);
    }
    if (next && this.detailedFilters().length === 0) {
      this.addDetailedFilter();
      return;
    }
    if (next) {
      this.refreshDetailedFilterDataSourceOptions(true);
    }
  }

  detailedFiltersCount(): number {
    return this.detailedFilters().filter((filter) => this.isDetailedFilterActive(filter)).length;
  }

  addDetailedFilter(): void {
    const columns = this.dataColumns();
    const firstColumn = columns[0];
    if (!firstColumn) {
      return;
    }
    const columnType = this.resolveColumnType(firstColumn);
    const controlType = this.resolveColumnFilterControlType(firstColumn, columnType);
    const defaultOperator = this.defaultOperatorForType(columnType);
    const nextFilter: ITableDetailedFilter = {
      id: createUuid(),
      key: String(firstColumn.key ?? '').trim(),
      operator: defaultOperator,
      value: this.defaultFilterValue(columnType, controlType, firstColumn),
      type: columnType,
      controlType,
      options: this.resolveColumnFilterOptions(firstColumn),
      column: firstColumn,
    };
    this.detailedFilters.set([...this.detailedFilters(), nextFilter]);
    void this.loadFilterOptionsFromDataSourceForFilter(nextFilter.id, firstColumn, true);
  }

  removeDetailedFilter(filterId: string): void {
    const nextFilters = this.detailedFilters().filter((filter) => filter.id !== filterId);
    this.detailedFilters.set(nextFilters);
    if (this.openDetailedFilterMultiSelectId() === filterId) {
      this.openDetailedFilterMultiSelectId.set(null);
    }
    if (this.openDetailedFilterDatePickerId() === filterId) {
      this.openDetailedFilterDatePickerId.set(null);
    }
    this.pageIndex.set(0);
    this.emitTableFiltersChanged(this.cloneDetailedFilters(nextFilters), 'user');
    this.scheduleSearchReload();
  }

  clearDetailedSearch(): void {
    this.detailedFilters.set([]);
    this.openDetailedFilterMultiSelectId.set(null);
    this.openDetailedFilterDatePickerId.set(null);
    this.pageIndex.set(0);
    this.emitTableFiltersChanged([], 'user');
    this.scheduleSearchReload(true);
  }

  applyDetailedSearch(): void {
    this.openDetailedFilterDatePickerId.set(null);
    this.pageIndex.set(0);
    this.emitTableFiltersChanged(this.cloneDetailedFilters(this.detailedFilters()), 'user');
    this.scheduleSearchReload(true);
  }

  openSavedFilters(): void {
    if (!this.savedFiltersEnabled()) {
      return;
    }
    this.savedFilterDialogTab.set('create');
    this.savedFilterName.set('');
    this.savedFilterDescription.set('');
    this.savedFilterCode.set('');
    this.openSavedFiltersDialog.set(true);
    void this.loadSavedFilters(true);
  }

  closeSavedFilters(): void {
    this.openSavedFiltersDialog.set(false);
  }

  setSavedFilterDialogTab(tab: 'create' | 'list'): void {
    this.savedFilterDialogTab.set(tab);
  }

  async saveCurrentFilter(event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (this.savedFilterBusy()) {
      return;
    }
    const name = String(this.savedFilterName() ?? '').trim();
    if (!name) {
      return;
    }
    const filterEntry: ITableSavedFilterEntry = {
      id: createUuid(),
      name,
      description: String(this.savedFilterDescription() ?? '').trim(),
      code: String(this.savedFilterCode() ?? '').trim(),
      filters: this.cloneDetailedFilters(this.detailedFilters()),
    };
    const nextFilters = [
      filterEntry,
      ...this.savedFilters().filter((item) => item.id !== filterEntry.id),
    ];
    this.ngxViewBuilderApi.requestTableSavedFilterSave(
      this.resolveTableStateTableName(),
      this.resolveTableStateElementName(),
      this.toApiSavedFilterEntry(filterEntry),
      this.savedFiltersAsApiPayload(nextFilters),
    );
    this.savedFilterBusy.set(true);
    try {
      await this.persistSavedFilterToDataSource(filterEntry);
      const current = this.savedFilters();
      this.savedFilters.set([filterEntry, ...current]);
      this.saveFiltersToLocalStorage(this.savedFilters());
      this.savedFilterName.set('');
      this.savedFilterDescription.set('');
      this.savedFilterCode.set('');
      this.savedFilterDialogTab.set('list');
    } finally {
      this.savedFilterBusy.set(false);
    }
  }

  applySavedFilter(filter: ITableSavedFilterEntry, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.detailedFilters.set(this.cloneDetailedFilters(filter?.filters ?? []));
    this.refreshDetailedFilterDataSourceOptions(true);
    this.pageIndex.set(0);
    this.emitTableFiltersChanged(
      this.cloneDetailedFilters(filter?.filters ?? []),
      'savedFilter',
      this.toApiSavedFilterEntry(filter),
    );
    this.scheduleSearchReload(true);
    this.closeSavedFilters();
  }

  async deleteSavedFilter(filter: ITableSavedFilterEntry, event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (!filter || this.savedFilterBusy()) {
      return;
    }
    this.savedFilterBusy.set(true);
    try {
      await this.deleteSavedFilterFromDataSource(filter);
      const next = this.savedFilters().filter((entry) => entry.id !== filter.id);
      this.savedFilters.set(next);
      this.saveFiltersToLocalStorage(next);
    } finally {
      this.savedFilterBusy.set(false);
    }
  }

  updateDetailedFilterKey(filterId: string, key: string): void {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    const column = this.dataColumns().find(
      (candidate) => String(candidate.key ?? '').trim() === normalizedKey,
    );
    const type = this.resolveColumnType(column);
    const controlType = this.resolveColumnFilterControlType(column, type);
    const operator = this.defaultOperatorForType(type);
    const value = this.defaultFilterValue(type, controlType, column);
    this.updateDetailedFilter(filterId, () => ({
      key: normalizedKey,
      type,
      controlType,
      options: this.resolveColumnFilterOptions(column),
      column,
      operator,
      value,
    }));
    if (this.openDetailedFilterMultiSelectId() === filterId) {
      this.openDetailedFilterMultiSelectId.set(null);
    }
    void this.loadFilterOptionsFromDataSourceForFilter(filterId, column, true);
  }

  updateDetailedFilterOperator(filterId: string, operator: string): void {
    const normalizedOperator = this.normalizeOperator(operator);
    this.updateDetailedFilter(filterId, () => ({
      operator: normalizedOperator,
    }));
  }

  updateDetailedFilterValue(filterId: string, value: unknown): void {
    this.updateDetailedFilter(filterId, (current) => ({
      value: this.normalizeFilterValue(
        current.type,
        value,
        this.resolveDetailedFilterControlType(current),
        current.column,
      ),
    }));
  }

  getFilterOperators(filter: ITableDetailedFilter): ITableSearchOperatorOption[] {
    const controlType = this.resolveDetailedFilterControlType(filter);
    if (
      controlType === 'select' ||
      controlType === 'multiSelect' ||
      controlType === 'checkbox' ||
      controlType === 'toggle' ||
      controlType === 'boolean'
    ) {
      return TABLE_SEARCH_OPERATORS.boolean;
    }
    if (controlType === 'number') {
      return TABLE_SEARCH_OPERATORS.number;
    }
    if (controlType === 'date' || controlType === 'dateTime') {
      return TABLE_SEARCH_OPERATORS.date;
    }
    return this.operatorsForType(filter.type);
  }

  isBooleanFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'boolean';
  }

  isNumericFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'number';
  }

  isDateFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'date';
  }

  isDateTimeFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'dateTime';
  }

  resolveDetailedFilterDateLabel(filter: ITableDetailedFilter): string {
    const parsed = this.parseDetailedFilterDate(filter?.value);
    if (!parsed) {
      return '';
    }
    return this.toIsoDate(parsed);
  }

  toggleDetailedFilterDatePicker(filter: ITableDetailedFilter, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const filterId = String(filter?.id ?? '').trim();
    if (!filterId) {
      return;
    }
    if (this.openDetailedFilterDatePickerId() === filterId) {
      this.openDetailedFilterDatePickerId.set(null);
      return;
    }
    const baseDate = this.parseDetailedFilterDate(filter?.value) ?? new Date();
    this.detailedFilterDateViewMonth.set(new Date(baseDate.getFullYear(), baseDate.getMonth(), 1));
    this.openDetailedFilterDatePickerId.set(filterId);
    this.openDetailedFilterMultiSelectId.set(null);
  }

  isDetailedFilterDatePickerOpen(filterId: string): boolean {
    return this.openDetailedFilterDatePickerId() === filterId;
  }

  resolveDetailedFilterDateMonthLabel(): string {
    return new Intl.DateTimeFormat(undefined, {
      month: 'long',
      year: 'numeric',
    }).format(this.detailedFilterDateViewMonth());
  }

  resolveDetailedFilterDateWeekdays(): string[] {
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date);
    });
  }

  resolveDetailedFilterDateDays(filter: ITableDetailedFilter): ITableDetailedDateDay[] {
    const view = this.detailedFilterDateViewMonth();
    const monthStart = new Date(view.getFullYear(), view.getMonth(), 1);
    const startOffset = (monthStart.getDay() + 6) % 7;
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - startOffset);
    const selected = this.parseDetailedFilterDate(filter?.value);
    const today = this.normalizeDateOnly(new Date());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      const iso = this.toIsoDate(date);
      const normalizedDate = this.normalizeDateOnly(date);
      return {
        key: `${iso}-${index}`,
        iso,
        day: normalizedDate.getDate(),
        outsideMonth: normalizedDate.getMonth() !== monthStart.getMonth(),
        isToday: this.areSameDate(normalizedDate, today),
        isSelected: this.areSameDate(normalizedDate, selected),
      };
    });
  }

  previousDetailedFilterDateMonth(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const current = this.detailedFilterDateViewMonth();
    this.detailedFilterDateViewMonth.set(
      new Date(current.getFullYear(), current.getMonth() - 1, 1),
    );
  }

  nextDetailedFilterDateMonth(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const current = this.detailedFilterDateViewMonth();
    this.detailedFilterDateViewMonth.set(
      new Date(current.getFullYear(), current.getMonth() + 1, 1),
    );
  }

  selectDetailedFilterDate(filterId: string, isoDate: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.updateDetailedFilterValue(filterId, String(isoDate ?? '').trim());
    this.openDetailedFilterDatePickerId.set(null);
  }

  clearDetailedFilterDate(filterId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.updateDetailedFilterValue(filterId, '');
    this.openDetailedFilterDatePickerId.set(null);
  }

  isSelectFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'select';
  }

  isMultiSelectFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'multiSelect';
  }

  isCheckboxFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'checkbox';
  }

  isToggleFilter(filter: ITableDetailedFilter): boolean {
    return this.resolveDetailedFilterControlType(filter) === 'toggle';
  }

  updateDetailedToggleFilterValue(filterId: string, checked: boolean): void {
    const filter = this.detailedFilters().find((candidate) => candidate.id === filterId);
    if (!filter) {
      return;
    }
    this.updateDetailedFilterValue(filterId, this.resolveFilterToggleValue(filter.column, checked));
  }

  resolveDetailedFilterOptions(filter: ITableDetailedFilter): ITableDetailedFilterOption[] {
    return Array.isArray(filter?.options) ? filter.options : [];
  }

  useDetailedFilterOptionSelect(filter: ITableDetailedFilter): boolean {
    if (!filter) {
      return false;
    }
    const controlType = this.resolveDetailedFilterControlType(filter);
    if (controlType !== 'checkbox' && controlType !== 'toggle' && controlType !== 'boolean') {
      return false;
    }
    return this.resolveDetailedFilterOptions(filter).length > 0;
  }

  resolveDetailedBooleanOptions(filter: ITableDetailedFilter): ITableDetailedFilterOption[] {
    const configured = this.resolveDetailedFilterOptions(filter);
    if (configured.length > 0) {
      return configured;
    }
    return [
      { label: 'True', value: 'true' },
      { label: 'False', value: 'false' },
    ];
  }

  filterValueAsString(value: unknown): string {
    return String(value ?? '');
  }

  isFilterOptionSelected(filter: ITableDetailedFilter, optionValue: string): boolean {
    return this.resolveSelectedFilterOptionValues(filter).includes(
      String(optionValue ?? '').trim(),
    );
  }

  isFilterValueTrue(filter: ITableDetailedFilter): boolean {
    return this.filterValueAsString(filter?.value).trim() !== 'false';
  }

  isToggleFilterValueTrue(filter: ITableDetailedFilter): boolean {
    return (
      this.filterValueAsString(filter?.value).trim() ===
      this.resolveFilterToggleValue(filter?.column, true)
    );
  }

  onDetailedFilterMultiSelectChange(filterId: string, event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    if (!target) {
      return;
    }
    const selectedValues = Array.from(target.selectedOptions).map((option) =>
      String(option?.value ?? '').trim(),
    );
    const filter = this.detailedFilters().find((candidate) => candidate.id === filterId);
    const delimiter = this.resolveFilterMultiDelimiter(filter?.column);
    this.updateDetailedFilterValue(filterId, selectedValues.join(delimiter));
  }

  toggleDetailedFilterMultiSelectMenu(filterId: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const next = this.openDetailedFilterMultiSelectId() === filterId ? null : filterId;
    this.openDetailedFilterMultiSelectId.set(next);
  }

  isDetailedFilterMultiSelectOpen(filterId: string): boolean {
    return this.openDetailedFilterMultiSelectId() === filterId;
  }

  resolveDetailedFilterMultiSelectLabel(filter: ITableDetailedFilter): string {
    const selectedValues = this.resolveSelectedFilterOptionValues(filter);
    if (selectedValues.length === 0) {
      return '';
    }
    const optionMap = new Map<string, string>(
      this.resolveDetailedFilterOptions(filter).map((option) => [
        String(option.value ?? '').trim(),
        String(option.label ?? '').trim(),
      ]),
    );
    const labels = selectedValues
      .map((value) => optionMap.get(value) ?? value)
      .filter((value) => String(value ?? '').trim().length > 0);
    if (labels.length <= 2) {
      return labels.join(', ');
    }
    return `${labels[0]}, +${labels.length - 1}`;
  }

  hasDetailedFilterSelectedOptions(filter: ITableDetailedFilter): boolean {
    return this.resolveSelectedFilterOptionValues(filter).length > 0;
  }

  onDetailedFilterMultiSelectOptionToggle(
    filterId: string,
    optionValue: string,
    checked: boolean,
  ): void {
    const filter = this.detailedFilters().find((candidate) => candidate.id === filterId);
    if (!filter) {
      return;
    }
    const normalizedOptionValue = String(optionValue ?? '').trim();
    if (!normalizedOptionValue) {
      return;
    }
    const selectedValues = this.resolveSelectedFilterOptionValues(filter);
    const nextValues = checked
      ? Array.from(new Set([...selectedValues, normalizedOptionValue]))
      : selectedValues.filter((entry) => entry !== normalizedOptionValue);
    const delimiter = this.resolveFilterMultiDelimiter(filter.column);
    this.updateDetailedFilterValue(filterId, nextValues.join(delimiter));
  }

  isExportColumnSelected(column: ITableColumnConfig): boolean {
    const key = String(column?.key ?? '').trim();
    if (!key) {
      return false;
    }
    return this.exportSelectedColumnKeys().includes(key);
  }

  onExportColumnSelectionChange(column: ITableColumnConfig, event: Event): void {
    const key = String(column?.key ?? '').trim();
    this.toggleExportColumnSelection(key, event);
  }

  exportBusyLabel(): string {
    return this.exportBusy() ? 'table.export.busy' : '';
  }

  async exportCsv(columns?: ITableColumnConfig[]): Promise<void> {
    await this.exportRows('csv', columns);
  }

  async exportExcel(columns?: ITableColumnConfig[]): Promise<void> {
    await this.exportRows('excel', columns);
  }

  async exportPdf(columns?: ITableColumnConfig[]): Promise<void> {
    await this.exportRows('pdf', columns);
  }

  async onHeaderTemplateClick(event: MouseEvent): Promise<void> {
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      table: {
        name: String(this.model()?.name ?? '').trim(),
        quickSearch: this.quickSearchTerm(),
        filters: this.detailedFilters(),
      },
      quickSearch: this.quickSearchTerm(),
      filters: this.detailedFilters(),
      ...this.buildSelectionRuntimeContext(),
    } as Record<string, unknown>;
    await this.templateEngineService.handleTemplateClickEvent(event, runtimeContext, this.model());
  }

  toggleHeaderCenterAddMenu(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.openActionMenuRow.set(null);
    this.openSelectionActionMenu.set(false);
    this.openExportMenu.set(false);
    this.openDetailedFilterMultiSelectId.set(null);
    const opening = !this.headerCenterAddMenuOpen();
    if (opening) {
      this.positionHeaderAddMenu(event.currentTarget as HTMLElement | null);
    }
    this.headerCenterAddMenuOpen.set(opening);
  }

  /**
   * Places the add-element menu under its button, or above it when the space below is
   * short, in viewport coordinates. Inside a tab, a panel or a scrolled container the
   * menu used to be cut off by the container's edge.
   */
  private positionHeaderAddMenu(trigger: HTMLElement | null): void {
    if (!trigger || typeof window === 'undefined') {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const width = 220;
    const gap = 6;
    const pad = 8;
    const wanted = Math.min(280, this.headerCenterAddOptions.length * 33 + 10);
    const below = window.innerHeight - rect.bottom - gap - pad;
    const above = rect.top - gap - pad;
    const openUp = below < wanted && above > below;
    const maxHeight = Math.max(120, Math.min(280, openUp ? above : below));
    const left = Math.min(Math.max(rect.right - width, pad), window.innerWidth - width - pad);
    const top = openUp ? rect.top - gap - Math.min(wanted, maxHeight) : rect.bottom + gap;
    const viewport = resolveFixedViewport(trigger);
    this.headerAddMenuPosition.set({ top: top - viewport.top, left: left - viewport.left, maxHeight });
    // A fixed menu would stay put while the page under it scrolls, so a scroll closes it.
    window.addEventListener('scroll', () => this.headerCenterAddMenuOpen.set(false), {
      capture: true,
      once: true,
    });
  }

  addHeaderCenterElementByType(type: string, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isEditor()) {
      return;
    }
    const created = this.createHeaderCenterElement(type, null);
    if (!created) {
      return;
    }
    const structure = this.structureService.getStructure();
    if (!structure?.elements) {
      return;
    }
    structure.elements[created.name] = created;
    this.insertHeaderCenterElementName(created.name);
    this.configVersion.update((value) => value + 1);
    this.eventService.onDrop.fire({ payload: created });
    this.focusHeaderCenterElement(created);
    this.headerCenterAddMenuOpen.set(false);
  }

  onHeaderCenterDragOver(event: DragEvent): void {
    if (!StateService.isEditor()) {
      return;
    }
    const intent = this.resolveHeaderCenterDropIntent(event);
    this.headerCenterDropActive.set(true);
    this.headerCenterDropAllowed.set(intent.accepted);
    if (!intent.accepted) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = intent.existingElementName ? 'move' : 'copy';
    }
  }

  onHeaderCenterDragLeave(event: DragEvent): void {
    if (!StateService.isEditor()) {
      return;
    }
    const host = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    if (host && related && host.contains(related)) {
      return;
    }
    this.headerCenterDropActive.set(false);
    this.headerCenterDropAllowed.set(false);
  }

  onHeaderCenterDrop(event: DragEvent): void {
    if (!StateService.isEditor()) {
      return;
    }
    const intent = this.resolveHeaderCenterDropIntent(event);
    this.headerCenterDropActive.set(false);
    this.headerCenterDropAllowed.set(false);
    if (!intent.accepted || !intent.type) {
      return;
    }
    let insertIndex = this.resolveHeaderCenterInsertIndex(event);
    event.preventDefault();
    event.stopPropagation();
    if (intent.existingElementName) {
      const existing = this.structureService.getElement(intent.existingElementName);
      if (!existing) {
        return;
      }
      const currentIndex = this.headerCenterElementNames().indexOf(intent.existingElementName);
      if (currentIndex >= 0 && currentIndex < insertIndex) {
        insertIndex -= 1;
      }
      this.structureService.removeFromPage(intent.existingElementName);
      this.insertHeaderCenterElementName(intent.existingElementName, insertIndex);
      this.configVersion.update((value) => value + 1);
      this.eventService.onDrop.fire({ payload: existing });
      this.focusHeaderCenterElement(existing);
      return;
    }
    const created = this.createHeaderCenterElement(intent.type, intent.sourceModel);
    if (!created) {
      return;
    }
    const structure = this.structureService.getStructure();
    if (!structure?.elements) {
      return;
    }
    structure.elements[created.name] = created;
    this.insertHeaderCenterElementName(created.name, insertIndex);
    this.configVersion.update((value) => value + 1);
    this.eventService.onDrop.fire({ payload: created });
    this.focusHeaderCenterElement(created);
  }

  removeHeaderCenterElement(elementName: string, event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return;
    }
    const existing = this.structureService.getElement(normalizedName);
    if (existing) {
      this.structureService.removeFromElement(normalizedName);
    } else {
      this.model().headerCenterElements = this.headerCenterElementNames().filter(
        (name) => name !== normalizedName,
      );
    }
    this.configVersion.update((value) => value + 1);
  }

  focusHeaderCenterElementByName(elementName: string, event?: MouseEvent): void {
    if (!this.isEditor()) {
      return;
    }
    const target = event?.target as HTMLElement | null;
    if (target?.closest('.nvb-table-toolbar__drop-remove')) {
      return;
    }
    event?.preventDefault();
    event?.stopPropagation();
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return;
    }
    const element = this.structureService.getElement(normalizedName);
    if (!element) {
      return;
    }
    this.focusHeaderCenterElement(element);
  }

  isHeaderCenterElementFocused(elementName: string): boolean {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return false;
    }
    return this.focusedHeaderCenterElementName() === normalizedName;
  }

  previousPage(): void {
    this.setPageIndex(this.pageIndex() - 1);
  }

  nextPage(): void {
    this.setPageIndex(this.pageIndex() + 1);
  }

  firstPage(): void {
    this.setPageIndex(0);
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
    if (this.model().lazyLoad && this.hasDataSource()) {
      this.loadTableData(true);
      return;
    }
    this.applyClientState();
  }

  onTableScroll(event: Event): void {
    const target = event.target as HTMLElement | null;
    this.updateStickyHeaderCloneMetrics(undefined, target);
    if (!this.virtualScrollEnabled()) {
      return;
    }
    this.syncVirtualScrollWindow(target);
  }

  toggleActionMenu(rowIndex: number, actionCount: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isEditor()) {
      return;
    }
    this.openExportMenu.set(false);
    this.openSelectionActionMenu.set(false);
    this.headerCenterAddMenuOpen.set(false);
    if (this.openActionMenuRow() === rowIndex) {
      this.openActionMenuRow.set(null);
      return;
    }
    const floatingMenu = this.resolveFloatingMenuPosition(
      event.currentTarget as HTMLElement | null,
      160,
      this.estimateFloatingMenuHeight(actionCount),
    );
    this.rowActionMenuPosition.set(floatingMenu.position);
    this.rowActionMenuStyle.set(floatingMenu.style);
    this.openActionMenuRow.set(rowIndex);
  }

  toggleSelectionActionMenu(actionCount: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isEditor()) {
      return;
    }
    this.openExportMenu.set(false);
    this.openActionMenuRow.set(null);
    this.headerCenterAddMenuOpen.set(false);
    const opening = !this.openSelectionActionMenu();
    if (opening) {
      const floatingMenu = this.resolveFloatingMenuPosition(
        event.currentTarget as HTMLElement | null,
        190,
        this.estimateFloatingMenuHeight(actionCount),
      );
      this.selectionActionMenuPosition.set(floatingMenu.position);
      this.selectionActionMenuStyle.set(floatingMenu.style);
    }
    this.openSelectionActionMenu.set(opening);
  }

  toggleExportMenu(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isEditor()) {
      return;
    }
    if (this.exportBusy()) {
      return;
    }
    this.openExportSelectionDialog();
  }

  setExportFormat(format: TableExportFormat): void {
    this.exportFormat.set(format);
    try {
      localStorage.setItem(EXPORT_FORMAT_STORAGE_KEY, format);
    } catch {
      // Storage can be unavailable (private mode); remembering the format is only a convenience.
    }
  }

  setExportScope(scope: TableExportScope): void {
    this.exportScope.set(scope);
  }

  onExportFileNameInput(value: string): void {
    this.exportFileNameDraft.set(String(value ?? ''));
  }

  /** Exports with the choices made in the dialog. */
  async confirmExport(event?: Event): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.exportBusy() || this.exportRowCount() === 0) {
      return;
    }
    const columns = this.exportUsesColumnPicker() ? this.selectedExportColumns() : this.exportColumns();
    if (columns.length === 0) {
      return;
    }
    await this.exportRows(this.exportFormat(), columns);
    this.openExportDialog.set(false);
  }

  onExportDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.closeExportSelectionDialog();
      return;
    }
    const target = event.target as HTMLElement | null;
    if (event.key === 'Enter' && target?.tagName !== 'BUTTON') {
      void this.confirmExport(event);
    }
  }

  onExportScopeToggle(event: Event): void {
    event.stopPropagation();
    const target = event.target as HTMLInputElement | null;
    this.exportScope.set(target?.checked ? 'all' : 'current');
  }

  async runExport(
    format: 'csv' | 'excel' | 'pdf',
    event?: Event,
    columns?: ITableColumnConfig[],
  ): Promise<void> {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.openExportMenu.set(false);
    this.openExportDialog.set(false);
    if (format === 'csv') {
      await this.exportCsv(columns);
      return;
    }
    if (format === 'excel') {
      await this.exportExcel(columns);
      return;
    }
    await this.exportPdf(columns);
  }

  openExportSelectionDialog(): void {
    this.openActionMenuRow.set(null);
    this.openSelectionActionMenu.set(false);
    this.openExportMenu.set(false);
    this.headerCenterAddMenuOpen.set(false);
    const columnKeys = this.exportColumns().map((column) => String(column?.key ?? '').trim());
    this.exportSelectedColumnKeys.set(columnKeys);
    try {
      const stored = localStorage.getItem(EXPORT_FORMAT_STORAGE_KEY);
      if (stored === 'excel' || stored === 'csv' || stored === 'pdf') {
        this.exportFormat.set(stored);
      }
    } catch {
      // Keep the default format.
    }
    // Selected rows are the most specific intent; otherwise people mean the whole table.
    this.exportScope.set(this.exportSelectedCount() > 0 ? 'selected' : 'all');
    this.exportFileNameDraft.set(this.buildExportFileName());
    this.openExportDialog.set(true);
  }

  selectAllExportColumns(selectAll: boolean): void {
    this.exportSelectedColumnKeys.set(
      selectAll ? this.exportColumns().map((column) => String(column?.key ?? '').trim()) : [],
    );
  }

  closeExportSelectionDialog(): void {
    this.openExportDialog.set(false);
  }

  toggleAllExportColumns(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    if (target.checked) {
      const columnKeys = this.exportColumns().map((column) => String(column?.key ?? '').trim());
      this.exportSelectedColumnKeys.set(columnKeys);
      return;
    }
    this.exportSelectedColumnKeys.set([]);
  }

  toggleExportColumnSelection(columnKey: string, event: Event): void {
    const normalizedKey = String(columnKey ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    const next = new Set(this.exportSelectedColumnKeys());
    if (target.checked) {
      next.add(normalizedKey);
    } else {
      next.delete(normalizedKey);
    }
    this.exportSelectedColumnKeys.set(Array.from(next));
  }

  async runExportFromDialog(format: 'csv' | 'excel' | 'pdf', event: Event): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    if (this.exportBusy()) {
      return;
    }
    const columns = this.selectedExportColumns();
    if (columns.length === 0) {
      return;
    }
    await this.runExport(format, undefined, columns);
  }

  selectionActionsLabel(): string {
    const configuredLabel = String(this.model()?.selectionActionsLabel ?? '').trim();
    if (configuredLabel) {
      return configuredLabel;
    }
    return this.model().actionsLabel || 'table.actions';
  }

  runRowAction(action: ITableRowActionConfig, row: Record<string, unknown>, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const runtimeContext = this.buildRowActionRuntimeContext(row);
    void this.runTableAction(action, runtimeContext);
    this.openActionMenuRow.set(null);
  }

  runColumnCellAction(
    action: ITableRowActionConfig,
    row: Record<string, unknown>,
    event: Event,
    column?: ITableColumnConfig,
    parentRow?: Record<string, unknown>,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    const runtimeContext = column
      ? this.buildColumnRuntimeContext(row, column, parentRow)
      : this.buildRowActionRuntimeContext(row, parentRow);
    void this.runTableAction(action, runtimeContext);
  }

  onColumnCellActionSelect(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    event: Event,
    parentRow?: Record<string, unknown>,
  ): void {
    event.stopPropagation();
    const target = event.target as HTMLSelectElement | null;
    const selectedValue = String(target?.value ?? '').trim();
    if (!selectedValue) {
      return;
    }
    const actions = this.visibleColumnCellActions(row, column, parentRow);
    const selectedAction =
      actions.find(
        (action, index) => this.resolveColumnCellActionOptionValue(action, index) === selectedValue,
      ) ?? null;
    if (!selectedAction) {
      if (target) {
        target.value = '';
      }
      return;
    }
    const runtimeContext = this.buildColumnRuntimeContext(row, column, parentRow);
    void this.runTableAction(selectedAction, runtimeContext);
    if (target) {
      target.value = '';
    }
  }

  runExpandedRowAction(
    action: ITableRowActionConfig,
    parentRow: Record<string, unknown>,
    row: Record<string, unknown>,
    event: Event,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    const runtimeContext = this.buildRowActionRuntimeContext(row, parentRow);
    void this.runTableAction(action, runtimeContext);
  }

  onExpandedRowActionSelect(
    parentRow: Record<string, unknown>,
    row: Record<string, unknown>,
    event: Event,
  ): void {
    event.stopPropagation();
    const target = event.target as HTMLSelectElement | null;
    const selectedValue = String(target?.value ?? '').trim();
    if (!selectedValue) {
      return;
    }
    const actions = this.visibleExpandedRowActions(parentRow, row);
    const selectedAction =
      actions.find(
        (action, index) =>
          this.resolveExpandedRowActionOptionValue(action, index) === selectedValue,
      ) ?? null;
    if (!selectedAction) {
      if (target) {
        target.value = '';
      }
      return;
    }
    const runtimeContext = this.buildRowActionRuntimeContext(row, parentRow);
    void this.runTableAction(selectedAction, runtimeContext);
    if (target) {
      target.value = '';
    }
  }

  runSelectionAction(action: ITableRowActionConfig, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const runtimeContext = this.buildSelectionActionRuntimeContext();
    void this.runTableAction(action, runtimeContext);
    this.openSelectionActionMenu.set(false);
  }

  onRowClick(row: Record<string, unknown>, rowIndex: number, event: MouseEvent): void {
    if (this.isEditor()) {
      return;
    }
    if (this.isInlineEditRow(row, rowIndex)) {
      return;
    }
    this.clickedRowKey.set(
      this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex)),
    );
    this.syncSelectedRowContext();
    const shouldOpenDetailsOnClick =
      this.rowDetailsEnabled() &&
      !this.showExpandChevronColumn() &&
      Boolean(this.model()?.rowClickOpensDetails) &&
      Number(event?.detail ?? 1) <= 1;
    const actions = Array.isArray(this.model()?.rowClickActions)
      ? this.model().rowClickActions
      : [];
    if (actions.length > 0) {
      const runtimeContext = {
        ...this.buildRowActionRuntimeContext(row),
        rowIndex: this.resolveAbsoluteRowIndex(rowIndex),
        active: true,
      } as Record<string, unknown>;
      for (const action of actions) {
        const trigger = String(action?.trigger ?? 'click')
          .trim()
          .toLowerCase();
        if (trigger !== 'click' && trigger !== 'change') {
          continue;
        }
        void this.runTableAction(action, runtimeContext);
      }
    }
    if (shouldOpenDetailsOnClick) {
      this.toggleRowExpand(row, rowIndex, event);
    }
  }

  onRowDoubleClick(row: Record<string, unknown>, rowIndex: number, event: MouseEvent): void {
    if (this.isEditor()) {
      return;
    }
    if (
      this.inlineEditEnabled() &&
      this.inlineEditStartMode() === 'doubleClick' &&
      this.hasInlineEditableColumns() &&
      !this.isInlineEditRow(row, rowIndex)
    ) {
      this.startInlineEdit(row, rowIndex, event);
      return;
    }
    if (this.model()?.rowClickOpensDetails) {
      return;
    }
    if (this.showExpandChevronColumn()) {
      return;
    }
    if (!this.rowDetailsEnabled()) {
      return;
    }
    this.toggleRowExpand(row, rowIndex, event);
  }

  isRowActive(row: Record<string, unknown>, rowIndex: number): boolean {
    const key = this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex));
    return this.activeRowKey() === key;
  }

  isInlineEditableColumn(column: ITableColumnConfig | undefined): boolean {
    if (!column) {
      return false;
    }
    // An `element` column already renders its own control in every row, so it
    // never takes part in the inline-edit flow.
    if (this.isElementColumn(column)) {
      return false;
    }
    return Boolean(column.editable) && String(column.key ?? '').trim().length > 0;
  }

  isInlineEditRow(row: Record<string, unknown>, rowIndex: number): boolean {
    if (!this.inlineEditEnabled()) {
      return false;
    }
    const key = this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex));
    return this.editingRowKey() === key && !!this.editingRowDraft();
  }

  isInlineEditBusy(row: Record<string, unknown>, rowIndex: number): boolean {
    return this.isInlineEditRow(row, rowIndex) && this.editingRowSaving();
  }

  resolveInlineEditorType(column: ITableColumnConfig): TableInlineEditorType {
    const configuredType = String(column?.editorType ?? 'auto')
      .trim()
      .toLowerCase();
    if (configuredType === 'text') return 'text';
    if (configuredType === 'number') return 'number';
    if (configuredType === 'date') return 'date';
    if (configuredType === 'textarea') return 'textarea';
    if (configuredType === 'checkbox') return 'checkbox';
    if (configuredType === 'toggle') return 'toggle';
    if (configuredType === 'select') return 'select';
    const columnType = this.resolveColumnType(column);
    if (columnType === 'number') return 'number';
    if (columnType === 'date') return 'date';
    if (columnType === 'boolean' || columnType === 'singleCheckbox') return 'checkbox';
    if (columnType === 'toggleSwitch') return 'toggle';
    return 'text';
  }

  resolveInlineEditorPlaceholder(column: ITableColumnConfig): string {
    return String(column?.editorPlaceholder ?? '');
  }

  resolveInlineEditorValue(column: ITableColumnConfig): unknown {
    const draft = this.editingRowDraft();
    if (!draft) {
      return null;
    }
    return get(draft, String(column?.key ?? '').trim());
  }

  resolveInlineSelectOptions(column: ITableColumnConfig): ITableInlineEditorOption[] {
    const options = Array.isArray(column?.editorOptions) ? column.editorOptions : [];
    const labelKey = String(column?.editorOptionLabelKey ?? 'label').trim() || 'label';
    const valueKey = String(column?.editorOptionValueKey ?? 'value').trim() || 'value';
    return options.map((entry) => ({
      label: String(entry?.[labelKey] ?? entry?.['label'] ?? entry?.[valueKey] ?? ''),
      rawValue: entry?.[valueKey],
    }));
  }

  startInlineEdit(row: Record<string, unknown>, rowIndex: number, event?: Event | null): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.inlineEditEnabled() || !this.hasInlineEditableColumns()) {
      return;
    }
    if (this.editingRowSaving()) {
      return;
    }
    const key = this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex));
    this.openActionMenuRow.set(null);
    this.editingOriginalRow.set(row);
    this.editingRowDraft.set(cloneDeep(row));
    this.editingRowKey.set(key);
  }

  cancelInlineEdit(event?: Event | null): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.editingRowSaving()) {
      return;
    }
    this.clearInlineEditState();
  }

  async saveInlineEdit(
    row: Record<string, unknown>,
    rowIndex: number,
    event?: Event | null,
  ): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();
    if (!this.isInlineEditRow(row, rowIndex) || this.editingRowSaving()) {
      return;
    }
    const draft = this.editingRowDraft();
    const originalRow = this.editingOriginalRow() ?? row;
    if (!draft) {
      return;
    }
    const nextRow = cloneDeep(draft);
    const changedValues = this.buildInlineChangedValues(originalRow, nextRow);
    const saveDataSourceName = this.inlineEditSaveDataSourceName();
    this.editingRowSaving.set(true);
    try {
      if (saveDataSourceName) {
        await firstValueFrom(
          this.dataSourceService.reloadDataSource$(saveDataSourceName, this.model(), {
            ...this.buildRowActionRuntimeContext(nextRow),
            row: nextRow,
            item: nextRow,
            originalRow,
            draftRow: nextRow,
            changedValues,
            rowIndex: this.resolveAbsoluteRowIndex(rowIndex),
            inlineEdit: true,
            table: {
              name: String(this.model()?.name ?? '').trim(),
              rowIndex: this.resolveAbsoluteRowIndex(rowIndex),
              changedValues,
            },
          }),
        );
      }
      this.commitInlineEditRow(originalRow, nextRow);
      this.clearInlineEditState();
    } catch (error) {
      console.warn('[Table] Failed to save inline edit.', {
        table: this.model()?.name,
        dataSourceName: saveDataSourceName,
        error,
      });
    } finally {
      this.editingRowSaving.set(false);
    }
  }

  updateInlineEditValue(column: ITableColumnConfig, value: unknown, event?: Event | null): void {
    event?.stopPropagation();
    const key = String(column?.key ?? '').trim();
    const currentDraft = this.editingRowDraft();
    if (!key || !currentDraft) {
      return;
    }
    const nextDraft = cloneDeep(currentDraft);
    set(nextDraft, key, value);
    this.editingRowDraft.set(nextDraft);
  }

  rowActionsUseDropdown(): boolean {
    return this.rowActionsDisplayMode() === 'dropdown';
  }

  rowActionsUseBorderlessDropdownToggle(): boolean {
    return this.rowActionsDropdownButtonStyle() === 'borderless';
  }

  rowActionsUseIconButtons(): boolean {
    return this.rowActionsDisplayMode() === 'iconButtons';
  }

  rowActionsUseButtons(): boolean {
    return this.rowActionsDisplayMode() === 'buttons';
  }

  actionHidesText(action: ITableRowActionConfig): boolean {
    return Boolean(action?.hideText);
  }

  actionRendersText(action: ITableRowActionConfig, usesButtons: boolean): boolean {
    return !this.actionHidesText(action) && (usesButtons || !this.resolveActionIcon(action));
  }

  columnCellActionsEnabled(column: ITableColumnConfig): boolean {
    return Boolean(column?.cellActionsEnabled);
  }

  resolveColumnCellActionsDisplayMode(
    column: ITableColumnConfig,
  ): TableColumnCellActionsDisplayMode {
    const normalized = String(column?.cellActionsDisplayMode ?? '')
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

  columnCellActionsUseDropdown(column: ITableColumnConfig): boolean {
    return this.resolveColumnCellActionsDisplayMode(column) === 'dropdown';
  }

  columnCellActionsUseIconButtons(column: ITableColumnConfig): boolean {
    return this.resolveColumnCellActionsDisplayMode(column) === 'iconButtons';
  }

  columnCellActionsUseButtons(column: ITableColumnConfig): boolean {
    return this.resolveColumnCellActionsDisplayMode(column) === 'buttons';
  }

  resolveColumnCellActionsPlaceholder(column: ITableColumnConfig): string {
    const configured = String(column?.cellActionsPlaceholder ?? '').trim();
    if (configured) {
      return configured;
    }
    return 'Actions';
  }

  isInteractiveColumn(column: ITableColumnConfig | undefined): boolean {
    const type = this.resolveColumnType(column);
    return type === 'toggleSwitch' || type === 'singleCheckbox';
  }

  isToggleSwitchColumn(column: ITableColumnConfig | undefined): boolean {
    return this.resolveColumnType(column) === 'toggleSwitch';
  }

  isSingleCheckboxColumn(column: ITableColumnConfig | undefined): boolean {
    return this.resolveColumnType(column) === 'singleCheckbox';
  }

  resolveInteractiveColumnAriaLabel(column: ITableColumnConfig): string {
    const label = this.resolveColumnLabel(column).trim();
    if (label) {
      return label;
    }
    return this.isToggleSwitchColumn(column) ? 'Toggle switch' : 'Checkbox';
  }

  showColumnHeaderLabel(column: ITableColumnConfig): boolean {
    const rawValue = column?.showHeaderLabel;
    return rawValue === undefined || rawValue === null ? true : this.coerceBooleanValue(rawValue);
  }

  resolveInteractiveColumnChecked(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    parentRow?: Record<string, unknown>,
  ): boolean {
    const fallback = this.coerceBooleanValue(this.resolveCellValue(row, column));
    const condition = String(column?.controlActiveIf ?? '').trim();
    if (!condition) {
      return fallback;
    }
    return this.evaluateColumnBooleanExpression(row, column, condition, parentRow, fallback);
  }

  isInteractiveColumnEnabled(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    parentRow?: Record<string, unknown>,
  ): boolean {
    if (this.isEditor()) {
      return false;
    }
    const condition = String(column?.controlEnabledIf ?? '').trim();
    if (!condition) {
      return true;
    }
    return this.evaluateColumnBooleanExpression(row, column, condition, parentRow, true);
  }

  onInteractiveColumnChange(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    event: Event,
    parentRow?: Record<string, unknown>,
  ): void {
    event.stopPropagation();
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return;
    }
    if (!this.isInteractiveColumnEnabled(row, column, parentRow)) {
      target.checked = this.resolveInteractiveColumnChecked(row, column, parentRow);
      return;
    }
    const checked = Boolean(target.checked);
    const key = String(column?.key ?? '').trim();
    if (key) {
      set(row, key, checked);
    }
    const actions = this.visibleColumnCellActions(row, column, parentRow, {
      checked,
      active: checked,
    }).filter((action) => {
      const trigger = String(action?.trigger ?? 'click')
        .trim()
        .toLowerCase();
      return trigger === 'change' || trigger === 'click';
    });
    if (actions.length === 0) {
      return;
    }
    void this.runInteractiveColumnActions(actions, row, column, checked, parentRow);
  }

  visibleColumnCellActions(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    parentRow?: Record<string, unknown>,
    extras?: Record<string, unknown>,
  ): ITableRowActionConfig[] {
    if (!this.columnCellActionsEnabled(column)) {
      return [];
    }
    const actions = Array.isArray(column?.cellActions) ? column.cellActions : [];
    if (actions.length === 0) {
      return [];
    }
    const runtimeContext = this.buildColumnRuntimeContext(row, column, parentRow, extras);
    return actions.filter((action) => this.isActionVisible(action, row, runtimeContext));
  }

  visibleRowActions(row: Record<string, unknown>): ITableRowActionConfig[] {
    const actions = Array.isArray(this.model()?.rowActions) ? this.model().rowActions : [];
    if (actions.length === 0) {
      return [];
    }
    const runtimeContext = this.buildRowActionRuntimeContext(row);
    return actions.filter((action) => this.isActionVisible(action, row, runtimeContext));
  }

  visibleExpandedRowActions(
    parentRow: Record<string, unknown>,
    row: Record<string, unknown>,
  ): ITableRowActionConfig[] {
    const actions = this.expandedRowActions();
    if (actions.length === 0) {
      return [];
    }
    const runtimeContext = this.buildRowActionRuntimeContext(row, parentRow);
    return actions.filter((action) => this.isActionVisible(action, row, runtimeContext));
  }

  resolveExpandedRowActionsPlaceholder(): string {
    const configured = String(this.model()?.actionsLabel ?? '').trim();
    return configured || 'Actions';
  }

  visibleSelectionActions(): ITableRowActionConfig[] {
    const actions = this.selectionActions();
    if (actions.length === 0 || !this.selectionEnabled() || this.selectedRowsCount() <= 0) {
      return [];
    }
    const runtimeContext = this.buildSelectionActionRuntimeContext();
    return actions.filter((action) => this.isActionConditionVisible(action, runtimeContext));
  }

  visibleHeaderActions(): ITableRowActionConfig[] {
    const actions = this.headerActions();
    if (actions.length === 0 || !this.headerControlsEnabled()) {
      return [];
    }
    const runtimeContext = this.buildHeaderActionRuntimeContext();
    return actions.filter((action) => this.isActionConditionVisible(action, runtimeContext));
  }

  renderHeaderActionsAtStart(): boolean {
    return this.headerActionsPosition() === 'start';
  }

  renderHeaderActionsAtCenter(): boolean {
    return this.headerActionsPosition() === 'center';
  }

  renderHeaderActionsAtEnd(): boolean {
    return this.headerActionsPosition() === 'end';
  }

  renderHeaderActionsAsDropdown(): boolean {
    return this.headerActionsDisplayMode() === 'dropdown';
  }

  renderHeaderActionsAsButtons(): boolean {
    return this.headerActionsDisplayMode() !== 'dropdown';
  }

  headerActionsDropdownPlaceholder(): string {
    const configured = String(this.model()?.headerActionsDropdownPlaceholder ?? '').trim();
    return configured || this.headerMenuPlaceholder();
  }

  onHeaderActionDropdownChange(value: string): void {
    if (this.isEditor()) {
      this.headerActionDropdownValue.set('');
      return;
    }
    const normalizedValue = String(value ?? '').trim();
    this.headerActionDropdownValue.set(normalizedValue);
    if (!normalizedValue) {
      return;
    }
    if (this.headerActionsDropdownTrigger() === 'change') {
      this.runHeaderDropdownActionByValue(normalizedValue);
    }
  }

  onHeaderActionDropdownBlur(): void {
    if (this.isEditor()) {
      this.headerActionDropdownValue.set('');
      return;
    }
    if (this.headerActionsDropdownTrigger() !== 'blur') {
      return;
    }
    const selectedValue = String(this.headerActionDropdownValue() ?? '').trim();
    if (!selectedValue) {
      return;
    }
    this.runHeaderDropdownActionByValue(selectedValue);
  }

  headerMenuPlaceholder(): string {
    const configured = String(this.model()?.headerMenuPlaceholder ?? '').trim();
    if (configured) {
      return configured;
    }
    return 'Select action';
  }

  onHeaderMenuChange(value: string): void {
    if (this.isEditor()) {
      this.headerMenuValue.set('');
      return;
    }
    const normalizedValue = String(value ?? '');
    this.headerMenuValue.set(normalizedValue);
    const selectedOption = this.headerMenuOptions().find(
      (option) => option.value === normalizedValue,
    );
    if (!selectedOption) {
      return;
    }
    void this.runHeaderMenuActions(selectedOption);
  }

  runHeaderAction(action: ITableRowActionConfig, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.isEditor()) {
      return;
    }
    const runtimeContext = this.buildHeaderActionRuntimeContext();
    void this.runTableAction(action, runtimeContext);
  }

  private coerceBooleanValue(value: unknown): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value !== 0;
    }
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (!normalized) {
      return false;
    }
    return ['1', 'true', 'y', 'yes', 'on'].includes(normalized);
  }

  private buildColumnRuntimeContext(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    parentRow?: Record<string, unknown>,
    extras?: Record<string, unknown>,
  ): Record<string, unknown> {
    const runtimeContext = this.buildRowActionRuntimeContext(row, parentRow);
    const cellValue = this.resolveCellValue(row, column);
    return {
      ...runtimeContext,
      column,
      cellValue,
      columnValue: cellValue,
      ...(extras ?? {}),
    } as Record<string, unknown>;
  }

  private evaluateColumnBooleanExpression(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    expression: string,
    parentRow?: Record<string, unknown>,
    fallback = false,
  ): boolean {
    const normalizedExpression = this.normalizeConditionExpression(expression);
    if (!normalizedExpression) {
      return fallback;
    }
    try {
      const contextualExpression = this.expressionService
        .applyContextToExpression(normalizedExpression, this.model())
        .trim();
      if (!contextualExpression) {
        return fallback;
      }
      return Boolean(
        this.expressionService.runPropertyConditionSync(
          this.buildColumnRuntimeContext(row, column, parentRow),
          contextualExpression,
        ),
      );
    } catch {
      return fallback;
    }
  }

  private async runInteractiveColumnActions(
    actions: ITableRowActionConfig[],
    row: Record<string, unknown>,
    column: ITableColumnConfig,
    checked: boolean,
    parentRow?: Record<string, unknown>,
  ): Promise<void> {
    const runtimeContext = this.buildColumnRuntimeContext(row, column, parentRow, {
      checked,
      active: checked,
    });
    for (const action of actions) {
      await this.runTableAction(action, runtimeContext);
    }
  }

  resolveCellText(row: Record<string, unknown>, column: ITableColumnConfig): string {
    if (this.isInteractiveColumn(column)) {
      return this.resolveInteractiveColumnChecked(row, column) ? 'true' : 'false';
    }
    const value = this.resolveCellValue(row, column);
    if (value === null || value === undefined) {
      return '';
    }
    if (column.type === 'date' || column.type === 'dateTime') {
      return this.formatColumnDateValue(value, column);
    }
    if (column.type === 'number') {
      return this.formatColumnNumberValue(value, column);
    }
    if (column.type === 'boolean') {
      return value ? 'true' : 'false';
    }
    return String(value);
  }

  /**
   * Renders a raw timestamp (`2026-07-25T07:11:43.724948Z`) the way the view's
   * locale writes dates. A custom pattern wins over the locale default so a column
   * can pin an exact shape such as `yyyy-MM-dd HH:mm:ss`.
   */
  private formatColumnDateValue(value: unknown, column: ITableColumnConfig): string {
    const dateValue = this.coerceColumnDate(value);
    if (!dateValue) {
      return String(value ?? '');
    }
    const pattern = String(column?.dateFormatPattern ?? '').trim();
    if (pattern) {
      return this.formatDateWithPattern(dateValue, pattern);
    }
    return this.localeFormatService.formatDateTimeValue(
      dateValue,
      column.type === 'dateTime' ? 'datetime' : 'date',
      Boolean(column?.dateIncludeSeconds),
      String(column?.formatLocale ?? '').trim(),
    );
  }

  private formatColumnNumberValue(value: unknown, column: ITableColumnConfig): string {
    const numericValue =
      typeof value === 'number'
        ? value
        : this.localeFormatService.parseNumber(value, String(column?.formatLocale ?? '').trim());
    if (numericValue === null || !Number.isFinite(numericValue)) {
      return String(value ?? '');
    }
    const useGrouping =
      column?.numberUseGrouping === undefined || column?.numberUseGrouping === null
        ? true
        : Boolean(column.numberUseGrouping);
    return this.localeFormatService.formatNumber(numericValue, {
      locale: this.localeFormatService.resolveLocale(String(column?.formatLocale ?? '').trim()),
      useGrouping,
      minimumFractionDigits:
        this.coerceColumnFractionDigits(column?.numberMinFractionDigits) ?? undefined,
      maximumFractionDigits:
        this.coerceColumnFractionDigits(column?.numberMaxFractionDigits) ?? undefined,
    });
  }

  private coerceColumnDate(value: unknown): Date | null {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      const fromEpoch = new Date(value);
      return Number.isNaN(fromEpoch.getTime()) ? null : fromEpoch;
    }
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    const parsed = new Date(normalized);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private coerceColumnFractionDigits(value: unknown): number | null {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return Math.max(0, Math.min(20, Math.floor(parsed)));
  }

  /**
   * Minimal pattern formatter for the tokens a table column realistically needs.
   * Anything else in the pattern is emitted verbatim, so separators are free-form.
   */
  private formatDateWithPattern(value: Date, pattern: string): string {
    const pad = (input: number, length = 2): string => String(input).padStart(length, '0');
    const hours24 = value.getHours();
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const tokens: Record<string, string> = {
      yyyy: String(value.getFullYear()),
      yy: pad(value.getFullYear() % 100),
      MM: pad(value.getMonth() + 1),
      dd: pad(value.getDate()),
      HH: pad(hours24),
      hh: pad(hours12),
      mm: pad(value.getMinutes()),
      ss: pad(value.getSeconds()),
      SSS: pad(value.getMilliseconds(), 3),
      a: hours24 < 12 ? 'AM' : 'PM',
    };
    return pattern.replace(/yyyy|yy|MM|dd|HH|hh|mm|ss|SSS|a/g, (token) => tokens[token] ?? token);
  }

  resolveColumnLabel(column: ITableColumnConfig): string {
    const configuredLabel = String(column?.label ?? '').trim();
    const resolvedLabel = this.resolveDynamicLabelText(configuredLabel).trim();
    if (resolvedLabel) {
      return resolvedLabel;
    }
    const key = String(column?.key ?? '').trim();
    if (key) {
      return key;
    }
    return configuredLabel;
  }

  resolveCellHtml(row: Record<string, unknown>, column: ITableColumnConfig): string | null {
    const template = this.templateEngineService.resolveTemplateContentByName(
      this.resolveColumnTemplateName(column),
      this.resolveColumnTemplateMarkup(column),
    );
    if (!template) {
      return null;
    }
    const value = this.resolveCellValue(row, column);
    try {
      return this.renderTemplate(template, row, value, {
        __templateFieldMap: this.resolveTemplateFieldMapFromUnknown(
          (column as unknown as Record<string, unknown>)['templateFieldMap'],
        ),
      });
    } catch {
      return null;
    }
  }

  resolveRowTemplateHtml(row: Record<string, unknown>, rowIndex: number): string | null {
    const template = this.rowTemplateSource();
    if (!template) {
      return null;
    }
    try {
      return this.renderTemplate(template, row, row, {
        ...this.buildRowTemplateRuntimeContext(row, rowIndex),
        __templateFieldMap: this.resolveTemplateFieldMapFromUnknown(
          (this.model() as unknown as Record<string, unknown>)?.['rowTemplateFieldMap'],
        ),
      });
    } catch {
      return null;
    }
  }

  async onTemplateContentClick(
    event: MouseEvent,
    row: Record<string, unknown>,
    value: unknown,
    parentRow?: Record<string, unknown>,
  ): Promise<void> {
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      row,
      item: row,
      value,
      parentRow,
      tableRow: parentRow,
      ...this.buildSelectionRuntimeContext(),
    } as Record<string, unknown>;
    await this.templateEngineService.handleTemplateClickEvent(event, runtimeContext, this.model());
  }

  resolveStatusBadge(
    row: Record<string, unknown>,
    column: ITableColumnConfig,
  ): ITableStatusBadge | null {
    if (this.resolveColumnType(column) !== 'status') {
      return null;
    }
    const value = this.resolveCellValue(row, column);
    const rules = Array.isArray(column?.statusRules) ? column.statusRules : [];
    const context = {
      ...(this.dataService.getData() ?? {}),
      row,
      item: row,
      value,
    } as Record<string, unknown>;
    for (const rule of rules) {
      if (!this.matchesStatusRule(rule, context)) {
        continue;
      }
      return {
        label: this.resolveStatusLabel(rule, row, value),
        tone: this.normalizeStatusTone(rule?.tone),
        icon: this.resolveStatusIcon(rule, column),
        rounded: this.resolveStatusRounded(rule),
      };
    }
    return {
      label: String(value ?? ''),
      tone: 'neutral',
      icon: this.resolveStatusIcon(undefined, column),
      rounded: this.resolveStatusRounded(undefined),
    };
  }

  sortIndicator(column: ITableColumnConfig): string {
    if (!column?.sortable) {
      return '';
    }
    if (this.sortField() !== column.key) {
      return 'unfold_more';
    }
    return this.sortDirection() === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  isSortedColumn(column: ITableColumnConfig): boolean {
    if (!column?.sortable) {
      return false;
    }
    return String(this.sortField() ?? '').trim() === String(column?.key ?? '').trim();
  }

  resolveActionLabel(action: ITableRowActionConfig): string {
    const configuredLabel = String(action?.label ?? '').trim();
    if (configuredLabel) {
      return configuredLabel;
    }
    const actionType = String(action?.type ?? '')
      .trim()
      .toLowerCase();
    if (actionType === 'navigate') {
      return 'Navigate';
    }
    if (actionType === 'datasource') {
      return 'Run source';
    }
    if (actionType === 'toast') {
      return 'Toast';
    }
    return 'Action';
  }

  resolveActionIcon(action: ITableRowActionConfig): string | null {
    const explicitIcon = String(action?.icon ?? '').trim();
    if (explicitIcon) {
      return explicitIcon;
    }
    return this.resolveSuggestedActionIcon(action);
  }

  columnAlignClass(column: ITableColumnConfig): string {
    const align = String(column?.align ?? 'left')
      .trim()
      .toLowerCase();
    if (align === 'center') return 'nvb-align-center';
    if (align === 'right') return 'nvb-align-right';
    return 'nvb-align-left';
  }

  columnWidthStyle(column: ITableColumnConfig): string | null {
    const width = String(column?.width ?? '').trim();
    if (!width) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(width)) {
      return `${width}px`;
    }
    return width;
  }

  stickyHeaderCellWidthAt(index: number): number | null {
    const width = this.stickyHeaderCellWidths()[index];
    return Number.isFinite(width) && width > 0 ? width : null;
  }

  stickyHeaderDataColumnStartIndex(): number {
    let offset = 0;
    if (this.showExpandChevronColumn()) {
      offset += 1;
    }
    if (this.selectionEnabled()) {
      offset += 1;
    }
    return offset;
  }

  stickyHeaderActionColumnIndex(): number {
    return this.stickyHeaderDataColumnStartIndex() + this.dataColumns().length;
  }

  resolveColumnDataLabel(column: ITableColumnConfig): string {
    const configuredMobileLabel = String(column?.mobileLabel ?? '').trim();
    if (configuredMobileLabel) {
      const resolvedMobileLabel = this.resolveDynamicLabelText(configuredMobileLabel).trim();
      if (resolvedMobileLabel) {
        return resolvedMobileLabel;
      }
    }
    return this.resolveColumnLabel(column);
  }

  resolveDetailLabel(column: ITableColumnConfig): string {
    const configuredDetailLabel = String(column?.detailLabel ?? '').trim();
    if (configuredDetailLabel) {
      const resolvedDetailLabel = this.resolveDynamicLabelText(configuredDetailLabel).trim();
      if (resolvedDetailLabel) {
        return resolvedDetailLabel;
      }
    }
    const configuredMobileLabel = String(column?.mobileLabel ?? '').trim();
    if (configuredMobileLabel) {
      const resolvedMobileLabel = this.resolveDynamicLabelText(configuredMobileLabel).trim();
      if (resolvedMobileLabel) {
        return resolvedMobileLabel;
      }
    }
    return this.resolveColumnLabel(column);
  }

  toggleRowExpand(row: Record<string, unknown>, rowIndex: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.canExpandRow(row, rowIndex) && !this.alwaysShowExpandChevron()) {
      return;
    }
    const key = this.resolveRowExpansionKey(row, rowIndex);
    const isExpanded = this.expandedRowKeys().includes(key);
    if (isExpanded) {
      this.expandedRowKeys.set([]);
      this.activeRowKey.set(null);
      this.syncActiveRowContext();
      this.cancelExpandedDataLoad();
      this.resetExpandedDataState();
      return;
    }
    this.expandedRowKeys.set([key]);
    this.activeRowKey.set(key);
    this.syncActiveRowContext();
    if (this.usesExpandedDataSource()) {
      this.loadExpandedDataForRow(row, rowIndex, true);
    } else {
      this.resetExpandedDataState();
    }
    if (!isExpanded) {
      void this.runRowExpandActions(row, rowIndex);
    }
  }

  closeExpandedRowPanel(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.expandedRowKeys.set([]);
    this.activeRowKey.set(null);
    this.cancelExpandedDataLoad();
    this.resetExpandedDataState();
    this.syncActiveRowContext();
  }

  isRowExpanded(row: Record<string, unknown>, rowIndex: number): boolean {
    if (!this.canExpandRow(row, rowIndex)) {
      return false;
    }
    const key = this.resolveRowExpansionKey(row, rowIndex);
    return this.expandedRowKeys().includes(key);
  }

  resolveExpandedRows(
    parentRow: Record<string, unknown>,
    rowIndex?: number,
  ): Record<string, unknown>[] {
    if (this.usesExpandedDataSource()) {
      const key = this.resolveExpandedDataRowKey(parentRow, rowIndex);
      if (key && key === this.expandedDataRowsKey()) {
        return this.expandedDataRows();
      }
      return [];
    }
    const configuredPath = String(this.model()?.expandedItemsPath ?? '').trim();
    const normalizedPath = this.normalizeExpandedItemsPath(configuredPath);
    let configuredValue: unknown = normalizedPath ? get(parentRow, normalizedPath) : undefined;
    if (!Array.isArray(configuredValue) && configuredPath) {
      configuredValue = this.tryEvaluateExpandedItemsExpression(configuredPath, parentRow);
    }
    const fallback = Array.isArray(configuredValue)
      ? configuredValue
      : (get(parentRow, 'children') ?? get(parentRow, 'items') ?? get(parentRow, 'rows'));
    if (!Array.isArray(fallback)) {
      return [];
    }
    return this.normalizeRows(fallback);
  }

  private tryEvaluateExpandedItemsExpression(
    expression: string,
    parentRow: Record<string, unknown>,
  ): unknown {
    try {
      const normalizedExpression = this.normalizeConditionExpression(expression);
      const contextualExpression = this.expressionService
        .applyContextToExpression(normalizedExpression, this.model())
        .trim();
      if (!contextualExpression) {
        return undefined;
      }
      const context = {
        ...(this.dataService.getData() ?? {}),
        row: parentRow,
        item: parentRow,
        value: parentRow,
      } as Record<string, unknown>;
      return this.expressionService.runPropertyConditionSync(context, contextualExpression);
    } catch {
      return undefined;
    }
  }

  resolveExpandedTemplateHtml(
    parentRow: Record<string, unknown>,
    rowIndex?: number,
  ): string | null {
    const template = String(this.model()?.expandedTemplate ?? '').trim();
    if (!template) {
      return null;
    }
    const value = this.resolveExpandedRows(parentRow, rowIndex);
    try {
      return this.renderTemplate(template, parentRow, value);
    } catch {
      return null;
    }
  }

  resolveExpandedEmptyMessage(): string {
    const configured = String(this.model()?.expandedEmptyMessage ?? '').trim();
    if (configured) {
      return configured;
    }
    return 'table.expanded.empty';
  }

  resolveDetailsPanelTitle(): string {
    const configured = String(this.model()?.detailsPanelTitle ?? '').trim();
    if (configured) {
      return configured;
    }
    return 'table.details.panelTitle';
  }

  expandedInlineColspan(): number {
    return (
      this.dataColumns().length +
      (this.hasRowActions() ? 1 : 0) +
      (this.selectionEnabled() ? 1 : 0) +
      (this.showExpandChevronColumn() ? 1 : 0)
    );
  }

  canExpandRow(row: Record<string, unknown>, rowIndex: number): boolean {
    if (!this.rowDetailsEnabled()) {
      return false;
    }
    if (this.usesExpandedDataSource()) {
      return true;
    }
    if (String(this.model()?.expandedTemplate ?? '').trim()) {
      return true;
    }
    if (this.detailColumns().length > 0) {
      return true;
    }
    return this.resolveExpandedRows(row, rowIndex).length > 0;
  }

  showExpandToggle(row: Record<string, unknown>, rowIndex: number): boolean {
    // Opt-in: render the toggle on every row even when this particular row has
    // nothing to expand yet, so the column reads as consistently clickable
    // rather than showing a chevron on some rows and a blank cell on others.
    if (this.alwaysShowExpandChevron()) {
      return true;
    }
    if (!this.canExpandRow(row, rowIndex)) {
      return false;
    }
    const key = this.resolveRowExpansionKey(row, rowIndex);
    if (this.expandedRowKeys().includes(key)) {
      return true;
    }
    const knownAvailability = this.resolveKnownExpandedRowsAvailability(row, rowIndex);
    if (knownAvailability !== null) {
      return knownAvailability;
    }
    return this.usesExpandedDataSource();
  }

  private resolveKnownExpandedRowsAvailability(
    row: Record<string, unknown>,
    rowIndex: number,
  ): boolean | null {
    if (!this.usesExpandedDataSource()) {
      return this.resolveExpandedRows(row, rowIndex).length > 0;
    }

    const configuredPath = String(this.model()?.expandedItemsPath ?? '').trim();
    const normalizedPath = this.normalizeExpandedItemsPath(configuredPath);
    if (normalizedPath) {
      const configuredRows = this.readExpandableRowsValue(row, normalizedPath);
      if (Array.isArray(configuredRows)) {
        return configuredRows.length > 0;
      }
    }

    for (const key of ['children', 'items', 'rows']) {
      const value = this.readExpandableRowsValue(row, key);
      if (Array.isArray(value)) {
        return value.length > 0;
      }
    }

    for (const key of [
      'hasChildren',
      'hasItems',
      'hasRows',
      'hasDetails',
      'hasExpandedRows',
      'expandable',
      'canExpand',
      'canExpandRow',
    ]) {
      const value = this.readExpandableRowsValue(row, key);
      if (value !== undefined && value !== null) {
        return this.coerceBooleanValue(value);
      }
    }

    for (const key of [
      'childrenCount',
      'childCount',
      'itemsCount',
      'rowsCount',
      'rowCount',
      'detailsCount',
      'expandedCount',
      'expandedItemsCount',
    ]) {
      const value = this.readExpandableRowsValue(row, key);
      if (value !== undefined && value !== null && String(value).trim().length > 0) {
        return Number(value) > 0;
      }
    }

    return null;
  }

  private readExpandableRowsValue(row: Record<string, unknown>, path: string): unknown {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return undefined;
    }
    return get(row, normalizedPath);
  }

  resolveExpandToggleLabel(row: Record<string, unknown>, rowIndex: number): string {
    if (this.isRowExpanded(row, rowIndex)) {
      const collapseLabel = String(this.model()?.collapseLabel ?? '').trim();
      return collapseLabel || 'Collapse details';
    }
    const expandLabel = String(this.model()?.expandLabel ?? '').trim();
    return expandLabel || 'Expand details';
  }

  resolveExpandToggleIcon(row: Record<string, unknown>, rowIndex: number): string {
    return 'chevron_right';
  }

  isExpandedRowsLoading(parentRow: Record<string, unknown>, rowIndex?: number): boolean {
    if (!this.usesExpandedDataSource()) {
      return false;
    }
    const key = this.resolveExpandedDataRowKey(parentRow, rowIndex);
    return Boolean(key && key === this.expandedDataRowsKey() && this.expandedDataRowsLoading());
  }

  resolveExpandedRowsError(parentRow: Record<string, unknown>, rowIndex?: number): string | null {
    if (!this.usesExpandedDataSource()) {
      return null;
    }
    const key = this.resolveExpandedDataRowKey(parentRow, rowIndex);
    if (!key || key !== this.expandedDataRowsKey()) {
      return null;
    }
    const message = String(this.expandedDataRowsError() ?? '').trim();
    return message || null;
  }

  resolveExpandedLoadingMessage(): string {
    return 'table.expanded.loading';
  }

  shouldRenderExpandedNestedTable(parentRow: Record<string, unknown>, rowIndex?: number): boolean {
    if (this.expandedDataColumns().length === 0) {
      return false;
    }
    if (this.isEditor() && Number(rowIndex ?? 0) < 0) {
      return true;
    }
    return this.resolveExpandedRows(parentRow, rowIndex).length > 0;
  }

  private findExpandedRowContext(): ITableExpandedRowPanelContext | null {
    if (!this.rowDetailsEnabled()) {
      return null;
    }
    const expandedKeys = this.expandedRowKeys();
    const activeKey = expandedKeys.length > 0 ? expandedKeys[expandedKeys.length - 1] : null;
    if (!activeKey) {
      return null;
    }
    const rows = this.visibleRows();
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      if (this.resolveRowExpansionKey(row, rowIndex) === activeKey) {
        return {
          key: activeKey,
          row,
          rowIndex,
        };
      }
    }
    return null;
  }

  private setPageIndex(nextPageIndex: number): void {
    if (!this.model().paginator) {
      return;
    }
    const normalizedTarget = Math.max(
      0,
      Math.min(Math.floor(Number(nextPageIndex) || 0), Math.max(this.totalPages() - 1, 0)),
    );
    if (normalizedTarget === this.pageIndex()) {
      return;
    }
    this.pageIndex.set(normalizedTarget);
    if (this.model().lazyLoad && this.hasDataSource()) {
      this.loadTableData(true);
      return;
    }
    this.applyClientState();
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

  @HostListener('document:click')
  closeActionMenu(): void {
    if (this.openActionMenuRow() !== null) {
      this.openActionMenuRow.set(null);
    }
    if (this.openSelectionActionMenu()) {
      this.openSelectionActionMenu.set(false);
    }
    if (this.openExportMenu()) {
      this.openExportMenu.set(false);
    }
    if (this.openDetailedFilterMultiSelectId() !== null) {
      this.openDetailedFilterMultiSelectId.set(null);
    }
    if (this.openDetailedFilterDatePickerId() !== null) {
      this.openDetailedFilterDatePickerId.set(null);
    }
    if (this.headerCenterAddMenuOpen()) {
      this.headerCenterAddMenuOpen.set(false);
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.scheduleStickyHeaderSync();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.scheduleStickyHeaderSync();
  }

  private loadTableData(forceReload = false): void {
    if (!this.hasDataSource()) {
      this.loadLocalData();
      return;
    }
    const legacySourceName = String(this.model().tableDataSourceName ?? '').trim();
    const sourceRef: string | IElementDataSource =
      legacySourceName || (this.model().dataSource as IElementDataSource | undefined) || '';
    if (!sourceRef) {
      this.loadLocalData();
      return;
    }
    const requestPayload = this.buildDataSourceRequestPayload();
    this.updateLazyStateContext(requestPayload);
    const runtimeContext = this.buildTableRuntimeContext(requestPayload);
    this.setLoadingState(true);
    this.dataSubscription?.unsubscribe();
    this.dataSubscription = this.dataSourceService
      .getData$(sourceRef, forceReload, this.model(), runtimeContext)
      .subscribe({
        next: (result) => this.applyLoadedTableResult(result),
        error: () => {
          if (this.inlineEditCancelOnReload()) {
            this.clearInlineEditState();
          }
          this.rows.set([]);
          this.visibleRows.set([]);
          this.totalRecords.set(0);
          this.setLoadingState(false);
          this.finalizeInitialLoad();
        },
      });
  }

  /** Shared by the table's own fetch and by a reload that already carries the response. */
  private applyLoadedTableResult(result: unknown): void {
    const items = this.extractItems(result);
    if (this.inlineEditCancelOnReload()) {
      this.clearInlineEditState();
    }
    this.rows.set(items);
    this.applyAutoSelectionByCondition(items);
    if (this.model().lazyLoad) {
      const externalTotal = this.extractTotal(result, items.length);
      this.totalRecords.set(externalTotal);
    } else {
      this.totalRecords.set(items.length);
    }
    this.applyClientState();
    this.setLoadingState(false);
    this.finalizeInitialLoad();
  }

  private loadLocalData(): void {
    const value = this.model().value;
    const rows = Array.isArray(value) ? this.normalizeRows(value) : [];
    if (this.inlineEditCancelOnReload()) {
      this.clearInlineEditState();
    }
    this.rows.set(rows);
    this.applyAutoSelectionByCondition(rows);
    this.totalRecords.set(rows.length);
    this.applyClientState();
    this.setLoadingState(false);
    this.finalizeInitialLoad();
  }

  private usesExpandedDataSource(): boolean {
    return this.resolveExpandedDataSourceName().length > 0;
  }

  private resolveExpandedDataSourceName(): string {
    return String(this.model()?.expandedDataSourceName ?? '').trim();
  }

  private reloadExpandedDataForCurrentRow(): void {
    if (!this.usesExpandedDataSource()) {
      return;
    }
    const context = this.findExpandedRowContext();
    if (!context) {
      return;
    }
    this.loadExpandedDataForRow(context.row, context.rowIndex, true);
  }

  private loadExpandedDataForRow(
    row: Record<string, unknown>,
    rowIndex: number,
    forceReload = false,
  ): void {
    const sourceName = this.resolveExpandedDataSourceName();
    if (!sourceName) {
      this.resetExpandedDataState();
      return;
    }
    const key = this.resolveRowExpansionKey(row, rowIndex);
    const runtimeContext = {
      ...this.buildRowActionRuntimeContext(row),
      rowIndex: this.resolveAbsoluteRowIndex(rowIndex),
      expanded: true,
    } as Record<string, unknown>;
    this.cancelExpandedDataLoad();
    this.expandedDataRowsKey.set(key);
    this.expandedDataRows.set([]);
    this.expandedDataRowsLoading.set(true);
    this.expandedDataRowsError.set('');
    this.expandedDataSubscription = this.dataSourceService
      .getData$(sourceName, forceReload, this.model(), runtimeContext)
      .subscribe({
        next: (result) => {
          this.expandedDataRows.set(this.extractExpandedDataRows(result));
          this.expandedDataRowsLoading.set(false);
          this.expandedDataRowsError.set('');
        },
        error: (error) => {
          this.expandedDataRows.set([]);
          this.expandedDataRowsLoading.set(false);
          this.expandedDataRowsError.set(this.resolveExpandedDataLoadErrorMessage(error));
        },
      });
  }

  private cancelExpandedDataLoad(): void {
    this.expandedDataSubscription?.unsubscribe();
    this.expandedDataSubscription = null;
  }

  private resetExpandedDataState(): void {
    this.expandedDataRows.set([]);
    this.expandedDataRowsKey.set(null);
    this.expandedDataRowsLoading.set(false);
    this.expandedDataRowsError.set('');
  }

  private resolveExpandedDataRowKey(
    parentRow: Record<string, unknown>,
    rowIndex?: number,
  ): string | null {
    if (Number.isFinite(rowIndex)) {
      return this.resolveRowExpansionKey(parentRow, Number(rowIndex));
    }
    const visibleRowIndex = this.visibleRows().findIndex((row) => row === parentRow);
    if (visibleRowIndex >= 0) {
      return this.resolveRowExpansionKey(parentRow, visibleRowIndex);
    }
    const keyPath = String(this.model()?.selectionKey ?? 'id').trim() || 'id';
    const rawValue = get(parentRow, keyPath);
    if (rawValue !== null && rawValue !== undefined && String(rawValue).trim().length > 0) {
      return String(rawValue);
    }
    return null;
  }

  private normalizeExpandedItemsPath(path: string): string {
    return String(path ?? '')
      .trim()
      .replace(/^(row|item|parentRow|tableRow)\./, '');
  }

  private extractExpandedDataRows(result: unknown): Record<string, unknown>[] {
    return this.extractRowsFromResult(
      result,
      String(this.model()?.expandedDataSourceItemsPath ?? '').trim(),
      ['items', 'data', 'results', 'rows', 'children'],
    );
  }

  private resolveExpandedDataLoadErrorMessage(error: unknown): string {
    if (error && typeof error === 'object') {
      const source = error as Record<string, unknown>;
      const nestedError =
        source['error'] && typeof source['error'] === 'object'
          ? (source['error'] as Record<string, unknown>)
          : null;
      const detail = String(nestedError?.['detail'] ?? source['message'] ?? '').trim();
      if (detail) {
        return detail;
      }
    }
    return 'table.expanded.error';
  }

  private applyClientState(): void {
    const isServerLazy = this.model().lazyLoad && this.hasDataSource();
    const rowsForView = isServerLazy ? this.rows() : this.applySearchFilters(this.rows());
    const sorted = this.sortRows(rowsForView);
    if (isServerLazy) {
      this.visibleRows.set(sorted);
      this.reconcileExpandedRows();
      this.reconcileSelectionAndSyncContext();
      this.reconcileActiveRow();
      this.reconcileInlineEditState();
      this.syncCellElementModels();
      return;
    }
    if (!this.model().paginator) {
      this.visibleRows.set(sorted);
      if (!this.model().lazyLoad) {
        this.totalRecords.set(sorted.length);
      }
      this.reconcileExpandedRows();
      this.reconcileSelectionAndSyncContext();
      this.reconcileActiveRow();
      this.reconcileInlineEditState();
      this.syncCellElementModels();
      return;
    }
    const pageSize = this.pageSize();
    const totalPages = Math.max(
      1,
      Math.ceil((this.model().lazyLoad ? this.totalRecords() : sorted.length) / pageSize),
    );
    if (this.pageIndex() > totalPages - 1) {
      this.pageIndex.set(totalPages - 1);
    }
    const start = this.pageIndex() * pageSize;
    const pagedRows = sorted.slice(start, start + pageSize);
    this.visibleRows.set(pagedRows);
    if (!this.model().lazyLoad) {
      this.totalRecords.set(sorted.length);
    }
    this.reconcileExpandedRows();
    this.reconcileSelectionAndSyncContext();
    this.reconcileActiveRow();
    this.reconcileInlineEditState();
    this.syncCellElementModels();
  }

  private sortRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    const field = String(this.sortField() ?? '').trim();
    const direction = this.sortDirection();
    if (!field || !direction) {
      return [...rows];
    }
    const sorted = [...rows];
    sorted.sort((left, right) => {
      const leftValue = get(left, field);
      const rightValue = get(right, field);
      const leftNumber = this.tryNumber(leftValue);
      const rightNumber = this.tryNumber(rightValue);
      if (leftNumber !== null && rightNumber !== null) {
        return leftNumber - rightNumber;
      }
      const leftString = String(leftValue ?? '').toLowerCase();
      const rightString = String(rightValue ?? '').toLowerCase();
      if (leftString < rightString) return -1;
      if (leftString > rightString) return 1;
      return 0;
    });
    if (direction === 'desc') {
      sorted.reverse();
    }
    return sorted;
  }

  private extractItems(result: unknown): Record<string, unknown>[] {
    return this.extractRowsFromResult(result, String(this.model().tableItemsPath ?? '').trim());
  }

  private extractRowsFromResult(
    result: unknown,
    configuredPath = '',
    fallbackPaths: string[] = ['items', 'data', 'results', 'rows'],
  ): Record<string, unknown>[] {
    if (Array.isArray(result)) {
      return this.normalizeRows(result);
    }
    if (!result || typeof result !== 'object') {
      return [];
    }
    const normalizedPath = String(configuredPath ?? '').trim();
    if (normalizedPath) {
      const configuredValue = get(result, normalizedPath);
      return this.normalizeRows(Array.isArray(configuredValue) ? configuredValue : []);
    }
    for (const path of fallbackPaths) {
      const candidate = get(result, path);
      if (Array.isArray(candidate)) {
        return this.normalizeRows(candidate);
      }
    }
    return [];
  }

  private extractTotal(result: unknown, fallback: number): number {
    const explicitTotal = this.extractExplicitTotal(result);
    return explicitTotal ?? fallback;
  }

  private extractExplicitTotal(result: unknown): number | null {
    if (!result || typeof result !== 'object') {
      return null;
    }
    const configuredPath = String(this.model().tableTotalPath ?? '').trim();
    const candidates: unknown[] = [];
    if (configuredPath) {
      candidates.push(get(result, configuredPath));
    }
    candidates.push(
      get(result, 'total'),
      get(result, 'totalCount'),
      get(result, 'totalRecords'),
      get(result, 'count'),
      get(result, 'cnt'),
      get(result, 'paging.total'),
      get(result, 'paging.totalCount'),
      get(result, 'paging.totalRecords'),
      get(result, 'paging.count'),
      get(result, 'paging.cnt'),
    );
    for (const candidate of candidates) {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed) && parsed >= 0) {
        return Math.floor(parsed);
      }
    }
    return null;
  }

  private normalizeRows(items: unknown[]): Record<string, unknown>[] {
    return items.filter((item) => item && typeof item === 'object') as Record<string, unknown>[];
  }

  /**
   * Instance token for this table's test ids - the data path, falling back to the
   * name, so two tables on one page never share an id and a table inside a repeater
   * row is addressable per row.
   */
  readonly instanceTestId = computed<string>(() => {
    const model = this.model();
    return toTestIdToken(model?.dataPath) || toTestIdToken(model?.name) || 'table';
  });

  /**
   * Builds `nvb-table-<part>-<instance>[-<index>...]`, the id Playwright hangs on.
   * Kept as one helper so the template never concatenates ids by hand and every part
   * of the table stays addressable without a css or text selector.
   */
  tid(part: string, ...segments: Array<string | number | null | undefined>): string {
    const tail = segments
      .map((segment) => toTestIdToken(segment))
      .filter((segment) => segment.length > 0);

    return [`nvb-table-${part}`, this.instanceTestId(), ...tail].join('-');
  }

  /** Column token for a cell or header id: the key, or its position when unnamed. */
  columnTestToken(column: ITableColumnConfig, columnIndex: number): string {
    return String(column?.key ?? '').trim() || `col${columnIndex}`;
  }

  /** Action token for a row / toolbar action id: its code, id, label or position. */
  actionTestToken(action: ITableRowActionConfig, actionIndex: number): string {
    return (
      String(action?.actionCode ?? '').trim() ||
      String(action?.id ?? '').trim() ||
      this.slugifyTestToken(String(action?.label ?? '')) ||
      `action${actionIndex}`
    );
  }

  private slugifyTestToken(value: string): string {
    return toTestIdToken(value);
  }

  rowTrackKey(row: Record<string, unknown>, rowIndex: number): string {
    const keyPath = String(this.model()?.selectionKey ?? 'id').trim() || 'id';
    const explicitKeyValue = get(row, keyPath);
    if (explicitKeyValue !== null && explicitKeyValue !== undefined) {
      const serializedExplicitKey = String(explicitKeyValue).trim();
      if (serializedExplicitKey) {
        return `key:${serializedExplicitKey}`;
      }
    }
    const existingStableId = this.stableRowIds.get(row);
    if (existingStableId) {
      return existingStableId;
    }
    const nextStableId = `row:${this.stableRowIdCounter++}:${rowIndex}`;
    this.stableRowIds.set(row, nextStableId);
    return nextStableId;
  }

  // ---------------------------------------------------------------------------
  // Cell elements - columns of type `element`
  //
  // Such a column hosts a real builder element (select, button, datepicker, ...)
  // in every cell, configured with its own options, dataSource, events and
  // validators - the same principle dynamicTable uses for its columns. Each cell
  // gets its own model instance so the control keeps per-row state, and the model
  // carries the row it belongs to, which is what makes {row.*} resolve inside the
  // element's own actions (onChange, click, ...).
  // ---------------------------------------------------------------------------

  isElementColumn(column: ITableColumnConfig | null | undefined): boolean {
    return (
      String(column?.type ?? '').trim() === 'element' &&
      String(column?.elementType ?? '').trim().length > 0
    );
  }

  /**
   * A cell element that only renders a value - a badge, an icon, a piece of
   * markup - has no interaction of its own to protect, so a click on it must
   * keep behaving like a click on the row (row actions, "open details on row
   * click"). Only controls that own the click (inputs, selects, buttons, ...)
   * swallow it.
   */
  isDisplayOnlyCellElement(column: ITableColumnConfig | null | undefined): boolean {
    return TABLE_DISPLAY_ONLY_CELL_ELEMENT_TYPES.has(
      String(column?.elementType ?? '')
        .trim()
        .toLowerCase(),
    );
  }

  onCellElementPointerEvent(column: ITableColumnConfig, event: Event): void {
    if (this.isDisplayOnlyCellElement(column)) {
      return;
    }
    event.stopPropagation();
  }

  /** Template accessor: the model to render in this cell, or null when not ready. */
  getCellElementModel(
    row: Record<string, unknown>,
    rowIndex: number,
    column: ITableColumnConfig,
    columnIndex: number,
    scope: TableCellElementScope = 'cell',
  ): ElementBaseModel | null {
    if (!this.isElementColumn(column)) {
      return null;
    }
    return (
      this.cellElementModels.get(
        this.resolveCellElementKey(scope, this.rowTrackKey(row, rowIndex), column, columnIndex),
      ) ?? null
    );
  }

  /**
   * Rebuilds the per-row element models for the rows currently on the page.
   * Called whenever the visible rows or the column configuration change.
   */
  private syncCellElementModels(): void {
    this.syncTableRowsContext();
    // The index is the column's place among all columns, the same `$index` the
    // template looks the model up with. Counting only the element columns made the
    // keys miss whenever another column came first, and every element cell rendered
    // empty.
    const indexed = (columns: ITableColumnConfig[]) =>
      columns
        .map((column, columnIndex) => ({ column, columnIndex }))
        .filter(({ column }) => this.isElementColumn(column));
    const cellColumns = indexed(this.dataColumns());
    const detailCellColumns = indexed(this.detailColumns());
    if (cellColumns.length === 0 && detailCellColumns.length === 0) {
      this.resetCellElementModels();
      return;
    }
    const liveKeys = new Set<string>();
    this.visibleRows().forEach((row, rowIndex) => {
      const rowKey = this.rowTrackKey(row, rowIndex);
      cellColumns.forEach(({ column, columnIndex }) => {
        liveKeys.add(
          this.ensureCellElementModel('cell', rowKey, row, rowIndex, column, columnIndex),
        );
      });
      detailCellColumns.forEach(({ column, columnIndex }) => {
        liveKeys.add(
          this.ensureCellElementModel('detail', rowKey, row, rowIndex, column, columnIndex),
        );
      });
    });
    Array.from(this.cellElementModels.keys()).forEach((cacheKey) => {
      if (!liveKeys.has(cacheKey)) {
        this.disposeCellElementModel(cacheKey);
      }
    });
  }

  /**
   * Publishes the table's own state into `__table.<name>`, so an expression can
   * read `{__table.el1.rows}`, `{__table.el1.totalRecords}` and the rest without
   * knowing anything about how the table was fed.
   *
   * `rows` doubles as the row scope of cell elements: a cell's dataPath indexes
   * into this array, which is what lets the shared row-scope resolver hand it
   * `{row.*}`, `{index}` and every sibling column by name - exactly like a
   * dynamicTable cell. It used to be published only when a column actually
   * hosted an element, which is why `{__table.el1.rows}` read as empty on an
   * ordinary table.
   */
  private syncTableRowsContext(): void {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const basePath = `__table.${tableName}`;
    const visibleRows = this.visibleRows();
    void this.dataService.setValue(`${basePath}.rows`, visibleRows);
    void this.dataService.setValue(`${basePath}.allRows`, this.rows());
    void this.dataService.setValue(`${basePath}.rowCount`, visibleRows.length);
    void this.dataService.setValue(`${basePath}.totalRecords`, this.totalRecords());
    void this.dataService.setValue(`${basePath}.page`, this.pageIndex() + 1);
    void this.dataService.setValue(`${basePath}.size`, this.pageSize());
    void this.dataService.setValue(`${basePath}.sortField`, this.sortField() ?? '');
    void this.dataService.setValue(`${basePath}.sortDirection`, this.sortDirection() || 'asc');
    void this.dataService.setValue(`${basePath}.quickSearch`, this.quickSearchTerm() ?? '');
  }

  private ensureCellElementModel(
    scope: TableCellElementScope,
    rowKey: string,
    row: Record<string, unknown>,
    rowIndex: number,
    column: ITableColumnConfig,
    columnIndex: number,
  ): string {
    const columnKey = String(column?.key ?? '').trim();
    const cacheKey = this.resolveCellElementKey(scope, rowKey, column, columnIndex);
    const existingModel = this.cellElementModels.get(cacheKey);
    if (
      existingModel &&
      String(existingModel.type ?? '').trim() === String(column?.elementType ?? '').trim() &&
      String(existingModel.dataPath ?? '') === this.resolveCellElementDataPath(rowIndex, columnKey)
    ) {
      this.refreshCellElementModel(existingModel, row, rowIndex, column);
      return cacheKey;
    }
    this.disposeCellElementModel(cacheKey);
    const createdModel = this.createCellElementModel(cacheKey, row, rowIndex, column);
    if (createdModel) {
      this.cellElementModels.set(cacheKey, createdModel);
    }
    return cacheKey;
  }

  private createCellElementModel(
    cacheKey: string,
    row: Record<string, unknown>,
    rowIndex: number,
    column: ITableColumnConfig,
  ): ElementBaseModel | null {
    const elementType = String(column?.elementType ?? '').trim();
    const columnKey = String(column?.key ?? '').trim();
    if (!elementType || !columnKey) {
      return null;
    }
    const dataPath = this.resolveCellElementDataPath(rowIndex, columnKey);
    const cellValue = this.resolveCellValue(row, column);
    const elementConfig = this.resolveColumnElementConfig(column);
    // A badge is how a status value is shown, so with no text of its own it shows the
    // cell's value; its model default would print the word "Badge" in every row.
    if (elementType === ElementTypesEnum.BADGE && !String(elementConfig['text'] ?? '').trim()) {
      elementConfig['text'] = '{value}';
    }
    const model = this.modelService.createModel(elementType, {
      ...elementConfig,
      type: elementType,
      name: columnKey,
      dataPath,
      schemaPath: `${String(this.model()?.schemaPath ?? '')}.columnsConfig.${columnKey}`,
      dependsOn: [],
      index: rowIndex,
      parentElement: this.model(),
      value: cellValue,
      // Only the label is dropped - the control keeps its natural appearance,
      // since the column header already names the value.
      __nvbHideLabel: true,
      // Tells the shared row-scope resolver which array this cell indexes into.
      [ELEMENT_ROW_SCOPE_PATH_KEY]: this.resolveCellElementRowsPath(),
    }) as ElementBaseModel;
    (model as Record<string, unknown>)['__nvbCellSourceValue'] = cloneValue(cellValue);
    this.structureService.flatModelMap[dataPath] = model;
    setElementRowContext(model, this.buildCellElementRowContext(row, rowIndex, column));
    this.applyCellElementInteractionState(model);
    void this.dataService.setValue(dataPath, cellValue);
    this.rendererService.applyElementDependencies(model);
    this.expressionService.evaluateStartingElement(model);
    this.loadCellElementDataSource(cacheKey, model);
    return model;
  }

  /**
   * Re-binds an existing cell model to its row. A value coming from the table
   * data source wins over what the control currently holds, but only when it
   * actually changed - otherwise a re-render would discard the user's edit.
   */
  private refreshCellElementModel(
    model: ElementBaseModel,
    row: Record<string, unknown>,
    rowIndex: number,
    column: ITableColumnConfig,
  ): void {
    const modelRecord = model as Record<string, unknown>;
    const sourceValue = this.resolveCellValue(row, column);
    if (!isEqual(modelRecord['__nvbCellSourceValue'], sourceValue)) {
      modelRecord['__nvbCellSourceValue'] = cloneValue(sourceValue);
      model.value = sourceValue;
      void this.dataService.setValue(String(model.dataPath ?? ''), sourceValue);
    }
    model.index = rowIndex;
    setElementRowContext(model, this.buildCellElementRowContext(row, rowIndex, column));
    this.applyCellElementInteractionState(model);
  }

  private buildCellElementRowContext(
    row: Record<string, unknown>,
    rowIndex: number,
    column: ITableColumnConfig,
  ): IElementRowContext {
    return {
      row,
      index: this.resolveAbsoluteRowIndex(rowIndex),
      rowKey: this.rowTrackKey(row, rowIndex),
      column: column as unknown as Record<string, unknown>,
      cellValue: this.resolveCellValue(row, column),
      table: {
        name: String(this.model()?.name ?? '').trim(),
        page: this.pageIndex() + 1,
        pageSize: this.pageSize(),
      },
    };
  }

  /**
   * Cell controls mirror the table's own disabled/readOnly state, exactly like
   * dynamicTable cells do - a read-only table must not offer editable cells.
   */
  private applyCellElementInteractionState(model: ElementBaseModel): void {
    const modelRecord = model as Record<string, unknown>;
    const inheritedState = resolveEffectiveLockState(this.model());
    if (typeof modelRecord['__pfBaseReadOnly'] !== 'boolean') {
      modelRecord['__pfBaseReadOnly'] = Boolean(model.readOnly);
    }
    if (typeof modelRecord['__pfBaseDisabled'] !== 'boolean') {
      modelRecord['__pfBaseDisabled'] = Boolean(model.disabled);
    }
    model.readOnly = Boolean(modelRecord['__pfBaseReadOnly']) || inheritedState.readOnly;
    model.disabled = Boolean(modelRecord['__pfBaseDisabled']) || inheritedState.disabled;
    modelRecord['__pfInteractionReadonly'] = Boolean(model.readOnly);
    modelRecord['__pfInteractionDisabled'] = Boolean(model.disabled);
    modelRecord['__pfInteractionLocked'] = Boolean(model.readOnly) || Boolean(model.disabled);
  }

  private loadCellElementDataSource(cacheKey: string, model: ElementBaseModel): void {
    const sourceName = String(model?.dataSource?.name ?? '').trim();
    if (!sourceName) {
      return;
    }
    const source = this.dataSourceService.getSource(sourceName);
    if (!source) {
      return;
    }
    model.dataSource.source = source;
    this.cellElementSubscriptions.get(cacheKey)?.unsubscribe();
    const subscription = this.dataSourceService
      .getData$(
        model.dataSource as IElementDataSource,
        false,
        model,
        this.buildCellElementDataSourceContext(model),
      )
      .subscribe({
        next: (result) => {
          this.notifyCellElementDataSourceChanged(model, source, result);
        },
        error: () => {
          this.notifyCellElementDataSourceChanged(model, source, []);
        },
      });
    this.cellElementSubscriptions.set(cacheKey, subscription);
  }

  private notifyCellElementDataSourceChanged(
    model: ElementBaseModel,
    dataSource: unknown,
    result: unknown,
  ): void {
    const emitter = (model as Record<string, unknown>)['onDataSourceChanged'] as
      | { fire?: (event: { dataSource: unknown; result: unknown }) => void }
      | undefined;
    emitter?.fire?.({ dataSource, result });
  }

  private buildCellElementDataSourceContext(
    model: ElementBaseModel,
  ): Record<string, unknown> | undefined {
    const rowContext = resolveElementRowContext(model);
    if (!rowContext) {
      return undefined;
    }
    return {
      row: rowContext.row,
      item: rowContext.row,
      index: rowContext.index,
      rowIndex: rowContext.index,
    };
  }

  /**
   * A control wrote a new value into its cell data path - push it back into the
   * row object so `{row.*}` in row actions, conditions and templates stays in
   * sync with what the user sees. Returns true when the path was a cell path.
   */
  private mirrorCellElementValueToRow(changedPath: string): boolean {
    const rowsPath = this.resolveCellElementRowsPath();
    if (changedPath !== rowsPath && !changedPath.startsWith(`${rowsPath}[`)) {
      return false;
    }
    const model = this.structureService.flatModelMap[changedPath] as ElementBaseModel | undefined;
    const rowContext = resolveElementRowContext(model);
    const row = rowContext?.row;
    const columnKey = String(rowContext?.column?.['key'] ?? '').trim();
    if (!row || !columnKey) {
      return true;
    }
    const nextValue = this.dataService.getValue(changedPath);
    if (isEqual(get(row, columnKey), nextValue)) {
      return true;
    }
    set(row, columnKey, nextValue);
    if (model) {
      (model as Record<string, unknown>)['__nvbCellSourceValue'] = cloneValue(nextValue);
    }
    this.configVersion.update((version) => version + 1);
    return true;
  }

  private resolveColumnElementConfig(column: ITableColumnConfig): Record<string, unknown> {
    const elementConfig = column?.element;
    if (!elementConfig || typeof elementConfig !== 'object' || Array.isArray(elementConfig)) {
      return {};
    }
    return cloneValue(elementConfig) as Record<string, unknown>;
  }

  /**
   * Two columns may legitimately bind to the same row field (a slider and a
   * progress bar over the same number), so the column's own identity - not its
   * key - is what separates their models.
   */
  private resolveCellElementKey(
    scope: TableCellElementScope,
    rowKey: string,
    column: ITableColumnConfig,
    columnIndex: number,
  ): string {
    const columnIdentity =
      String(column?.id ?? '').trim() || `${String(column?.key ?? '').trim()}#${columnIndex}`;
    return `${scope}|${rowKey}|${columnIdentity}`;
  }

  /** Array path holding the rows currently on screen - see syncTableRowsContext(). */
  private resolveCellElementRowsPath(): string {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    return `__table.${tableName}.rows`;
  }

  private resolveCellElementDataPath(rowIndex: number, columnKey: string): string {
    return `${this.resolveCellElementRowsPath()}[${rowIndex}].${columnKey}`;
  }

  private disposeCellElementModel(cacheKey: string): void {
    this.cellElementSubscriptions.get(cacheKey)?.unsubscribe();
    this.cellElementSubscriptions.delete(cacheKey);
    const model = this.cellElementModels.get(cacheKey);
    if (model) {
      const dataPath = String(model.dataPath ?? '').trim();
      // Only the model registration goes away. The value stays: it is a field of
      // the published row, and the row itself is rewritten on every sync.
      if (dataPath && this.structureService.flatModelMap[dataPath] === model) {
        delete this.structureService.flatModelMap[dataPath];
      }
    }
    this.cellElementModels.delete(cacheKey);
  }

  private resetCellElementModels(): void {
    Array.from(this.cellElementModels.keys()).forEach((cacheKey) => {
      this.disposeCellElementModel(cacheKey);
    });
  }

  resolveCellValue(row: Record<string, unknown>, column: ITableColumnConfig): unknown {
    const key = String(column?.key ?? '').trim();
    if (!key) {
      return null;
    }
    return get(row, key);
  }

  private renderTemplate(
    template: string,
    row: Record<string, unknown>,
    value: unknown,
    extraContext?: Record<string, unknown>,
  ): string {
    const { __templateFieldMap: templateFieldMapSource, ...visibleExtraContext } =
      extraContext ?? {};
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      ...visibleExtraContext,
      row,
      item: row,
      value,
    } as Record<string, unknown>;
    return this.templateEngineService.renderTemplate(
      template,
      this.templateEngineService.applyTemplateFieldMap(
        runtimeContext,
        this.resolveTemplateFieldMapFromUnknown(templateFieldMapSource),
      ),
    );
  }

  private resolveTemplateFieldMapFromUnknown(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  }

  private collectConfiguredTemplateSources(): string[] {
    const templates: string[] = [];
    const pushTemplate = (value: string): void => {
      const normalized = String(value ?? '').trim();
      if (!normalized) {
        return;
      }
      templates.push(normalized);
    };
    pushTemplate(String(this.model()?.headerTemplate ?? '').trim());
    pushTemplate(this.rowTemplateSource());
    pushTemplate(String(this.model()?.expandedTemplate ?? '').trim());
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    columns.forEach((column) => {
      pushTemplate(
        this.templateEngineService.resolveTemplateContentByName(
          this.resolveColumnTemplateName(column),
          this.resolveColumnTemplateMarkup(column),
        ),
      );
    });
    return templates;
  }

  private resolveColumnTemplateName(column: ITableColumnConfig): string {
    const source = column as unknown as Record<string, unknown>;
    return String(
      column?.templateName ??
        source['templateRef'] ??
        source['templateNameRef'] ??
        source['template_name'] ??
        '',
    ).trim();
  }

  private resolveColumnTemplateMarkup(column: ITableColumnConfig): string {
    const source = column as unknown as Record<string, unknown>;
    return String(
      column?.template ?? source['templateHtml'] ?? source['templateMarkup'] ?? '',
    ).trim();
  }

  private tryNumber(value: unknown): number | null {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null;
    }
    if (typeof value === 'string') {
      const normalized = value.trim();
      if (!normalized) return null;
      const parsed = Number(normalized);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  /**
   * The source the table loads its rows from. `tableDataSourceName` is the
   * legacy, lazy-load-only picker that is no longer offered in the builder -
   * pages saved with it keep working, everything else binds through the standard
   * element `dataSource` mapper, in lazy mode as well.
   */
  private resolveTableSourceName(): string {
    const legacySourceName = String(this.model()?.tableDataSourceName ?? '').trim();
    if (legacySourceName) {
      return legacySourceName;
    }
    return String((this.model()?.dataSource as IElementDataSource | undefined)?.name ?? '').trim();
  }

  private hasDataSource(): boolean {
    return this.resolveTableSourceName().length > 0;
  }

  private updateLazyStateContext(requestPayload?: ITableRequestPayload): void {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const basePath = `__table.${tableName}`;
    const payload = requestPayload ?? this.buildDataSourceRequestPayload();
    this.dataService.setValue(`${basePath}.page`, this.pageIndex() + 1);
    this.dataService.setValue(`${basePath}.size`, this.pageSize());
    this.dataService.setValue(`${basePath}.sortField`, this.sortField());
    this.dataService.setValue(`${basePath}.sortDirection`, this.sortDirection() || 'asc');
    this.dataService.setValue(`${basePath}.quickSearch`, this.quickSearchTerm());
    this.dataService.setValue(`${basePath}.detailedFilters`, this.detailedFilters());
    this.dataService.setValue(`${basePath}.request`, payload);
    this.dataService.setValue(`__table.request`, payload);
  }

  private shouldRefreshDataSource(changedPath: string): boolean {
    if (!this.hasDataSource()) {
      return false;
    }
    const clientSource = !this.model().lazyLoad
      ? (this.model().dataSource as IElementDataSource | undefined)
      : null;
    const refreshOnChange = clientSource
      ? clientSource.refreshOnChange !== false
      : this.model().refreshOnChange !== false;
    if (!refreshOnChange) {
      return false;
    }
    if (this.isInternalTablePath(changedPath)) {
      return false;
    }
    const watchedPaths = this.resolveRefreshPaths();
    if (watchedPaths.length === 0) {
      return false;
    }
    return watchedPaths.some((path) => this.isPathMatch(path, changedPath));
  }

  private resolveRefreshPaths(): string[] {
    const clientSource = !this.model().lazyLoad
      ? (this.model().dataSource as IElementDataSource | undefined)
      : null;
    const rawValue = clientSource ? clientSource.refreshPaths : this.model()?.refreshPaths;
    const entries = Array.isArray(rawValue)
      ? rawValue
      : String(rawValue ?? '')
          .split(/[\r\n,]+/g)
          .map((entry) => entry.trim());
    return entries
      .map((entry) =>
        String(entry ?? '')
          .trim()
          .replace(/^\{/, '')
          .replace(/\}$/, ''),
      )
      .filter((entry, index, list) => Boolean(entry) && list.indexOf(entry) === index);
  }

  private isPathMatch(watchedPath: string, changedPath: string): boolean {
    const watched = String(watchedPath ?? '').trim();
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

  private isInternalTablePath(changedPath: string): boolean {
    const normalized = String(changedPath ?? '').trim();
    const tableName = String(this.model()?.name ?? '').trim();
    if (!normalized) {
      return false;
    }
    const sharedRuntimeKeys = [
      'request',
      'selectedItems',
      'selectedKeys',
      'selectedRows',
      'selectedCount',
      'selectedRow',
      'selectedRowKey',
      'selectedRowIndex',
      'activeRowKey',
      'activeRow',
    ];
    if (
      sharedRuntimeKeys.some(
        (key) => normalized === `__table.${key}` || normalized.startsWith(`__table.${key}.`),
      )
    ) {
      return true;
    }
    if (!tableName) {
      return false;
    }
    return normalized === `__table.${tableName}` || normalized.startsWith(`__table.${tableName}.`);
  }

  private scheduleSearchReload(immediate = false): void {
    const shouldQueryServer = this.model().lazyLoad && this.hasDataSource();
    if (!shouldQueryServer) {
      this.applyClientState();
      return;
    }
    if (this.quickSearchDebounceHandle) {
      clearTimeout(this.quickSearchDebounceHandle);
      this.quickSearchDebounceHandle = null;
    }
    if (immediate) {
      this.loadTableData(true);
      return;
    }
    const debounceMsRaw = Number(this.model()?.searchDebounceMs ?? 260);
    const debounceMs = Number.isFinite(debounceMsRaw) && debounceMsRaw >= 0 ? debounceMsRaw : 260;
    this.quickSearchDebounceHandle = setTimeout(() => {
      this.quickSearchDebounceHandle = null;
      this.loadTableData(true);
    }, debounceMs);
  }

  private setLoadingState(isLoading: boolean): void {
    if (this.initialLoadCompleted()) {
      this.loading.set(false);
      if (this.showLoadingOverlay()) {
        this.showLoadingOverlay.set(false);
      }
      this.clearLoadingTimers();
      return;
    }
    this.loading.set(Boolean(isLoading));
    if (isLoading) {
      this.scheduleInitialSkeletonShow();
    } else {
      if (this.showLoadingOverlay()) {
        this.showLoadingOverlay.set(false);
      }
      this.scheduleInitialSkeletonHide();
    }
  }

  // Avoids a skeleton flash on fast responses (show only if the fetch outlasts the
  // delay) and, once shown, keeps it up for a minimum stretch so it never blinks.
  private scheduleInitialSkeletonShow(): void {
    if (this.skeletonVisible() || this.loadingShowDelayHandle) {
      return;
    }
    this.loadingShowDelayHandle = setTimeout(() => {
      this.loadingShowDelayHandle = null;
      if (this.loading() && !this.initialLoadCompleted()) {
        this.skeletonVisible.set(true);
        this.skeletonShownAt = Date.now();
      }
    }, this.initialSkeletonShowDelayMs);
  }

  private scheduleInitialSkeletonHide(): void {
    if (this.loadingShowDelayHandle) {
      clearTimeout(this.loadingShowDelayHandle);
      this.loadingShowDelayHandle = null;
    }
    if (this.loadingHideHandle) {
      clearTimeout(this.loadingHideHandle);
      this.loadingHideHandle = null;
    }
    if (!this.skeletonVisible()) {
      return;
    }
    const remaining = this.initialSkeletonMinVisibleMs - (Date.now() - this.skeletonShownAt);
    if (remaining <= 0) {
      this.skeletonVisible.set(false);
      return;
    }
    this.loadingHideHandle = setTimeout(() => {
      this.loadingHideHandle = null;
      this.skeletonVisible.set(false);
    }, remaining);
  }

  private finalizeInitialLoad(): void {
    if (this.initialLoadCompleted()) {
      return;
    }
    // Deliberately leaves the skeleton's own timers alone: setLoadingState(false),
    // called just before this, already scheduled its hide (or hid it) with the
    // minimum-visible-duration honored  clearing timers here would cut that short.
    this.initialLoadCompleted.set(true);
    this.loading.set(false);
    if (this.showLoadingOverlay()) {
      this.showLoadingOverlay.set(false);
    }
  }

  initialSkeletonCellWidth(rowIndex: number, columnIndex: number): string {
    const safeRow = Number.isFinite(rowIndex) ? Math.max(0, Math.floor(rowIndex)) : 0;
    const safeColumn = Number.isFinite(columnIndex) ? Math.max(0, Math.floor(columnIndex)) : 0;
    const patternIndex = (safeRow + safeColumn) % this.initialSkeletonWidthPattern.length;
    return `${this.initialSkeletonWidthPattern[patternIndex]}%`;
  }

  private resolveInitialSkeletonRowCount(): number {
    const rawCount = Number(this.model()?.pageSize ?? 10);
    const normalizedCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 10;
    return Math.max(1, Math.min(normalizedCount, 40));
  }

  private clearLoadingTimers(): void {
    if (this.loadingShowDelayHandle) {
      clearTimeout(this.loadingShowDelayHandle);
      this.loadingShowDelayHandle = null;
    }
    if (this.loadingHideHandle) {
      clearTimeout(this.loadingHideHandle);
      this.loadingHideHandle = null;
    }
  }

  private updateDetailedFilter(
    filterId: string,
    patchFactory: (current: ITableDetailedFilter) => Partial<ITableDetailedFilter>,
  ): void {
    const next = this.detailedFilters().map((filter) => {
      if (filter.id !== filterId) {
        return filter;
      }
      const patch = patchFactory(filter);
      return {
        ...filter,
        ...patch,
      };
    });
    this.detailedFilters.set(next);
  }

  private resolveColumnType(column: ITableColumnConfig | undefined): TableColumnType {
    const type = String(column?.type ?? 'text')
      .trim()
      .toLowerCase()
      .replace(/[-_\s]+/g, '');
    if (type === 'number') return 'number';
    if (type === 'date') return 'date';
    if (type === 'boolean') return 'boolean';
    if (type === 'status') return 'status';
    if (type === 'html') return 'html';
    if (type === 'toggleswitch' || type === 'togglebutton') return 'toggleSwitch';
    if (type === 'singlecheckbox') return 'singleCheckbox';
    return 'text';
  }

  private resolveFilterTypeGroup(type: TableColumnType): 'text' | 'number' | 'date' | 'boolean' {
    if (type === 'number') return 'number';
    if (type === 'date') return 'date';
    if (type === 'boolean' || type === 'toggleSwitch' || type === 'singleCheckbox') {
      return 'boolean';
    }
    return 'text';
  }

  private resolveDetailedFilterControlType(filter: ITableDetailedFilter): TableFilterControlType {
    const fallbackType = this.resolveFilterTypeGroup(filter?.type ?? 'text');
    const fallbackControl: TableFilterControlType =
      fallbackType === 'number'
        ? 'number'
        : fallbackType === 'date'
          ? 'date'
          : fallbackType === 'boolean'
            ? 'boolean'
            : 'text';
    return this.normalizeFilterControlType(filter?.controlType, fallbackControl);
  }

  private resolveColumnFilterControlType(
    column: ITableColumnConfig | undefined,
    fallbackType: TableColumnType,
  ): TableFilterControlType {
    const fallbackGroup = this.resolveFilterTypeGroup(fallbackType);
    const fallbackControl: TableFilterControlType =
      fallbackGroup === 'number'
        ? 'number'
        : fallbackGroup === 'date'
          ? 'date'
          : fallbackGroup === 'boolean'
            ? 'boolean'
            : 'text';
    return this.normalizeFilterControlType(column?.filterControlType, fallbackControl);
  }

  private normalizeFilterControlType(
    value: unknown,
    fallback: TableFilterControlType,
  ): TableFilterControlType {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'auto') return fallback;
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
    return fallback;
  }

  private resolveColumnFilterOptions(
    column: ITableColumnConfig | undefined,
  ): ITableDetailedFilterOption[] {
    if (!column) {
      return [];
    }
    const sourceType = this.resolveFilterOptionsSourceType(column);
    const staticOptions = Array.isArray(column.filterOptions) ? column.filterOptions : [];
    const fromPath = this.resolveFilterOptionsFromPath(
      String(column.filterOptionsPath ?? '').trim(),
    );
    const staticJson = this.parseStaticFilterOptions(String(column.filterOptionsJson ?? ''));
    const source =
      sourceType === 'datasource'
        ? staticOptions.length > 0
          ? staticOptions
          : []
        : staticOptions.length > 0
          ? staticOptions
          : fromPath.length > 0
            ? fromPath
            : staticJson;
    const labelKey = String(column?.filterOptionLabelKey ?? 'label').trim() || 'label';
    const valueKey = String(column?.filterOptionValueKey ?? 'value').trim() || 'value';
    return this.normalizeDetailedFilterOptions(source, labelKey, valueKey);
  }

  private refreshDetailedFilterDataSourceOptions(forceReload = false): void {
    this.detailedFilters().forEach((filter) => {
      const column =
        filter?.column ??
        this.dataColumns().find(
          (candidate) => String(candidate?.key ?? '').trim() === String(filter?.key ?? '').trim(),
        );
      if (this.resolveFilterOptionsSourceType(column) !== 'datasource') {
        return;
      }
      void this.loadFilterOptionsFromDataSourceForFilter(filter.id, column, forceReload);
    });
  }

  private async loadFilterOptionsFromDataSourceForFilter(
    filterId: string,
    column: ITableColumnConfig | undefined,
    forceReload = false,
  ): Promise<void> {
    const resolvedColumn =
      column ??
      this.dataColumns().find(
        (candidate) =>
          String(candidate?.key ?? '').trim() ===
          String(this.detailedFilters().find((filter) => filter.id === filterId)?.key ?? '').trim(),
      );
    const sourceType = this.resolveFilterOptionsSourceType(resolvedColumn);
    const sourceName = String(resolvedColumn?.filterOptionsDataSourceName ?? '').trim();
    if (!resolvedColumn || sourceType !== 'datasource' || !sourceName) {
      return;
    }
    const itemsPath = String(resolvedColumn?.filterOptionsDataSourceItemsPath ?? '').trim();
    const labelKey = String(resolvedColumn?.filterOptionLabelKey ?? 'label').trim() || 'label';
    const valueKey = String(resolvedColumn?.filterOptionValueKey ?? 'value').trim() || 'value';
    const expectedKey = String(resolvedColumn?.key ?? '').trim();
    if (!expectedKey) {
      return;
    }
    try {
      const runtimeContext = this.buildHeaderActionRuntimeContext();
      const result = await firstValueFrom(
        this.dataSourceService.getData$(sourceName, forceReload, this.model(), runtimeContext),
      );
      const rawOptions = this.resolveDetailedFilterOptionsDataSourceItems(result, itemsPath);
      const normalizedOptions = this.normalizeDetailedFilterOptions(rawOptions, labelKey, valueKey);
      const fallbackOptions = this.resolveColumnFilterOptions(resolvedColumn);
      const options = normalizedOptions.length > 0 ? normalizedOptions : fallbackOptions;
      this.updateDetailedFilter(filterId, (current) => {
        if (String(current?.key ?? '').trim() !== expectedKey) {
          return {};
        }
        return {
          options,
          column: resolvedColumn,
        };
      });
    } catch {
      this.updateDetailedFilter(filterId, (current) => {
        if (String(current?.key ?? '').trim() !== expectedKey) {
          return {};
        }
        return {
          options: this.resolveColumnFilterOptions(resolvedColumn),
          column: resolvedColumn,
        };
      });
    }
  }

  private resolveDetailedFilterOptionsDataSourceItems(
    result: unknown,
    itemsPath: string,
  ): unknown[] {
    const normalizedItemsPath = String(itemsPath ?? '').trim();
    if (normalizedItemsPath) {
      const valueFromPath = get(result as Record<string, unknown>, normalizedItemsPath);
      if (Array.isArray(valueFromPath)) {
        return valueFromPath;
      }
    }
    if (Array.isArray(result)) {
      return result;
    }
    if (!result || typeof result !== 'object') {
      return [];
    }
    const source = result as Record<string, unknown>;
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
      const candidate = this.readDetailedFilterResultPath(source, path);
      if (Array.isArray(candidate)) {
        return candidate;
      }
    }
    return [];
  }

  private readDetailedFilterResultPath(source: Record<string, unknown>, path: string): unknown {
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

  private resolveFilterOptionsSourceType(
    column: ITableColumnConfig | undefined,
  ): 'static' | 'datasource' {
    if (!column) {
      return 'static';
    }
    const normalized = String(column.filterOptionsSourceType ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'datasource') {
      return 'datasource';
    }
    if (normalized === 'static') {
      return 'static';
    }
    return String(column.filterOptionsDataSourceName ?? '').trim() ? 'datasource' : 'static';
  }

  private resolveFilterOptionsFromPath(path: string): unknown[] {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return [];
    }
    const runtimeData = this.dataService.buildRuntimeContext();
    const directValue = get(runtimeData, normalizedPath);
    if (Array.isArray(directValue)) {
      return directValue;
    }
    try {
      const expression = this.expressionService
        .applyContextToExpression(this.normalizeConditionExpression(normalizedPath), this.model())
        .trim();
      if (!expression) {
        return [];
      }
      const evaluated = this.expressionService.runPropertyConditionSync(runtimeData, expression);
      return Array.isArray(evaluated) ? evaluated : [];
    } catch {
      return [];
    }
  }

  private parseStaticFilterOptions(jsonText: string): unknown[] {
    const normalized = String(jsonText ?? '').trim();
    if (!normalized) {
      return [];
    }
    try {
      const parsed = JSON.parse(normalized);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private normalizeDetailedFilterOptions(
    rawOptions: unknown[],
    labelKey: string,
    valueKey: string,
  ): ITableDetailedFilterOption[] {
    const unique = new Map<string, ITableDetailedFilterOption>();
    rawOptions.forEach((entry, index) => {
      if (entry === null || entry === undefined) {
        return;
      }
      if (typeof entry === 'object' && !Array.isArray(entry)) {
        const item = entry as Record<string, unknown>;
        const value = String(get(item, valueKey) ?? get(item, labelKey) ?? '').trim();
        const label = String(get(item, labelKey) ?? get(item, valueKey) ?? '').trim();
        if (!value || !label) {
          return;
        }
        unique.set(value, { label, value });
        return;
      }
      const normalized = String(entry).trim();
      if (!normalized) {
        return;
      }
      unique.set(normalized, { label: normalized, value: normalized || String(index) });
    });
    return Array.from(unique.values());
  }

  resolveFilterMultiDelimiter(column: ITableColumnConfig | undefined): string {
    return String(column?.filterMultiValueDelimiter ?? '|').trim() || '|';
  }

  private resolveFilterToggleValue(
    column: ITableColumnConfig | undefined,
    checked: boolean,
  ): string {
    const configuredValue = checked
      ? column?.filterToggleTrueValue
      : column?.filterToggleFalseValue;
    const normalized = String(configuredValue ?? (checked ? 'true' : 'false')).trim();
    if (normalized.length > 0) {
      return normalized;
    }
    return checked ? 'true' : 'false';
  }

  private parseFilterTypedValue(value: string): unknown {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return '';
    }
    if (
      normalized === 'true' ||
      normalized === 'false' ||
      normalized === 'null' ||
      /^-?\d+(\.\d+)?$/.test(normalized) ||
      normalized.startsWith('"') ||
      normalized.startsWith('[') ||
      normalized.startsWith('{')
    ) {
      try {
        return JSON.parse(normalized);
      } catch {}
    }
    return normalized;
  }

  private resolveSelectedFilterOptionValues(filter: ITableDetailedFilter): string[] {
    const current = this.filterValueAsString(filter?.value);
    const delimiter = this.resolveFilterMultiDelimiter(filter?.column);
    return current
      .split(delimiter)
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);
  }

  private defaultOperatorForType(type: TableColumnType): TableSearchOperator {
    return this.operatorsForType(type)[0]?.value ?? '%-%';
  }

  private operatorsForType(type: TableColumnType): ITableSearchOperatorOption[] {
    return TABLE_SEARCH_OPERATORS[this.resolveFilterTypeGroup(type)];
  }

  private defaultFilterValue(
    type: TableColumnType,
    controlType: TableFilterControlType,
    column?: ITableColumnConfig,
  ): string {
    if (controlType === 'toggle') {
      return this.resolveFilterToggleValue(column, true);
    }
    if (controlType === 'boolean' || controlType === 'checkbox') {
      return 'true';
    }
    return '';
  }

  private normalizeOperator(value: string): TableSearchOperator {
    const normalized = String(value ?? '').trim() as TableSearchOperator;
    const allowed: TableSearchOperator[] = [
      '%-%',
      '!%-%',
      '%-',
      '-%',
      '=',
      '!=',
      '>',
      '>=',
      '<',
      '<=',
    ];
    if (allowed.includes(normalized)) {
      return normalized;
    }
    return '%-%';
  }

  private normalizeFilterValue(
    type: TableColumnType,
    value: unknown,
    controlType: TableFilterControlType,
    column?: ITableColumnConfig,
  ): string {
    if (controlType === 'toggle') {
      if (typeof value === 'boolean') {
        return this.resolveFilterToggleValue(column, value);
      }
      const normalized = String(value ?? '').trim();
      if (!normalized) {
        return '';
      }
      if (normalized.toLowerCase() === 'true') {
        return this.resolveFilterToggleValue(column, true);
      }
      if (normalized.toLowerCase() === 'false') {
        return this.resolveFilterToggleValue(column, false);
      }
      return normalized;
    }
    if (controlType === 'boolean' || controlType === 'checkbox') {
      const normalized = String(value ?? '')
        .trim()
        .toLowerCase();
      return normalized === 'false' ? 'false' : 'true';
    }
    if (controlType === 'multiSelect' && Array.isArray(value)) {
      return value
        .map((entry) => String(entry ?? '').trim())
        .filter((entry) => entry.length > 0)
        .join(this.resolveFilterMultiDelimiter(column));
    }
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  }

  private isDetailedFilterActive(filter: ITableDetailedFilter): boolean {
    const key = String(filter?.key ?? '').trim();
    if (!key) {
      return false;
    }
    const controlType = this.resolveDetailedFilterControlType(filter);
    const value = String(filter?.value ?? '').trim();
    if (controlType === 'boolean' || controlType === 'checkbox') {
      return value === 'true' || value === 'false';
    }
    if (controlType === 'toggle') {
      return (
        value === this.resolveFilterToggleValue(filter?.column, true) ||
        value === this.resolveFilterToggleValue(filter?.column, false)
      );
    }
    if (controlType === 'select') {
      return value.length > 0;
    }
    if (controlType === 'multiSelect') {
      const delimiter = this.resolveFilterMultiDelimiter(filter?.column);
      return (
        value
          .split(delimiter)
          .map((entry) => entry.trim())
          .filter((entry) => entry.length > 0).length > 0
      );
    }
    return value.length > 0;
  }

  private applySearchFilters(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    let filtered = [...rows];
    const quickSearch = String(this.quickSearchTerm() ?? '').trim();
    if (quickSearch) {
      const normalizedQuickSearch = quickSearch.toLowerCase();
      filtered = filtered.filter((row) =>
        this.dataColumns().some((column) => {
          const value = this.resolveCellValue(row, column);
          if (value === null || value === undefined) {
            return false;
          }
          return String(value).toLowerCase().includes(normalizedQuickSearch);
        }),
      );
    }
    const activeFilters = this.detailedFilters().filter((filter) =>
      this.isDetailedFilterActive(filter),
    );
    if (activeFilters.length === 0) {
      return filtered;
    }
    return filtered.filter((row) =>
      activeFilters.every((filter) => this.matchesDetailedFilter(row, filter)),
    );
  }

  private matchesDetailedFilter(
    row: Record<string, unknown>,
    filter: ITableDetailedFilter,
  ): boolean {
    const left = get(row, String(filter.key ?? '').trim());
    const operator = this.normalizeOperator(filter.operator);
    const rightRaw = String(filter.value ?? '').trim();
    const controlType = this.resolveDetailedFilterControlType(filter);
    const filterType =
      controlType === 'number'
        ? 'number'
        : controlType === 'date' || controlType === 'dateTime'
          ? 'date'
          : controlType === 'boolean' || controlType === 'checkbox' || controlType === 'toggle'
            ? 'boolean'
            : this.resolveFilterTypeGroup(filter.type);
    if (controlType === 'multiSelect') {
      const delimiter = this.resolveFilterMultiDelimiter(filter?.column);
      const selectedValues = rightRaw
        .split(delimiter)
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry.length > 0);
      if (selectedValues.length === 0) {
        return true;
      }
      const leftText = String(left ?? '')
        .trim()
        .toLowerCase();
      const contains = selectedValues.includes(leftText);
      if (operator === '!=') {
        return !contains;
      }
      return contains;
    }
    if (controlType === 'select') {
      const leftText = String(left ?? '')
        .trim()
        .toLowerCase();
      const rightText = rightRaw.toLowerCase();
      if (operator === '!=') {
        return leftText !== rightText;
      }
      return leftText === rightText;
    }
    if (controlType === 'toggle') {
      const leftText = String(left ?? '')
        .trim()
        .toLowerCase();
      const rightText = rightRaw.toLowerCase();
      if (operator === '!=') {
        return leftText !== rightText;
      }
      return leftText === rightText;
    }
    if (filterType === 'boolean') {
      const rightBool = rightRaw !== 'false';
      const leftBool = Boolean(left);
      if (operator === '!=') return leftBool !== rightBool;
      return leftBool === rightBool;
    }
    if (filterType === 'number') {
      const leftNumber = this.tryNumber(left);
      const rightNumber = this.tryNumber(rightRaw);
      if (leftNumber === null || rightNumber === null) {
        return false;
      }
      return this.comparePrimitive(leftNumber, rightNumber, operator);
    }
    if (filterType === 'date') {
      const leftDate = this.tryDateValue(left);
      const rightDate = this.tryDateValue(rightRaw);
      if (leftDate === null || rightDate === null) {
        return false;
      }
      return this.comparePrimitive(leftDate, rightDate, operator);
    }
    const leftText = String(left ?? '').toLowerCase();
    const rightText = rightRaw.toLowerCase();
    switch (operator) {
      case '%-%':
        return leftText.includes(rightText);
      case '!%-%':
        return !leftText.includes(rightText);
      case '%-':
        return leftText.startsWith(rightText);
      case '-%':
        return leftText.endsWith(rightText);
      case '!=':
        return leftText !== rightText;
      case '=':
      default:
        return leftText === rightText;
    }
  }

  private comparePrimitive(left: number, right: number, operator: TableSearchOperator): boolean {
    switch (operator) {
      case '!=':
        return left !== right;
      case '>':
        return left > right;
      case '>=':
        return left >= right;
      case '<':
        return left < right;
      case '<=':
        return left <= right;
      case '=':
      default:
        return left === right;
    }
  }

  private tryDateValue(value: unknown): number | null {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return null;
    }
    const parsed = new Date(raw).getTime();
    if (Number.isNaN(parsed)) {
      return null;
    }
    return parsed;
  }

  private parseDetailedFilterDate(value: unknown): Date | null {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return null;
    }
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return null;
    }
    return this.normalizeDateOnly(parsed);
  }

  private normalizeDateOnly(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private areSameDate(left: Date | null, right: Date | null): boolean {
    if (!left || !right) {
      return false;
    }
    return (
      left.getFullYear() === right.getFullYear() &&
      left.getMonth() === right.getMonth() &&
      left.getDate() === right.getDate()
    );
  }

  private toIsoDate(date: Date): string {
    const year = String(date.getFullYear());
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private buildQuickSearchExtendedParam(): ITableExtendedParam | null {
    const quickSearch = String(this.quickSearchTerm() ?? '').trim();
    if (!quickSearch) {
      return null;
    }
    const paramName =
      String(this.model()?.quickSearchParamName ?? 'quickSearch').trim() || 'quickSearch';
    const condition = String(this.model()?.quickSearchCondition ?? '%-%').trim() || '%-%';
    const upperLower = String(this.model()?.quickSearchCaseMode ?? 'caseInsensitiveLatin').trim();
    return {
      paramName,
      paramValue: {
        condition,
        value: quickSearch,
        upperLower: upperLower || undefined,
      },
    };
  }

  private buildDetailedSearchExtendedParams(): ITableExtendedParam[] {
    const caseMode = String(this.model()?.detailedSearchCaseMode ?? 'caseInsensitiveLatin').trim();
    return this.detailedFilters()
      .filter((filter) => this.isDetailedFilterActive(filter))
      .map((filter) => {
        const normalizedKey = String(filter.key ?? '').trim();
        if (!normalizedKey) {
          return null;
        }
        const controlType = this.resolveDetailedFilterControlType(filter);
        const isBooleanControl = controlType === 'boolean' || controlType === 'checkbox';
        const isTextControl =
          controlType === 'text' ||
          controlType === 'select' ||
          controlType === 'multiSelect' ||
          (controlType === 'auto' && this.resolveFilterTypeGroup(filter.type) === 'text');
        const normalizedValue = isBooleanControl
          ? String(filter.value ?? '').trim() !== 'false'
          : controlType === 'toggle'
            ? this.parseFilterTypedValue(String(filter.value ?? '').trim())
            : controlType === 'number'
              ? this.tryNumber(filter.value)
              : controlType === 'multiSelect'
                ? String(filter.value ?? '')
                    .split(this.resolveFilterMultiDelimiter(filter?.column))
                    .map((entry) => entry.trim())
                    .filter((entry) => entry.length > 0)
                : String(filter.value ?? '').trim();
        return {
          paramName: normalizedKey,
          paramValue: {
            condition: this.normalizeOperator(filter.operator),
            value: normalizedValue,
            upperLower: isTextControl ? caseMode || undefined : undefined,
          },
        } as ITableExtendedParam;
      })
      .filter((value): value is ITableExtendedParam => value !== null);
  }

  private buildExtendedParams(): ITableExtendedParam[] {
    const params: ITableExtendedParam[] = [];
    const quickParam = this.buildQuickSearchExtendedParam();
    if (quickParam) {
      params.push(quickParam);
    }
    params.push(...this.buildDetailedSearchExtendedParams());
    return params;
  }

  private buildOrderClause(): string {
    const field = String(this.sortField() ?? '').trim();
    const direction = this.sortDirection();
    if (!field || !direction) {
      const configuredOrderClause = String(this.model()?.orderClause ?? '').trim();
      if (configuredOrderClause) {
        const configuredDirection =
          String(this.model()?.orderDirection ?? 'asc')
            .trim()
            .toLowerCase() === 'desc'
            ? 'DESC'
            : 'ASC';
        return this.withResolvedOrderDirection(configuredOrderClause, configuredDirection);
      }
      const firstColumnKey = this.resolveDefaultOrderColumnKey();
      const fallbackDirection =
        String(this.model()?.orderDirection ?? 'asc')
          .trim()
          .toLowerCase() === 'desc'
          ? 'DESC'
          : 'ASC';
      return firstColumnKey ? `${firstColumnKey} ${fallbackDirection}` : '';
    }
    return `${field} ${direction === 'desc' ? 'DESC' : 'ASC'}`;
  }

  private withResolvedOrderDirection(clause: string, direction: 'ASC' | 'DESC'): string {
    const normalizedClause = String(clause ?? '')
      .trim()
      .replace(/\s+(ASC|DESC)\s*$/i, '');
    if (!normalizedClause) {
      return '';
    }
    return `${normalizedClause} ${direction}`;
  }

  private resolveDefaultOrderColumnKey(): string {
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    const firstColumn = columns.find((column) => String(column?.key ?? '').trim().length > 0);
    return String(firstColumn?.key ?? '').trim();
  }

  private buildDataSourceRequestPayload(options?: { exportAll?: boolean }): ITableRequestPayload {
    const isClientSide = !this.model().lazyLoad;
    const pageSize =
      options?.exportAll || isClientSide ? this.resolveExportAllPageSize() : this.pageSize();
    const skipRows =
      options?.exportAll || !this.model().paginator || isClientSide
        ? 0
        : this.pageIndex() * this.pageSize();
    const pagingParams = {
      cnt: null as number | null,
      orderClause: this.buildOrderClause(),
      pageSize,
      skipRows,
      totalCountUsed: false,
    };
    return {
      pagingParams,
      params: this.buildRequestParams(),
      extendedParams: this.buildExtendedParams(),
    };
  }

  private buildRequestParams(): ITableRequestParamTuple[] {
    const configuredParams = Array.isArray(this.model()?.params) ? this.model().params : [];
    return configuredParams
      .map((entry) => this.buildRequestParamTuple(entry))
      .filter((entry): entry is ITableRequestParamTuple => entry !== null);
  }

  private buildRequestParamTuple(entry?: ITableCustomParam | null): ITableRequestParamTuple | null {
    const paramName = String(entry?.paramName ?? '').trim();
    if (!paramName) {
      return null;
    }
    return [paramName, this.resolveRequestParamValue(entry?.paramValue)];
  }

  private resolveRequestParamValue(rawValue: unknown): unknown {
    if (rawValue === null || rawValue === undefined) {
      return null;
    }
    if (typeof rawValue !== 'string') {
      return rawValue;
    }
    const template = String(rawValue ?? '').trim();
    if (!template) {
      return null;
    }
    const exactExpressionMatch = template.match(/^\{\{([\s\S]+)\}\}$/);
    if (exactExpressionMatch) {
      return this.evaluateRequestParamExpression(String(exactExpressionMatch[1] ?? ''));
    }
    const exactPlaceholderMatch = template.match(/^\{([^}]+)\}$/);
    if (exactPlaceholderMatch) {
      return this.evaluateRequestParamExpression(
        `{${String(exactPlaceholderMatch[1] ?? '').trim()}}`,
      );
    }
    const withInlineExpressions = template.replace(
      /\{\{([\s\S]+?)\}\}/g,
      (_match: string, expression: string) =>
        this.stringifyRequestParamValue(this.evaluateRequestParamExpression(expression)),
    );
    return withInlineExpressions.replace(/\{([^}]+)\}/g, (_match: string, token: string) =>
      this.stringifyRequestParamValue(this.evaluateRequestParamExpression(`{${token}}`)),
    );
  }

  private evaluateRequestParamExpression(expression: string): unknown {
    const evaluated = this.expressionService.evaluateInlineExpression(expression, this.model());
    return evaluated === undefined ? null : evaluated;
  }

  private stringifyRequestParamValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  }

  private resolveExportAllPageSize(): number {
    const configured = Number(this.model()?.exportAllPageSize ?? 10000);
    const fallback = Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 10000;
    const total = this.totalRecords();
    if (Number.isFinite(total) && total > 0) {
      return Math.max(Math.floor(total), this.pageSize(), 1);
    }
    return Math.max(fallback, this.rows().length || 1);
  }

  private buildTableRuntimeContext(requestPayload: ITableRequestPayload): Record<string, unknown> {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const data = (this.dataService.getData() ?? {}) as Record<string, unknown>;
    const tableRoot = (get(data, '__table') as Record<string, unknown>) ?? {};
    const tableNode = (get(tableRoot, tableName) as Record<string, unknown>) ?? {};
    return {
      ...data,
      __table: {
        ...tableRoot,
        [tableName]: {
          ...tableNode,
          request: requestPayload,
        },
        request: requestPayload,
      },
    };
  }

  private async exportRows(
    format: 'csv' | 'excel' | 'pdf',
    columns?: ITableColumnConfig[],
  ): Promise<void> {
    if (this.exportBusy()) {
      return;
    }
    this.exportBusy.set(true);
    try {
      const exportColumns =
        Array.isArray(columns) && columns.length > 0 ? columns : this.exportColumns();
      const rows = await this.resolveRowsForExport(this.exportScope());
      if (rows.length === 0) {
        return;
      }
      if (format === 'csv') {
        const csv = this.buildCsv(rows, exportColumns);
        this.downloadBlob(csv, 'text/csv;charset=utf-8', 'csv');
        return;
      }
      if (format === 'excel') {
        const workbook = buildXlsx({
          name: this.resolveExportTitle(),
          headers: exportColumns.map((column) => this.resolveColumnLabel(column)),
          rows: rows.map((row) => exportColumns.map((column) => this.resolveExportCellValue(row, column))),
        });
        this.downloadBlob(
          workbook,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'xlsx',
        );
        return;
      }
      this.openPrintViewForPdf(rows, exportColumns);
    } finally {
      this.exportBusy.set(false);
    }
  }

  private async resolveRowsForExport(scope: TableExportScope): Promise<Record<string, unknown>[]> {
    if (scope === 'selected') {
      return this.resolveSelectionState().selectedRows;
    }
    if (scope === 'current') {
      return [...this.visibleRows()];
    }
    if (!(this.model().lazyLoad && this.hasDataSource())) {
      return this.sortRows(this.applySearchFilters(this.rows()));
    }
    const sourceName = this.resolveTableSourceName();
    if (!sourceName) {
      return this.sortRows(this.applySearchFilters(this.rows()));
    }
    const exportPayload = this.buildDataSourceRequestPayload({ exportAll: true });
    const runtimeContext = this.buildTableRuntimeContext(exportPayload);
    try {
      const result = await firstValueFrom(
        this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
      );
      return this.extractItems(result);
    } catch {
      return [];
    }
  }

  private buildCsv(rows: Record<string, unknown>[], columns: ITableColumnConfig[]): string {
    const separator = ';';
    const headers = columns.map((column) =>
      this.escapeCsvValue(this.resolveColumnLabel(column), separator),
    );
    const lines: string[] = [headers.join(separator)];
    rows.forEach((row) => {
      const values = columns.map((column) =>
        this.escapeCsvValue(this.resolveExportCellText(row, column), separator),
      );
      lines.push(values.join(separator));
    });
    return `\uFEFF${lines.join('\n')}`;
  }

  /** The table's own label is the title of a sheet or printed page. */
  private resolveExportTitle(): string {
    return (
      String(this.model()?.label ?? '').trim() ||
      String(this.model()?.name ?? '').trim() ||
      'Table'
    );
  }

  /**
   * A print-ready page for "PDF": title, row count and date on top, the header row repeated
   * on every printed page, numbers right aligned, landscape when the table is wide. The
   * browser's print dialog turns it into the PDF.
   */
  private openPrintViewForPdf(rows: Record<string, unknown>[], columns: ITableColumnConfig[]): void {
    if (typeof window === 'undefined') {
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      return;
    }
    const doc = printWindow.document;
    const title = this.resolveExportTitle();
    // The print dialog offers the document title as the PDF file name.
    const fileName = this.resolveExportFileBaseName();
    const head = doc.head ?? doc.createElement('head');
    if (!doc.head) {
      doc.documentElement.appendChild(head);
    }
    const body = doc.body ?? doc.createElement('body');
    if (!doc.body) {
      doc.documentElement.appendChild(body);
    }
    head.replaceChildren();
    body.replaceChildren();

    const charset = doc.createElement('meta');
    charset.setAttribute('charset', 'UTF-8');
    head.appendChild(charset);
    const titleNode = doc.createElement('title');
    titleNode.textContent = fileName;
    head.appendChild(titleNode);

    const landscape = columns.length > 6;
    const style = doc.createElement('style');
    style.textContent = [
      `@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 14mm 12mm; }`,
      '* { box-sizing: border-box; }',
      'body { margin: 0; color: #1f2937; font: 11px/1.45 "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }',
      'header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin: 0 0 12px; padding-bottom: 10px; border-bottom: 2px solid #111827; }',
      'h1 { margin: 0; font-size: 18px; font-weight: 600; color: #111827; }',
      '.meta { color: #6b7280; font-size: 11px; white-space: nowrap; }',
      'table { width: 100%; border-collapse: collapse; }',
      'thead { display: table-header-group; }',
      'tr { page-break-inside: avoid; break-inside: avoid; }',
      'th { padding: 7px 8px; border-bottom: 1px solid #9ca3af; color: #374151; font-size: 10px; font-weight: 600; letter-spacing: .02em; text-transform: uppercase; text-align: left; }',
      'td { padding: 6px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }',
      'tbody tr:nth-child(even) td { background: #f9fafb; }',
      '.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '@media screen { body { max-width: 1100px; margin: 32px auto; padding: 0 24px; } }',
    ].join('\n');
    head.appendChild(style);

    const header = doc.createElement('header');
    const heading = doc.createElement('h1');
    heading.textContent = title;
    const meta = doc.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} · ${new Date().toLocaleString()}`;
    header.append(heading, meta);
    body.appendChild(header);

    const table = doc.createElement('table');
    const thead = doc.createElement('thead');
    const headRow = doc.createElement('tr');
    const numeric = columns.map((column) => column.type === 'number');
    columns.forEach((column, index) => {
      const th = doc.createElement('th');
      th.textContent = this.resolveColumnLabel(column);
      if (numeric[index]) {
        th.className = 'num';
      }
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    const tbody = doc.createElement('tbody');
    rows.forEach((row) => {
      const tr = doc.createElement('tr');
      columns.forEach((column, index) => {
        const td = doc.createElement('td');
        td.textContent = this.resolveExportDisplayText(row, column);
        if (numeric[index]) {
          td.className = 'num';
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);
    body.appendChild(table);

    printWindow.focus();
    // Let the new window lay out before the print dialog snapshots it.
    printWindow.setTimeout(() => printWindow.print(), 50);
  }

  /** Typed value for a spreadsheet cell: numbers, dates and yes/no stay what they are. */
  private resolveExportCellValue(row: Record<string, unknown>, column: ITableColumnConfig): XlsxCellValue {
    if (this.isInteractiveColumn(column)) {
      return this.resolveInteractiveColumnChecked(row, column);
    }
    const value = this.resolveCellValue(row, column);
    if (value === null || value === undefined || value === '') {
      return null;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }
    if (column.type === 'number') {
      const parsed = Number(String(value).replace(',', '.'));
      return Number.isFinite(parsed) ? parsed : String(value);
    }
    if (column.type === 'date') {
      // `new Date('2026-01-10')` is UTC midnight, which is the evening before or 02:00 locally;
      // a plain calendar date has to stay that date.
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
      const date = value instanceof Date
        ? value
        : dateOnly
          ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
          : new Date(value as string);
      return Number.isNaN(date.getTime()) ? String(value) : date;
    }
    if (column.type === 'dateTime') {
      // A timestamp is a moment: shown in the reader's local time, the same as the
      // table shows it, and kept a real date in the sheet rather than its text.
      const parsed =
        value instanceof Date
          ? value
          : typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(value.trim())
            ? new Date(value.trim().replace(' ', 'T'))
            : new Date(value as string);
      return Number.isNaN(parsed.getTime()) ? String(value) : new XlsxDateTime(parsed.getTime());
    }
    return this.resolveExportCellText(row, column);
  }

  /** Text for the printed page: numbers formatted for the reader, yes/no in words. */
  private resolveExportDisplayText(row: Record<string, unknown>, column: ITableColumnConfig): string {
    const value = this.resolveExportCellValue(row, column);
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'number') {
      return value.toLocaleString();
    }
    if (typeof value === 'boolean') {
      return value ? '✓' : '';
    }
    if (value instanceof XlsxDateTime) {
      return value.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
    }
    if (value instanceof Date) {
      return value.toLocaleDateString();
    }
    return String(value);
  }

  private downloadBlob(content: string | Uint8Array, mimeType: string, extension: string): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return;
    }
    const blob = new Blob([content as BlobPart], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${this.resolveExportFileBaseName()}.${extension}`;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  /** Suggested name: the configured one, or the table's label and today's date. */
  private buildExportFileName(): string {
    const configured = String(this.model()?.exportFileName ?? '').trim();
    if (configured) {
      return configured;
    }
    const base =
      this.resolveExportTitle()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'table';
    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return `${base}-${date}`;
  }

  /** The name typed in the dialog, without an extension or characters file systems reject. */
  private resolveExportFileBaseName(): string {
    const typed = String(this.exportFileNameDraft() ?? '')
      .trim()
      .replace(/\.(xlsx|xls|csv|pdf)$/i, '')
      .replace(/[\\/:*?"<>|]+/g, '-');
    return typed || this.buildExportFileName();
  }

  private estimateFloatingMenuHeight(actionCount: number): number {
    const normalizedCount = Math.max(1, Math.floor(Number(actionCount) || 1));
    return Math.min(300, normalizedCount * 38 + 12);
  }
  private resolveFloatingMenuPosition(
    triggerElement: HTMLElement | null,
    minWidth: number,
    estimatedMenuHeight: number,
  ): { position: 'bottom' | 'top'; style: Record<string, string> } {
    if (
      typeof window === 'undefined' ||
      !triggerElement ||
      typeof triggerElement.getBoundingClientRect !== 'function'
    ) {
      return {
        position: 'bottom',
        style: {
          minWidth: `${minWidth}px`,
        },
      };
    }
    const triggerRect = triggerElement.getBoundingClientRect();
    const viewportPadding = 8;
    const verticalGap = 6;
    const spaceBelow = window.innerHeight - triggerRect.bottom - viewportPadding;
    const spaceAbove = triggerRect.top - viewportPadding;
    const shouldOpenUp = spaceBelow < Math.min(estimatedMenuHeight, 220) && spaceAbove > spaceBelow;
    const left = Math.max(
      viewportPadding,
      Math.min(
        Math.round(triggerRect.right - minWidth),
        window.innerWidth - minWidth - viewportPadding,
      ),
    );

    return {
      position: shouldOpenUp ? 'top' : 'bottom',
      style: {
        position: 'fixed',
        left: `${left}px`,
        top: `${Math.round(shouldOpenUp ? triggerRect.top - verticalGap : triggerRect.bottom + verticalGap)}px`,
        minWidth: `${minWidth}px`,
        zIndex: '1400',
      },
    };
  }

  private resolveExportCellText(row: Record<string, unknown>, column: ITableColumnConfig): string {
    if (this.isInteractiveColumn(column)) {
      return this.resolveInteractiveColumnChecked(row, column) ? 'true' : 'false';
    }
    const value = this.resolveCellValue(row, column);
    if (value === null || value === undefined) {
      return '';
    }
    if (column.type === 'date') {
      const dateValue = new Date(value as any);
      if (!Number.isNaN(dateValue.getTime())) {
        return dateValue.toLocaleDateString();
      }
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  }

  private escapeCsvValue(value: string, separator: string): string {
    let normalized = String(value ?? '');
    // A cell that starts like a formula (=, +, -, @, tab, CR) would run as one when the
    // file is opened in Excel or Sheets; a leading apostrophe keeps it text. Plain numbers
    // such as -12,5 stay as they are.
    if (/^[=+\-@\t\r]/.test(normalized) && !/^[+-]?\d[\d\s.,]*%?$/.test(normalized)) {
      normalized = `'${normalized}`;
    }
    const escaped = normalized.replaceAll('"', '""');
    if (
      escaped.includes(separator) ||
      escaped.includes('"') ||
      escaped.includes('\n') ||
      escaped.includes('\r')
    ) {
      return `"${escaped}"`;
    }
    return escaped;
  }

  toggleSelectAllVisible(event: Event): void {
    event.stopPropagation();
    if (!this.selectionEnabled()) {
      return;
    }
    const selected = new Set(this.selectedRowKeys());
    const rows = this.visibleRows();
    const shouldSelectAll = !this.allVisibleSelected();
    rows.forEach((row, rowIndex) => {
      const absoluteRowIndex = this.resolveAbsoluteRowIndex(rowIndex);
      const key = this.resolveRowSelectionKey(row, absoluteRowIndex);
      if (shouldSelectAll) {
        selected.add(key);
      } else {
        selected.delete(key);
      }
    });
    this.selectedRowKeys.set(Array.from(selected));
    this.syncSelectionContext();
  }

  toggleRowSelection(row: Record<string, unknown>, rowIndex: number, event: Event): void {
    event.stopPropagation();
    if (!this.selectionEnabled()) {
      return;
    }
    const selected = new Set(this.selectedRowKeys());
    const absoluteRowIndex = this.resolveAbsoluteRowIndex(rowIndex);
    const key = this.resolveRowSelectionKey(row, absoluteRowIndex);
    if (selected.has(key)) {
      selected.delete(key);
    } else {
      selected.add(key);
    }
    this.selectedRowKeys.set(Array.from(selected));
    this.syncSelectionContext();
  }

  isRowSelected(row: Record<string, unknown>, rowIndex: number): boolean {
    if (!this.selectionEnabled()) {
      return false;
    }
    const absoluteRowIndex = this.resolveAbsoluteRowIndex(rowIndex);
    const key = this.resolveRowSelectionKey(row, absoluteRowIndex);
    return this.selectedRowKeys().includes(key);
  }

  private ensureFocusedColumnExists(): void {
    const focused = this.focusedColumn() as TableColumnFocusPayload | null;
    if (!focused) {
      return;
    }
    const columns =
      focused.__columnCollection === 'expandedColumnsConfig'
        ? this.expandedDataColumns()
        : this.dataColumns();
    const exists = columns.some((column, index) => {
      const identity = this.resolveColumnIdentity(
        column,
        index,
        focused.__columnCollection ?? 'columnsConfig',
      );
      return identity === focused.__columnId;
    });
    if (!exists) {
      this.focusedColumn.set(null);
    }
  }

  private focusColumn(
    column: ITableColumnConfig,
    columnIndex: number,
    collection: 'columnsConfig' | 'expandedColumnsConfig' = 'columnsConfig',
  ): void {
    const payload: TableColumnFocusPayload = createTableColumnFocusPayload(
      this.model(),
      column,
      columnIndex,
      collection,
    );
    this.focusedColumn.set(payload);
    this.elementFocusService.setFocus(payload);
  }

  private resolveColumnIdentity(
    column: ITableColumnConfig,
    columnIndex: number,
    collection: 'columnsConfig' | 'expandedColumnsConfig' = 'columnsConfig',
  ): string {
    return resolveTableColumnIdentity(this.model(), column, columnIndex, collection);
  }

  private matchesStatusRule(
    rule: ITableStatusRule | undefined,
    context: Record<string, unknown>,
  ): boolean {
    const condition = String(rule?.condition ?? '').trim();
    if (!condition) {
      return true;
    }
    const expression = condition.replace(/\{([^}]+)\}/g, (_: string, token: string) =>
      String(token ?? '').trim(),
    );
    try {
      const result = this.expressionService.runPropertyConditionSync(context, expression);
      return Boolean(result);
    } catch {
      return false;
    }
  }

  private resolveStatusLabel(
    rule: ITableStatusRule | undefined,
    row: Record<string, unknown>,
    value: unknown,
  ): string {
    const raw = String(rule?.label ?? '').trim();
    if (!raw) {
      return String(value ?? '');
    }
    return raw
      .replace(/\{value\}/g, String(value ?? ''))
      .replace(/\{row\.([^}]+)\}/g, (_: string, path: string) =>
        String(get(row, String(path ?? '').trim()) ?? ''),
      )
      .replace(/\{item\.([^}]+)\}/g, (_: string, path: string) =>
        String(get(row, String(path ?? '').trim()) ?? ''),
      );
  }

  private normalizeStatusTone(tone: unknown): TableStatusTone {
    const normalized = String(tone ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'success') return 'success';
    if (normalized === 'warning' || normalized === 'warn') return 'warning';
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') return 'risk';
    if (normalized === 'info') return 'info';
    if (normalized === 'primary') return 'primary';
    return 'neutral';
  }

  private resolveStatusIcon(
    rule: ITableStatusRule | undefined,
    column: ITableColumnConfig,
  ): string | null {
    if (!this.coerceBooleanValue(column?.statusShowIcon)) {
      return null;
    }
    const explicitIcon = String(rule?.icon ?? '').trim();
    if (explicitIcon) {
      return explicitIcon;
    }
    const tone = this.normalizeStatusTone(rule?.tone);
    if (tone === 'success') {
      return 'check_circle';
    }
    if (tone === 'warning') {
      return 'warning';
    }
    if (tone === 'risk') {
      return 'error';
    }
    if (tone === 'primary' || tone === 'info') {
      return 'info';
    }
    return 'radio_button_checked';
  }

  private resolveStatusRounded(rule: ITableStatusRule | undefined): boolean {
    return this.coerceBooleanValue(rule?.rounded);
  }

  resolveHeaderActionButtonClassNames(action: ITableRowActionConfig): string {
    const useCustomButtonStyle = this.shouldUseCustomHeaderActionButtonStyle(action);
    const variant = useCustomButtonStyle
      ? this.normalizeHeaderActionButtonVariant(action?.buttonVariant)
      : 'outlined';
    const tone = useCustomButtonStyle
      ? this.normalizeHeaderActionButtonTone(action?.buttonTone)
      : 'neutral';
    return [
      'table-toolbar__button',
      'table-toolbar__button--header-action',
      `table-toolbar__button--${variant}`,
      `table-toolbar__button--tone-${tone}`,
    ].join(' ');
  }

  private shouldUseCustomHeaderActionButtonStyle(
    action: ITableRowActionConfig | null | undefined,
  ): boolean {
    if (typeof action?.useCustomButtonStyle === 'boolean') {
      return action.useCustomButtonStyle;
    }
    const variant = String(action?.buttonVariant ?? '')
      .trim()
      .toLowerCase();
    const tone = String(action?.buttonTone ?? '')
      .trim()
      .toLowerCase();
    return (
      (variant.length > 0 && variant !== 'outlined') ||
      (tone.length > 0 && tone !== 'neutral' && tone !== 'default')
    );
  }

  private normalizeHeaderActionButtonVariant(value: unknown): 'filled' | 'outlined' | 'text' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'filled' || normalized === 'solid') {
      return 'filled';
    }
    if (normalized === 'text') {
      return 'text';
    }
    return 'outlined';
  }

  private normalizeHeaderActionButtonTone(value: unknown): 'primary' | 'risk' | 'neutral' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'primary') {
      return 'primary';
    }
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }
    return 'neutral';
  }

  private resolveAbsoluteRowIndex(visibleRowIndex: number): number {
    if (!this.model().paginator || (this.model().lazyLoad && this.hasDataSource())) {
      return visibleRowIndex;
    }
    return this.pageIndex() * this.pageSize() + visibleRowIndex;
  }

  private resolveRowSelectionKey(row: Record<string, unknown>, rowIndex: number): string {
    const keyPath = String(this.model()?.selectionKey ?? 'id').trim() || 'id';
    const rawValue = get(row, keyPath);
    if (rawValue !== null && rawValue !== undefined && String(rawValue).trim().length > 0) {
      return String(rawValue);
    }
    return `row:${rowIndex}`;
  }

  resolveRowExpansionKey(row: Record<string, unknown>, visibleRowIndex: number): string {
    const absoluteIndex = this.resolveAbsoluteRowIndex(visibleRowIndex);
    return this.resolveRowSelectionKey(row, absoluteIndex);
  }

  private syncVirtualScrollWindow(scrollerElement?: HTMLElement | null): void {
    const totalRows = this.visibleRows().length;
    if (!this.virtualScrollEnabled()) {
      this.virtualScrollStartIndex.set(0);
      this.virtualScrollEndIndex.set(totalRows);
      return;
    }
    const rowHeight = this.virtualScrollRowHeight();
    const buffer = this.virtualScrollBuffer();
    const viewportHeight =
      scrollerElement?.clientHeight || this.tableScrollerRef()?.nativeElement?.clientHeight || 0;
    const effectiveViewportHeight =
      viewportHeight > 0 ? viewportHeight : this.virtualScrollViewportHeight();
    const viewportRowCount = Math.max(1, Math.ceil(effectiveViewportHeight / rowHeight));
    const scrollTop = Math.max(
      scrollerElement?.scrollTop ?? this.tableScrollerRef()?.nativeElement?.scrollTop ?? 0,
      0,
    );
    const rawStart = Math.floor(scrollTop / rowHeight) - buffer;
    const maxStart = Math.max(totalRows - 1, 0);
    const start = Math.min(Math.max(0, rawStart), maxStart);
    const end = Math.min(totalRows, start + viewportRowCount + buffer * 2);
    this.virtualScrollStartIndex.set(start);
    this.virtualScrollEndIndex.set(end);
  }

  private reconcileExpandedRows(): void {
    if (!this.rowDetailsEnabled()) {
      this.expandedRowKeys.set([]);
      this.cancelExpandedDataLoad();
      this.resetExpandedDataState();
      return;
    }
    const availableKeys = new Set(
      this.visibleRows().map((row, rowIndex) => this.resolveRowExpansionKey(row, rowIndex)),
    );
    const filtered = this.expandedRowKeys().filter((key) => availableKeys.has(key));
    const normalized = filtered.length > 0 ? [filtered[filtered.length - 1]] : [];
    const current = this.expandedRowKeys();
    const changed =
      current.length !== normalized.length || (current.length > 0 && current[0] !== normalized[0]);
    if (changed) {
      this.expandedRowKeys.set(normalized);
    }
    if (normalized.length === 0) {
      this.cancelExpandedDataLoad();
      this.resetExpandedDataState();
      return;
    }
    if (
      this.usesExpandedDataSource() &&
      this.expandedDataRowsKey() &&
      this.expandedDataRowsKey() !== normalized[0]
    ) {
      this.cancelExpandedDataLoad();
      this.resetExpandedDataState();
    }
  }

  private applyAutoSelectionByCondition(rows: Record<string, unknown>[]): void {
    if (!this.selectionEnabled()) {
      return;
    }
    const condition = String(this.model()?.autoSelectCondition ?? '').trim();
    if (!condition) {
      return;
    }
    const normalizedCondition = condition.replace(/\{([^}]+)\}/g, (_: string, token: string) =>
      String(token ?? '').trim(),
    );
    const selectedKeys: string[] = [];
    rows.forEach((row, rowIndex) => {
      const context = {
        ...(this.dataService.getData() ?? {}),
        row,
        item: row,
        value: get(row, String(this.model()?.selectionKey ?? 'id').trim() || 'id'),
      } as Record<string, unknown>;
      try {
        const isMatch = this.expressionService.runPropertyConditionSync(
          context,
          normalizedCondition,
        );
        if (Boolean(isMatch)) {
          selectedKeys.push(this.resolveRowSelectionKey(row, rowIndex));
        }
      } catch {}
    });
    this.selectedRowKeys.set(Array.from(new Set(selectedKeys)));
  }

  private reconcileSelectionAndSyncContext(): void {
    if (!this.selectionEnabled()) {
      this.selectedRowKeys.set([]);
      this.syncSelectionContext();
      return;
    }
    const availableKeys = new Set(
      this.rows().map((row, rowIndex) => this.resolveRowSelectionKey(row, rowIndex)),
    );
    const filtered = this.selectedRowKeys().filter((key) => availableKeys.has(key));
    if (filtered.length !== this.selectedRowKeys().length) {
      this.selectedRowKeys.set(filtered);
    }
    if (this.selectedRowKeys().length === 0 && this.openSelectionActionMenu()) {
      this.openSelectionActionMenu.set(false);
    }
    this.syncSelectionContext();
  }

  private reconcileActiveRow(): void {
    const current = this.activeRowKey();
    if (!current) {
      this.syncActiveRowContext();
      return;
    }
    const availableKeys = new Set(
      this.rows().map((row, rowIndex) => this.resolveRowSelectionKey(row, rowIndex)),
    );
    if (!availableKeys.has(current)) {
      this.activeRowKey.set(null);
    }
    this.syncActiveRowContext();
  }

  private reconcileInlineEditState(): void {
    const currentKey = this.editingRowKey();
    if (!currentKey) {
      return;
    }
    const availableKeys = new Set(
      this.visibleRows().map((row, rowIndex) =>
        this.resolveRowSelectionKey(row, this.resolveAbsoluteRowIndex(rowIndex)),
      ),
    );
    if (!availableKeys.has(currentKey)) {
      this.clearInlineEditState();
    }
  }

  private clearInlineEditState(): void {
    this.editingRowKey.set(null);
    this.editingRowDraft.set(null);
    this.editingOriginalRow.set(null);
    this.editingRowSaving.set(false);
  }

  private buildInlineChangedValues(
    originalRow: Record<string, unknown>,
    nextRow: Record<string, unknown>,
  ): Record<string, unknown> {
    const changed: Record<string, unknown> = {};
    this.dataColumns().forEach((column) => {
      if (!this.isInlineEditableColumn(column)) {
        return;
      }
      const key = String(column?.key ?? '').trim();
      if (!key) {
        return;
      }
      const previousValue = get(originalRow, key);
      const nextValue = get(nextRow, key);
      if (!Object.is(previousValue, nextValue)) {
        changed[key] = nextValue;
      }
    });
    return changed;
  }

  private commitInlineEditRow(
    originalRow: Record<string, unknown>,
    nextRow: Record<string, unknown>,
  ): void {
    const currentRows = this.rows();
    const currentIndex = currentRows.indexOf(originalRow);
    if (currentIndex < 0) {
      return;
    }
    const nextRows = [...currentRows];
    nextRows[currentIndex] = nextRow;
    if (Array.isArray(this.model().value)) {
      const nextModelValue = [...this.model().value];
      nextModelValue[currentIndex] = nextRow;
      this.model().value = nextModelValue;
    }
    this.rows.set(nextRows);
    this.applyClientState();
  }

  private buildRowActionRuntimeContext(
    row: Record<string, unknown>,
    parentRow?: Record<string, unknown>,
  ): Record<string, unknown> {
    const keyPath = String(this.model()?.selectionKey ?? 'id').trim() || 'id';
    const value = get(row, keyPath);
    const selectionContext = this.buildSelectionRuntimeContext();
    return {
      ...(this.dataService.getData() ?? {}),
      row,
      item: row,
      value,
      parentRow,
      tableRow: parentRow,
      ...selectionContext,
    } as Record<string, unknown>;
  }

  private buildSelectionActionRuntimeContext(): Record<string, unknown> {
    const selectionContext = this.buildSelectionRuntimeContext();
    const selectedRows = Array.isArray(selectionContext['selectedRows'])
      ? (selectionContext['selectedRows'] as Record<string, unknown>[])
      : [];
    const selectedItems = Array.isArray(selectionContext['selectedItems'])
      ? (selectionContext['selectedItems'] as unknown[])
      : selectedRows;
    return {
      ...(this.dataService.getData() ?? {}),
      ...selectionContext,
      rows: selectedRows,
      items: selectedItems,
      item: selectedItems,
      value: selectedItems,
    } as Record<string, unknown>;
  }

  private buildHeaderActionRuntimeContext(): Record<string, unknown> {
    const selectionContext = this.buildSelectionRuntimeContext();
    return {
      ...(this.dataService.getData() ?? {}),
      quickSearch: this.quickSearchTerm(),
      filters: this.detailedFilters(),
      ...selectionContext,
      table: {
        ...(selectionContext['table'] as Record<string, unknown>),
        name: String(this.model()?.name ?? '').trim(),
        quickSearch: this.quickSearchTerm(),
        filters: this.detailedFilters(),
        sortField: this.sortField(),
        sortDirection: this.sortDirection(),
        page: this.pageIndex() + 1,
        pageSize: this.pageSize(),
      },
    } as Record<string, unknown>;
  }

  private buildRowTemplateRuntimeContext(
    row: Record<string, unknown>,
    rowIndex: number,
  ): Record<string, unknown> {
    const baseContext = this.buildHeaderActionRuntimeContext();
    const rowKey = this.resolveRowSelectionKey(row, rowIndex);
    const selected = this.isRowSelected(row, rowIndex);
    const expanded = this.isRowExpanded(row, rowIndex);
    return {
      ...baseContext,
      index: rowIndex,
      rowIndex,
      rowKey,
      selected,
      expanded,
      table: {
        ...((baseContext['table'] as Record<string, unknown>) ?? {}),
        rowIndex,
        visibleRowIndex: rowIndex,
        rowKey,
        selected,
        expanded,
      },
    } as Record<string, unknown>;
  }

  private async runHeaderMenuActions(option: ITableHeaderMenuOption): Promise<void> {
    const actions = Array.isArray(this.model()?.headerMenuActions)
      ? this.model().headerMenuActions
      : [];
    if (actions.length === 0) {
      this.headerMenuValue.set('');
      return;
    }
    const runtimeContext = this.buildHeaderMenuRuntimeContext(option);
    for (const action of actions) {
      const trigger = String(action?.trigger ?? 'click')
        .trim()
        .toLowerCase();
      if (trigger !== 'click' && trigger !== 'change') {
        continue;
      }
      await this.runTableAction(action, runtimeContext);
    }
    this.headerMenuValue.set('');
  }

  private async runRowExpandActions(row: Record<string, unknown>, rowIndex: number): Promise<void> {
    const actions = Array.isArray(this.model()?.rowExpandActions)
      ? this.model().rowExpandActions
      : [];
    if (!actions.length) {
      return;
    }
    const runtimeContext = {
      ...this.buildRowActionRuntimeContext(row),
      rowIndex: this.resolveAbsoluteRowIndex(rowIndex),
      expanded: true,
    } as Record<string, unknown>;
    for (const action of actions) {
      const trigger = String(action?.trigger ?? 'click')
        .trim()
        .toLowerCase();
      if (trigger !== 'click' && trigger !== 'change') {
        continue;
      }
      await this.runTableAction(action, runtimeContext);
    }
  }

  private async loadHeaderMenuDataSourceOptions(forceReload = false): Promise<void> {
    if (!this.headerMenuEnabled()) {
      this.headerMenuDataSourceOptions.set([]);
      this.headerMenuDataSourceLoading.set(false);
      return;
    }
    const sourceName = String(this.model()?.headerMenuDataSourceName ?? '').trim();
    if (!sourceName) {
      this.headerMenuDataSourceOptions.set([]);
      this.headerMenuDataSourceLoading.set(false);
      return;
    }
    this.headerMenuDataSourceLoading.set(true);
    try {
      const runtimeContext = this.buildHeaderActionRuntimeContext();
      const result = await firstValueFrom(
        this.dataSourceService.getData$(sourceName, forceReload, this.model(), runtimeContext),
      );
      const configuredPath = String(this.model()?.headerMenuDataSourceItemsPath ?? '').trim();
      let optionsSource: unknown = result;
      if (configuredPath) {
        optionsSource = get(result as Record<string, unknown>, configuredPath);
      }
      const normalized = Array.isArray(optionsSource)
        ? optionsSource
        : Array.isArray(result)
          ? result
          : [];
      const options = normalized
        .filter((entry) => entry !== null && entry !== undefined)
        .map((entry) => {
          if (typeof entry === 'object' && !Array.isArray(entry)) {
            return { ...(entry as Record<string, unknown>) };
          }
          const value = String(entry ?? '').trim();
          if (!value) {
            return null;
          }
          return {
            label: value,
            value,
          };
        })
        .filter((entry): entry is Record<string, unknown> => Boolean(entry));
      this.headerMenuDataSourceOptions.set(options);
    } catch {
      this.headerMenuDataSourceOptions.set([]);
    } finally {
      this.headerMenuDataSourceLoading.set(false);
    }
  }

  async openColumnSettings(): Promise<void> {
    if (!this.columnSettingsEnabled()) {
      return;
    }
    if (this.columnSettingsMode() === 'dataSource') {
      await this.loadColumnSettingsFromDataSource();
    }
    this.syncColumnSettingsState();
    this.columnSettingsDraft.set(this.cloneColumnSettingsRows(this.columnSettingsState()));
    this.openColumnSettingsDialog.set(true);
  }

  closeColumnSettings(): void {
    this.openColumnSettingsDialog.set(false);
  }

  async saveColumnSettings(event?: Event): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();
    const next = this.normalizeColumnSettingsRows(this.columnSettingsDraft());
    this.applyColumnSettingsState(next);
    this.ngxViewBuilderApi.setTableSettings(this.resolveTableSettingsIdentifier(), next, {
      tableName: this.resolveTableSettingsTableName(),
      elementName: this.resolveTableSettingsElementName(),
      source: 'user',
    });
    this.ngxViewBuilderApi.requestTableSettingsSave(
      this.resolveTableSettingsTableName(),
      this.resolveTableSettingsElementName(),
      next,
    );
    await this.persistColumnSettings(next);
    this.openColumnSettingsDialog.set(false);
  }

  async applyColumnSettings(event?: Event): Promise<void> {
    event?.preventDefault();
    event?.stopPropagation();
    const next = this.normalizeColumnSettingsRows(this.columnSettingsDraft());
    this.applyColumnSettingsState(next);
    this.ngxViewBuilderApi.setTableSettings(this.resolveTableSettingsIdentifier(), next, {
      tableName: this.resolveTableSettingsTableName(),
      elementName: this.resolveTableSettingsElementName(),
      source: 'user',
    });
    await this.persistColumnSettings(next);
    this.openColumnSettingsDialog.set(false);
  }

  showColumnSettingsSaveAction(): boolean {
    return this.columnSettingsMode() === 'host';
  }

  async resetColumnSettings(): Promise<void> {
    await this.resetColumnSettingsInDataSource();
    this.columnSettingsDraft.set(this.resolveDefaultColumnSettings());
  }

  showAllColumnSettings(): void {
    this.columnSettingsDraft.update((rows) =>
      this.normalizeColumnSettingsRows(rows).map((row) => ({
        ...row,
        visible: true,
      })),
    );
  }

  setColumnSettingsVisibility(key: string, checked: boolean): void {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    this.columnSettingsDraft.update((rows) =>
      rows.map((row) => (row.key === normalizedKey ? { ...row, visible: checked } : row)),
    );
  }

  setColumnSettingsWidth(key: string, width: string | number): void {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    const normalizedWidth = this.normalizeColumnSettingsWidthValue(width);
    this.columnSettingsDraft.update((rows) =>
      rows.map((row) => (row.key === normalizedKey ? { ...row, width: normalizedWidth } : row)),
    );
  }

  resetColumnSettingsWidth(key: string): void {
    this.setColumnSettingsWidth(key, '');
  }

  hasColumnSettingsCustomWidth(column: ITableColumnSettingsRow | null | undefined): boolean {
    return String(column?.width ?? '').trim().length > 0;
  }

  resolveColumnSettingsWidthSliderValue(
    column: ITableColumnSettingsRow | null | undefined,
  ): number {
    const parsed = this.parseColumnSettingsWidthPixels(column?.width);
    return this.clampColumnSettingsWidthValue(parsed ?? this.columnSettingsWidthDefault);
  }

  /** The width in px, or null while the column keeps its automatic width. */
  resolveColumnSettingsWidthDisplay(
    column: ITableColumnSettingsRow | null | undefined,
  ): string | null {
    if (!this.hasColumnSettingsCustomWidth(column)) {
      return null;
    }
    return String(this.resolveColumnSettingsWidthSliderValue(column));
  }

  moveColumnSettingsRow(key: string, direction: -1 | 1): void {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    this.columnSettingsDraft.update((rows) => {
      const ordered = this.normalizeColumnSettingsRows(rows);
      const currentIndex = ordered.findIndex((row) => row.key === normalizedKey);
      if (currentIndex < 0) {
        return ordered;
      }
      const nextIndex = currentIndex + direction;
      if (nextIndex < 0 || nextIndex >= ordered.length) {
        return ordered;
      }
      const next = [...ordered];
      const [moved] = next.splice(currentIndex, 1);
      next.splice(nextIndex, 0, moved);
      return next.map((row, index) => ({
        ...row,
        order: index,
      }));
    });
  }

  reorderColumnSettingsRows(event: CdkDragDrop<ITableColumnSettingsRow[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    this.columnSettingsDraft.update((rows) => {
      const ordered = this.normalizeColumnSettingsRows(rows);
      moveItemInArray(ordered, event.previousIndex, event.currentIndex);
      return ordered.map((row, index) => ({
        ...row,
        order: index,
      }));
    });
  }

  isColumnSettingsRowFirst(key: string): boolean {
    const ordered = this.normalizeColumnSettingsRows(this.columnSettingsDraft());
    return ordered.length === 0 || ordered[0]?.key === String(key ?? '').trim();
  }

  isColumnSettingsRowLast(key: string): boolean {
    const ordered = this.normalizeColumnSettingsRows(this.columnSettingsDraft());
    return ordered.length === 0 || ordered[ordered.length - 1]?.key === String(key ?? '').trim();
  }
  columnSettingsDialogTitle(): string {
    const configured = String(this.model()?.columnSettingsDialogTitle ?? '').trim();
    return configured || 'table.columns.settings.title';
  }

  private async initializeColumnSettings(): Promise<void> {
    this.syncColumnSettingsState();
    const existingHostSettings = this.resolveHostTableSettings();
    if (existingHostSettings.length > 0) {
      this.applyColumnSettingsState(existingHostSettings);
      return;
    }
    const mode = this.columnSettingsMode();
    if (mode === 'localStorage') {
      const localSettings = this.loadColumnSettingsFromLocalStorage();
      if (localSettings.length > 0) {
        this.applyColumnSettingsState(localSettings);
        this.ngxViewBuilderApi.setTableSettings(
          this.resolveTableSettingsIdentifier(),
          localSettings,
          {
            tableName: this.resolveTableSettingsTableName(),
            elementName: this.resolveTableSettingsElementName(),
            source: 'localStorage',
          },
        );
      }
      return;
    }
    if (mode === 'dataSource') {
      await this.loadColumnSettingsFromDataSource();
      return;
    }
    if (mode === 'host') {
      this.ngxViewBuilderApi.requestTableSettings(
        this.resolveTableSettingsTableName(),
        this.resolveTableSettingsElementName(),
        this.columnSettingsState(),
      );
    }
  }

  private syncColumnSettingsState(): void {
    const synchronized = this.mergeColumnSettingsWithDefaults(this.columnSettingsState());
    const currentSnapshot = JSON.stringify(this.columnSettingsState());
    const nextSnapshot = JSON.stringify(synchronized);
    if (currentSnapshot !== nextSnapshot) {
      this.columnSettingsState.set(synchronized);
    }
    const draftSnapshot = JSON.stringify(this.columnSettingsDraft());
    if (this.openColumnSettingsDialog() && draftSnapshot !== nextSnapshot) {
      this.columnSettingsDraft.set(this.cloneColumnSettingsRows(synchronized));
    }
  }

  private applyColumnSettingsState(settings: INgxViewBuilderTableColumnSetting[]): void {
    const next = this.mergeColumnSettingsWithDefaults(settings);
    this.columnSettingsState.set(next);
  }

  private async persistColumnSettings(settings: ITableColumnSettingsRow[]): Promise<void> {
    const mode = this.columnSettingsMode();
    if (mode === 'localStorage') {
      this.saveColumnSettingsToLocalStorage(settings);
      return;
    }
    if (mode === 'dataSource') {
      await this.saveColumnSettingsToDataSource(settings);
    }
  }

  private async loadColumnSettingsFromDataSource(): Promise<void> {
    const sourceName = String(this.model()?.columnSettingsDataSourceName ?? '').trim();
    if (!sourceName) {
      return;
    }
    try {
      const runtimeContext = this.buildColumnSettingsRuntimeContext(this.columnSettingsState());
      const result = await firstValueFrom(
        this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
      );
      const settings = this.resolveColumnSettingsFromDataSourceResult(result);
      if (settings.length === 0) {
        return;
      }
      this.applyColumnSettingsState(settings);
      this.ngxViewBuilderApi.setTableSettings(this.resolveTableSettingsIdentifier(), settings, {
        tableName: this.resolveTableSettingsTableName(),
        elementName: this.resolveTableSettingsElementName(),
        source: 'dataSource',
      });
    } catch {}
  }

  private async saveColumnSettingsToDataSource(settings: ITableColumnSettingsRow[]): Promise<void> {
    const sourceName =
      String(this.model()?.saveColumnSettingsDataSourceName ?? '').trim() ||
      String(this.model()?.columnSettingsDataSourceName ?? '').trim();
    if (!sourceName) {
      return;
    }
    try {
      const runtimeContext = this.buildColumnSettingsRuntimeContext(settings);
      await firstValueFrom(
        this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
      );
    } catch {}
  }

  private async resetColumnSettingsInDataSource(): Promise<void> {
    if (this.columnSettingsMode() !== 'dataSource') {
      return;
    }
    const sourceName = String(this.model()?.resetColumnSettingsDataSourceName ?? '').trim();
    if (!sourceName) {
      return;
    }
    try {
      const runtimeContext = this.buildColumnSettingsRuntimeContext(
        this.resolveDefaultColumnSettings(),
      );
      await firstValueFrom(
        this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
      );
    } catch {}
  }

  private buildColumnSettingsRuntimeContext(
    settings: ITableColumnSettingsRow[],
  ): Record<string, unknown> {
    const baseContext = this.buildHeaderActionRuntimeContext();
    return {
      ...baseContext,
      tableSettings: settings,
      columnSettings: settings,
      columns: settings,
      value: settings,
      table: {
        ...(baseContext['table'] as Record<string, unknown>),
        columnSettings: settings,
      },
    } as Record<string, unknown>;
  }

  private resolveColumnSettingsFromDataSourceResult(result: unknown): ITableColumnSettingsRow[] {
    const configuredPath = String(this.model()?.columnSettingsDataSourcePath ?? '').trim();
    const raw = configuredPath ? get(result, configuredPath) : result;
    if (Array.isArray(raw)) {
      return this.normalizeColumnSettingsRows(raw as INgxViewBuilderTableColumnSetting[]);
    }
    if (
      raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as Record<string, unknown>)['settings'])
    ) {
      return this.normalizeColumnSettingsRows(
        (raw as Record<string, unknown>)['settings'] as INgxViewBuilderTableColumnSetting[],
      );
    }
    return [];
  }

  private saveColumnSettingsToLocalStorage(settings: ITableColumnSettingsRow[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(
        this.resolveColumnSettingsStorageKey(),
        JSON.stringify(this.normalizeColumnSettingsRows(settings)),
      );
    } catch {}
  }

  private loadColumnSettingsFromLocalStorage(): ITableColumnSettingsRow[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    try {
      const raw = localStorage.getItem(this.resolveColumnSettingsStorageKey());
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      return this.normalizeColumnSettingsRows(parsed);
    } catch {
      return [];
    }
  }

  private resolveHostTableSettings(): ITableColumnSettingsRow[] {
    const elementName = this.resolveTableSettingsElementName();
    const tableName = this.resolveTableSettingsTableName();
    const settings =
      this.ngxViewBuilderApi.getTableSettings(elementName) ??
      this.ngxViewBuilderApi.getTableSettings(tableName) ??
      [];
    return this.normalizeColumnSettingsRows(settings);
  }

  private matchesTableSettingsEvent(event: INgxViewBuilderTableSettingsEvent): boolean {
    const tableName = this.resolveTableSettingsTableName();
    const elementName = this.resolveTableSettingsElementName();
    return (
      String(event?.elementName ?? '').trim() === elementName ||
      String(event?.tableName ?? '').trim() === tableName
    );
  }

  private initializeAppliedTableFilters(): void {
    const hostFilters = this.resolveHostTableFilters();
    if (hostFilters.length === 0) {
      return;
    }
    this.applyDetailedFiltersState(hostFilters, false);
  }

  private resolveHostTableFilters(): ITableDetailedFilter[] {
    const elementName = this.resolveTableStateElementName();
    const tableName = this.resolveTableStateTableName();
    const filters =
      this.ngxViewBuilderApi.getTableFilters(elementName) ??
      this.ngxViewBuilderApi.getTableFilters(tableName) ??
      [];
    return this.normalizeDetailedFilterPayload(filters);
  }

  private matchesTableFiltersEvent(event: INgxViewBuilderTableFiltersEvent): boolean {
    const tableName = this.resolveTableStateTableName();
    const elementName = this.resolveTableStateElementName();
    return (
      String(event?.elementName ?? '').trim() === elementName ||
      String(event?.tableName ?? '').trim() === tableName
    );
  }

  private matchesTableSavedFiltersEvent(event: INgxViewBuilderTableSavedFiltersEvent): boolean {
    const tableName = this.resolveTableStateTableName();
    const elementName = this.resolveTableStateElementName();
    return (
      String(event?.elementName ?? '').trim() === elementName ||
      String(event?.tableName ?? '').trim() === tableName
    );
  }

  private mergeColumnSettingsWithDefaults(
    settings: INgxViewBuilderTableColumnSetting[] | ITableColumnSettingsRow[],
  ): ITableColumnSettingsRow[] {
    const defaults = this.resolveDefaultColumnSettings();
    const incomingMap = new Map(
      this.normalizeColumnSettingsRows(settings).map((setting) => [setting.key, setting]),
    );
    return defaults
      .map((entry, index) => {
        const override = incomingMap.get(entry.key);
        return {
          ...entry,
          label: override?.label || entry.label,
          visible: override?.visible ?? entry.visible,
          order: override?.order ?? index,
          width: override?.width ?? entry.width,
        } as ITableColumnSettingsRow;
      })
      .sort((a, b) => a.order - b.order)
      .map((entry, index) => ({
        ...entry,
        order: index,
      }));
  }

  private normalizeColumnSettingsRows(
    settings: INgxViewBuilderTableColumnSetting[] | ITableColumnSettingsRow[] | unknown,
  ): ITableColumnSettingsRow[] {
    if (!Array.isArray(settings)) {
      return [];
    }
    return settings
      .map((entry, index) => {
        const key = String(entry?.['key'] ?? '').trim();
        if (!key) {
          return null;
        }
        const width = String(entry?.['width'] ?? '').trim();
        const rawOrder = Number(entry?.['order'] ?? index);
        return {
          key,
          label: String(entry?.['label'] ?? '').trim(),
          visible: entry?.['visible'] !== false,
          order: Number.isFinite(rawOrder) ? rawOrder : index,
          width,
        } as ITableColumnSettingsRow;
      })
      .filter((entry): entry is ITableColumnSettingsRow => Boolean(entry))
      .sort((a, b) => a.order - b.order)
      .map((entry, index) => ({
        ...entry,
        order: index,
      }));
  }

  private cloneColumnSettingsRows(
    settings: INgxViewBuilderTableColumnSetting[] | ITableColumnSettingsRow[],
  ): ITableColumnSettingsRow[] {
    return this.normalizeColumnSettingsRows(settings).map((row) => ({
      ...row,
    }));
  }

  private resolveDefaultColumnSettings(): ITableColumnSettingsRow[] {
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    // Settings rows are addressed by column key, so a details-only column must not
    // contribute one: it would collide with the table column bound to the same row
    // field (a status badge in the table plus a status control in the details) and
    // hide that column with its own `visible: false`.
    return columns
      .filter(
        (column) => String(column?.key ?? '').trim().length > 0 && column?.showInTable !== false,
      )
      .map((column, index) => ({
        key: String(column?.key ?? '').trim(),
        label: this.resolveColumnLabel(column),
        visible: true,
        order: index,
        width: String(column?.width ?? '').trim(),
      }));
  }

  private resolveTableSettingsIdentifier(): string {
    return this.resolveTableSettingsElementName() || this.resolveTableSettingsTableName();
  }

  private resolveTableStateIdentifier(): string {
    return this.resolveTableStateElementName() || this.resolveTableStateTableName();
  }

  private resolveTableStateElementName(): string {
    return this.resolveTableSettingsElementName();
  }

  private resolveTableStateTableName(): string {
    return this.resolveTableSettingsTableName();
  }

  private resolveTableSettingsElementName(): string {
    return String(this.model()?.name ?? '').trim() || 'table';
  }

  private resolveTableSettingsTableName(): string {
    return String(this.model()?.name ?? '').trim() || 'table';
  }

  private resolveColumnSettingsStorageKey(): string {
    const configured = String(this.model()?.columnSettingsStorageKey ?? '').trim();
    if (configured) {
      return configured;
    }
    return `ngx-view-builder.table.column-settings.${this.resolveTableSettingsIdentifier()}`;
  }

  private applyDetailedFiltersState(filters: ITableDetailedFilter[], reload: boolean): void {
    this.detailedFilters.set(this.cloneDetailedFilters(filters));
    this.openDetailedFilterMultiSelectId.set(null);
    this.openDetailedFilterDatePickerId.set(null);
    this.refreshDetailedFilterDataSourceOptions(true);

    if (!reload) {
      return;
    }

    this.pageIndex.set(0);
    this.scheduleSearchReload(true);
  }

  private emitTableFiltersChanged(
    filters: ITableDetailedFilter[],
    source: 'user' | 'savedFilter',
    savedFilter?: INgxViewBuilderTableSavedFilter | null,
  ): void {
    this.ngxViewBuilderApi.setTableFilters(
      this.resolveTableStateIdentifier(),
      this.detailedFiltersAsApiPayload(filters),
      {
        tableName: this.resolveTableStateTableName(),
        elementName: this.resolveTableStateElementName(),
        source,
        savedFilter: savedFilter ?? null,
      },
    );
  }

  private detailedFiltersAsApiPayload(filters: ITableDetailedFilter[]): unknown[] {
    return this.cloneDetailedFilters(filters).reduce<Record<string, unknown>[]>(
      (accumulator, filter) => {
        const key = String(filter?.key ?? '').trim();
        if (!key) {
          return accumulator;
        }

        accumulator.push({
          id: String(filter?.id ?? createUuid()).trim() || createUuid(),
          key,
          operator: this.normalizeOperator(String(filter?.operator ?? '')),
          value: cloneDeep(filter?.value ?? null),
        });

        return accumulator;
      },
      [],
    );
  }

  private toApiSavedFilterEntry(
    entry: ITableSavedFilterEntry | null | undefined,
  ): INgxViewBuilderTableSavedFilter {
    return {
      id: String(entry?.id ?? createUuid()).trim() || createUuid(),
      name: String(entry?.name ?? '').trim(),
      description: String(entry?.description ?? '').trim(),
      code: String(entry?.code ?? '').trim(),
      filters: this.detailedFiltersAsApiPayload(entry?.filters ?? []),
    };
  }

  private normalizeColumnSettingsWidthValue(width: unknown): string {
    const normalized = String(width ?? '').trim();
    if (!normalized) {
      return '';
    }
    const parsed = this.parseColumnSettingsWidthPixels(normalized);
    if (parsed === null) {
      return '';
    }
    return `${this.clampColumnSettingsWidthValue(parsed)}px`;
  }

  private parseColumnSettingsWidthPixels(width: unknown): number | null {
    const normalized = String(width ?? '').trim();
    if (!normalized) {
      return null;
    }
    const numericPart = normalized.match(/-?\d+(\.\d+)?/)?.[0] ?? '';
    const parsed = Number(numericPart);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return Math.round(parsed);
  }

  private clampColumnSettingsWidthValue(width: number): number {
    return Math.min(
      this.columnSettingsWidthMax,
      Math.max(this.columnSettingsWidthMin, Math.round(width)),
    );
  }

  private async loadSavedFilters(forceReload = false): Promise<void> {
    if (!this.savedFiltersEnabled()) {
      this.savedFilters.set([]);
      return;
    }
    this.savedFiltersLoading.set(true);
    try {
      if (this.savedFiltersMode() === 'host') {
        const fromHost = this.resolveHostSavedFilters();
        if (fromHost.length > 0) {
          this.savedFilters.set(fromHost);
        } else {
          this.ngxViewBuilderApi.requestTableSavedFilters(
            String(this.model()?.name ?? '').trim() || 'table',
            String(this.model()?.name ?? '').trim() || 'table',
            this.savedFiltersAsApiPayload(this.savedFilters()),
          );
          this.savedFilters.set([]);
        }
      } else if (this.savedFiltersMode() === 'dataSource') {
        const sourceName = String(this.model()?.savedFiltersDataSourceName ?? '').trim();
        if (!sourceName) {
          this.savedFilters.set([]);
          return;
        }
        const runtimeContext = this.buildHeaderActionRuntimeContext();
        const result = await firstValueFrom(
          this.dataSourceService.getData$(sourceName, forceReload, this.model(), runtimeContext),
        );
        const list = this.resolveSavedFiltersFromResult(result);
        this.savedFilters.set(list);
        this.saveFiltersToLocalStorage(list);
      } else {
        this.savedFilters.set(this.loadFiltersFromLocalStorage());
      }
    } catch {
      this.savedFilters.set(this.loadFiltersFromLocalStorage());
    } finally {
      this.savedFiltersLoading.set(false);
    }
  }

  private resolveSavedFiltersFromResult(result: unknown): ITableSavedFilterEntry[] {
    const configuredPath = String(this.model()?.savedFiltersItemsPath ?? '').trim();
    const source = configuredPath ? get(result as Record<string, unknown>, configuredPath) : result;
    const items = Array.isArray(source) ? source : [];
    return items
      .map((entry, index) => this.normalizeSavedFilterEntry(entry, index))
      .filter((entry): entry is ITableSavedFilterEntry => Boolean(entry));
  }

  private normalizeSavedFilterEntry(entry: unknown, index: number): ITableSavedFilterEntry | null {
    if (!entry || typeof entry !== 'object') {
      return null;
    }
    const item = entry as Record<string, unknown>;
    const idKey = String(this.model()?.savedFilterIdKey ?? 'id').trim() || 'id';
    const nameKey = String(this.model()?.savedFilterNameKey ?? 'name').trim() || 'name';
    const descriptionKey =
      String(this.model()?.savedFilterDescriptionKey ?? 'description').trim() || 'description';
    const codeKey = String(this.model()?.savedFilterCodeKey ?? 'code').trim() || 'code';
    const payloadKey = String(this.model()?.savedFilterPayloadKey ?? 'filters').trim() || 'filters';
    const id = String(get(item, idKey) ?? createUuid() ?? `saved-filter-${index + 1}`).trim();
    const name = String(get(item, nameKey) ?? '').trim();
    if (!name) {
      return null;
    }
    const description = String(get(item, descriptionKey) ?? '').trim();
    const code = String(get(item, codeKey) ?? '').trim();
    const rawFilters = get(item, payloadKey);
    const filters = this.normalizeSavedFilterPayload(rawFilters);
    return {
      id: id || `saved-filter-${index + 1}`,
      name,
      description,
      code,
      filters,
    };
  }

  private normalizeSavedFilterPayload(value: unknown): ITableDetailedFilter[] {
    if (!Array.isArray(value)) {
      return [];
    }
    const columns = Array.isArray(this.model()?.columnsConfig) ? this.model().columnsConfig : [];
    return value
      .map((entry) => {
        if (!entry || typeof entry !== 'object') {
          return null;
        }
        const item = entry as Record<string, unknown>;
        const key = String(item['key'] ?? '').trim();
        if (!key) {
          return null;
        }
        const column = columns.find((candidate) => String(candidate?.key ?? '').trim() === key);
        const type = this.resolveColumnType(column);
        const controlType = this.resolveColumnFilterControlType(column, type);
        return {
          id: String(item['id'] ?? createUuid()).trim() || createUuid(),
          key,
          operator: this.normalizeOperator(String(item['operator'] ?? '')),
          value: this.normalizeFilterValue(type, item['value'], controlType, column),
          type,
          controlType,
          options: this.resolveColumnFilterOptions(column),
          column,
        } as ITableDetailedFilter;
      })
      .filter((entry): entry is ITableDetailedFilter => Boolean(entry));
  }

  private normalizeDetailedFilterPayload(value: unknown): ITableDetailedFilter[] {
    return this.normalizeSavedFilterPayload(value);
  }

  private cloneDetailedFilters(filters: ITableDetailedFilter[]): ITableDetailedFilter[] {
    return filters.map((filter) => ({
      ...filter,
      options: Array.isArray(filter?.options) ? [...filter.options] : [],
      column: filter?.column ? { ...filter.column } : undefined,
    }));
  }

  private async persistSavedFilterToDataSource(entry: ITableSavedFilterEntry): Promise<void> {
    if (this.savedFiltersMode() === 'host') {
      const next = [entry, ...this.savedFilters().filter((item) => item.id !== entry.id)];
      this.ngxViewBuilderApi.setTableSavedFilters(
        String(this.model()?.name ?? '').trim() || 'table',
        this.savedFiltersAsApiPayload(next),
        {
          tableName: String(this.model()?.name ?? '').trim() || 'table',
          elementName: String(this.model()?.name ?? '').trim() || 'table',
          source: 'user',
        },
      );
      return;
    }
    const sourceName = String(this.model()?.saveFilterDataSourceName ?? '').trim();
    if (!sourceName) {
      return;
    }
    const runtimeContext = {
      ...this.buildHeaderActionRuntimeContext(),
      savedFilter: entry,
      filter: entry,
      value: entry,
      table: {
        ...(this.buildHeaderActionRuntimeContext()['table'] as Record<string, unknown>),
        savedFilter: entry,
      },
    } as Record<string, unknown>;
    await firstValueFrom(
      this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
    );
  }

  private async deleteSavedFilterFromDataSource(entry: ITableSavedFilterEntry): Promise<void> {
    if (this.savedFiltersMode() === 'host') {
      const next = this.savedFilters().filter((item) => item.id !== entry.id);
      this.ngxViewBuilderApi.setTableSavedFilters(
        String(this.model()?.name ?? '').trim() || 'table',
        this.savedFiltersAsApiPayload(next),
        {
          tableName: String(this.model()?.name ?? '').trim() || 'table',
          elementName: String(this.model()?.name ?? '').trim() || 'table',
          source: 'user',
        },
      );
      return;
    }
    const sourceName = String(this.model()?.deleteFilterDataSourceName ?? '').trim();
    if (!sourceName) {
      return;
    }
    const runtimeContext = {
      ...this.buildHeaderActionRuntimeContext(),
      savedFilter: entry,
      filter: entry,
      value: entry,
      table: {
        ...(this.buildHeaderActionRuntimeContext()['table'] as Record<string, unknown>),
        savedFilter: entry,
      },
    } as Record<string, unknown>;
    await firstValueFrom(
      this.dataSourceService.getData$(sourceName, true, this.model(), runtimeContext),
    );
  }

  private saveFiltersToLocalStorage(filters: ITableSavedFilterEntry[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(this.resolveSavedFilterStorageKey(), JSON.stringify(filters));
    } catch {}
  }

  private loadFiltersFromLocalStorage(): ITableSavedFilterEntry[] {
    if (typeof localStorage === 'undefined') {
      return [];
    }
    try {
      const raw = localStorage.getItem(this.resolveSavedFilterStorageKey());
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed
        .map((entry, index) => this.normalizeSavedFilterEntry(entry, index))
        .filter((entry): entry is ITableSavedFilterEntry => Boolean(entry));
    } catch {
      return [];
    }
  }

  private resolveSavedFilterStorageKey(): string {
    const tableName = String(this.model()?.name ?? '').trim() || 'table';
    return `ngx-view-builder.table.saved-filters.${tableName}`;
  }

  private resolveHostSavedFilters(): ITableSavedFilterEntry[] {
    const identifier = String(this.model()?.name ?? '').trim() || 'table';
    return this.normalizeSavedFiltersFromApi(
      this.ngxViewBuilderApi.getTableSavedFilters(identifier) ?? [],
    );
  }

  private normalizeSavedFiltersFromApi(
    filters: INgxViewBuilderTableSavedFilter[],
  ): ITableSavedFilterEntry[] {
    return (Array.isArray(filters) ? filters : [])
      .map((entry, index) =>
        this.normalizeSavedFilterEntry(
          {
            id: entry?.id,
            name: entry?.name,
            description: entry?.description,
            code: entry?.code,
            filters: entry?.filters,
          },
          index,
        ),
      )
      .filter((entry): entry is ITableSavedFilterEntry => Boolean(entry));
  }

  private savedFiltersAsApiPayload(
    filters: ITableSavedFilterEntry[],
  ): INgxViewBuilderTableSavedFilter[] {
    return filters.map((entry) => ({
      id: String(entry?.id ?? '').trim(),
      name: String(entry?.name ?? '').trim(),
      description: String(entry?.description ?? '').trim(),
      code: String(entry?.code ?? '').trim(),
      filters: this.cloneDetailedFilters(entry?.filters ?? []),
    }));
  }

  private isActionVisible(
    action: ITableRowActionConfig,
    row: Record<string, unknown>,
    runtimeContext: Record<string, unknown>,
  ): boolean {
    if (!this.isActionAllowedByVisibilityPath(action, row)) {
      return false;
    }
    return this.isActionConditionVisible(action, runtimeContext);
  }

  private isActionConditionVisible(
    action: ITableRowActionConfig,
    runtimeContext: Record<string, unknown>,
  ): boolean {
    const condition = String(action?.condition ?? '').trim();
    if (!condition) {
      return true;
    }
    try {
      const normalizedCondition = this.normalizeConditionExpression(condition);
      const expression = this.expressionService
        .applyContextToExpression(normalizedCondition, this.model())
        .trim();
      if (!expression) {
        return true;
      }
      const result = this.expressionService.runPropertyConditionSync(runtimeContext, expression);
      return Boolean(result);
    } catch {
      return false;
    }
  }

  private isActionAllowedByVisibilityPath(
    action: ITableRowActionConfig,
    row: Record<string, unknown>,
  ): boolean {
    const path = String(this.model()?.rowActionVisibilityPath ?? '').trim();
    if (!path) {
      return true;
    }
    const sourceValue = get(row, path);
    const sourceTokens = this.extractActionVisibilityTokens(sourceValue);
    if (sourceTokens.length === 0) {
      return false;
    }
    const candidates = [
      String(action?.id ?? ''),
      String(action?.type ?? ''),
      String(action?.label ?? ''),
    ]
      .map((candidate) => candidate.trim().toUpperCase())
      .filter((candidate) => candidate.length > 0);
    if (candidates.length === 0) {
      return false;
    }
    return candidates.some((candidate) => sourceTokens.includes(candidate));
  }

  private extractActionVisibilityTokens(value: unknown): string[] {
    if (Array.isArray(value)) {
      return value
        .map((entry) =>
          String(entry ?? '')
            .trim()
            .toUpperCase(),
        )
        .filter((entry) => entry.length > 0);
    }
    if (typeof value === 'string') {
      const normalized = value.trim();
      if (!normalized) {
        return [];
      }
      return normalized
        .split(',')
        .map((entry) => entry.trim().toUpperCase())
        .filter((entry) => entry.length > 0);
    }
    if (value === null || value === undefined) {
      return [];
    }
    return [String(value).trim().toUpperCase()].filter((entry) => entry.length > 0);
  }

  private isColumnHiddenByCondition(
    column: ITableColumnConfig,
    columnIndex: number,
    runtimeData: Record<string, unknown>,
    loadedRows: Record<string, unknown>[],
    selectedKeys: string[],
  ): boolean {
    const condition = String(column?.visibleIf ?? '').trim();
    if (!condition) {
      return false;
    }
    const normalizedCondition = this.normalizeConditionExpression(condition);
    if (!normalizedCondition) {
      return false;
    }
    const firstRow = Array.isArray(loadedRows) && loadedRows.length > 0 ? loadedRows[0] : null;
    const tableName = String(this.model()?.name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      ...(runtimeData ?? {}),
      column,
      columnIndex,
      table: {
        name: tableName,
        column,
        columnIndex,
        rows: loadedRows,
        rowCount: Array.isArray(loadedRows) ? loadedRows.length : 0,
        selectedKeys: Array.isArray(selectedKeys) ? selectedKeys : [],
        selectedCount: Array.isArray(selectedKeys) ? selectedKeys.length : 0,
      },
    };
    if (firstRow && typeof firstRow === 'object') {
      runtimeContext['row'] = firstRow;
      runtimeContext['item'] = firstRow;
      runtimeContext['value'] = this.resolveCellValue(firstRow, column);
    }
    try {
      return !Boolean(
        this.expressionService.runPropertyConditionSync(runtimeContext, normalizedCondition),
      );
    } catch {
      return false;
    }
  }

  private normalizeConditionExpression(expression: string): string {
    return String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .trim();
  }

  private resolveDynamicLabelText(value: string): string {
    const source = String(value ?? '');
    if (!source.includes('{')) {
      return source;
    }
    return source.replace(/\{([^}]+)\}/g, (_: string, token: string) => {
      const normalizedPath = String(token ?? '').trim();
      if (!normalizedPath) {
        return '';
      }
      const directValue = this.dataService.getValue(normalizedPath);
      if (directValue !== undefined) {
        return this.stringifyDynamicLabelValue(directValue);
      }
      try {
        const contextualExpression = this.expressionService
          .applyContextToExpression(normalizedPath, this.model())
          .trim();
        if (!contextualExpression) {
          return '';
        }
        const resolvedValue = this.expressionService.runPropertyConditionSync(
          this.dataService.getData() ?? {},
          contextualExpression,
        );
        return this.stringifyDynamicLabelValue(resolvedValue);
      } catch {
        return '';
      }
    });
  }

  private stringifyDynamicLabelValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (Array.isArray(value)) {
      const primitiveValues = value.filter(
        (item) =>
          item === null ||
          item === undefined ||
          typeof item === 'string' ||
          typeof item === 'number' ||
          typeof item === 'boolean',
      );
      if (primitiveValues.length === value.length) {
        return primitiveValues.map((item) => String(item ?? '')).join(', ');
      }
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  }

  private buildSelectionRuntimeContext(): Record<string, unknown> {
    const selectionState = this.resolveSelectionState();
    return {
      selectedKeys: selectionState.selectedKeys,
      selectedItems: selectionState.selectedItems,
      selectedRows: selectionState.selectedRows,
      selectedCount: selectionState.selectedRows.length,
      table: {
        name: String(this.model()?.name ?? '').trim(),
        selectedKeys: selectionState.selectedKeys,
        selectedItems: selectionState.selectedItems,
        selectedRows: selectionState.selectedRows,
        selectedCount: selectionState.selectedRows.length,
      },
    };
  }

  private resolveSelectionState(): {
    selectedKeys: string[];
    selectedRows: Record<string, unknown>[];
    selectedItems: unknown[];
  } {
    const selectedKeys = Array.from(new Set(this.selectedRowKeys()));
    const selectedSet = new Set(selectedKeys);
    const selectedRows = this.rows().filter((row, rowIndex) =>
      selectedSet.has(this.resolveRowSelectionKey(row, rowIndex)),
    );
    return {
      selectedKeys,
      selectedRows,
      selectedItems: this.buildSelectedItems(selectedRows, selectedKeys),
    };
  }

  private buildSelectedItems(
    selectedRows: Record<string, unknown>[],
    selectedKeys: string[],
  ): unknown[] {
    const template = String(this.model()?.selectionItemTemplate ?? '');
    if (!template.trim()) {
      return selectedRows;
    }
    return selectedRows.map((row, rowIndex) =>
      this.resolveSelectionItemFromRow(row, rowIndex, selectedRows, selectedKeys, template),
    );
  }

  private resolveSelectionItemFromRow(
    row: Record<string, unknown>,
    rowIndex: number,
    selectedRows: Record<string, unknown>[],
    selectedKeys: string[],
    template: string,
  ): unknown {
    const keyPath = String(this.model()?.selectionKey ?? 'id').trim() || 'id';
    const value = get(row, keyPath);
    const selectedCount = selectedRows.length;
    const runtimeContext = {
      ...(this.dataService.getData() ?? {}),
      row,
      item: row,
      value,
      rowIndex,
      selectedRows,
      selectedKeys,
      selectedCount,
      table: {
        name: String(this.model()?.name ?? '').trim(),
        selectedRows,
        selectedKeys,
        selectedCount,
      },
    } as Record<string, unknown>;
    return this.resolveSelectionTemplateValue(template, runtimeContext, row);
  }

  private resolveSelectionTemplateValue(
    template: string,
    runtimeContext: Record<string, unknown>,
    fallbackRow: Record<string, unknown>,
  ): unknown {
    const normalized = String(template ?? '').trim();
    if (!normalized) {
      return fallbackRow;
    }
    const placeholderPath = this.extractSelectionTemplatePlaceholderPath(normalized);
    if (placeholderPath) {
      return this.resolveSelectionTemplatePathValue(placeholderPath, runtimeContext);
    }
    if (this.isSelectionTemplatePath(normalized)) {
      return this.resolveSelectionTemplatePathValue(normalized, runtimeContext);
    }
    const parsedJson = this.parseSelectionTemplateJson(normalized);
    if (parsedJson !== undefined) {
      return this.resolveSelectionTemplateStructure(parsedJson, runtimeContext);
    }
    return this.interpolateSelectionTemplateText(normalized, runtimeContext);
  }

  private resolveSelectionTemplateStructure(
    value: unknown,
    runtimeContext: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      const normalized = value.trim();
      const placeholderPath = this.extractSelectionTemplatePlaceholderPath(normalized);
      if (placeholderPath) {
        return this.resolveSelectionTemplatePathValue(placeholderPath, runtimeContext);
      }
      return this.interpolateSelectionTemplateText(value, runtimeContext);
    }
    if (Array.isArray(value)) {
      return value.map((entry) => this.resolveSelectionTemplateStructure(entry, runtimeContext));
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, entry]) => [
          key,
          this.resolveSelectionTemplateStructure(entry, runtimeContext),
        ]),
      );
    }
    return value;
  }

  private interpolateSelectionTemplateText(
    template: string,
    runtimeContext: Record<string, unknown>,
  ): string {
    return String(template ?? '').replace(/\{([^{}]+)\}/g, (_: string, token: string) =>
      this.stringifySelectionTemplateValue(
        this.resolveSelectionTemplatePathValue(String(token ?? '').trim(), runtimeContext),
      ),
    );
  }

  private resolveSelectionTemplatePathValue(
    path: string,
    runtimeContext: Record<string, unknown>,
  ): unknown {
    const normalizedPath = String(path ?? '').trim();
    if (!normalizedPath) {
      return null;
    }
    const resolved = get(runtimeContext, normalizedPath);
    return resolved === undefined ? null : resolved;
  }

  private extractSelectionTemplatePlaceholderPath(value: string): string | null {
    const match = String(value ?? '')
      .trim()
      .match(/^\{\s*([A-Za-z_$][\w$]*(?:\[[^\]]+\]|\.[A-Za-z_$][\w$]*)*)\s*\}$/);
    return String(match?.[1] ?? '').trim() || null;
  }

  private isSelectionTemplatePath(value: string): boolean {
    return /^(?:row|item|value|selectedRows|selectedKeys|selectedCount|table|__table)(?:\[[^\]]+\]|\.[A-Za-z_$][\w$]*)*$/.test(
      String(value ?? '').trim(),
    );
  }

  private parseSelectionTemplateJson(template: string): unknown | undefined {
    const normalized = String(template ?? '').trim();
    if (!normalized || !/^(?:\{|\[|"|-?\d|true$|false$|null$)/i.test(normalized)) {
      return undefined;
    }
    try {
      return JSON.parse(normalized);
    } catch {
      return undefined;
    }
  }

  private stringifySelectionTemplateValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      typeof value === 'bigint'
    ) {
      return String(value);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  private resolveHeaderActionDropdownOptionValue(
    action: ITableRowActionConfig,
    index: number,
  ): string {
    const actionId = String(action?.id ?? '').trim();
    if (actionId) {
      return `id:${actionId}`;
    }
    return `index:${index}`;
  }

  private runHeaderDropdownActionByValue(optionValue: string): void {
    const normalizedValue = String(optionValue ?? '').trim();
    if (!normalizedValue) {
      this.headerActionDropdownValue.set('');
      return;
    }
    const selected = this.headerActionDropdownOptions().find(
      (option) => String(option?.value ?? '').trim() === normalizedValue,
    );
    if (!selected?.action) {
      this.headerActionDropdownValue.set('');
      return;
    }
    const runtimeContext = this.buildHeaderActionRuntimeContext();
    void this.runTableAction(selected.action, runtimeContext);
    this.headerActionDropdownValue.set('');
  }

  private async runTableAction(
    action: ITableRowActionConfig,
    runtimeContext: Record<string, unknown>,
  ): Promise<boolean> {
    const succeeded = await this.actionService.runAction(this.model(), action, runtimeContext);
    if (
      succeeded &&
      String(action?.type ?? '').trim() === 'dataSource' &&
      this.coerceBooleanValue(action?.reloadCurrentElementAfterSuccess)
    ) {
      this.reloadCurrentTableData();
    }
    return succeeded;
  }

  private reloadCurrentTableData(): void {
    this.loadTableData(true);
    this.reloadExpandedDataForCurrentRow();
  }

  private resolveColumnCellActionOptionValue(action: ITableRowActionConfig, index: number): string {
    return `id:${String(action?.id ?? index).trim()}`;
  }

  private resolveExpandedRowActionOptionValue(
    action: ITableRowActionConfig,
    index: number,
  ): string {
    return `id:${String(action?.id ?? index).trim()}`;
  }

  private buildHeaderMenuRuntimeContext(option: ITableHeaderMenuOption): Record<string, unknown> {
    const baseContext = this.buildHeaderActionRuntimeContext();
    return {
      ...baseContext,
      selectedItem: option.item,
      headerMenuItem: option.item,
      menuItem: option.item,
      item: option.item,
      value: option.value,
    } as Record<string, unknown>;
  }

  private resolveHeaderMenuOptions(): ITableHeaderMenuOption[] {
    if (!this.headerMenuEnabled()) {
      return [];
    }
    const source = this.resolveHeaderMenuSource();
    if (!Array.isArray(source)) {
      return [];
    }
    const labelKey = String(this.model()?.headerMenuLabelKey ?? 'label').trim() || 'label';
    const valueKey = String(this.model()?.headerMenuValueKey ?? 'value').trim() || 'value';
    return source
      .map((entry, index) => this.normalizeHeaderMenuOption(entry, index, labelKey, valueKey))
      .filter((entry): entry is ITableHeaderMenuOption => Boolean(entry));
  }

  private resolveHeaderMenuSource(): unknown[] {
    const dataSourceOptions = this.headerMenuDataSourceOptions();
    if (Array.isArray(dataSourceOptions) && dataSourceOptions.length > 0) {
      return dataSourceOptions;
    }
    const staticOptions = Array.isArray(this.model()?.headerMenuOptions)
      ? this.model().headerMenuOptions
      : [];
    if (staticOptions.length > 0) {
      return staticOptions;
    }
    const configuredPath = String(this.model()?.headerMenuItemsPath ?? '').trim();
    if (!configuredPath) {
      return [];
    }
    const runtimeData = this.dataService.buildRuntimeContext();
    const directValue = get(runtimeData, configuredPath);
    if (Array.isArray(directValue)) {
      return directValue;
    }
    try {
      const normalizedExpression = this.normalizeConditionExpression(configuredPath);
      const contextualExpression = this.expressionService
        .applyContextToExpression(normalizedExpression, this.model())
        .trim();
      if (!contextualExpression) {
        return [];
      }
      const expressionValue = this.expressionService.runPropertyConditionSync(
        runtimeData,
        contextualExpression,
      );
      return Array.isArray(expressionValue) ? expressionValue : [];
    } catch {
      return [];
    }
  }

  private normalizeHeaderMenuOption(
    entry: unknown,
    index: number,
    labelKey: string,
    valueKey: string,
  ): ITableHeaderMenuOption | null {
    if (entry === null || entry === undefined) {
      return null;
    }
    if (typeof entry === 'object' && !Array.isArray(entry)) {
      const item = entry as Record<string, unknown>;
      const label = String(
        get(item, labelKey) ?? get(item, valueKey) ?? `Item ${index + 1}`,
      ).trim();
      const value = String(get(item, valueKey) ?? get(item, labelKey) ?? index).trim();
      if (!label || !value) {
        return null;
      }
      return {
        label,
        value,
        item,
      };
    }
    const normalized = String(entry).trim();
    if (!normalized) {
      return null;
    }
    return {
      label: normalized,
      value: normalized,
      item: {
        label: normalized,
        value: normalized,
      },
    };
  }

  private resolveSuggestedActionIcon(action: ITableRowActionConfig): string | null {
    const lookupText = `${String(action?.label ?? '')} ${String(action?.type ?? '')}`
      .trim()
      .toLowerCase();
    if (!lookupText) {
      return null;
    }
    if (
      lookupText.includes('view') ||
      lookupText.includes('preview') ||
      lookupText.includes('perziur') ||
      lookupText.includes('rody')
    ) {
      return 'visibility';
    }
    if (
      lookupText.includes('delete') ||
      lookupText.includes('remove') ||
      lookupText.includes('trint') ||
      lookupText.includes('salin')
    ) {
      return 'delete';
    }
    if (lookupText.includes('copy') || lookupText.includes('kopij')) {
      return 'content_copy';
    }
    if (
      lookupText.includes('edit') ||
      lookupText.includes('update') ||
      lookupText.includes('redag') ||
      lookupText.includes('tais')
    ) {
      return 'edit';
    }
    if (lookupText.includes('export') || lookupText.includes('download')) {
      return 'ios_share';
    }
    if (
      lookupText.includes('add') ||
      lookupText.includes('create') ||
      lookupText.includes('prid')
    ) {
      return 'add';
    }
    return null;
  }

  private insertHeaderCenterElementName(elementName: string, insertIndex?: number): void {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return;
    }
    const next = this.headerCenterElementNames().filter((name) => name !== normalizedName);
    const normalizedIndex = Number.isFinite(insertIndex)
      ? Math.max(0, Math.min(Number(insertIndex), next.length))
      : next.length;
    next.splice(normalizedIndex, 0, normalizedName);
    this.model().headerCenterElements = next;
  }

  private resolveHeaderCenterInsertIndex(event: DragEvent): number {
    const names = this.headerCenterElementNames();
    if (names.length === 0) {
      return 0;
    }
    const target = event.target as HTMLElement | null;
    const item = target?.closest('[data-nvb-header-center-name]') as HTMLElement | null;
    if (!item) {
      return names.length;
    }
    const targetName = String(item.getAttribute('data-nvb-header-center-name') ?? '').trim();
    const targetIndex = names.indexOf(targetName);
    if (targetIndex < 0) {
      return names.length;
    }
    const rect = item.getBoundingClientRect();
    const midpoint = rect.left + rect.width / 2;
    return event.clientX < midpoint ? targetIndex : targetIndex + 1;
  }

  private resolveHeaderCenterDropIntent(event: DragEvent): ITableHeaderCenterDropIntent {
    const payload = this.parseHeaderCenterTransferPayload(event);
    if (!payload) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    const existingElementName = String(payload['name'] ?? '').trim();
    const existingElement = existingElementName
      ? this.structureService.getElement(existingElementName)
      : null;
    const rawTemplateModel = payload['templateElement'];
    const templateModel =
      rawTemplateModel && typeof rawTemplateModel === 'object' && !Array.isArray(rawTemplateModel)
        ? (rawTemplateModel as Record<string, unknown>)
        : null;
    const resolvedType = String(
      existingElement?.type ?? templateModel?.['type'] ?? payload['type'] ?? '',
    ).trim();
    if (!resolvedType || !this.isHeaderCenterAllowedType(resolvedType)) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    if (existingElementName && !existingElement) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    if (existingElementName && String(this.model()?.name ?? '').trim() === existingElementName) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    if (existingElementName && TABLE_HEADER_CENTER_COPY_ONLY_TYPES.has(resolvedType)) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    if (this.hasUnsupportedHeaderCenterSegments(payload)) {
      return {
        accepted: false,
        type: null,
        existingElementName: null,
        sourceModel: null,
      };
    }
    const sourceModel = existingElementName
      ? null
      : templateModel && templateModel['type']
        ? templateModel
        : null;
    return {
      accepted: true,
      type: resolvedType,
      existingElementName: existingElementName || null,
      sourceModel,
    };
  }

  private hasUnsupportedHeaderCenterSegments(payload: Record<string, unknown>): boolean {
    const segmentRows = payload['segmentRows'];
    if (Array.isArray(segmentRows) && segmentRows.length > 0) {
      return true;
    }
    const segmentTabRows = payload['segmentTabRows'];
    if (segmentTabRows && typeof segmentTabRows === 'object') {
      const hasTabRows = Object.values(segmentTabRows as Record<string, unknown>).some(
        (entry) => Array.isArray(entry) && entry.length > 0,
      );
      if (hasTabRows) {
        return true;
      }
    }
    const segmentElements = payload['segmentElements'];
    if (segmentElements && typeof segmentElements === 'object') {
      const elementKeys = Object.keys(segmentElements as Record<string, unknown>);
      if (elementKeys.length > 1) {
        return true;
      }
    }
    return false;
  }

  private parseHeaderCenterTransferPayload(event: DragEvent): Record<string, unknown> | null {
    const raw = this.readHeaderCenterTransferPayload(event?.dataTransfer ?? null);
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  private readHeaderCenterTransferPayload(dataTransfer: DataTransfer | null): string {
    if (!dataTransfer) {
      return '';
    }
    const formats: string[] = ['application/json', 'text/plain', 'text'];
    for (const format of formats) {
      const raw = String(dataTransfer.getData(format) ?? '').trim();
      if (raw) {
        return raw;
      }
    }
    return '';
  }

  private initHeaderCenterExtensions(): void {
    const extensions = this.ngxViewBuilderApi.getTableHeaderCenterExtensions();
    if (extensions.length === 0) {
      return;
    }
    const extra: ITableHeaderCenterAddOption[] = [];
    for (const def of extensions) {
      if (!TABLE_HEADER_CENTER_ALLOWED_TYPES.has(def.type)) {
        TABLE_HEADER_CENTER_ALLOWED_TYPES.add(def.type);
        extra.push({ type: def.type, labelKey: `element.${def.type}`, fallbackLabel: def.label });
      }
    }
    if (extra.length > 0) {
      this.headerCenterAddOptions = [...this.headerCenterAddOptions, ...extra];
    }
  }

  private isHeaderCenterAllowedType(type: string): boolean {
    const normalizedType = String(type ?? '').trim();
    return Boolean(normalizedType) && TABLE_HEADER_CENTER_ALLOWED_TYPES.has(normalizedType);
  }

  private createHeaderCenterElement(
    type: string,
    sourceModel: Record<string, unknown> | null,
  ): ElementBaseModel | null {
    const normalizedType = String(type ?? '').trim();
    if (!normalizedType || !this.isHeaderCenterAllowedType(normalizedType)) {
      return null;
    }
    const elementName = this.structureService.getNextElementName(normalizedType);
    const raw = sourceModel ? this.cloneHeaderCenterSourceModel(sourceModel) : {};
    raw['name'] = elementName;
    raw['type'] = normalizedType;
    const normalizedLabel = String(raw['label'] ?? '').trim();
    raw['label'] = sourceModel ? normalizedLabel : '';
    if (!sourceModel) {
      raw['description'] = '';
    }
    if (!Object.prototype.hasOwnProperty.call(raw, 'value')) {
      raw['value'] = null;
    }
    delete raw['parentElement'];
    delete raw['isTemplateElement'];
    delete raw['template'];
    delete raw['columns'];
    delete raw['headerCenterElements'];
    const created = this.structureService.modelService.createModel(
      normalizedType,
      raw,
    ) as ElementBaseModel;
    created.name = elementName;
    created.type = normalizedType as ElementTypesEnum;
    created.label = String(created.label ?? '').trim();
    if (!sourceModel) {
      created.description = String(created.description ?? '').trim();
    }
    return created;
  }

  private focusHeaderCenterElement(model: ElementBaseModel): void {
    this.elementFocusService.setFocus(model);
    queueMicrotask(() => {
      this.elementFocusService.setFocus(model);
    });
  }

  private cloneHeaderCenterSourceModel(
    sourceModel: Record<string, unknown>,
  ): Record<string, unknown> {
    return cloneValue(sourceModel);
  }

  private syncSelectionContext(): void {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const basePath = `__table.${tableName}`;
    if (!this.selectionEnabled()) {
      this.dataService.setValue(`${basePath}.selectedItems`, []);
      this.dataService.setValue(`${basePath}.selectedKeys`, []);
      this.dataService.setValue(`${basePath}.selectedRows`, []);
      this.dataService.setValue(`${basePath}.selectedCount`, 0);
      this.dataService.setValue(`__table.selectedItems`, []);
      this.dataService.setValue(`__table.selectedKeys`, []);
      this.dataService.setValue(`__table.selectedRows`, []);
      this.dataService.setValue(`__table.selectedCount`, 0);
      this.syncSelectedRowContext();
      return;
    }
    const selectionState = this.resolveSelectionState();
    this.dataService.setValue(`${basePath}.selectedItems`, selectionState.selectedItems);
    this.dataService.setValue(`${basePath}.selectedKeys`, selectionState.selectedKeys);
    this.dataService.setValue(`${basePath}.selectedRows`, selectionState.selectedRows);
    this.dataService.setValue(`${basePath}.selectedCount`, selectionState.selectedRows.length);
    this.dataService.setValue(`__table.selectedItems`, selectionState.selectedItems);
    this.dataService.setValue(`__table.selectedKeys`, selectionState.selectedKeys);
    this.dataService.setValue(`__table.selectedRows`, selectionState.selectedRows);
    this.dataService.setValue(`__table.selectedCount`, selectionState.selectedRows.length);
    this.syncSelectedRowContext();
  }

  private syncActiveRowContext(): void {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const basePath = `__table.${tableName}`;
    const activeKey = this.activeRowKey();
    if (!activeKey) {
      this.dataService.setValue(`${basePath}.activeRowKey`, null);
      this.dataService.setValue(`${basePath}.activeRow`, null);
      this.dataService.setValue(`__table.activeRowKey`, null);
      this.dataService.setValue(`__table.activeRow`, null);
      this.syncSelectedRowContext();
      return;
    }
    const activeRow =
      this.rows().find(
        (row, rowIndex) => this.resolveRowSelectionKey(row, rowIndex) === activeKey,
      ) ?? null;
    this.dataService.setValue(`${basePath}.activeRowKey`, activeKey);
    this.dataService.setValue(`${basePath}.activeRow`, activeRow);
    this.dataService.setValue(`__table.activeRowKey`, activeKey);
    this.dataService.setValue(`__table.activeRow`, activeRow);
    this.syncSelectedRowContext();
  }

  /**
   * `__table.<name>.selectedRow` is the single "the row the user is working on"
   * handle expressions ask for. It answers, in order, the first checkbox-selected
   * row, the expanded/active row, and the row that was clicked last - so it stays
   * meaningful whether or not the table has a selection column.
   */
  private syncSelectedRowContext(): void {
    const tableName = String(this.model()?.name ?? 'table').trim() || 'table';
    const basePath = `__table.${tableName}`;
    const selectedKey = this.resolveSelectedRowKey();
    const rows = this.rows();
    const selectedRowIndex = selectedKey
      ? rows.findIndex(
          (row, rowIndex) => this.resolveRowSelectionKey(row, rowIndex) === selectedKey,
        )
      : -1;
    const selectedRow = selectedRowIndex >= 0 ? (rows[selectedRowIndex] ?? null) : null;
    [basePath, '__table'].forEach((path) => {
      this.dataService.setValue(`${path}.selectedRow`, selectedRow);
      this.dataService.setValue(`${path}.selectedRowKey`, selectedRow ? selectedKey : null);
      this.dataService.setValue(`${path}.selectedRowIndex`, selectedRow ? selectedRowIndex : -1);
    });
  }

  private resolveSelectedRowKey(): string | null {
    if (this.selectionEnabled()) {
      const firstSelectedKey = this.selectedRowKeys()[0];
      if (firstSelectedKey) {
        return firstSelectedKey;
      }
    }
    return this.activeRowKey() ?? this.clickedRowKey();
  }
}
