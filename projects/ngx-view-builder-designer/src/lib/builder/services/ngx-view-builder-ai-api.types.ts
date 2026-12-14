import type { INgxViewBuilderIconNames } from '@ngxviewbuilder/runtime';
import type {
  IBaseElement,
  IDataSource,
  IRow,
  IRuntimeVariableDefinition,
  IStructure,
} from '@ngxviewbuilder/runtime';
import type { NgxViewBuilderBuilderTabCode } from '@ngxviewbuilder/runtime';
import type { NgxViewBuilderThemeMode } from '@ngxviewbuilder/runtime';
import type { INgxViewBuilderCustomThemeDefinition } from '@ngxviewbuilder/runtime';

/**
 * Contract version of the AI layer. External tooling reads this before it decides
 * which commands it may send, so it only changes when a command shape changes in a
 * way older callers cannot survive.
 */
import type { INgxViewBuilderLintReport } from '@ngxviewbuilder/runtime';
import type { INgxViewBuilderToolSchema, INgxViewBuilderToolSchemaOptions } from '@ngxviewbuilder/runtime';
import type {
  INgxViewBuilderAiAssistAnswer,
  INgxViewBuilderAiAssistRequest,
  INgxViewBuilderAiAssistVerdict,
} from './ngx-view-builder-ai-assist.service';

export const NGX_VIEW_BUILDER_AI_API_VERSION = 1;

/**
 * Bridge protocol version spoken with the MCP server. Separate from the contract
 * version above: the contract can gain commands without the framing changing, and the
 * framing can change without a single command moving.
 */
export const NGX_VIEW_BUILDER_BRIDGE_PROTOCOL_VERSION = 1;

/**
 * Capability the templates feature pack contributes. Declared here because the shared
 * layer has to answer "may I use templates?" without reaching into the builder layer,
 * and the builder constant re-exports this one so there is a single literal.
 */
export const NGX_VIEW_BUILDER_AI_TEMPLATES_CAPABILITY = 'templates';

/**
 * Element types that hold children through `column.rows`. Containment in a structure
 * is expressed by the layout, not by a flag on the element, so the AI layer keeps its
 * own list to reject `parent: 'someTextInput'` instead of silently building a branch
 * nothing will ever render.
 */
export const NGX_VIEW_BUILDER_AI_ROW_CONTAINERS: readonly string[] = [
  'panel',
  'objectPanel',
  'dialog',
  'splitter',
  'dynamicPanel',
  'emptyBlock',
  'messageCard',
  'statsCard',
  'listGrid',
];

/** Element types that hold children per section, through `column.tabRows[key]`. */
export const NGX_VIEW_BUILDER_AI_TAB_CONTAINERS: readonly string[] = [
  'tabs',
  'tabsPro',
  'accordion',
  'progressFlow',
];

/** Validator `type` values the runtime understands. `custom` also needs a `condition`. */
export const NGX_VIEW_BUILDER_AI_VALIDATOR_TYPES: readonly string[] = [
  'required',
  'minlength',
  'maxlength',
  'min',
  'max',
  'pattern',
  'email',
  'strictoptions',
  'custom',
];

/**
 * Action `type` values a trigger or rule may run. Deliberately narrower than element
 * events: there is no submit and no save here, so automation an agent writes can never
 * commit the view on its own.
 */
export const NGX_VIEW_BUILDER_AI_AUTOMATION_ACTION_TYPES: readonly string[] = [
  'navigate',
  'dataSource',
  'toast',
  'dialog',
  'setValue',
  'setElementProperty',
  'transitionProcess',
  'setProcessState',
  'refreshRuntimeVariables',
];

/** Action `type` values accepted inside an element's `events` array. */
export const NGX_VIEW_BUILDER_AI_ACTION_TYPES: readonly string[] = [
  'navigate',
  'dataSource',
  'sendMessage',
  'setValue',
  'setOptions',
  'reloadElements',
  'toast',
  'dialog',
  'validate',
  'submit',
];

