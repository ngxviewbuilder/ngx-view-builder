import type { Type } from '@angular/core';
import type { ValueChangeTrigger } from '../interfaces/event.interface';
import type {
  NgxViewBuilderDataSourceType,
  IRuntimeVariableDefinition,
  IStructure,
  ITemplateDefinition,
  NgxViewBuilderThemeMode,
} from '../interfaces/structure.interface';
import type { ElementBaseModel } from '../models/structure/element-base.model';
import type {
  INgxViewBuilderBuilderTabDefinition,
  INgxViewBuilderPropertyPanelDefinition,
  INgxViewBuilderDataSourceEditorExtensionDefinition,
  INgxViewBuilderFeaturePack,
  INgxViewBuilderFragmentDefinition,
  INgxViewBuilderProcessDefinition,
  INgxViewBuilderRuleDefinition,
  NgxViewBuilderRuleRunMode,
  INgxViewBuilderTriggerDefinition,
  NgxViewBuilderBuilderTabCode,
  NgxViewBuilderTriggerEvent,
} from '../interfaces/ngx-view-builder-platform.interface';
import type { IJexlFunctionRegistration } from './expression.types';
import type { INgxViewBuilderValidatorTypeRegistration } from './validator.types';
import type { UiDictionaries } from './ui-translation.service';
import type { IRuntimeToastPayload } from './runtime-toast.service';
import type { INgxViewBuilderElementDefaults } from './element-defaults.service';
import type { IDescribeElementOptions } from '../utils/describe-element';

export type { IDescribeElementOptions } from '../utils/describe-element';

export type { INgxViewBuilderElementDefaults } from './element-defaults.service';

export enum NgxViewBuilderDialogCloseReasonEnum {
  CloseButton = 'close-button',
  Api = 'api',
}

export type NgxViewBuilderDialogCloseReason = `${NgxViewBuilderDialogCloseReasonEnum}`;

export enum NgxViewBuilderRenderPhaseEnum {
  BeforeRender = 'beforeRender',
  Render = 'render',
  AfterRender = 'afterRender',
}

export type NgxViewBuilderRenderPhase = `${NgxViewBuilderRenderPhaseEnum}`;

export enum NgxViewBuilderExecutionReasonEnum {
  ConditionFalse = 'conditionFalse',
  ConditionError = 'conditionError',
  Completed = 'completed',
}

export type NgxViewBuilderExecutionReason = `${NgxViewBuilderExecutionReasonEnum}`;

export enum NgxViewBuilderRuleExecutedBranchEnum {
  Actions = 'actions',
  Otherwise = 'otherwise',
  Skipped = 'skipped',
}

export type NgxViewBuilderRuleExecutedBranch = `${NgxViewBuilderRuleExecutedBranchEnum}`;

export enum NgxViewBuilderSaveRequestedSourceEnum {
  Header = 'header',
  Api = 'api',
}

export type NgxViewBuilderSaveRequestedSource = `${NgxViewBuilderSaveRequestedSourceEnum}`;

export enum NgxViewBuilderTableSettingsSourceEnum {
  Host = 'host',
  LocalStorage = 'localStorage',
  DataSource = 'dataSource',
  User = 'user',
}

export type NgxViewBuilderTableSettingsSource = `${NgxViewBuilderTableSettingsSourceEnum}`;

export interface INgxViewBuilderStructureEvent {
  structure: IStructure;
}

export interface INgxViewBuilderLanguageEvent {
  language: string;
}

export interface INgxViewBuilderTabEvent {
  tab: NgxViewBuilderBuilderTabCode;
}

export interface INgxViewBuilderCssVariablesEvent {
  cssVariables: Record<string, string>;
}

export interface INgxViewBuilderCustomCssEvent {
  cssText: string;
}

export interface INgxViewBuilderCustomCssUrlsEvent {
  urls: string[];
}

export interface INgxViewBuilderThemeModeEvent {
  theme: NgxViewBuilderThemeMode;
}

export interface INgxViewBuilderCustomThemeDefinition {
  shared?: Record<string, string>;

  light?: Record<string, string>;

  dark?: Record<string, string>;

