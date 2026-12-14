import { IElementActionConfig } from './element-action.interface';

export enum TableColumnTypeEnum {
  Text = 'text',
  Number = 'number',
  Date = 'date',
  DateTime = 'dateTime',
  Boolean = 'boolean',
  Html = 'html',
  Status = 'status',
  ToggleSwitch = 'toggleSwitch',
  SingleCheckbox = 'singleCheckbox',
  Element = 'element',
}

export type TableColumnType = `${TableColumnTypeEnum}`;

export enum TableFilterControlTypeEnum {
  Auto = 'auto',
  Text = 'text',
  Number = 'number',
  Date = 'date',
  DateTime = 'dateTime',
  Boolean = 'boolean',
  Select = 'select',
  MultiSelect = 'multiSelect',
  Checkbox = 'checkbox',
  Toggle = 'toggle',
}

export type TableFilterControlType = `${TableFilterControlTypeEnum}`;

export enum TableFilterOptionsSourceTypeEnum {
  Static = 'static',
  DataSource = 'datasource',
}

export type TableFilterOptionsSourceType = `${TableFilterOptionsSourceTypeEnum}`;

export enum TableColumnCellActionsDisplayModeEnum {
  Dropdown = 'dropdown',
  IconButtons = 'iconButtons',
  Buttons = 'buttons',
}

export type TableColumnCellActionsDisplayMode = `${TableColumnCellActionsDisplayModeEnum}`;

export enum TableRowActionsDropdownButtonStyleEnum {
  Default = 'default',
  Borderless = 'borderless',
}

export type TableRowActionsDropdownButtonStyle = `${TableRowActionsDropdownButtonStyleEnum}`;

export enum TableColumnAlignEnum {
  Left = 'left',
  Center = 'center',
  Right = 'right',
}

export type TableColumnAlign = `${TableColumnAlignEnum}`;

export enum TableInlineEditStartModeEnum {
  Action = 'action',
  DoubleClick = 'doubleClick',
}

export type TableInlineEditStartMode = `${TableInlineEditStartModeEnum}`;

export enum TableInlineEditorTypeEnum {
  Auto = 'auto',
  Text = 'text',
  Number = 'number',
  Date = 'date',
  Textarea = 'textarea',
  Checkbox = 'checkbox',
  Toggle = 'toggle',
  Select = 'select',
}

export type TableInlineEditorType = `${TableInlineEditorTypeEnum}`;

export enum TableStatusToneEnum {
  Neutral = 'neutral',
  Success = 'success',
  Warning = 'warning',
  Risk = 'risk',
  Primary = 'primary',
  Danger = 'danger',
  Info = 'info',
}

export type TableStatusTone = `${TableStatusToneEnum}`;

export interface ITableExtendedParamValue {
  condition?: string;

  value?: unknown;

  upperLower?: string;
}

export interface ITableExtendedParam {
  paramName: string;

  paramValue: ITableExtendedParamValue | unknown;
}

export interface ITableCustomParam {
  paramName: string;

  paramValue?: unknown;
}

export type ITableRequestParamTuple = [string, unknown];

export interface ITablePagingParams {
  cnt: number | null;

  orderClause: string;

  pageSize: number;

  skipRows: number;

  totalCountUsed: boolean;
}

export interface ITableRequestPayload {
  pagingParams: ITablePagingParams;

  params: unknown[];

  extendedParams: ITableExtendedParam[];
}

export interface ITableStatusRule {
  id?: string;

  condition?: string;

  label?: string;

  tone?: TableStatusTone;

  icon?: string;

  rounded?: boolean;
}

/**
 * Serialized element model hosted inside a table cell. Holds the whole element
 * configuration (options, dataSource, events, validators, ...) exactly like a
 * dynamicTable column does, so a cell can be a real builder element instead of
 * a plain formatted value.
 */
export type ITableColumnElementConfig = Record<string, unknown>;

export interface ITableColumnConfig {
  id?: string;

  key: string;

  label: string;

  showHeaderLabel?: boolean;

  type?: TableColumnType;

  /** Builder element type rendered in every cell when `type` is `element`. */
  elementType?: string;

  /** Configuration of the hosted element (options, dataSource, events, ...). */
  element?: ITableColumnElementConfig;

  align?: TableColumnAlign;

  /**
   * Formatting of `date`, `dateTime` and `number` columns. Empty locale means the
   * one the rest of the view formats with - see `LocaleFormatService.resolveLocale`.
   */
  formatLocale?: string;

  /** `dateTime` columns only: whether seconds are part of the displayed time. */
  dateIncludeSeconds?: boolean;

  /** `date`/`dateTime` columns: a custom pattern wins over the locale default. */
  dateFormatPattern?: string;

  numberMinFractionDigits?: number | string;

  numberMaxFractionDigits?: number | string;

  numberUseGrouping?: boolean;

  sortable?: boolean;

  width?: string;

  mobileLabel?: string;

  template?: string;

  templateName?: string;

  templateFieldMap?: Record<string, string>;

  visibleIf?: string;

  statusRules?: ITableStatusRule[];

  statusShowIcon?: boolean;

  showInTable?: boolean;

  showInDetails?: boolean;

  detailLabel?: string;

  filterControlType?: TableFilterControlType;

  filterOptionsSourceType?: TableFilterOptionsSourceType;

  filterOptions?: Record<string, unknown>[];

  filterOptionsPath?: string;

  filterOptionsJson?: string;

  filterOptionsDataSourceName?: string;

  filterOptionsDataSourceItemsPath?: string;

  filterOptionLabelKey?: string;

  filterOptionValueKey?: string;

  filterMultiValueDelimiter?: string;

  filterToggleTrueValue?: string;

  filterToggleFalseValue?: string;

  cellActionsEnabled?: boolean;

  controlActiveIf?: string;

  controlEnabledIf?: string;

  cellActions?: ITableRowActionConfig[];

  cellActionsDisplayMode?: TableColumnCellActionsDisplayMode;

  cellActionsPlaceholder?: string;

  editable?: boolean;

  editorType?: TableInlineEditorType;

  editorPlaceholder?: string;

  editorOptions?: Record<string, unknown>[];

  editorOptionLabelKey?: string;

  editorOptionValueKey?: string;
}

export interface ITableDataSourceConfig {
  name?: string;

  itemsPath?: string;

  totalPath?: string;
}

export interface ITableRowActionConfig extends IElementActionConfig {
  icon?: string;
}