export type NgxViewBuilderAiMutationOp =
  | 'addElement'
  | 'insertJson'
  | 'updateElement'
  | 'deleteElement'
  | 'moveElement'
  | 'renameElement'
  | 'duplicateElement'
  | 'addRow'
  | 'deleteRow'
  | 'addPage'
  | 'deletePage'
  | 'renamePage'
  | 'updatePage'
  | 'upsertFragment'
  | 'deleteFragment'
  | 'setProcess'
  | 'setSettings'
  | 'setHeader'
  | 'upsertDataSource'
  | 'deleteDataSource'
  | 'upsertVariable'
  | 'deleteVariable'
  | 'upsertTrigger'
  | 'deleteTrigger'
  | 'upsertRule'
  | 'deleteRule'
  | 'setLocalization'
  | 'upsertTemplate'
  | 'useTemplate'
  | 'replaceStructure';

export type NgxViewBuilderAiActionOp =
  | 'switchTab'
  | 'focusElement'
  | 'setData'
  | 'validate'
  | 'setUiTranslations'
  | 'setLanguage'
  | 'setTheme'
  | 'saveTemplate'
  | 'deleteTemplate'
  | 'saveSidebarGroup'
  | 'deleteSidebarGroup'
  | 'setTableSettings'
  | 'setTableFilters'
  | 'setRuntimeVariableContext'
  | 'reloadDataSource'
  | 'undo'
  | 'redo';

export type NgxViewBuilderAiOp = NgxViewBuilderAiMutationOp | NgxViewBuilderAiActionOp;

/**
 * Where a command puts an element. `parent` empty means the page itself, otherwise it
 * is the name of a container element. `tab` is required only for tab style containers.
 */
export interface INgxViewBuilderAiTarget {
  parent?: string | null;

  page?: string | null;

  tab?: string | null;

  /** Position of the new row. Ignored when `row` targets an existing one. */
  index?: number | null;

  /**
   * Puts the element into this existing row instead of creating a new one, which is how
   * two fields end up side by side. Rows are zero based within the target container.
   */
  row?: number | null;

  /** Position inside `row`. Appends when left out. */
  column?: number | null;
}

export interface INgxViewBuilderAiAddElementCommand extends INgxViewBuilderAiTarget {
  op: 'addElement';

  type: string;

  /** Left out, the next free `elN` name is taken. Supplying it makes the command idempotent. */
  name?: string;

  label?: string;

  properties?: Record<string, unknown>;
}

/**
 * Inserts a whole subtree at once: every element keyed by name, which of them is the
 * root, and the layout underneath it. Same shape the sidebar template library stores,
 * so a saved group can be replayed through this command unchanged.
 */
export interface INgxViewBuilderAiInsertJsonCommand extends INgxViewBuilderAiTarget {
  op: 'insertJson';

  root: string;

  elements: Record<string, Partial<IBaseElement>>;

  rows?: IRow[];

  tabRows?: Record<string, IRow[]>;

  /** Default true. Renames incoming elements when their names already exist. */
  rename?: boolean;
}

export interface INgxViewBuilderAiUpdateElementCommand {
  op: 'updateElement';

  name: string;

  properties: Record<string, unknown>;

  /** Default true. False replaces the element body instead of patching it. */
  merge?: boolean;
}

export interface INgxViewBuilderAiDeleteElementCommand {
  op: 'deleteElement';

  name: string;
}

export interface INgxViewBuilderAiMoveElementCommand extends INgxViewBuilderAiTarget {
  op: 'moveElement';

  name: string;
}

export interface INgxViewBuilderAiRenameElementCommand {
  op: 'renameElement';

  name: string;

  newName: string;
}

export interface INgxViewBuilderAiDuplicateElementCommand extends INgxViewBuilderAiTarget {
  op: 'duplicateElement';

  name: string;

  newName?: string;
}

/** Adds an empty row, which later commands can then fill through `row`. */
export interface INgxViewBuilderAiAddRowCommand extends INgxViewBuilderAiTarget {
  op: 'addRow';
}

export interface INgxViewBuilderAiDeleteRowCommand extends INgxViewBuilderAiTarget {
  op: 'deleteRow';