  mergeWithDefaults?: boolean;
}

export interface INgxViewBuilderCustomThemeEvent {
  theme: INgxViewBuilderCustomThemeDefinition | null;
}

export interface INgxViewBuilderDataSourceTypeSettings {
  enableWebsocket?: boolean;

  /** Offers the Event stream (server-sent events) source type in the builder. */
  enableEventStream?: boolean;

  /**
   * Origins a view's data sources (REST, WebSocket, event stream) may reach, for example
   * `['self', 'https://api.example.com']`. `'self'` is the page's own origin; relative
   * URLs always count as the page's own. Left out, any URL is allowed, as before.
   *
   * Set it when view definitions can be authored by people you trust less than the host
   * application itself (views stored in a database, say): a host interceptor that puts a
   * bearer token on every request would otherwise send it wherever a view points.
   */
  allowedOrigins?: string[];
}

/** What the runtime is about to open, handed to the host before an event stream connects. */
export interface INgxViewBuilderEventStreamConnectionContext {
  sourceName: string;

  url: string;
}

/**
 * What the host wants for this event stream. Anything left out keeps the default: the
 * configured url, no extra headers, and cookies only for the same origin.
 */
export interface INgxViewBuilderEventStreamConnection {
  url?: string;

  /** Sent with the request, e.g. `{ Authorization: 'Bearer ...' }`. */
  headers?: Record<string, string>;

  /** Sends cookies to another origin too (`credentials: 'include'`). */
  withCredentials?: boolean;
}

/**
 * Runs before every event stream connection and reconnection. The stream is read with
 * `fetch`, so unlike a WebSocket it can carry headers: this is where the host puts its
 * token. May return a promise, so a token can be refreshed before reconnecting.
 */
export type NgxViewBuilderEventStreamAuthorizer = (
  context: INgxViewBuilderEventStreamConnectionContext,
) =>
  | INgxViewBuilderEventStreamConnection
  | null
  | undefined
  | Promise<INgxViewBuilderEventStreamConnection | null | undefined>;

/** What the runtime is about to connect to, handed to the host before the socket opens. */
export interface INgxViewBuilderWebsocketConnectionContext {
  sourceName: string;

  url: string;

  protocols: string[];
}

/**
 * What the host wants connected instead. Anything left out keeps the configured value,
 * so returning `{ url }` only rewrites the address.
 */
export interface INgxViewBuilderWebsocketConnection {
  url?: string;

  protocols?: string[];
}

/**
 * Runs before every websocket connection and reconnection, so the host can put its own
 * credentials on it. A browser `WebSocket` cannot carry headers, which leaves two ways in:
 * a query parameter on the URL, or a subprotocol entry - both are the host's call, not the
 * library's, because only the host knows how its tokens are issued and refreshed.
 *
 * May return a promise: the connection waits for it, which is what makes refreshing an
 * expired token before reconnecting possible.
 */
export type NgxViewBuilderWebsocketAuthorizer = (
  context: INgxViewBuilderWebsocketConnectionContext,
) =>
  | INgxViewBuilderWebsocketConnection
  | null
  | undefined
  | Promise<INgxViewBuilderWebsocketConnection | null | undefined>;

/** @deprecated Nothing reads it; removed in 2.0. */
export interface INgxViewBuilderAiAssistantConfig {
  backendUrl?: string | null;
}

/** @deprecated Nothing reads it; removed in 2.0. */
export interface INgxViewBuilderAiAssistantConfigEvent {
  config: INgxViewBuilderAiAssistantConfig;
}

export interface INgxViewBuilderDataSourceTypeSettingsEvent {
  settings: INgxViewBuilderDataSourceTypeSettings;
}

export interface INgxViewBuilderCurrentPageEvent {
  pageIndex: number;

  pageName: string | null;

  currentPageIndex?: number;

  currentPageName?: string | null;
}

export interface INgxViewBuilderDialogClosedEvent {
  pageIndex: number;

  pageName: string | null;

  currentPageIndex?: number;

  currentPageName?: string | null;

  dialogTitle?: string | null;

  reason: NgxViewBuilderDialogCloseReason;

  timestamp: number;
}

