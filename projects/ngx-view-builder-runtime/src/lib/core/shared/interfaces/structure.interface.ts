import { DataSourceModel } from '../models/structure/data-source.model';
import type {
  INgxViewBuilderFragmentDefinition,
  INgxViewBuilderProcessDefinition,
  INgxViewBuilderRuleDefinition,
  INgxViewBuilderTriggerDefinition,
} from './ngx-view-builder-platform.interface';

export interface IStructure {
  /**
   * Format version of this structure, see `CURRENT_SCHEMA_VERSION`. Absent on views
   * saved before versioning existed; those are treated as version 1 and migrated on
   * load. Always written on export.
   */
  schemaVersion?: number;

  settings: ISettings;

  header?: IHeader;

  pages: IPage[];

  elements: {
    [key: string]: IBaseElement;
  };

  dataSources?: IDataSource[];

  localization?: ILocalization;
}

export interface ILocalization {
  defaultLanguage: string;

  languages: string[];

  texts: Record<string, Record<string, string>>;
}

export enum NgxViewBuilderInteractionStatusEnum {
  Default = 'default',
  Readonly = 'readonly',
}

export type NgxViewBuilderInteractionStatus = `${NgxViewBuilderInteractionStatusEnum}`;

export enum NgxViewBuilderDataSourceTypeEnum {
  Rest = 'rest',
  Route = 'route',
  Local = 'local',
  Websocket = 'websocket',
  /** Server-sent events: a long-lived HTTP response the server keeps writing events to. */
  EventStream = 'sse',
}

export type NgxViewBuilderDataSourceType = `${NgxViewBuilderDataSourceTypeEnum}`;

export enum NgxViewBuilderWebsocketMessageModeEnum {
  ReplaceCurrent = 'replaceCurrent',
  PushValuesInArray = 'pushValuesInArray',
}

export type NgxViewBuilderWebsocketMessageMode = `${NgxViewBuilderWebsocketMessageModeEnum}`;

export interface IDataSource {
  name: string;

  title: string;

  type: NgxViewBuilderDataSourceType;

  requiredMessage?: string;

  params: Record<string, unknown>;
}

export interface IDataSourceParamMapping {
  name: string;

  value: string;

  isPlainValue?: boolean;
}

export enum ElementDataSourceUseForEnum {
  Option = 'option',
  Value = 'value',
}

export type ElementDataSourceUseFor = `${ElementDataSourceUseForEnum}`;

export interface IElementDataSource {
  name: string;

  useFor: ElementDataSourceUseFor;

  optionValue?: string;

  optionLabel?: string;

  filterOptionsBy?: string;

  params?: IDataSourceParamMapping[];

  refreshOnChange?: boolean;

  refreshPaths?: string[];

  source?: DataSourceModel;
}

export enum ElementExecutionModeEnum {
  OnInput = 'onInput',
  OnChange = 'onChange',
  OnBlur = 'onBlur',
}

export type ElementExecutionMode = `${ElementExecutionModeEnum}`;

export interface IPage {
  name: string;

  status?: NgxViewBuilderInteractionStatus;

  disabled?: boolean;

  readOnly?: boolean;

  rows: IRow[];
}

export interface IRow {
  columns: IColumn[];
}

export interface IColumn {
  elementRef: string;

  rows?: IRow[];

  tabRows?: Record<string, IRow[]>;

  fragmentRef?: string;

  fragmentBindings?: Record<string, string>;

  fragmentMode?: ColumnFragmentMode;
}

export enum ColumnFragmentModeEnum {
  Append = 'append',
  Replace = 'replace',
}

export type ColumnFragmentMode = `${ColumnFragmentModeEnum}`;

export interface IBaseElement {
  name: string;

  label: string;

  labelTooltip?: string;

  width?: string;

  fitContent?: boolean;

  tabletWidth?: string;

  mobileWidth?: string;

  type: string;

  logicExecutionMode?: ElementExecutionMode;

  readonlyIf?: string;

  resetIf?: string;

  /** Containers only: clear descendant field values when this element becomes hidden. */
  resetChildrenOnHide?: boolean;

  /**
   * Input fields: clear this field's own value whenever it stops being visible, including
   * when an ancestor container is hidden or a dialog closes  not just its own `visibleIf`.
   */
  resetOnHide?: boolean;

  validationExecutionMode?: ElementExecutionMode;

  status?: NgxViewBuilderInteractionStatus;

  ignoreParentState?: boolean;

  inheritParentState?: boolean;

  parentName?: string;

  path?: string;

  template?: {
    [key: string]: IBaseElement;
  };

  columns?: IBaseElement[];

  dependsOn?: string[];

  value?: any;
  [key: string]: unknown;
}

export interface IHeader {
  label?: string;

  description?: string;

  showTitle?: boolean;

  showDescription?: boolean;

  showLogo?: boolean;

  logo?: string;

  logoAlign?: NgxViewBuilderAlign;
  [key: string]: unknown;
}

export interface ISettings {
  width: string;

  widthUnit?: 'px' | '%';