  /** Default false. True removes the row together with everything still in it. */
  force?: boolean;
}

export interface INgxViewBuilderAiUpdatePageCommand {
  op: 'updatePage';

  name: string;

  properties: Record<string, unknown>;
}

export interface INgxViewBuilderAiUpsertFragmentCommand {
  op: 'upsertFragment';

  fragment: Record<string, unknown> & { id: string };
}

export interface INgxViewBuilderAiDeleteFragmentCommand {
  op: 'deleteFragment';

  id: string;
}

export interface INgxViewBuilderAiSetProcessCommand {
  op: 'setProcess';

  process: Record<string, unknown> | null;

  merge?: boolean;
}

export interface INgxViewBuilderAiAddPageCommand {
  op: 'addPage';

  name: string;

  index?: number | null;
}

export interface INgxViewBuilderAiDeletePageCommand {
  op: 'deletePage';

  name: string;
}

export interface INgxViewBuilderAiRenamePageCommand {
  op: 'renamePage';

  name: string;

  newName: string;
}

export interface INgxViewBuilderAiSetSettingsCommand {
  op: 'setSettings';

  settings: Record<string, unknown>;

  merge?: boolean;
}

export interface INgxViewBuilderAiSetHeaderCommand {
  op: 'setHeader';

  header: Record<string, unknown> | null;

  merge?: boolean;
}

export interface INgxViewBuilderAiUpsertDataSourceCommand {
  op: 'upsertDataSource';

  dataSource: Partial<IDataSource> & { name: string };
}

export interface INgxViewBuilderAiDeleteDataSourceCommand {
  op: 'deleteDataSource';

  name: string;
}

/**
 * Runtime variables live in `settings.variables`. A variable can be a constant, an
 * expression evaluated against the current data, or a value pulled from a data source,
 * which is what `sourceType` selects.
 */
export interface INgxViewBuilderAiUpsertVariableCommand {
  op: 'upsertVariable';

  variable: Partial<IRuntimeVariableDefinition> & { name: string };
}

export interface INgxViewBuilderAiDeleteVariableCommand {
  op: 'deleteVariable';

  name: string;
}

/** Triggers live in `settings.triggers` and run actions when an event fires. */
export interface INgxViewBuilderAiUpsertTriggerCommand {
  op: 'upsertTrigger';

  trigger: Record<string, unknown> & { id: string };
}

export interface INgxViewBuilderAiDeleteTriggerCommand {
  op: 'deleteTrigger';

  id: string;
}

/** Rules live in `settings.rules` and run actions when a condition holds. */
export interface INgxViewBuilderAiUpsertRuleCommand {
  op: 'upsertRule';

  rule: Record<string, unknown> & { id: string };
}

export interface INgxViewBuilderAiDeleteRuleCommand {
  op: 'deleteRule';

  id: string;
}

/**
 * Content translations for the view itself. Keys are structure paths, so the label of an
 * element called `firstName` is keyed `elements.firstName.label`, and the second option of
 * a select is `elements.gender.options[1].label`. The structure keeps the default language
 * text; every other language lives here.
 */
export interface INgxViewBuilderAiSetLocalizationCommand {
  op: 'setLocalization';

  defaultLanguage?: string;

  languages?: string[];

  texts?: Record<string, Record<string, string>>;

  /** Default true. False replaces the whole localization block. */
  merge?: boolean;
}

export interface INgxViewBuilderAiSetLanguageCommand {
  op: 'setLanguage';

  language: string;
}

export interface INgxViewBuilderAiReplaceStructureCommand {
  op: 'replaceStructure';

  structure: IStructure;
}

export interface INgxViewBuilderAiSwitchTabCommand {
  op: 'switchTab';

  tab: NgxViewBuilderBuilderTabCode;
}

export interface INgxViewBuilderAiFocusElementCommand {
  op: 'focusElement';

  name: string;
}

export interface INgxViewBuilderAiSetDataCommand {
  op: 'setData';

  data: Record<string, unknown>;
}

/**
 * Overrides built-in UI strings such as `select.placeholder`, keyed by language then by
 * key. Without this a view written in one language still shows English control text.
 */
