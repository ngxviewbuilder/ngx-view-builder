import type { Type } from '@angular/core';
import { HeaderTabEnum } from '../enums/header-tabs.enum';
import type { IElementActionConfig } from './element/element-action.interface';
import type { IJexlFunctionRegistration } from '../services/expression.types';
import type { INgxViewBuilderValidatorTypeRegistration } from '../services/validator.types';
import type { IRuntimeVariableDefinition } from './structure.interface';

export type NgxViewBuilderBuilderTabCode = HeaderTabEnum | string;

export enum NgxViewBuilderBuilderTabRenderModeEnum {
  Standalone = 'standalone',
  Builder = 'builder',
}

export type NgxViewBuilderBuilderTabRenderMode = `${NgxViewBuilderBuilderTabRenderModeEnum}`;

export interface INgxViewBuilderBuilderTabDefinition {
  id: string;
  label: string;
  component?: Type<any>;
  order?: number;
  visible?: boolean;
  builderOnly?: boolean;
  renderMode?: NgxViewBuilderBuilderTabRenderMode;
  allowedElementTypes?: string[];
  allowedGroupCodes?: string[];
  showTemplatesLibrary?: boolean;
  showCopiesLibrary?: boolean;
  showFooter?: boolean;
  showPagesFooterTab?: boolean;
  showDataSourcesFooterTab?: boolean;
  singlePage?: boolean;
  /** Shown next to the tab in the "More" menu: a built-in icon name, or SVG markup. */
  icon?: string;
  /** One line about what the tab is for, shown under its name in the "More" menu. */
  description?: string;
  /**
   * Where the tab sits in the header. `tabs` (the default) shows it next to the built-in
   * tabs while there is room and moves it into the "More" menu when there is not; `menu`
   * keeps it in the menu always, for a tab people open rarely.
   */
  placement?: 'tabs' | 'menu';
}

/**
 * A section a plugin adds to the Properties panel, shown as one more category next to
 * General, Logic, Events and the rest. The component receives the selected element as
 * the `element` input (the live builder model) and its name as `elementName`.
 *
 * What the component edits is its own business: a panel may write into the element, or
 * keep its data outside the view JSON entirely, as the documentation plugin does.
 */
export interface INgxViewBuilderPropertyPanelDefinition {
  id: string;
  label: string;
  /** Material Symbols name shown in front of the label. */
  icon?: string;
  /** Position among the built-in categories, which use 10 to 90. Defaults to 1000 (last). */
  order?: number;
  component: Type<any>;
  /** Element types the panel applies to. Empty or missing means every element. */
  elementTypes?: string[];
}

/**
 * What a data source editor extension may change on the source being edited. `params` is
 * merged into the source's params; a key set to `undefined` is removed.
 */
export interface INgxViewBuilderDataSourceEditorPatch {
  name?: string;
  title?: string;
  /**
   * Switches the source to another type (`rest`, `websocket`, `sse`...). Ignored when the
   * builder does not offer that type. Applied before `params`.
   */
  type?: string;
  params?: Record<string, unknown>;
}

/** Handed to a data source editor extension as its `context` input. */
export interface INgxViewBuilderDataSourceEditorContext {
  /** Writes into the source being edited and refreshes the editor, as a person's edit would. */
  apply(patch: INgxViewBuilderDataSourceEditorPatch): void;
  /** Opens the visual body builder (object creator) on the current request body. */
  openBodyBuilder(): void;
}

/**
 * A component a plugin places in the data source editor, above the request fields. It gets
 * two inputs: `source` (the data source being edited, read only) and `context`.
 */
export interface INgxViewBuilderDataSourceEditorExtensionDefinition {
  id: string;
  /** Row label next to the component, a translation key or plain text. */
  label?: string;
  /** Lower comes first. Defaults to 1000. */
  order?: number;
  component: Type<any>;
  /** Source types the component is shown for, e.g. `['rest']`. Empty or missing means every type. */
  sourceTypes?: string[];
}

export enum NgxViewBuilderAutomationActionTypeEnum {
  Navigate = 'navigate',
  DataSource = 'dataSource',
  Toast = 'toast',
  Dialog = 'dialog',
  SetValue = 'setValue',
  SetElementProperty = 'setElementProperty',
  TransitionProcess = 'transitionProcess',
  SetProcessState = 'setProcessState',
  RefreshRuntimeVariables = 'refreshRuntimeVariables',
}

export type NgxViewBuilderAutomationActionType = `${NgxViewBuilderAutomationActionTypeEnum}`;