export interface INgxViewBuilderRenderEvent {
  tab: NgxViewBuilderBuilderTabCode;

  root: HTMLElement | ShadowRoot | null;

  phase?: NgxViewBuilderRenderPhase;

  elementName?: string;

  elementDataPath?: string;

  elementSchemaPath?: string;

  elementType?: string;

  elementId?: string | null;

  elementTestId?: string | null;

  element?: ElementBaseModel | null;

  host?: ElementBaseModel | null;

  elementDom?: HTMLElement | null;

  dom?: HTMLElement | null;

  index?: number;

  total?: number;
}

export interface INgxViewBuilderRepeaterRowEvent {
  elementName: string;

  elementDataPath: string;

  elementType: string;

  element: ElementBaseModel | null;

  rowIndex: number;

  row: Record<string, unknown> | null;

  rows: Record<string, unknown>[];

  total: number;

  timestamp: number;
}

export interface INgxViewBuilderFileUploadFilesEvent {
  elementName: string;

  elementDataPath: string;

  element: ElementBaseModel | null;

  files: unknown[];

  addedFiles?: unknown[];

  removedFile?: unknown;

  removedIndex?: number;

  timestamp: number;
}

export interface INgxViewBuilderElementTabChangedEvent {
  elementName: string;

  elementDataPath: string;

  elementType: string;

  element: ElementBaseModel | null;

  previousTabValue: string | null;

  tabValue: string;

  tabIndex: number;

  timestamp: number;
}

export interface INgxViewBuilderAccordionItemToggledEvent {
  elementName: string;

  elementDataPath: string;

  element: ElementBaseModel | null;

  itemIndex: number;

  itemValue: string;

  expanded: boolean;

  timestamp: number;
}

export interface INgxViewBuilderDataSourceEventBase {
  sourceName: string;

  sourceType?: NgxViewBuilderDataSourceType | null;

  contextElementName?: string | null;

  contextElementDataPath?: string | null;

  forceReload?: boolean;

  fromCache?: boolean;

  runtimeContext?: Record<string, unknown> | null;
}

export interface INgxViewBuilderDataSourceLoadingEvent extends INgxViewBuilderDataSourceEventBase {
  startedAt: number;
}

export interface INgxViewBuilderDataSourceLoadedEvent<
  TResult = unknown,
> extends INgxViewBuilderDataSourceEventBase {
  startedAt: number;

  finishedAt: number;

  durationMs: number;

  result: TResult;
}

export interface INgxViewBuilderDataSourceLoadFailedEvent extends INgxViewBuilderDataSourceEventBase {
  startedAt: number;

  finishedAt: number;

  durationMs: number;

  error: unknown;

  errorMessage: string;
}

export interface INgxViewBuilderDataSourceReloadedEvent<
  TResult = unknown,
> extends INgxViewBuilderDataSourceEventBase {
  timestamp: number;

  /**
   * What the reload fetched. An element that owns the source can render this directly instead
   * of issuing a second identical request of its own.
   */
  result?: TResult;
}

export interface INgxViewBuilderTriggerHandlingEvent {
  eventName: NgxViewBuilderTriggerEvent;

  triggerId: string;

  triggerTitle?: string;

  trigger: INgxViewBuilderTriggerDefinition;

  startedAt: number;

  actionCount: number;

  runtimeContext?: Record<string, unknown> | null;
}

export interface INgxViewBuilderTriggerHandledEvent {
  eventName: NgxViewBuilderTriggerEvent;

  triggerId: string;

  triggerTitle?: string;

  trigger: INgxViewBuilderTriggerDefinition;

  startedAt: number;

  finishedAt: number;

  durationMs: number;

  actionCount: number;

  executed: boolean;

  reason?: NgxViewBuilderExecutionReason;

  runtimeContext?: Record<string, unknown> | null;
}

export interface INgxViewBuilderRuleEvaluatingEvent {
  runMode: NgxViewBuilderRuleRunMode;

  ruleId: string;

  ruleTitle?: string;

  rule: INgxViewBuilderRuleDefinition;

  startedAt: number;

  actionCount: number;

  otherwiseActionCount: number;