export interface INgxViewBuilderAiSetUiTranslationsCommand {
  op: 'setUiTranslations';

  dictionaries: Record<string, Record<string, string>>;

  /** Default true. False replaces the dictionaries instead of merging into them. */
  merge?: boolean;
}

/** Theme mode, CSS variables, custom CSS and stylesheet urls, all optional. */
export interface INgxViewBuilderAiSetThemeCommand {
  op: 'setTheme';

  mode?: NgxViewBuilderThemeMode;

  cssVariables?: Record<string, string>;

  customCss?: string | null;

  customCssUrls?: string[];

  customTheme?: INgxViewBuilderCustomThemeDefinition | null;
}

export interface INgxViewBuilderAiSaveTemplateCommand {
  op: 'saveTemplate';

  template: Record<string, unknown> & { code?: string; name?: string };

  previousCode?: string;
}

export interface INgxViewBuilderAiDeleteTemplateCommand {
  op: 'deleteTemplate';

  code: string;
}

export interface INgxViewBuilderAiSaveSidebarGroupCommand {
  op: 'saveSidebarGroup';

  group: Record<string, unknown>;

  previousCode?: string;
}

export interface INgxViewBuilderAiDeleteSidebarGroupCommand {
  op: 'deleteSidebarGroup';

  code: string;
}

export interface INgxViewBuilderAiSetTableSettingsCommand {
  op: 'setTableSettings';

  table: string;

  settings: unknown[];
}

export interface INgxViewBuilderAiSetTableFiltersCommand {
  op: 'setTableFilters';

  table: string;

  filters: unknown[];
}

export interface INgxViewBuilderAiSetRuntimeVariableContextCommand {
  op: 'setRuntimeVariableContext';

  values: Record<string, unknown>;

  merge?: boolean;
}

export interface INgxViewBuilderAiReloadDataSourceCommand {
  op: 'reloadDataSource';

  name: string;
}

export interface INgxViewBuilderAiUndoCommand {
  op: 'undo';
}

export interface INgxViewBuilderAiRedoCommand {
  op: 'redo';
}

export interface INgxViewBuilderAiValidateCommand {
  op: 'validate';

  data?: Record<string, unknown> | null;

  includeHidden?: boolean;

  includeDisabled?: boolean;
}

/**
 * Writes a template into the view's template store. It lands in the draft rather than
 * going straight to the host library, so a later command in the same batch can already
 * reference it by name. The host still hears about it: the saved event is fired once the
 * batch commits.
 */
export interface INgxViewBuilderAiUpsertTemplateCommand {
  op: 'upsertTemplate';

  /** The name later commands reference. Reusing one replaces that template. */
  name: string;

  /** Template markup. Field slots are written as `row[0]`, `item[1]` and so on. */
  content: string;

  css?: string;

  title?: string;

  description?: string;

  tags?: string[];
}

/**
 * Points an element at a template from the library. Which property carries the reference
 * differs per element type (`cardTemplateName` on listGrid, `htmlTemplateName` on
 * customHtml), so the command resolves it instead of making the caller know the mapping.
 */
export interface INgxViewBuilderAiUseTemplateCommand {
  op: 'useTemplate';

  /** Element that renders the template. */
  name: string;

  /** Template name from describeTemplates(). Empty clears the reference. */
  template: string;

  /** Targets one table column instead of the element itself. */
  column?: string;

  /** Explicit `*TemplateName` key, for an element exposing more than one slot. */
  property?: string;

  /** Slot to data path, e.g. `{ "0": "firstName", "1": "email" }`. */
  fieldMap?: Record<string, string>;
}