  lazyElementRendering?: boolean;

  language: string;

  locale?: string;

  elementSpacing?: string;

  contentPadding?: string;

  removeContentPadding?: boolean;

  tabletBreakpoint?: string;

  mobileBreakpoint?: string;

  templates?: ITemplateDefinition[];

  theme?: NgxViewBuilderThemeMode;

  status?: NgxViewBuilderInteractionStatus;

  showToc?: boolean;

  pageNavigationMode?: NgxViewBuilderPageNavigationMode;

  allowStepWithoutValidation?: boolean;

  pageNavigationPosition?: NgxViewBuilderChromePosition;

  stepperPosition?: NgxViewBuilderChromePosition;

  actionButtonsPosition?: NgxViewBuilderChromePosition;

  showValidateButton?: boolean;

  showSubmitButton?: boolean;

  showValidationIssuesModal?: boolean;

  templateStorageMode?: TemplateStorageMode;

  templateStorageLocalKey?: string;

  templateStorageDataSourceName?: string;

  templateStorageDataPath?: string;

  templateActionMap?: Record<string, string>;

  customCss?: string;

  customCssUrls?: string[];

  renderMode?: NgxViewBuilderRenderMode;

  dialogWidth?: string;

  dialogWidthUnit?: 'px' | '%';

  dialogTitle?: string;

  dialogDescription?: string;

  dialogFontSize?: string;

  dialogMaxWidth?: string;

  dialogMaxHeight?: string;

  dialogPadding?: string;

  dialogShowCloseButton?: boolean;

  /** A draggable dialog floats over the page instead of dimming it behind a modal backdrop. */
  dialogDraggable?: boolean;

  dialogCloseEvents?: unknown[];

  dialogFooterActions?: unknown[];

  dialogFooterActionsAlign?: NgxViewBuilderAlign;

  variables?: IRuntimeVariableDefinition[];

  triggers?: INgxViewBuilderTriggerDefinition[];

  rules?: INgxViewBuilderRuleDefinition[];

  process?: INgxViewBuilderProcessDefinition;

  fragments?: INgxViewBuilderFragmentDefinition[];
  [key: string]: unknown;
}

export enum NgxViewBuilderPageNavigationModeEnum {
  Default = 'default',
  Stepper = 'stepper',
}

export type NgxViewBuilderPageNavigationMode = `${NgxViewBuilderPageNavigationModeEnum}`;

export enum NgxViewBuilderChromePositionEnum {
  Top = 'top',
  Bottom = 'bottom',
  Both = 'both',
  None = 'none',
}

export type NgxViewBuilderChromePosition = `${NgxViewBuilderChromePositionEnum}`;

export enum BuilderPageDisplayModeEnum {
  All = 'all',
  Single = 'single',
}

export type BuilderPageDisplayMode = `${BuilderPageDisplayModeEnum}`;

export enum NgxViewBuilderRenderModeEnum {
  Page = 'page',
  Dialog = 'dialog',
  /** Full width, no page chrome, every page stacked: a blank canvas for web pages. */
  Canvas = 'canvas',
}

export type NgxViewBuilderRenderMode = `${NgxViewBuilderRenderModeEnum}`;

export enum NgxViewBuilderAlignEnum {
  Left = 'left',
  Center = 'center',
  Right = 'right',
}

export type NgxViewBuilderAlign = `${NgxViewBuilderAlignEnum}`;

export interface IRuntimeVariableDefinition {
  name: string;

  title?: string;

  sourceType?: RuntimeVariableSourceType;

  source?: string;

  expression?: string;

  constantValue?: unknown;

  fallbackValue?: unknown;

  includeInDataJson?: boolean;

  targetPath?: string;

  refreshOnChange?: boolean;

  refreshPaths?: string[];
}

export enum RuntimeVariableSourceTypeEnum {
  Route = 'route',
  External = 'external',
  Constant = 'constant',
  Expression = 'expression',
  Manual = 'manual',
  DataSource = 'dataSource',
}

export type RuntimeVariableSourceType = `${RuntimeVariableSourceTypeEnum}`;

export interface ITemplateDefinition {
  name: string;

  title?: string;

  description?: string;

  content: string;

  css?: string;

  requestBodyJson?: string;

  extraJsonSettings?: string;

  tags?: string[];
  [key: string]: unknown;
}

export enum TemplateStorageModeEnum {
  LocalStorage = 'localStorage',
  DataSource = 'dataSource',
}

export type TemplateStorageMode = `${TemplateStorageModeEnum}`;

export enum NgxViewBuilderThemeModeEnum {
  Light = 'light',
  Dark = 'dark',
}

export type NgxViewBuilderThemeMode = `${NgxViewBuilderThemeModeEnum}`;

export interface IDynamicTableColumn {
  name: string;

  label: string;

  type: string;

  path?: string;

  rowColumn: IDynamicTableRowColumn[];
  [key: string]: unknown;
}

export interface IDynamicTableRowColumn {
  columnName: string;

  type: string;
  [key: string]: unknown;
}