  runtimeContext?: Record<string, unknown> | null;
}

export interface INgxViewBuilderRuleEvaluatedEvent {
  runMode: NgxViewBuilderRuleRunMode;

  ruleId: string;

  ruleTitle?: string;

  rule: INgxViewBuilderRuleDefinition;

  startedAt: number;

  finishedAt: number;

  durationMs: number;

  actionCount: number;

  otherwiseActionCount: number;

  executedBranch: NgxViewBuilderRuleExecutedBranch;

  reason?: NgxViewBuilderExecutionReason;

  runtimeContext?: Record<string, unknown> | null;
}

export interface INgxViewBuilderElementLookupResult {
  key: string;

  elementName: string;

  elementDataPath: string;

  elementSchemaPath: string;

  elementType: string;

  elementId: string | null;

  elementTestId: string | null;

  element: ElementBaseModel | null;

  host: ElementBaseModel | null;

  elementDom: HTMLElement | null;

  dom: HTMLElement | null;
}

export interface INgxViewBuilderElementPropertyChangingEvent {
  propertyKey: string;

  newValue: unknown;

  oldValue: unknown;

  elementName?: string;

  elementDataPath?: string;

  elementSchemaPath?: string;

  elementType?: string;

  elementId?: string | null;

  elementTestId?: string | null;

  element?: ElementBaseModel | null;

  host?: ElementBaseModel | null;

  elementDom?: HTMLElement | null;

  dom?: HTMLElement | null;
}

export interface INgxViewBuilderElementPropertyChangedEvent {
  propertyKey: string;

  newValue: unknown;

  oldValue?: unknown;

  elementName?: string;

  elementDataPath?: string;

  elementSchemaPath?: string;

  elementType?: string;

  elementId?: string | null;

  elementTestId?: string | null;

  element?: ElementBaseModel | null;

  host?: ElementBaseModel | null;

  elementDom?: HTMLElement | null;

  dom?: HTMLElement | null;
}

export interface INgxViewBuilderValidationIssue {
  elementName: string;

  dataPath: string;

  errors: string[];
}

/** What applyToolInput() did with an AI tool call. Field names only, never values. */
export interface INgxViewBuilderToolInputResult {
  /** Fields written, as data paths. */
  applied: string[];

  /** Fields left alone, and why: unknown, read only, or a value that does not fit. */
  ignored: { field: string; reason: string }[];

  /** Left out when the call asked not to validate. */
  isValid?: boolean;

  /** What still blocks a submit: a required field left empty, a broken rule. */
  issues?: { field: string; errors: string[] }[];
}

/** The part of the browser's WebMCP `navigator.modelContext` the runtime uses. */
export interface INgxViewBuilderWebMcpModelContext {
  registerTool(tool: {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    annotations?: Record<string, unknown>;
    execute: (input: Record<string, unknown>) => Promise<unknown>;
  }): { unregister?: () => void } | void;

  unregisterTool?(name: string): void;
}

export interface INgxViewBuilderValidationEvent {
  isValid: boolean;

  issues: INgxViewBuilderValidationIssue[];
}

export type INgxViewBuilderToastPayload = IRuntimeToastPayload;

export interface INgxViewBuilderValidateDataOptions {
  emitValidationEvent?: boolean;

  includeHidden?: boolean;

  includeDisabled?: boolean;
}

export interface INgxViewBuilderCompleteEvent {
  isValid: boolean;

  data: Record<string, unknown>;

  issues: INgxViewBuilderValidationIssue[];
}

export interface INgxViewBuilderSaveRequestedEvent {
  source: NgxViewBuilderSaveRequestedSource;

  timestamp: number;
}

export interface INgxViewBuilderSidebarLibraryItem {
  id?: string;

  label?: string;

  type?: string;

  icon?: string;

  iconSvg?: string;

  element: Record<string, unknown>;

  segmentRows?: unknown[];

  segmentTabRows?: Record<string, unknown[]>;

  segmentElements?: Record<string, Record<string, unknown>>;

  createdAt?: string;
}

export interface INgxViewBuilderSidebarTemplateSavedEvent {
  item: INgxViewBuilderSidebarLibraryItem;