export type INgxViewBuilderAiCommand =
  | INgxViewBuilderAiUpsertTemplateCommand
  | INgxViewBuilderAiUseTemplateCommand
  | INgxViewBuilderAiAddElementCommand
  | INgxViewBuilderAiInsertJsonCommand
  | INgxViewBuilderAiUpdateElementCommand
  | INgxViewBuilderAiDeleteElementCommand
  | INgxViewBuilderAiMoveElementCommand
  | INgxViewBuilderAiRenameElementCommand
  | INgxViewBuilderAiDuplicateElementCommand
  | INgxViewBuilderAiAddPageCommand
  | INgxViewBuilderAiDeletePageCommand
  | INgxViewBuilderAiRenamePageCommand
  | INgxViewBuilderAiSetSettingsCommand
  | INgxViewBuilderAiSetHeaderCommand
  | INgxViewBuilderAiUpsertDataSourceCommand
  | INgxViewBuilderAiDeleteDataSourceCommand
  | INgxViewBuilderAiUpsertVariableCommand
  | INgxViewBuilderAiDeleteVariableCommand
  | INgxViewBuilderAiUpsertTriggerCommand
  | INgxViewBuilderAiDeleteTriggerCommand
  | INgxViewBuilderAiUpsertRuleCommand
  | INgxViewBuilderAiDeleteRuleCommand
  | INgxViewBuilderAiSetLocalizationCommand
  | INgxViewBuilderAiSetLanguageCommand
  | INgxViewBuilderAiReplaceStructureCommand
  | INgxViewBuilderAiSwitchTabCommand
  | INgxViewBuilderAiFocusElementCommand
  | INgxViewBuilderAiAddRowCommand
  | INgxViewBuilderAiDeleteRowCommand
  | INgxViewBuilderAiUpdatePageCommand
  | INgxViewBuilderAiUpsertFragmentCommand
  | INgxViewBuilderAiDeleteFragmentCommand
  | INgxViewBuilderAiSetProcessCommand
  | INgxViewBuilderAiSetDataCommand
  | INgxViewBuilderAiSetUiTranslationsCommand
  | INgxViewBuilderAiSetThemeCommand
  | INgxViewBuilderAiSaveTemplateCommand
  | INgxViewBuilderAiDeleteTemplateCommand
  | INgxViewBuilderAiSaveSidebarGroupCommand
  | INgxViewBuilderAiDeleteSidebarGroupCommand
  | INgxViewBuilderAiSetTableSettingsCommand
  | INgxViewBuilderAiSetTableFiltersCommand
  | INgxViewBuilderAiSetRuntimeVariableContextCommand
  | INgxViewBuilderAiReloadDataSourceCommand
  | INgxViewBuilderAiUndoCommand
  | INgxViewBuilderAiRedoCommand
  | INgxViewBuilderAiValidateCommand;

export interface INgxViewBuilderAiExecuteOptions {
  /** Runs every check and reports what would change, then throws the draft away. */
  dryRun?: boolean;

  returnStructure?: boolean;

  returnTree?: boolean;

  /**
   * Names one build that spans several batches, e.g. "build-contact-form". Consecutive
   * batches with the same group, with no edit by the person in between, fold into one
   * undo step, so a view built section by section still undoes in one go.
   */
  group?: string;
}

export type NgxViewBuilderAiErrorCode =
  | 'apiClosed'
  | 'noStructure'
  | 'badCommand'
  | 'unknownOp'
  | 'unknownElement'
  | 'unknownPage'
  | 'unknownType'
  | 'unknownProperty'
  | 'notAContainer'
  | 'missingTab'
  | 'nameTaken'
  | 'invalidName'
  | 'cycle'
  | 'invalidStructure'
  /** The command needs a feature pack this builder does not have registered. */
  | 'capabilityMissing'
  | 'unknownTemplate'
  /** An expression that cannot work as written, e.g. an object literal in braces. */
  | 'badExpression'
  | 'actionFailed';

export interface INgxViewBuilderAiError {
  /** Position of the failing command in the batch. */
  index: number;

  op?: string;

  code: NgxViewBuilderAiErrorCode;

  path?: string;

  message: string;

  /** Concrete way out. This is what lets a model fix itself in one retry. */
  hint?: string;
}

export interface INgxViewBuilderAiValidationIssue {
  elementName: string;

  dataPath: string;

  errors: string[];
}

export interface INgxViewBuilderAiResult {
  ok: boolean;

  version: number;

  dryRun: boolean;