export interface INgxViewBuilderAutomationAction extends Omit<IElementActionConfig, 'type'> {
  type?: NgxViewBuilderAutomationActionType;
  targetElement?: string;
  dataPath?: string;
  propertyKey?: string;
  value?: unknown;
  valueExpression?: string;
  processTransitionId?: string;
  processState?: string;
}

export enum NgxViewBuilderTriggerEventEnum {
  BeforeLoad = 'beforeLoad',
  OnLoad = 'onLoad',
  AfterLoad = 'afterLoad',
  ValueChanged = 'valueChanged',
  PageChanged = 'pageChanged',
  DialogClosed = 'dialogClosed',
  Validated = 'validated',
  Completed = 'completed',
  SaveRequested = 'saveRequested',
}

export type NgxViewBuilderTriggerEvent = `${NgxViewBuilderTriggerEventEnum}`;

export interface INgxViewBuilderTriggerDefinition {
  id: string;
  title?: string;
  enabled?: boolean;
  event: NgxViewBuilderTriggerEvent;
  condition?: string;
  watchPaths?: string[];
  targetElement?: string;
  actions?: INgxViewBuilderAutomationAction[];
}

export enum NgxViewBuilderRuleRunModeEnum {
  Init = 'init',
  Change = 'change',
  Manual = 'manual',
  Always = 'always',
}

export type NgxViewBuilderRuleRunMode = `${NgxViewBuilderRuleRunModeEnum}`;

export interface INgxViewBuilderRuleDefinition {
  id: string;
  title?: string;
  enabled?: boolean;
  runMode?: NgxViewBuilderRuleRunMode;
  condition?: string;
  watchPaths?: string[];
  targetElement?: string;
  actions?: INgxViewBuilderAutomationAction[];
  otherwiseActions?: INgxViewBuilderAutomationAction[];
}

export interface INgxViewBuilderProcessTransitionDefinition {
  id: string;
  label?: string;
  from?: string[];
  to: string;
  condition?: string;
  actions?: INgxViewBuilderAutomationAction[];
}

export interface INgxViewBuilderProcessStateDefinition {
  id: string;
  label?: string;
  terminal?: boolean;
  readonly?: boolean;
}

export interface INgxViewBuilderProcessDefinition {
  id: string;
  title?: string;
  dataPath?: string;
  initialState?: string;
  states?: INgxViewBuilderProcessStateDefinition[];
  transitions?: INgxViewBuilderProcessTransitionDefinition[];
}

export interface INgxViewBuilderFragmentDefinition {
  name: string;
  title?: string;
  rows: unknown[];
  elements?: Record<string, Record<string, unknown>>;
}

export type NgxViewBuilderFeaturePackCapability =
  | 'builderTabs'
  | 'propertyPanels'
  | 'dataSourceEditorExtensions'
  | 'elementProperties'
  | 'globalProperties'
  | 'elements'
  | 'elementGroups'
  | 'expressionFunctions'
  | 'triggers'
  | 'rules'
  | 'process'
  | 'fragments'
  | 'runtimeVariables'
  | 'runtimeVariableContext'
  | 'uiDictionaries'
  | 'svgIcons'
  | string;

export interface INgxViewBuilderFeaturePack {
  id: string;
  title?: string;
  capabilities?: NgxViewBuilderFeaturePackCapability[];
  elementGroups?: Array<{
    code: string;
    label: string;
    icon?: string;
    order?: number;
  }>;
  elements?: Array<{
    type: string;
    label: string;
    icon?: string;
    groupCode?: string;
    order?: number;
    component?: Type<any>;
    model?: Type<any>;
    properties?: Record<string, Record<string, unknown>>;
    aliases?: string[];
  }>;
  builderTabs?: INgxViewBuilderBuilderTabDefinition[];
  propertyPanels?: INgxViewBuilderPropertyPanelDefinition[];
  dataSourceEditorExtensions?: INgxViewBuilderDataSourceEditorExtensionDefinition[];
  triggers?: INgxViewBuilderTriggerDefinition[];
  rules?: INgxViewBuilderRuleDefinition[];
  process?: INgxViewBuilderProcessDefinition;
  fragments?: INgxViewBuilderFragmentDefinition[];
  expressionFunctions?: IJexlFunctionRegistration[];
  validatorTypes?: INgxViewBuilderValidatorTypeRegistration[];
  globalProperties?: Record<string, Record<string, unknown>>;
  elementProperties?: Record<string, Record<string, Record<string, unknown>>>;
  runtimeVariables?: IRuntimeVariableDefinition[];
  runtimeVariableContext?: Record<string, unknown>;
  uiDictionaries?: Record<string, Record<string, string>>;
  svgIcons?: Record<string, string>;
}