  timestamp: number;
}

export type INgxViewBuilderSidebarGroupDefinition = INgxViewBuilderSidebarLibraryItem;

export type INgxViewBuilderSidebarGroupInput = INgxViewBuilderSidebarLibraryItem;

export interface INgxViewBuilderSidebarGroupSavedEvent {
  group: INgxViewBuilderSidebarGroupDefinition;

  previousCode?: string;

  timestamp: number;
}

export interface INgxViewBuilderSidebarGroupDeletedEvent {
  code: string;

  timestamp: number;
}

export interface INgxViewBuilderSidebarGroupsLoadedEvent {
  groups: INgxViewBuilderSidebarGroupDefinition[];

  replace: boolean;

  timestamp: number;
}

export interface INgxViewBuilderTemplateDefinition {
  code: string;

  name?: string;

  title?: string;

  description?: string;

  content: string;

  css?: string;

  requestBodyJson?: string;

  extraJsonSettings?: string;

  tags?: string[];

  [key: string]: unknown;
}

export type INgxViewBuilderTemplateInput = Partial<ITemplateDefinition> & {
  code?: string;

  name?: string;
};

export interface INgxViewBuilderTemplateSavedEvent {
  template: INgxViewBuilderTemplateDefinition;

  previousCode?: string;

  timestamp: number;
}

export interface INgxViewBuilderTemplateDeletedEvent {
  code: string;

  timestamp: number;
}

export interface INgxViewBuilderTemplatesLoadedEvent {
  templates: INgxViewBuilderTemplateDefinition[];

  replace: boolean;

  timestamp: number;
}

export interface INgxViewBuilderTableColumnSetting {
  key: string;

  label?: string;

  visible: boolean;

  order: number;

  width?: string;
}

export interface INgxViewBuilderTableSettingsEvent {
  tableName: string;

  elementName: string;

  settings: INgxViewBuilderTableColumnSetting[];

  source: NgxViewBuilderTableSettingsSource;
}

export interface INgxViewBuilderTableSettingsRequestEvent {
  tableName: string;

  elementName: string;

  currentSettings: INgxViewBuilderTableColumnSetting[];
}

export type INgxViewBuilderTableSettingsAppliedEvent = INgxViewBuilderTableSettingsEvent;

export interface INgxViewBuilderTableSettingsSaveRequestedEvent {
  tableName: string;

  elementName: string;

  settings: INgxViewBuilderTableColumnSetting[];
}

export interface INgxViewBuilderTableSavedFilter {
  id: string;

  name: string;

  description?: string;

  code?: string;

  filters: unknown[];
}

export interface INgxViewBuilderTableSavedFiltersEvent {
  tableName: string;

  elementName: string;

  filters: INgxViewBuilderTableSavedFilter[];

  source: 'host' | 'localStorage' | 'dataSource' | 'user';
}

export interface INgxViewBuilderTableSavedFiltersRequestEvent {
  tableName: string;

  elementName: string;

  currentFilters: INgxViewBuilderTableSavedFilter[];
}

export interface INgxViewBuilderTableFiltersEvent {
  tableName: string;

  elementName: string;

  filters: unknown[];

  source: 'host' | 'user' | 'savedFilter';

  savedFilter?: INgxViewBuilderTableSavedFilter | null;
}

export type INgxViewBuilderTableFiltersAppliedEvent = INgxViewBuilderTableFiltersEvent;

export interface INgxViewBuilderTableSavedFilterSaveRequestedEvent {
  tableName: string;

  elementName: string;

  filter: INgxViewBuilderTableSavedFilter;

  currentFilters: INgxViewBuilderTableSavedFilter[];
}

/** Drops a subscription created through one of the element handle's `on*` methods. */
export type NgxViewBuilderUnsubscribe = () => void;

/**
 * One repeater hop on the way to a nested element: which repeater, which of its
 * rows, and the data path of that row.
 *
 * For `el1[1].el6[0].el8` the chain is
 * `[{ name: 'el1', index: 1, dataPath: 'el1[1]' },
 *   { name: 'el6', index: 0, dataPath: 'el1[1].el6[0]' }]`.
 */