  /** Number of mutation commands folded into the draft. Zero on any failure. */
  applied: number;

  /** Element and page names the batch touched. */
  changed: string[];

  errors: INgxViewBuilderAiError[];

  warnings: string[];

  /** Filled by `validate` commands, in the order they ran. */
  validation?: { isValid: boolean; issues: INgxViewBuilderAiValidationIssue[] }[];

  structure?: IStructure;

  tree?: INgxViewBuilderAiTree;
}

export interface INgxViewBuilderAiTreeNode {
  name: string;

  /**
   * Set for a child of a dynamic or object panel: the dotted path every command takes for it
   * (`billing.city`), since its name only has to be unique inside that panel.
   */
  path?: string;

  type: string;

  label?: string;

  /** Section key when this node sits inside a tab style container. */
  tab?: string;

  children?: INgxViewBuilderAiTreeNode[];
}

export interface INgxViewBuilderAiTreePage {
  name: string;

  index: number;

  children: INgxViewBuilderAiTreeNode[];
}

export interface INgxViewBuilderAiTree {
  pages: INgxViewBuilderAiTreePage[];

  /** Elements defined in the structure but not referenced by any layout. */
  orphans: string[];

  elementCount: number;
}

export interface INgxViewBuilderAiPropertyDescriptor {
  key: string;

  type: string;

  label?: string;

  category?: string;

  hint?: string;

  default?: unknown;

  choices?: { label: string; value: unknown }[];
}

export interface INgxViewBuilderAiElementTypeDescriptor {
  type: string;

  label: string;

  group?: string;

  /** 'rows', 'tabRows' or null when the type cannot hold children. */
  container: 'rows' | 'tabRows' | null;

  properties: INgxViewBuilderAiPropertyDescriptor[];
}

export interface INgxViewBuilderAiCommandDoc {
  op: NgxViewBuilderAiOp;

  kind: 'mutation' | 'action';

  summary: string;

  params: Record<string, string>;

  example: Record<string, unknown>;
}

export interface INgxViewBuilderAiTemplateDescriptor {
  name: string;

  title?: string;

  description?: string;

  /** Field slots the markup reads, as they appear in `row[0]` / `item[1]`. */
  slots: string[];

  hasCss: boolean;

  /** First part of the markup, enough to tell two templates apart without the full body. */
  contentPreview: string;
}

/** Which element property carries a template reference, per element type. */
export interface INgxViewBuilderAiTemplateHost {
  type: string;

  /** The `*TemplateName` property key. */
  property: string;

  /** The paired slot-to-path map key. */
  fieldMap: string;
}

export interface INgxViewBuilderAiTemplateCatalog {
  /** True when the templates feature pack is registered in this builder. */
  available: boolean;

  capability: string;

  /** Why templates cannot be used, when they cannot. */
  reason?: string;

  hosts: INgxViewBuilderAiTemplateHost[];

  templates: INgxViewBuilderAiTemplateDescriptor[];
}

export interface INgxViewBuilderAiFeaturePack {
  id: string;

  title: string;

  capabilities: string[];
}

export interface INgxViewBuilderAiHelp {
  version: number;

  available: boolean;

  /** Why the API refuses to run, when it does. */
  reason?: string;

  methods: string[];

  notes: string[];

  /**
   * How to decide what to build, as opposed to how to call the API. Kept apart from
   * `notes` so a host can put these in a system prompt without the call mechanics.
   */
  guidelines: string[];

  /** Capabilities the registered feature packs contribute, such as `templates`. */
  capabilities: string[];

  /** The icon names `icon` and `iconName` accept: built in, and registered by the host. */
  icons: INgxViewBuilderIconNames;

  featurePacks: INgxViewBuilderAiFeaturePack[];

  /** Plugins with data of their own, read through readPlugin() and changed through executePlugin(). */
  plugins: INgxViewBuilderAiPluginSummary[];

  tabs: string[];

  commands: INgxViewBuilderAiCommandDoc[];
}

export interface INgxViewBuilderAiAuditEntry {
  timestamp: number;

  ops: string[];

  ok: boolean;