export interface INgxViewBuilderRowPathEntry {
  name: string;

  index: number;

  dataPath: string;
}

/**
 * Payload handed to `element(...).onValueChanged()`. Deliberately flat: it is
 * what a host most often wants to log or forward, with the models reachable
 * through `element` / `api` when more is needed.
 */
export interface INgxViewBuilderElementValueEvent {
  name: string | null;

  dataPath: string;

  value: unknown;

  oldValue: unknown;

  trigger?: ValueChangeTrigger;

  /**
   * Row index inside the subscribed element, or the element's own row index when
   * subscribing to something that lives in a row. `indexPath` carries the rest.
   */
  rowIndex: number | null;

  /** Every array index in the data path, outermost first: `el1[1].el6[0].el8` -> `[1, 0]`. */
  indexPath: number[];

  /** The repeater / row chain the change happened in, outermost first. */
  rowPath: INgxViewBuilderRowPathEntry[];

  element: ElementBaseModel | null;

  api: INgxViewBuilderElementApi;
}

export interface INgxViewBuilderElementPropertyEvent {
  name: string | null;

  dataPath: string;

  propertyKey: string;

  value: unknown;

  oldValue: unknown;

  element: ElementBaseModel | null;
}

export interface INgxViewBuilderElementSubscriptionOptions {
  /**
   * Also fire for changes inside the element's own rows (`table1[2].price`).
   * Defaults to true for repeaters and is meaningless for plain inputs.
   */
  includeChildren?: boolean;
}

export interface INgxViewBuilderClearValueOptions {
  /**
   * Also drop the validation errors currently shown on the element. Default true.
   */
  clearErrors?: boolean;
}

/** One row of a dynamicTable / dynamicPanel, addressed by its current index. */
export interface INgxViewBuilderRepeaterRowApi {
  readonly index: number;

  get(): Record<string, unknown> | null;

  set(values: Record<string, unknown>): Promise<boolean>;

  patch(values: Record<string, unknown>): Promise<boolean>;

  remove(): Promise<boolean>;

  /** Handle for one cell of this row, with the full element API on it. */
  cell(columnName: string): INgxViewBuilderElementApi;
}

/**
 * Row level control for `dynamicTable` and `dynamicPanel`. Every mutation writes
 * through DataService, so the rendered element picks it up the same way it picks
 * up a click on its own add / delete controls, and fires the matching
 * `onDynamicTableRow*` / `onDynamicPanelItem*` event.
 */
export interface INgxViewBuilderRepeaterApi {
  readonly supported: boolean;

  count(): number;

  get(): Record<string, unknown>[];

  set(rows: Record<string, unknown>[]): Promise<boolean>;

  /** Appends a row seeded with the columns' `defaultValue`s. Returns its index. */
  add(values?: Record<string, unknown>): Promise<number>;

  insert(index: number, values?: Record<string, unknown>): Promise<number>;

  remove(index: number): Promise<boolean>;

  move(fromIndex: number, toIndex: number): Promise<boolean>;

  clear(): Promise<boolean>;

  at(index: number): INgxViewBuilderRepeaterRowApi;

  /** Every row's handle, in current order. */
  all(): INgxViewBuilderRepeaterRowApi[];
}

/**
 * A repeater column / template element. Property writes land on the column
 * definition *and* on every row model already created from it, which a plain
 * `setElementProperty` on the column cannot do.
 */
export interface INgxViewBuilderElementColumnApi {
  readonly name: string;

  readonly exists: boolean;

  readonly model: ElementBaseModel | null;

  /**
   * The chain of template names this handle stands for, e.g. `['el6', 'el8']`
   * for `element('el1').column('el6').column('el8')`.
   */
  readonly templatePath: string[];

  /**
   * Steps into a nested repeater's own template / columns, as deep as the
   * structure nests: a dynamicPanel inside a dynamicPanel inside a dynamicTable.
   */
  column(columnName: string): INgxViewBuilderElementColumnApi;

  getProperty(propertyKey: string): unknown;

  setProperty(propertyKey: string, value: unknown): boolean;

  setProperties(propertyPatch: Record<string, unknown>): boolean;

  removeProperty(propertyKey: string): boolean;

  resetProperty(propertyKey: string): boolean;

  setOptions(options: unknown): boolean;

  setRequired(required?: boolean): boolean;

  setDisabled(disabled?: boolean): boolean;

  setReadOnly(readOnly?: boolean): boolean;

  setHidden(hidden?: boolean): boolean;

  setLabel(label: string): boolean;

  /**
   * Every live model built from this template, across every ancestor row:
   * for `el1 > el6 > el8` that is `el1[i].el6[j].el8` for all i and j.
   */
  cells(): INgxViewBuilderElementApi[];

  /** Same as `cells()`, named for nested panels where "cell" reads wrong. */
  instances(): INgxViewBuilderElementApi[];

  describe(options?: IDescribeElementOptions): Record<string, unknown> | null;
}

export interface INgxViewBuilderElementApi {
  readonly name: string | null;

  readonly dataPath: string;

  readonly model: ElementBaseModel | null;

  /** False once the element is gone from the structure (deleted, page unloaded). */
  readonly exists: boolean;

  readonly type: string | null;

  getProperty(propertyKey: string): unknown;

  setProperty(propertyKey: string, value: unknown): boolean;

  setProperties(propertyPatch: Record<string, unknown>): boolean;

  /** Deletes the key from the model - the property becomes `undefined`. */
  removeProperty(propertyKey: string): boolean;

  removeProperties(propertyKeys: readonly string[]): boolean;

  /** Puts the key back to the element type's built-in default. */
  resetProperty(propertyKey: string): boolean;

  resetProperties(propertyKeys?: readonly string[]): boolean;

  setLabel(label: string): boolean;

  setRequired(required?: boolean): boolean;

  setDisabled(disabled?: boolean): boolean;

  setReadOnly(readOnly?: boolean): boolean;

  setHidden(hidden?: boolean): boolean;

  setOptions(options: unknown): boolean;

  update(updater: (element: ElementBaseModel) => void): boolean;

  refresh(): boolean;

  getValue(): unknown;

  setValue(value: unknown): Promise<void>;

  /**
   * Removes the value from the data object entirely - the key disappears from
   * `getData()` instead of being left as `null`.
   */
  clearValue(options?: INgxViewBuilderClearValueOptions): boolean;

  /** Back to `defaultValue`, or cleared when the element has none. */
  reset(): Promise<boolean>;

  setErrors(errors: string | readonly string[] | null | undefined): boolean;

  clearErrors(): boolean;

  getErrors(): string[];

  onValueChanged(
    callback: (event: INgxViewBuilderElementValueEvent) => void,
    options?: INgxViewBuilderElementSubscriptionOptions,
  ): NgxViewBuilderUnsubscribe;

  onValueChanging(
    callback: (event: INgxViewBuilderElementValueEvent) => void,
    options?: INgxViewBuilderElementSubscriptionOptions,
  ): NgxViewBuilderUnsubscribe;

  onPropertyChanged(
    callback: (event: INgxViewBuilderElementPropertyEvent) => void,
  ): NgxViewBuilderUnsubscribe;

  /** Row control for `dynamicTable` / `dynamicPanel`; `supported` is false otherwise. */
  readonly rows: INgxViewBuilderRepeaterApi;

  column(columnName: string): INgxViewBuilderElementColumnApi;

  cell(rowIndex: number, columnName: string): INgxViewBuilderElementApi;

  /** Only the properties that actually hold a value - readable in a console log. */
  describe(options?: IDescribeElementOptions): Record<string, unknown> | null;
}

export interface INgxViewBuilderElementDefaultsOptions {
  /** Merge into what is already registered (default) or replace it. */
  merge?: boolean;

  /**
   * Push the new defaults onto elements that already exist, but only where the
   * element still carries the type's built-in default, i.e. nothing the author
   * or the host set explicitly is overwritten. Default true.
   */
  applyToExisting?: boolean;
}

export interface INgxViewBuilderElementDefaultsEvent {
  defaults: INgxViewBuilderElementDefaults;

  changedTypes: string[];
}

export interface IElementValueChangingEvent {
  elementDataPath: string;