  dryRun: boolean;

  applied: number;

  changed: string[];

  errorCount: number;

  warningCount: number;
}

/** Shape registered on `window` when the builder is on screen. */
/**
 * Everything the AI layer exposes, as one object of plain functions.
 *
 * Every method takes and returns JSON, so the surface survives a trip through a
 * websocket without anything Angular shaped leaking out. The MCP bridge is the only
 * caller in the library, and it reaches these by name.
 */
export interface INgxViewBuilderAiSelection {
  name: string;

  /** The reference commands take: the name, or `billing.city` inside a dynamic/object panel. */
  path: string;

  type: string;

  label?: string;
}

export interface INgxViewBuilderAiSurface {
  version: number;

  available(): boolean;

  help(): INgxViewBuilderAiHelp;

  /**
   * The whole contract as one prompt-ready block. An agent that is told to "build this
   * through the AI API" reads this first and then starts issuing commands, instead of
   * describing the JSON it would have written.
   */
  getSystemInstructions(): string;

  describeElementTypes(type?: string): INgxViewBuilderAiElementTypeDescriptor[];

  /** The template library plus which element types can host a template. */
  describeTemplates(name?: string): INgxViewBuilderAiTemplateCatalog;

  getTree(): INgxViewBuilderAiTree | null;

  getStructure(): IStructure | null;

  /** One element body as plain JSON, or null when the name is unknown. */
  getElement(name: string): IBaseElement | null;

  getElementProperty(name: string, propertyKey: string): unknown;

  getData(): Record<string, unknown>;

  /**
   * The element the person has selected in the designer, or null. Lets an agent act on
   * "this field" without asking which one.
   */
  getSelection(): INgxViewBuilderAiSelection | null;

  /** Every execute() call this session, newest last. Capped, so it cannot grow forever. */
  getAuditLog(): INgxViewBuilderAiAuditEntry[];

  execute(
    commands: INgxViewBuilderAiCommand | INgxViewBuilderAiCommand[],
    options?: INgxViewBuilderAiExecuteOptions,
  ): Promise<INgxViewBuilderAiResult>;

  /** The plugins that answer AI clients, with what each can read and do. */
  listPlugins(): INgxViewBuilderAiPluginSummary[];

  /** What one plugin knows, narrowed by an optional query the plugin describes. */
  readPlugin(id: string, query?: Record<string, unknown>): Promise<unknown>;

  /** Runs one plugin command, such as writing an element description. */
  executePlugin(id: string, command: string, args?: Record<string, unknown>): Promise<unknown>;

  /**
   * Checks the whole view for what loads but is wrong: missing elements, expressions that
   * do not compile or read unknown fields, unlabelled inputs, broken data source links.
   */
  validate(): INgxViewBuilderLintReport;

  /** A JSON Schema of the view format, built from this builder's element catalog. */
  getJsonSchema(): Record<string, unknown>;

  /** The open view as an AI tool definition (what runtime.api.toToolSchema() returns). */
  getToolSchema(options?: INgxViewBuilderToolSchemaOptions): INgxViewBuilderToolSchema;

  /** Requests the person sent from the builder that still wait for an answer. */
  getAssistRequests(): INgxViewBuilderAiAssistRequest[];

  /** Answers one request. The verdict says whether the builder took it, and why not. */
  answerAssist(id: string, answer: INgxViewBuilderAiAssistAnswer): INgxViewBuilderAiAssistVerdict;

  /** A PNG of the view as the Preview renders it, at a device width. */
  screenshot(options?: INgxViewBuilderAiScreenshotOptions): Promise<INgxViewBuilderAiScreenshot>;

  /** Fills in, clicks and validates in the Preview, then reports what every field looks like. */
  previewInteract(
    steps: INgxViewBuilderAiPreviewStep[],
    options?: INgxViewBuilderAiPreviewOptions,
  ): Promise<INgxViewBuilderAiPreviewRun>;
}

export type NgxViewBuilderAiDevice = 'desktop' | 'tablet' | 'mobile';

/**
 * What a builder adapter adds so an AI can look at and try the Preview. The designer's
 * adapter implements it; a builder without it answers that it cannot.
 */
export interface INgxViewBuilderAiPreviewAdapter {
  /** A PNG of the Preview, for an AI checking its own layout. */
  capturePreview?(options: INgxViewBuilderAiScreenshotOptions): Promise<INgxViewBuilderAiScreenshot>;
  /** Runs steps against the Preview and reports the fields; see previewInteract. */
  runPreview?(steps: INgxViewBuilderAiPreviewStep[], options: INgxViewBuilderAiPreviewOptions): Promise<INgxViewBuilderAiPreviewRun>;
}


export interface INgxViewBuilderAiScreenshotOptions {
  device?: NgxViewBuilderAiDevice;

  /** Page name or index; the current page when left out. */
  page?: string | number;
}

export interface INgxViewBuilderAiScreenshot {
  mimeType: 'image/png';

  /** Base64, no data: prefix. */
  data: string;

  width: number;

  height: number;

  device: NgxViewBuilderAiDevice;

  page: string | null;

  /** What the picture leaves out (fonts, cross-origin images), so a model does not misread it. */
  note?: string;
}

/**
 * One step of a Preview run. Exactly one of the keys per step: `set` writes values by
 * data path, `click` presses a button by element name, `page` goes to a page, `validate`
 * runs the form's validation, `wait` pauses for that many ms (async rules, data sources).
 */
export interface INgxViewBuilderAiPreviewStep {
  set?: Record<string, unknown>;

  click?: string;

  page?: string | number;

  validate?: boolean;

  wait?: number;
}

export interface INgxViewBuilderAiPreviewOptions {
  /** Start from an empty form (default true), so earlier runs do not leak into this one. */
  reset?: boolean;

  /** Go back to the tab the person was on when done (default true). */
  restoreTab?: boolean;

  /** Only report these fields; all on the current page when left out. */
  fields?: string[];
}

export interface INgxViewBuilderAiPreviewFieldState {
  name: string;

  path: string;

  type: string;

  visible: boolean;

  required: boolean;

  disabled: boolean;

  readOnly: boolean;

  hasValue: boolean;

  /**
   * Only for fields the run wrote and computed fields. Other values stay in the
   * browser: the Preview can hold data from live sources.
   */
  value?: unknown;

  errors?: string[];
}

export interface INgxViewBuilderAiPreviewRun {
  ok: boolean;

  steps: { index: number; ok: boolean; error?: string }[];

  page: string | null;

  fields: INgxViewBuilderAiPreviewFieldState[];

  validation?: { isValid: boolean; issues: { field: string; errors: string[] }[] };
}

/**
 * One command a plugin offers to AI clients. Plugin commands change the plugin's own
 * data (documentation text, for one), never the view: the view only changes through
 * execute().
 */
export interface INgxViewBuilderAiPluginCommand {
  name: string;

  description: string;

  /** Each argument in plain words, keyed by its name. */
  params?: Record<string, string>;

  example?: Record<string, unknown>;

  run(args: Record<string, unknown>): unknown | Promise<unknown>;
}

/**
 * A plugin that AI clients can see over MCP. Registered by the plugin itself while its
 * builder part is loaded, through NgxViewBuilderAiPluginRegistryService.
 */
export interface INgxViewBuilderAiPlugin {
  id: string;

  title: string;

  /** What the plugin is for, written for the model that reads it. */
  description: string;

  /** The query keys readPlugin() accepts, in plain words. */
  query?: Record<string, string>;

  /** False when the plugin cannot answer right now. */
  available?(): boolean;

  /** Why available() is false, said so the model can pass it on to the person. */
  unavailableReason?(): string;

  read(query: Record<string, unknown>): unknown | Promise<unknown>;

  commands?: INgxViewBuilderAiPluginCommand[];
}

export interface INgxViewBuilderAiPluginSummary {
  id: string;

  title: string;

  description: string;

  available: boolean;

  unavailableReason?: string;

  query: Record<string, string>;

  commands: Array<Omit<INgxViewBuilderAiPluginCommand, 'run'>>;
}