  newValue: unknown;

  oldValue: unknown;

  sender?: ElementBaseModel | null;

  trigger?: ValueChangeTrigger;

  element?: ElementBaseModel | null;

  host?: ElementBaseModel | null;

  api?: INgxViewBuilderElementApi;
}

export interface IElementValueChangedEvent {
  elementDataPath: string;

  newValue: unknown;

  oldValue: unknown;

  sender?: ElementBaseModel | null;

  trigger?: ValueChangeTrigger;

  element?: ElementBaseModel | null;

  host?: ElementBaseModel | null;

  api?: INgxViewBuilderElementApi;
}

export interface IElementValidateEvent {
  isValid: boolean;

  issues: INgxViewBuilderValidationIssue[];
}

export interface INgxViewBuilderCustomElementGroup {
  code: string;

  label: string;

  icon?: string;

  order?: number;
}

export interface INgxViewBuilderCustomElementDefinition {
  type: string;

  label: string;

  icon?: string;

  groupCode?: string;

  order?: number;

  component?: Type<any>;

  model?: Type<ElementBaseModel>;

  properties?: Record<string, Record<string, unknown>>;

  aliases?: string[];

  allowInTableHeader?: boolean;

  /**
   * Offers this element in the "Cell element" picker of a table column whose
   * type is `element`, so it can be rendered in every row of that column.
   */
  allowInTableCell?: boolean;
}

export interface INgxViewBuilderSvgIconDirectoryConfig {
  basePath: string;

  names: string[];

  extension?: string;

  prefix?: string;

  overwrite?: boolean;
}

export interface INgxViewBuilderSvgIconDirectoryLoadResult {
  loaded: string[];

  failed: string[];
}

export interface INgxViewBuilderExtensionsConfig {
  elementGroups?: INgxViewBuilderCustomElementGroup[];

  elements?: INgxViewBuilderCustomElementDefinition[];

  builderTabs?: INgxViewBuilderBuilderTabDefinition[];

  propertyPanels?: INgxViewBuilderPropertyPanelDefinition[];

  dataSourceEditorExtensions?: INgxViewBuilderDataSourceEditorExtensionDefinition[];

  triggers?: INgxViewBuilderTriggerDefinition[];

  rules?: INgxViewBuilderRuleDefinition[];

  process?: INgxViewBuilderProcessDefinition;

  fragments?: INgxViewBuilderFragmentDefinition[];

  featurePacks?: INgxViewBuilderFeaturePack[];

  expressionFunctions?: IJexlFunctionRegistration[];

  validatorTypes?: INgxViewBuilderValidatorTypeRegistration[];

  globalProperties?: Record<string, Record<string, unknown>>;

  elementProperties?: Record<string, Record<string, Record<string, unknown>>>;

  runtimeVariables?: IRuntimeVariableDefinition[];

  runtimeVariableContext?: Record<string, unknown>;

  uiDictionaries?: UiDictionaries;

  svgIcons?: Record<string, string>;

  svgIconDirectory?: INgxViewBuilderSvgIconDirectoryConfig;

  svgIconDirectories?: INgxViewBuilderSvgIconDirectoryConfig[];
}

export interface INgxViewBuilderRuntimeVariablesConfig {
  mappings?: IRuntimeVariableDefinition[];

  external?: Record<string, unknown>;

  mergeExternal?: boolean;
}

export interface INgxViewBuilderResolvedLanguage {
  language: string;

  locale: string;
}

export interface INgxViewBuilderLanguageResolveOptions {
  hostLanguageCode?: string | null;

  hostLanguageResolver?: (() => string | null | undefined) | null;

  supportedLanguages?: string[];

  fallbackLanguage?: string;

  applyLocale?: boolean;
}

export interface INgxViewBuilderLanguageSyncOptions extends INgxViewBuilderLanguageResolveOptions {
  watchSystemLanguage?: boolean;

  watchDocumentLanguage?: boolean;

  onResolved?: ((resolved: INgxViewBuilderResolvedLanguage) => void) | null;
}

export interface INgxViewBuilderLanguageSyncHandle {
  refresh: () => string;

  stop: () => void;
}
