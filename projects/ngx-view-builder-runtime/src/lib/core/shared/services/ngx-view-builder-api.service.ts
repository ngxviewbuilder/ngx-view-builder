import {
  DestroyRef,
  EnvironmentInjector,
  InjectionToken,
  Injectable,
  Injector,
  createEnvironmentInjector,
  inject,
} from '@angular/core';

import { firstValueFrom } from 'rxjs';
import { get, has, isEqual, set, unset } from 'lodash-es';

import { HeaderTabEnum } from '../enums/header-tabs.enum';

import { EventEmitter } from '../events/event-emitter';

import { ElementGroup } from '../interfaces/element-group.interface';

import { IElementRef } from '../interfaces/element-ref.interface';

import { PropertyModel } from '../models/property.model';

import { IValueChangedEvent, IValueChangingEvent } from '../interfaces/event.interface';

import {
  IElementDataSource,
  IDataSource,
  IRuntimeVariableDefinition,
  IStructure,
  ITemplateDefinition,
  NgxViewBuilderThemeMode,
} from '../interfaces/structure.interface';

import { ElementBaseModel } from '../models/structure/element-base.model';

import { DataService } from './data.service';

import { DataSourceService } from './data-source.service';

import { ExpressionService } from './expression.service';
import type { IJexlFunctionRegistration } from './expression.types';
import type {
  INgxViewBuilderValidatorTypeDescriptor,
  INgxViewBuilderValidatorTypeRegistration,
} from './validator.types';

import {
  INgxViewBuilderContentTranslationKey,
  LocalizationService,
} from './localization.service';

import { RendererService } from './renderer.service';
import { PreviewRendererService } from './preview-renderer.service';
import { StructureMigrationService } from './structure-migration.service';

import { UiDictionaries, UiTranslationService } from './ui-translation.service';

import { EventService } from './event.service';

import { createUuid } from '../utils/create-uuid';
import { cloneValue } from '../utils/value-utils';
import { describeElementModel, IDescribeElementOptions } from '../utils/describe-element';

import { ModelService } from './model.service';
import {
  ElementDefaultsService,
  INgxViewBuilderElementDefaults,
  NGX_VIEW_BUILDER_ANY_ELEMENT_TYPE,
} from './element-defaults.service';

import { TemplateEngineService } from './template-engine.service';

import { StructureService } from './structure.service';

import { ValidatorService } from './validator.service';

import { IconSvgService } from './icon-svg.service';

import { RuntimeVariablesService } from './runtime-variables.service';

import { RuntimeToastService } from './runtime-toast.service';
import { ApplicationLocaleService } from './application-locale.service';

import { resolveThemeVariables } from '../constants/theme-variables';

import { RuntimeComponentRegistryService } from '../../runtime/registries/runtime-component-registry.service';
import {
  ITableCellElementType,
  TableCellElementRegistryService,
} from '../registries/table-cell-element-registry.service';
import { INgxViewBuilderBuilderAdapter } from '../interfaces/ngx-view-builder-builder-adapter.interface';
import {
  INgxViewBuilderBuilderTabDefinition,
  INgxViewBuilderFeaturePack,
  INgxViewBuilderFragmentDefinition,
  INgxViewBuilderProcessDefinition,
  INgxViewBuilderRuleDefinition,
  INgxViewBuilderTriggerDefinition,
  NgxViewBuilderBuilderTabCode,
} from '../interfaces/ngx-view-builder-platform.interface';

import { BuilderTabRegistryService } from '../registries/builder-tab-registry.service';
import { PropertyPanelRegistryService } from '../registries/property-panel-registry.service';
import { DataSourceEditorExtensionRegistryService } from '../registries/data-source-editor-extension-registry.service';
import { NgxViewBuilderFragmentService } from './ngx-view-builder-fragment.service';

import { NgxViewBuilderProcessService } from './ngx-view-builder-process.service';

import { NgxViewBuilderRulesEngineService } from './ngx-view-builder-rules-engine.service';

import { NgxViewBuilderTriggerEngineService } from './ngx-view-builder-trigger-engine.service';

import { FeaturePackRegistryService } from '../registries/feature-pack-registry.service';
import {
  INgxViewBuilderProjectLayer,
  INgxViewBuilderProjectLayerContext,
  NGX_VIEW_BUILDER_PROJECT_LAYER,
} from './ngx-view-builder-project-layer.types';
export {
  NgxViewBuilderDialogCloseReasonEnum,
  NgxViewBuilderExecutionReasonEnum,
  NgxViewBuilderRenderPhaseEnum,
  NgxViewBuilderRuleExecutedBranchEnum,
  NgxViewBuilderSaveRequestedSourceEnum,
  NgxViewBuilderTableSettingsSourceEnum,
} from './ngx-view-builder-api.types';
export type {
  IElementValidateEvent,
  IElementValueChangedEvent,
  IElementValueChangingEvent,
  NgxViewBuilderDialogCloseReason,
  NgxViewBuilderExecutionReason,
  NgxViewBuilderRenderPhase,
  NgxViewBuilderRuleExecutedBranch,
  NgxViewBuilderSaveRequestedSource,
  NgxViewBuilderTableSettingsSource,
  INgxViewBuilderAccordionItemToggledEvent,
  INgxViewBuilderAiAssistantConfig,
  INgxViewBuilderAiAssistantConfigEvent,
  INgxViewBuilderCompleteEvent,
  INgxViewBuilderCssVariablesEvent,
  INgxViewBuilderCurrentPageEvent,
  INgxViewBuilderCustomCssEvent,
  INgxViewBuilderCustomCssUrlsEvent,
  INgxViewBuilderCustomElementDefinition,
  INgxViewBuilderCustomElementGroup,
  INgxViewBuilderCustomThemeDefinition,
  INgxViewBuilderCustomThemeEvent,
  INgxViewBuilderDataSourceLoadFailedEvent,
  INgxViewBuilderDataSourceLoadedEvent,
  INgxViewBuilderDataSourceLoadingEvent,
  INgxViewBuilderDataSourceReloadedEvent,
  INgxViewBuilderDataSourceTypeSettings,
  INgxViewBuilderDataSourceTypeSettingsEvent,
  INgxViewBuilderWebsocketConnection,
  INgxViewBuilderWebsocketConnectionContext,
  NgxViewBuilderWebsocketAuthorizer,
  NgxViewBuilderEventStreamAuthorizer,
  INgxViewBuilderEventStreamConnection,
  INgxViewBuilderEventStreamConnectionContext,
  INgxViewBuilderDialogClosedEvent,
  INgxViewBuilderElementApi,
  INgxViewBuilderElementColumnApi,
  INgxViewBuilderElementDefaultsEvent,
  INgxViewBuilderElementDefaultsOptions,
  INgxViewBuilderElementLookupResult,
  INgxViewBuilderElementPropertyChangedEvent,
  INgxViewBuilderElementPropertyChangingEvent,
  INgxViewBuilderElementPropertyEvent,
  INgxViewBuilderElementSubscriptionOptions,
  INgxViewBuilderElementTabChangedEvent,
  INgxViewBuilderElementValueEvent,
  INgxViewBuilderClearValueOptions,
  INgxViewBuilderRepeaterApi,
  INgxViewBuilderRepeaterRowApi,
  INgxViewBuilderRowPathEntry,
  NgxViewBuilderUnsubscribe,
  INgxViewBuilderExtensionsConfig,
  INgxViewBuilderFileUploadFilesEvent,
  INgxViewBuilderLanguageEvent,
  INgxViewBuilderLanguageResolveOptions,
  INgxViewBuilderLanguageSyncHandle,
  INgxViewBuilderLanguageSyncOptions,
  INgxViewBuilderRenderEvent,
  INgxViewBuilderRepeaterRowEvent,
  INgxViewBuilderResolvedLanguage,
  INgxViewBuilderRuleEvaluatedEvent,
  INgxViewBuilderRuleEvaluatingEvent,
  INgxViewBuilderRuntimeVariablesConfig,
  INgxViewBuilderSaveRequestedEvent,
  INgxViewBuilderSidebarGroupDeletedEvent,
  INgxViewBuilderSidebarGroupDefinition,
  INgxViewBuilderSidebarGroupInput,
  INgxViewBuilderSidebarGroupsLoadedEvent,
  INgxViewBuilderSidebarGroupSavedEvent,
  INgxViewBuilderSidebarLibraryItem,
  INgxViewBuilderSidebarTemplateSavedEvent,
  INgxViewBuilderTemplateDeletedEvent,
  INgxViewBuilderTemplateDefinition,
  INgxViewBuilderTemplateInput,
  INgxViewBuilderTemplateSavedEvent,
  INgxViewBuilderTemplatesLoadedEvent,
  INgxViewBuilderStructureEvent,
  INgxViewBuilderTabEvent,
  INgxViewBuilderTableColumnSetting,
  INgxViewBuilderTableFiltersAppliedEvent,
  INgxViewBuilderTableFiltersEvent,
  INgxViewBuilderTableSavedFilter,
  INgxViewBuilderTableSavedFilterSaveRequestedEvent,
  INgxViewBuilderTableSavedFiltersEvent,
  INgxViewBuilderTableSavedFiltersRequestEvent,
  INgxViewBuilderTableSettingsAppliedEvent,
  INgxViewBuilderTableSettingsEvent,
  INgxViewBuilderTableSettingsSaveRequestedEvent,
  INgxViewBuilderTableSettingsRequestEvent,
  INgxViewBuilderThemeModeEvent,
  INgxViewBuilderToastPayload,
  INgxViewBuilderTriggerHandledEvent,
  INgxViewBuilderTriggerHandlingEvent,
  INgxViewBuilderValidateDataOptions,
  INgxViewBuilderValidationEvent,
  INgxViewBuilderValidationIssue,
  INgxViewBuilderSvgIconDirectoryConfig,
  INgxViewBuilderSvgIconDirectoryLoadResult,
} from './ngx-view-builder-api.types';
export type {
  INgxViewBuilderProjectLayer,
  INgxViewBuilderProjectLayerContext,
  NgxViewBuilderProjectLayerExtensionsFactory,
} from './ngx-view-builder-project-layer.types';
import {
  buildViewToolSchema,
  type INgxViewBuilderToolSchema,
  type INgxViewBuilderToolSchemaOptions,
} from '../utils/view-tool-schema';
import type { INgxViewBuilderToolInputResult, INgxViewBuilderWebMcpModelContext } from './ngx-view-builder-api.types';
import type {
  IElementValidateEvent,
  IElementValueChangedEvent,
  IElementValueChangingEvent,
  NgxViewBuilderDialogCloseReason,
  NgxViewBuilderRenderPhase,
  NgxViewBuilderSaveRequestedSource,
  INgxViewBuilderAccordionItemToggledEvent,
  INgxViewBuilderAiAssistantConfig,
  INgxViewBuilderAiAssistantConfigEvent,
  INgxViewBuilderCompleteEvent,
  INgxViewBuilderCssVariablesEvent,
  INgxViewBuilderCurrentPageEvent,
  INgxViewBuilderCustomCssEvent,
  INgxViewBuilderCustomCssUrlsEvent,
  INgxViewBuilderCustomElementDefinition,
  INgxViewBuilderCustomElementGroup,
  INgxViewBuilderCustomThemeDefinition,
  INgxViewBuilderCustomThemeEvent,
  INgxViewBuilderDataSourceLoadFailedEvent,
  INgxViewBuilderDataSourceLoadedEvent,
  INgxViewBuilderDataSourceLoadingEvent,
  INgxViewBuilderDataSourceReloadedEvent,
  INgxViewBuilderDataSourceTypeSettings,
  INgxViewBuilderDataSourceTypeSettingsEvent,
  INgxViewBuilderWebsocketConnection,
  INgxViewBuilderWebsocketConnectionContext,
  NgxViewBuilderWebsocketAuthorizer,
  NgxViewBuilderEventStreamAuthorizer,
  INgxViewBuilderDialogClosedEvent,
  INgxViewBuilderElementApi,
  INgxViewBuilderElementColumnApi,
  INgxViewBuilderElementDefaultsEvent,
  INgxViewBuilderElementDefaultsOptions,
  INgxViewBuilderElementLookupResult,
  INgxViewBuilderElementPropertyChangedEvent,
  INgxViewBuilderElementPropertyChangingEvent,
  INgxViewBuilderElementPropertyEvent,
  INgxViewBuilderElementSubscriptionOptions,
  INgxViewBuilderElementTabChangedEvent,
  INgxViewBuilderElementValueEvent,
  INgxViewBuilderClearValueOptions,
  INgxViewBuilderRepeaterApi,
  INgxViewBuilderRepeaterRowApi,
  INgxViewBuilderRowPathEntry,
  NgxViewBuilderUnsubscribe,
  INgxViewBuilderExtensionsConfig,
  INgxViewBuilderFileUploadFilesEvent,
  INgxViewBuilderLanguageEvent,
  INgxViewBuilderLanguageResolveOptions,
  INgxViewBuilderLanguageSyncHandle,
  INgxViewBuilderLanguageSyncOptions,
  INgxViewBuilderRenderEvent,
  INgxViewBuilderRepeaterRowEvent,
  INgxViewBuilderResolvedLanguage,
  INgxViewBuilderRuleEvaluatedEvent,
  INgxViewBuilderRuleEvaluatingEvent,
  INgxViewBuilderRuntimeVariablesConfig,
  INgxViewBuilderSaveRequestedEvent,
  INgxViewBuilderSidebarGroupDeletedEvent,
  INgxViewBuilderSidebarGroupDefinition,
  INgxViewBuilderSidebarGroupInput,
  INgxViewBuilderSidebarGroupsLoadedEvent,
  INgxViewBuilderSidebarGroupSavedEvent,
  INgxViewBuilderSidebarLibraryItem,
  INgxViewBuilderSidebarTemplateSavedEvent,
  INgxViewBuilderTemplateDeletedEvent,
  INgxViewBuilderTemplateDefinition,
  INgxViewBuilderTemplateInput,
  INgxViewBuilderTemplateSavedEvent,
  INgxViewBuilderTemplatesLoadedEvent,
  INgxViewBuilderStructureEvent,
  INgxViewBuilderTabEvent,
  INgxViewBuilderTableColumnSetting,
  INgxViewBuilderTableFiltersAppliedEvent,
  INgxViewBuilderTableFiltersEvent,
  INgxViewBuilderTableSavedFilter,
  INgxViewBuilderTableSavedFilterSaveRequestedEvent,
  INgxViewBuilderTableSavedFiltersEvent,
  INgxViewBuilderTableSavedFiltersRequestEvent,
  INgxViewBuilderTableSettingsAppliedEvent,
  INgxViewBuilderTableSettingsEvent,
  INgxViewBuilderTableSettingsSaveRequestedEvent,
  INgxViewBuilderTableSettingsRequestEvent,
  INgxViewBuilderThemeModeEvent,
  INgxViewBuilderToastPayload,
  INgxViewBuilderTriggerHandledEvent,
  INgxViewBuilderTriggerHandlingEvent,
  INgxViewBuilderValidateDataOptions,
  INgxViewBuilderValidationEvent,
  INgxViewBuilderValidationIssue,
  INgxViewBuilderSvgIconDirectoryConfig,
  INgxViewBuilderSvgIconDirectoryLoadResult,
} from './ngx-view-builder-api.types';

const DEFAULT_CUSTOM_GROUP_CODE = 'customElements';

const DEFAULT_CUSTOM_GROUP_LABEL = 'Custom elements';

/**
 * Identity and wiring keys `resetProperties()` must never touch: resetting them
 * would detach the model from the structure it belongs to.
 */
const PROTECTED_ELEMENT_PROPERTY_KEYS = new Set<string>([
  'name',
  'type',
  'dataPath',
  'schemaPath',
  'parentElement',
  'parentName',
  'parentPath',
  'parentType',
  'uuid',
  'value',
]);

const REPEATER_ELEMENT_TYPES = new Set<string>(['dynamicTable', 'dynamicPanel']);

/** Marks the short-lived instance validateData(structure, data) runs in. */
const NGX_VIEW_BUILDER_VALIDATION_SANDBOX = new InjectionToken<boolean>(
  'NGX_VIEW_BUILDER_VALIDATION_SANDBOX',
);

/** Root registrations every runtime view and <nvb-scope> inherits, including later ones. */
const INHERITED_API_METHODS = [
  'registerExtensions',
  'registerExtensionsAsync',
  'registerExpressionFunctions',
  'registerExpressionFunction',
  'registerValidatorTypes',
  'registerValidatorType',
  'clearRegisteredValidatorTypes',
  'registerElementGroup',
  'registerCustomElements',
  'registerCustomElement',
  'registerElementProperties',
  'registerElementPropertiesMap',
  'registerGlobalElementProperties',
  'registerTableCellElementType',
  'registerTableCellElementTypes',
  'removeTableCellElementType',
  'setUiDictionaries',
  'setUiTranslations',
  // The language and the host's content translations hold for views loaded later too, so
  // a host can set both before the view arrives.
  'setLanguage',
  'setContentTranslations',
  'setPropertyHints',
  'setPropertyTypeHints',
  'setRuntimeVariableContext',
  'clearRuntimeVariableContext',
  'setDataSourceTypeSettings',
  'setWebsocketAuthorizer',
  'setEventStreamAuthorizer',
  'setDefaultDataSources',
  'setThemeMode',
  'setTheme',
  'setCustomTheme',
  'setCssVariables',
  'setCustomCss',
  'setCustomCssUrls',
  'setElementDefaults',
  'setElementTypeDefaults',
  'setElementTypeDefault',
  'clearElementDefaults',
  // Template engines are per view, so a mapping set on the root after a view exists has
  // to reach that view's engine too.
  'setTemplateActionMap',
  'registerTemplateActionDataSource',
] as const;

/** Calls about the rendered view; on a root without a builder they go to the active view. */
const VIEW_DELEGATED_API_METHODS = [
  'toToolSchema',
  'applyToolInput',
  'registerWebMcpTool',
  'setStructure',
  'getStructure',
  'getStructureModel',
  'updateStructure',
  'notifyStructureChanged',
  'getSettings',
  'getSetting',
  'setSetting',
  'patchSettings',
  'replaceSettings',
  'updateSettings',
  'setData',
  'getData',
  'setElementsData',
  'setValue',
  'setElementValue',
  'getElementValue',
  'setElementErrors',
  'clearElementErrors',
  'getElementErrors',
  'markPristine',
  'isDirty',
  'clearData',
  'clearValue',
  'clearValues',
  'clearElementValue',
  'resetElementValue',
  'getElement',
  'getElementModel',
  'getElementByDataPath',
  'getElementBySchemaPath',
  'getElementLookup',
  'getRenderedElements',
  'getElementName',
  'getElementDataPath',
  'getElementSchemaPath',
  'getElementType',
  'getElementId',
  'getElementTestId',
  'getElementProperty',
  'setElementProperty',
  'setElementProperties',
  'removeElementProperty',
  'removeElementProperties',
  'resetElementProperty',
  'resetElementProperties',
  'updateElement',
  'refreshElement',
  'element',
  'getElementApi',
  'describeElement',
  'getRenderRoot',
  'getElementDom',
  'getElementDomById',
  'getElementDomByTestId',
  'queryRenderDom',
  'queryRenderDomAll',
  'validateData',
  'showToast',
  'reloadDataSource',
  'reloadElementDataSource',
  'reloadElementsByDataSource',
  'setRuntimeVariableDefinitions',
  'getRuntimeVariableDefinitions',
  'getRuntimeVariableContext',
  'getLanguage',
  'setLocale',
  'setApplicationLocale',
  'getApplicationLocale',
  'getContentTranslationKeys',
  'getContentTranslations',
  'translateUi',
  'getThemeMode',
  'getCssVariables',
  'getCustomCss',
  'getCustomCssUrls',
  'getCustomTheme',
] as const;

/**
 * Brings a value an AI sent into the shape the field takes, or says why it cannot. A
 * model writes "3" for a number and "yes" for a checkbox often enough to be worth
 * forgiving; a choice that is not one of the options is refused, not guessed.
 */
function coerceToolValue(value: unknown, schema: Record<string, unknown>): { value?: unknown; error?: string } {
  const options = Array.isArray(schema['enum']) ? (schema['enum'] as unknown[]) : null;
  const matchOption = (candidate: unknown): { value?: unknown; error?: string } => {
    if (!options) {
      return { value: candidate };
    }

    const found = options.find((option) => option === candidate || String(option) === String(candidate));

    return found === undefined ? { error: `not one of the options (${options.join(', ')})` } : { value: found };
  };

  if (value === null) {
    return { value: null };
  }

  switch (schema['type']) {
    case 'number': {
      const number = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));

      if (Number.isNaN(number)) {
        return { error: 'expected a number' };
      }

      if (typeof schema['minimum'] === 'number' && number < schema['minimum']) {
        return { error: `below the minimum ${schema['minimum']}` };
      }

      if (typeof schema['maximum'] === 'number' && number > schema['maximum']) {
        return { error: `above the maximum ${schema['maximum']}` };
      }

      return { value: number };
    }
    case 'boolean':
      if (typeof value === 'boolean') {
        return { value };
      }

      if (/^(true|yes|1)$/i.test(String(value))) {
        return { value: true };
      }

      if (/^(false|no|0)$/i.test(String(value))) {
        return { value: false };
      }

      return { error: 'expected true or false' };
    case 'array': {
      if (!Array.isArray(value)) {
        return { error: 'expected a list' };
      }

      const items = (schema['items'] ?? {}) as Record<string, unknown>;

      if (Array.isArray(items['enum'])) {
        const itemOptions = items['enum'] as unknown[];
        const bad = value.filter((item) => !itemOptions.some((option) => String(option) === String(item)));

        if (bad.length) {
          return { error: `not among the options: ${bad.join(', ')}` };
        }
      }

      return { value };
    }
    case 'string':
      if (typeof value === 'object') {
        return { error: 'expected text' };
      }

      return matchOption(String(value));
    default:
      return matchOption(value);
  }
}

function createValidationSandboxProviders() {
  return [
    DataService,
    StructureService,
    ModelService,
    EventService,
    UiTranslationService,
    LocalizationService,
    ExpressionService,
    ValidatorService,
    DataSourceService,
    RendererService,
    PreviewRendererService,
    TemplateEngineService,
    RuntimeVariablesService,
    ApplicationLocaleService,
    NgxViewBuilderApiService,
    { provide: NGX_VIEW_BUILDER_VALIDATION_SANDBOX, useValue: true },
  ];
}

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderApiService {
  private destroyRef = inject(DestroyRef);

  private dataService = inject(DataService);

  private dataSourceService = inject(DataSourceService);

  private rendererService = inject(RendererService);

  private readonly injector = inject(Injector);

  /**
   * Without a builder the structure is the running preview, and only the preview
   * renderer loads data sources. `setLanguage` rebuilds through here after the preview
   * already rebuilt for the new language, so the plain renderer replaced every model
   * with one whose options never loaded: selects spun forever unless their source
   * happened to name `{__language}`.
   */
  private structureRenderer(): RendererService {
    return this.builderAdapter ? this.rendererService : this.injector.get(PreviewRendererService);
  }

  private structureMigrationService = inject(StructureMigrationService);

  private expressionService = inject(ExpressionService);

  private structureService = inject(StructureService);

  private validatorService = inject(ValidatorService);

  private modelService = inject(ModelService);

  private elementDefaultsService = inject(ElementDefaultsService);

  private uiTranslationService = inject(UiTranslationService);

  private localizationService = inject(LocalizationService);

  private eventService = inject(EventService);

  private templateEngineService = inject(TemplateEngineService);

  private iconSvgService = inject(IconSvgService);

  private runtimeVariablesService = inject(RuntimeVariablesService);

  private runtimeToastService = inject(RuntimeToastService);

  private applicationLocaleService = inject(ApplicationLocaleService);

  private runtimeComponentRegistry = inject(RuntimeComponentRegistryService);

  private tableCellElementRegistry = inject(TableCellElementRegistryService);

  private builderTabRegistry = inject(BuilderTabRegistryService);

  private propertyPanelRegistry = inject(PropertyPanelRegistryService);

  private dataSourceEditorExtensionRegistry = inject(DataSourceEditorExtensionRegistryService);

  private fragmentService = inject(NgxViewBuilderFragmentService);

  private processService = inject(NgxViewBuilderProcessService);

  private rulesEngine = inject(NgxViewBuilderRulesEngineService);

  private triggerEngine = inject(NgxViewBuilderTriggerEngineService);

  private featurePackRegistry = inject(FeaturePackRegistryService);

  private currentCssVariables: Record<string, string> = {};

  private currentCustomCss = '';

  private currentCustomCssUrls: string[] = [];

  private currentThemeMode: NgxViewBuilderThemeMode | null = null;

  private currentCustomTheme: INgxViewBuilderCustomThemeDefinition | null = null;

  private currentDataSourceTypeSettings: INgxViewBuilderDataSourceTypeSettings = {};

  private currentAiAssistantConfig: INgxViewBuilderAiAssistantConfig = {};

  private renderRoot: HTMLElement | ShadowRoot | null = null;

  private sourceStructureSnapshot: IStructure | null = null;

  private lastStructureChangeSnapshot: string | null = null;

  private structureChangeScheduled = false;

  private builderAdapter: INgxViewBuilderBuilderAdapter | null = null;

  private customElementGroups = new Map<string, ElementGroup>();

  private customElementDefinitions = new Map<string, INgxViewBuilderCustomElementDefinition>();

  private customElementProperties = new Map<string, Record<string, PropertyModel>>();

  private globalElementProperties: Record<string, PropertyModel> = {};

  private tableSettingsStore = new Map<string, INgxViewBuilderTableColumnSetting[]>();

  private tableFiltersStore = new Map<string, unknown[]>();

  private tableSavedFiltersStore = new Map<string, INgxViewBuilderTableSavedFilter[]>();

  private pendingElementPropertyChanges = new Map<string, unknown>();

  private readonly projectLayers: INgxViewBuilderProjectLayer[] = [
    ...(inject(NGX_VIEW_BUILDER_PROJECT_LAYER, { optional: true }) ?? []),
  ];

  private readonly parentNgxViewBuilderApi = inject(NgxViewBuilderApiService, {
    optional: true,
    skipSelf: true,
  });

  private scopedChildApis: NgxViewBuilderApiService[] = [];

  onValueChanging = new EventEmitter<IValueChangingEvent>();

  onValueChanged = new EventEmitter<IValueChangedEvent>();

  onStructureChanged = new EventEmitter<INgxViewBuilderStructureEvent>();

  onLanguageChanged = new EventEmitter<INgxViewBuilderLanguageEvent>();

  onTabChanged = new EventEmitter<INgxViewBuilderTabEvent>();

  onTabChangeRequested = new EventEmitter<INgxViewBuilderTabEvent>();

  onCssVariablesChanged = new EventEmitter<INgxViewBuilderCssVariablesEvent>();

  onCustomCssChanged = new EventEmitter<INgxViewBuilderCustomCssEvent>();

  onCustomCssUrlsChanged = new EventEmitter<INgxViewBuilderCustomCssUrlsEvent>();

  onThemeModeChanged = new EventEmitter<INgxViewBuilderThemeModeEvent>();

  onCustomThemeChanged = new EventEmitter<INgxViewBuilderCustomThemeEvent>();

  onDataSourceLoading = new EventEmitter<INgxViewBuilderDataSourceLoadingEvent>();

  onDataSourceLoaded = new EventEmitter<INgxViewBuilderDataSourceLoadedEvent>();

  onDataSourceLoadFailed = new EventEmitter<INgxViewBuilderDataSourceLoadFailedEvent>();

  onDataSourceReloaded = new EventEmitter<INgxViewBuilderDataSourceReloadedEvent>();

  onDataSourceTypeSettingsChanged = new EventEmitter<INgxViewBuilderDataSourceTypeSettingsEvent>();

  /**
   * @deprecated Nothing reads this config: the builder has no AI backend of its own, AI
   * clients connect over MCP (`provideNgxViewBuilderDesigner({ mcp })`). Kept so 1.x code
   * compiles; removed in 2.0.
   */
  onAiAssistantConfigChanged = new EventEmitter<INgxViewBuilderAiAssistantConfigEvent>();

  onCurrentPageChanged = new EventEmitter<INgxViewBuilderCurrentPageEvent>();

  onDialogClosed = new EventEmitter<INgxViewBuilderDialogClosedEvent>();

  onValidated = new EventEmitter<INgxViewBuilderValidationEvent>();

  onValidating = new EventEmitter<IElementValidateEvent>();

  onComplete = new EventEmitter<INgxViewBuilderCompleteEvent>();

  onSaveRequested = new EventEmitter<INgxViewBuilderSaveRequestedEvent>();

  onBeforeRender = new EventEmitter<INgxViewBuilderRenderEvent>();

  onRender = new EventEmitter<INgxViewBuilderRenderEvent>();

  onAfterRender = new EventEmitter<INgxViewBuilderRenderEvent>();

  onElementRender = new EventEmitter<INgxViewBuilderRenderEvent>();

  onElementAfterRender = new EventEmitter<INgxViewBuilderRenderEvent>();

  onSidebarTemplateSaved = new EventEmitter<INgxViewBuilderSidebarTemplateSavedEvent>();

  onSidebarGroupSaved = new EventEmitter<INgxViewBuilderSidebarGroupSavedEvent>();

  onSidebarGroupDeleted = new EventEmitter<INgxViewBuilderSidebarGroupDeletedEvent>();

  onSidebarGroupsLoaded = new EventEmitter<INgxViewBuilderSidebarGroupsLoadedEvent>();

  onTemplateSaved = new EventEmitter<INgxViewBuilderTemplateSavedEvent>();

  onTemplateDeleted = new EventEmitter<INgxViewBuilderTemplateDeletedEvent>();

  onTemplatesLoaded = new EventEmitter<INgxViewBuilderTemplatesLoadedEvent>();

  onElementValueChanging = new EventEmitter<IElementValueChangingEvent>();

  onElementValueChanged = new EventEmitter<IElementValueChangedEvent>();

  onElementPropertyChanging = new EventEmitter<INgxViewBuilderElementPropertyChangingEvent>();

  onElementPropertyChanged = new EventEmitter<INgxViewBuilderElementPropertyChangedEvent>();

  onDynamicTableRowAdded = new EventEmitter<INgxViewBuilderRepeaterRowEvent>();

  onDynamicTableRowRemoved = new EventEmitter<INgxViewBuilderRepeaterRowEvent>();

  onDynamicPanelItemAdded = new EventEmitter<INgxViewBuilderRepeaterRowEvent>();

  onDynamicPanelItemRemoved = new EventEmitter<INgxViewBuilderRepeaterRowEvent>();

  onFileUploadFilesAdded = new EventEmitter<INgxViewBuilderFileUploadFilesEvent>();

  onFileUploadFileRemoved = new EventEmitter<INgxViewBuilderFileUploadFilesEvent>();

  onElementTabChanged = new EventEmitter<INgxViewBuilderElementTabChangedEvent>();

  onAccordionItemToggled = new EventEmitter<INgxViewBuilderAccordionItemToggledEvent>();

  onTriggerHandling = new EventEmitter<INgxViewBuilderTriggerHandlingEvent>();

  onTriggerHandled = new EventEmitter<INgxViewBuilderTriggerHandledEvent>();

  onRuleEvaluating = new EventEmitter<INgxViewBuilderRuleEvaluatingEvent>();

  onRuleEvaluated = new EventEmitter<INgxViewBuilderRuleEvaluatedEvent>();

  onTableSettingsChanged = new EventEmitter<INgxViewBuilderTableSettingsEvent>();

  onTableSettingsApplied = new EventEmitter<INgxViewBuilderTableSettingsAppliedEvent>();

  onTableSettingsSaveRequested = new EventEmitter<INgxViewBuilderTableSettingsSaveRequestedEvent>();

  onTableSettingsRequested = new EventEmitter<INgxViewBuilderTableSettingsRequestEvent>();

  onTableFiltersChanged = new EventEmitter<INgxViewBuilderTableFiltersEvent>();

  onTableFiltersApplied = new EventEmitter<INgxViewBuilderTableFiltersAppliedEvent>();

  onTableSavedFiltersChanged = new EventEmitter<INgxViewBuilderTableSavedFiltersEvent>();

  onTableSavedFiltersRequested = new EventEmitter<INgxViewBuilderTableSavedFiltersRequestEvent>();

  onTableSavedFilterSaveRequested =
    new EventEmitter<INgxViewBuilderTableSavedFilterSaveRequestedEvent>();

  onElementDefaultsChanged = new EventEmitter<INgxViewBuilderElementDefaultsEvent>();

  private readonly isValidationSandbox = inject(NGX_VIEW_BUILDER_VALIDATION_SANDBOX, {
    optional: true,
  });

  private readonly environmentInjector = inject(EnvironmentInjector);

  constructor() {
    this.installScopeBridging();
    // A validation sandbox is not a view, so it must never become a delegation target.
    if (!this.isValidationSandbox) {
      this.parentNgxViewBuilderApi?.registerScopedChildApi(this);
    }
    this.destroyRef.onDestroy(() => {
      this.parentNgxViewBuilderApi?.unregisterScopedChildApi(this);
    });

    this.dataService.onValueChanging.add((event) => {
      const hostElement = this.resolveMutationEventElement(event.sender, event.dataPath);
      const senderElement = this.isElementModel(event.sender) ? event.sender : hostElement;

      this.onValueChanging.fire(event);
      this.parentNgxViewBuilderApi?.onValueChanging.fire(event);

      const elementEvent: IElementValueChangingEvent = {
        elementDataPath: event.dataPath,

        newValue: event.newValue,

        oldValue: event.oldValue,

        sender: senderElement,

        trigger: event.trigger,

        element: hostElement,

        host: hostElement,

        api: this.createElementApi(event.dataPath, senderElement ?? hostElement),
      };

      this.onElementValueChanging.fire(elementEvent);
      this.parentNgxViewBuilderApi?.onElementValueChanging.fire(elementEvent);
    });

    this.dataService.onValueChanged.add((event) => {
      const hostElement = this.resolveMutationEventElement(event.sender, event.dataPath);
      const senderElement = this.isElementModel(event.sender) ? event.sender : hostElement;

      this.onValueChanged.fire(event);
      this.parentNgxViewBuilderApi?.onValueChanged.fire(event);

      const elementEvent: IElementValueChangedEvent = {
        elementDataPath: event.dataPath,

        newValue: event.newValue,

        oldValue: event.oldValue,

        sender: senderElement,

        trigger: event.trigger,

        element: hostElement,

        host: hostElement,

        api: this.createElementApi(event.dataPath, senderElement ?? hostElement),
      };

      this.onElementValueChanged.fire(elementEvent);
      this.parentNgxViewBuilderApi?.onElementValueChanged.fire(elementEvent);
    });

    this.structureService.onElementChanging.add((event) => {
      const propertyKey = String(event.key ?? '').trim();

      const lookup = this.createElementLookupResult(event.sender);

      this.pendingElementPropertyChanges.set(
        this.getElementPropertyChangeCacheKey(event.sender, propertyKey),
        event.oldValue,
      );

      this.onElementPropertyChanging.fire({
        propertyKey,

        newValue: event.newValue,

        oldValue: event.oldValue,

        elementName: lookup.elementName || undefined,

        elementDataPath: lookup.elementDataPath || undefined,

        elementSchemaPath: lookup.elementSchemaPath || undefined,

        elementType: lookup.elementType || undefined,

        elementId: lookup.elementId,

        elementTestId: lookup.elementTestId,

        element: lookup.element,

        host: lookup.host,

        elementDom: lookup.elementDom,

        dom: lookup.dom,
      });
    });

    this.structureService.onElementChanged.add((event) => {
      const propertyKey = String(event.key ?? '').trim();

      const lookup = this.createElementLookupResult(event.sender);

      const cacheKey = this.getElementPropertyChangeCacheKey(event.sender, propertyKey);

      const oldValue = this.pendingElementPropertyChanges.get(cacheKey);

      this.pendingElementPropertyChanges.delete(cacheKey);

      this.onElementPropertyChanged.fire({
        propertyKey,

        newValue: event.newValue,

        oldValue,

        elementName: lookup.elementName || undefined,

        elementDataPath: lookup.elementDataPath || undefined,

        elementSchemaPath: lookup.elementSchemaPath || undefined,

        elementType: lookup.elementType || undefined,

        elementId: lookup.elementId,

        elementTestId: lookup.elementTestId,

        element: lookup.element,

        host: lookup.host,

        elementDom: lookup.elementDom,

        dom: lookup.dom,
      });
    });

    this.dataSourceService.onDataSourceLoading.add((event) => {
      this.onDataSourceLoading.fire(event);
    });

    this.dataSourceService.onDataSourceLoaded.add((event) => {
      this.onDataSourceLoaded.fire(event);
    });

    this.dataSourceService.onDataSourceLoadFailed.add((event) => {
      this.onDataSourceLoadFailed.fire(event);
    });

    this.dataSourceService.onDataSourceReloaded.add((event) => {
      this.onDataSourceReloaded.fire(event);
    });

    this.triggerEngine.onTriggerHandling.add((event) => {
      this.onTriggerHandling.fire(event);
    });

    this.triggerEngine.onTriggerHandled.add((event) => {
      this.onTriggerHandled.fire(event);
    });

    this.rulesEngine.onRuleEvaluating.add((event) => {
      this.onRuleEvaluating.fire(event);
    });

    this.rulesEngine.onRuleEvaluated.add((event) => {
      this.onRuleEvaluated.fire(event);
    });

    this.uiTranslationService.onLanguageChanged.add((event) => {
      this.onLanguageChanged.fire({ language: event.language });
    });

    this.eventService.afterPropertyChanged.add(() => {
      this.scheduleStructureChanged();
    });

    this.eventService.onDrop.add(() => {
      this.scheduleStructureChanged();
    });

    this.eventService.onSidebarTemplateSaved.add((event) => {
      const normalizedItem = this.normalizeSidebarLibraryItem(event?.payload);

      if (!normalizedItem) {
        return;
      }

      this.onSidebarTemplateSaved.fire({
        item: normalizedItem,

        timestamp: Date.now(),
      });

      this.onSidebarGroupSaved.fire({
        group: normalizedItem,

        timestamp: Date.now(),
      });
    });

    this.eventService.onSidebarGroupDeleted.add((event) => {
      const code = String(event?.payload?.code ?? '').trim();

      if (!code) {
        return;
      }

      this.onSidebarGroupDeleted.fire({
        code,

        timestamp: Date.now(),
      });
    });

    this.initializeProjectLayers();
  }

  attachBuilderAdapter(adapter: INgxViewBuilderBuilderAdapter | null | undefined): void {
    this.builderAdapter = adapter ?? null;

    if (!this.builderAdapter) {
      return;
    }

    this.builderAdapter.initializeDefaults();

    this.customElementGroups.forEach((group) => {
      this.builderAdapter?.registerElementGroup(group);
    });

    this.customElementDefinitions.forEach((definition) => {
      this.applyCustomElementToBuilder(definition);
    });

    this.customElementProperties.forEach((properties, type) => {
      this.builderAdapter?.registerElementProperties(type, properties, true);
    });

    if (Object.keys(this.globalElementProperties).length > 0) {
      this.builderAdapter.registerGlobalProperties(this.globalElementProperties, true);
    }
  }

  /**
   * True only while `<ngx-view-builder-designer>` is on screen, because the builder is the
   * only thing that ever attaches an adapter. The AI layer uses this as its gate: in a
   * plain runtime host there is nothing to attach, so the gate never opens.
   */
  isBuilderAttached(): boolean {
    return Boolean(this.builderAdapter);
  }

  getBuilderAdapter(): INgxViewBuilderBuilderAdapter | null {
    return this.builderAdapter;
  }

  getTableHeaderCenterExtensions(): INgxViewBuilderCustomElementDefinition[] {
    const result: INgxViewBuilderCustomElementDefinition[] = [];
    this.customElementDefinitions.forEach((def) => {
      if (def.allowInTableHeader) {
        result.push(def);
      }
    });
    return result;
  }

  /**
   * Adds an element type to the "Cell element" picker of a table column whose
   * type is `element`. Use it for a component registered elsewhere, or to bring
   * back a built-in type that is not offered by default.
   *
   * A custom element registered with `allowInTableCell: true` is added
   * automatically and does not need this call.
   */
  registerTableCellElementType(type: ITableCellElementType | string): void {
    this.tableCellElementRegistry.register(type);
  }

  registerTableCellElementTypes(types: Array<ITableCellElementType | string>): void {
    this.tableCellElementRegistry.registerMany(types);
  }

  /** Removes a previously registered cell element type from the picker. */
  removeTableCellElementType(type: string): void {
    this.tableCellElementRegistry.remove(type);
  }

  /** Built-in cell element types plus everything registered by the host. */
  getTableCellElementTypes(): ITableCellElementType[] {
    return this.tableCellElementRegistry.getTypes();
  }

  getLanguage(): string {
    return String(this.uiTranslationService.getLanguage() ?? '').trim();
  }

  setLanguage(language: string): void {
    const nextLanguage = String(language ?? '').trim();

    if (!nextLanguage) {
      return;
    }

    this.localizationService.setActiveLanguage(nextLanguage);

    this.applyLanguage(nextLanguage);
  }

  /**
   * A view's own `settings.language` is its default. It is applied only while the host
   * has not picked a language: otherwise loading a view would switch the host back.
   */
  applyViewDefaultLanguage(language: string): void {
    const nextLanguage = String(language ?? '').trim();

    if (!nextLanguage || this.localizationService.getActiveLanguage()) {
      return;
    }

    this.applyLanguage(nextLanguage);
  }

  private applyLanguage(nextLanguage: string): void {
    const currentUiLanguage = this.uiTranslationService.getLanguage();

    if (currentUiLanguage !== nextLanguage) {
      this.uiTranslationService.setLanguage(nextLanguage);
    }

    const creatorStructure = this.getMutableStructureSource();

    let hasChanges = currentUiLanguage !== nextLanguage;

    if (!creatorStructure?.settings) {
      return;
    }

    if (creatorStructure.settings.language !== nextLanguage) {
      creatorStructure.settings.language = nextLanguage;

      hasChanges = true;
    }

    const localization = this.localizationService.ensureLocalization(creatorStructure);

    if (!localization.languages.includes(nextLanguage)) {
      localization.languages.push(nextLanguage);

      hasChanges = true;
    }

    if (!hasChanges) {
      return;
    }

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(creatorStructure);
      return;
    }

    this.scheduleStructureChanged();
  }

  resolveHostLanguage(
    options?: INgxViewBuilderLanguageResolveOptions,
  ): INgxViewBuilderResolvedLanguage {
    const normalizedOptions = options ?? {};

    const supportedLanguages = this.normalizeSupportedLanguages(
      normalizedOptions.supportedLanguages,
    );

    const fallbackLocale =
      this.normalizeLocaleCode(normalizedOptions.fallbackLanguage) ||
      this.normalizeLocaleCode(this.uiTranslationService.getLanguage()) ||
      'en';

    const fallbackLanguage = this.toLanguageCode(fallbackLocale) || 'en';

    const candidates = this.resolveLanguageCandidates(normalizedOptions);

    const resolvedLocale = candidates[0] ?? fallbackLocale;

    if (supportedLanguages.length === 0) {
      return {
        language: this.toLanguageCode(resolvedLocale) || fallbackLanguage,

        locale: resolvedLocale,
      };
    }

    const candidateLanguages = Array.from(
      new Set(
        [resolvedLocale, ...candidates]

          .map((candidate) => this.toLanguageCode(candidate))

          .filter((candidate): candidate is string => Boolean(candidate)),
      ),
    );

    const matchedLanguage =
      candidateLanguages.find((candidate) => supportedLanguages.includes(candidate)) ??
      (supportedLanguages.includes(fallbackLanguage) ? fallbackLanguage : supportedLanguages[0]);

    return {
      language: matchedLanguage,

      locale: resolvedLocale,
    };
  }

  applyHostLanguage(
    options?: INgxViewBuilderLanguageResolveOptions,
  ): INgxViewBuilderResolvedLanguage {
    const resolved = this.resolveHostLanguage(options);

    this.setLanguage(resolved.language);

    if (options?.applyLocale !== false) {
      this.setApplicationLocale(resolved.locale);
    }

    return resolved;
  }

  startLanguageSync(
    options?: INgxViewBuilderLanguageSyncOptions,
  ): INgxViewBuilderLanguageSyncHandle {
    const cleanupHandlers: Array<() => void> = [];

    const syncOptions = options ?? {};

    let lastResolvedSignature = '';

    const refresh = (): string => {
      const resolved = this.resolveHostLanguage(syncOptions);

      const resolvedSignature = `${resolved.language}|${resolved.locale}|${syncOptions.applyLocale !== false}`;

      if (resolvedSignature === lastResolvedSignature) {
        return resolved.language;
      }

      lastResolvedSignature = resolvedSignature;

      this.setLanguage(resolved.language);

      if (syncOptions.applyLocale !== false) {
        this.setApplicationLocale(resolved.locale);
      }

      if (typeof syncOptions.onResolved === 'function') {
        syncOptions.onResolved(resolved);
      }

      return resolved.language;
    };

    refresh();

    if (
      syncOptions.watchSystemLanguage !== false &&
      typeof window !== 'undefined' &&
      typeof window.addEventListener === 'function'
    ) {
      const onLanguageChanged = (): void => {
        refresh();
      };

      window.addEventListener('languagechange', onLanguageChanged);

      cleanupHandlers.push(() => {
        window.removeEventListener('languagechange', onLanguageChanged);
      });
    }

    if (
      syncOptions.watchDocumentLanguage !== false &&
      typeof MutationObserver !== 'undefined' &&
      typeof document !== 'undefined' &&
      Boolean(document.documentElement)
    ) {
      const observer = new MutationObserver((entries) => {
        const hasLanguageMutation = entries.some(
          (entry) => entry.type === 'attributes' && entry.attributeName === 'lang',
        );

        if (hasLanguageMutation) {
          refresh();
        }
      });

      observer.observe(document.documentElement, {
        attributes: true,

        attributeFilter: ['lang'],
      });

      cleanupHandlers.push(() => {
        observer.disconnect();
      });
    }

    return {
      refresh,

      stop: () => {
        cleanupHandlers.splice(0).forEach((cleanup) => {
          cleanup();
        });
      },
    };
  }

  setUiDictionaries(dictionaries: UiDictionaries, merge = true): void {
    this.uiTranslationService.setDictionaries(dictionaries, merge);
  }

  translateUi(key: string, fallback?: string): string {
    return this.uiTranslationService.translate(key, fallback);
  }

  setPropertyHints(hints: Record<string, string>): void {
    this.uiTranslationService.setPropertyHints(hints);
  }

  setPropertyTypeHints(hints: Record<string, string>): void {
    this.uiTranslationService.setPropertyTypeHints(hints);
  }

  setCssVariables(cssVariables: Record<string, string>): void {
    if (!cssVariables || typeof cssVariables !== 'object') {
      return;
    }

    const normalized: Record<string, string> = {};

    Object.keys(cssVariables).forEach((name) => {
      const value = cssVariables[name];

      if (value === undefined || value === null) return;

      normalized[name.startsWith('--') ? name : `--${name}`] = String(value);
    });

    const currentKeys = Object.keys(this.currentCssVariables);

    const nextKeys = Object.keys(normalized);

    const isSame =
      currentKeys.length === nextKeys.length &&
      nextKeys.every((key) => this.currentCssVariables[key] === normalized[key]);

    if (isSame) {
      return;
    }

    this.currentCssVariables = { ...normalized };

    this.onCssVariablesChanged.fire({ cssVariables: normalized });
  }

  getCssVariables(): Record<string, string> {
    return { ...this.currentCssVariables };
  }

  setCustomCss(cssText: string | null | undefined): void {
    const normalized = String(cssText ?? '');

    if (this.currentCustomCss === normalized) {
      return;
    }

    this.currentCustomCss = normalized;

    this.onCustomCssChanged.fire({ cssText: normalized });
  }

  getCustomCss(): string {
    return this.currentCustomCss;
  }

  setCustomCssUrls(urls: string[] | null | undefined): void {
    const normalized = Array.from(
      new Set((urls ?? []).map((url) => String(url ?? '').trim()).filter((url) => url.length > 0)),
    );

    const isSame =
      normalized.length === this.currentCustomCssUrls.length &&
      normalized.every((url, index) => this.currentCustomCssUrls[index] === url);

    if (isSame) {
      return;
    }

    this.currentCustomCssUrls = [...normalized];

    this.onCustomCssUrlsChanged.fire({ urls: [...normalized] });
  }

  getCustomCssUrls(): string[] {
    return [...this.currentCustomCssUrls];
  }

  setThemeMode(theme: NgxViewBuilderThemeMode): void {
    const normalizedTheme = theme === 'light' ? 'light' : 'dark';

    if (this.currentThemeMode === normalizedTheme) {
      return;
    }

    this.currentThemeMode = normalizedTheme;

    this.onThemeModeChanged.fire({ theme: normalizedTheme });
  }

  getThemeMode(): NgxViewBuilderThemeMode | null {
    return this.currentThemeMode;
  }

  setCustomTheme(theme: INgxViewBuilderCustomThemeDefinition | null | undefined): void {
    const normalized = this.normalizeCustomThemeDefinition(theme);

    const currentSnapshot = JSON.stringify(this.currentCustomTheme ?? null);

    const nextSnapshot = JSON.stringify(normalized);

    if (currentSnapshot === nextSnapshot) {
      return;
    }

    this.currentCustomTheme = normalized;

    this.onCustomThemeChanged.fire({ theme: normalized });

    if (this.currentThemeMode) {
      this.setCssVariables(this.resolveThemeModeVariables(this.currentThemeMode));
    }
  }

  getCustomTheme(): INgxViewBuilderCustomThemeDefinition | null {
    if (!this.currentCustomTheme) {
      return null;
    }

    return {
      mergeWithDefaults: this.currentCustomTheme.mergeWithDefaults !== false,

      shared: { ...(this.currentCustomTheme.shared ?? {}) },

      light: { ...(this.currentCustomTheme.light ?? {}) },

      dark: { ...(this.currentCustomTheme.dark ?? {}) },
    };
  }

  setDataSourceTypeSettings(
    settings: INgxViewBuilderDataSourceTypeSettings | null | undefined,
  ): void {
    const normalized = this.normalizeDataSourceTypeSettings(settings);

    const currentSnapshot = JSON.stringify(this.currentDataSourceTypeSettings);

    const nextSnapshot = JSON.stringify(normalized);

    if (currentSnapshot === nextSnapshot) {
      return;
    }

    this.currentDataSourceTypeSettings = normalized;

    this.onDataSourceTypeSettingsChanged.fire({
      settings: this.getDataSourceTypeSettings(),
    });
  }

  getDataSourceTypeSettings(): INgxViewBuilderDataSourceTypeSettings {
    return {
      enableWebsocket: Boolean(this.currentDataSourceTypeSettings.enableWebsocket),
      enableEventStream: Boolean(this.currentDataSourceTypeSettings.enableEventStream),
    };
  }

  /**
   * Puts the host application in charge of websocket credentials.
   *
   * REST sources are authorized by the host's own HttpClient interceptors, but a browser
   * `WebSocket` carries no headers, so nothing the host installed applies to it. This hook
   * runs before every connection and reconnection and may rewrite the url (a token query
   * parameter) or the subprotocols (a token entry), returning a promise when the token has
   * to be fetched or refreshed first.
   *
   * ```ts
   * api.setWebsocketAuthorizer(async ({ url }) => {
   *   const token = await this.auth.getFreshToken();
   *   return { url: `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` };
   * });
   * ```
   *
   * Pass null to remove it.
   */
  setWebsocketAuthorizer(authorizer: NgxViewBuilderWebsocketAuthorizer | null | undefined): void {
    this.dataSourceService.setWebsocketAuthorizer(authorizer);
  }
  /**
   * Puts the host application in charge of event stream (server-sent events) credentials.
   * The stream is read with `fetch`, outside the host's HttpClient interceptors, so this
   * hook adds what they would have: headers, or a different url. It runs before every
   * connection and reconnection and may return a promise.
   *
   * ```ts
   * api.setEventStreamAuthorizer(async () => ({
   *   headers: { Authorization: `Bearer ${await this.auth.getFreshToken()}` },
   * }));
   * ```
   *
   * Pass null to remove it.
   */
  setEventStreamAuthorizer(authorizer: NgxViewBuilderEventStreamAuthorizer | null | undefined): void {
    this.dataSourceService.setEventStreamAuthorizer(authorizer);
  }


  setDefaultDataSources(
    dataSources: IDataSource[] | null | undefined,
    overwriteExisting = false,
  ): void {
    if (!Array.isArray(dataSources) || dataSources.length === 0) {
      return;
    }
    // Remembered, so a view loaded later (or a runtime created later) gets them too.
    this.hostDefaultDataSources.push({ dataSources: [...dataSources], overwriteExisting });
    let changed = false;
    [
      this.structureService.getStructure(),
      this.structureService.getPreviewStructure(),
      this.sourceStructureSnapshot,
    ].forEach((structure) => {
      if (this.applyDefaultDataSourcesTo(structure, dataSources, overwriteExisting)) {
        changed = true;
      }
    });
    if (changed) {
      this.scheduleStructureChanged();
    }
  }

  private readonly hostDefaultDataSources: {
    dataSources: IDataSource[];
    overwriteExisting: boolean;
  }[] = [];

  private applyDefaultDataSourcesTo(
    structure: IStructure | null | undefined,
    dataSources: IDataSource[],
    overwriteExisting: boolean,
  ): boolean {
    if (!structure) {
      return false;
    }
    let changed = false;
    const current = Array.isArray(structure.dataSources) ? [...structure.dataSources] : [];
    const byName = new Map(current.map((source) => [String(source?.name ?? '').trim(), source]));
    dataSources.forEach((source) => {
      const name = String(source?.name ?? '').trim();
      if (!name || (!overwriteExisting && byName.has(name))) {
        return;
      }
      byName.set(name, {
        ...source,
        name,
        title: String(source?.title ?? name).trim() || name,
        params: { ...(source?.params ?? {}) },
      });
      changed = true;
    });
    if (changed) {
      structure.dataSources = Array.from(byName.values());
    }
    return changed;
  }

  /**
   * @deprecated Nothing reads this config: the builder has no AI backend of its own, AI
   * clients connect over MCP (`provideNgxViewBuilderDesigner({ mcp })`). Kept so 1.x code
   * compiles; removed in 2.0.
   */
  setAiAssistantConfig(config: INgxViewBuilderAiAssistantConfig | null | undefined): void {
    const normalized = this.normalizeAiAssistantConfig(config);

    const currentSnapshot = JSON.stringify(this.currentAiAssistantConfig);

    const nextSnapshot = JSON.stringify(normalized);

    if (currentSnapshot === nextSnapshot) {
      return;
    }

    this.currentAiAssistantConfig = normalized;

    this.onAiAssistantConfigChanged.fire({
      config: this.getAiAssistantConfig(),
    });
  }

  /**
   * @deprecated Nothing reads this config: the builder has no AI backend of its own, AI
   * clients connect over MCP (`provideNgxViewBuilderDesigner({ mcp })`). Kept so 1.x code
   * compiles; removed in 2.0.
   */
  getAiAssistantConfig(): INgxViewBuilderAiAssistantConfig {
    return this.normalizeAiAssistantConfig(this.currentAiAssistantConfig);
  }

  /**
   * Every text of the current view that can be translated: the key to translate it under,
   * a readable label, the text in the view's default language, and what each language has
   * for it so far (the view's own translations with the host's on top). `missing` lists the
   * view's languages that have no text yet.
   */
  getContentTranslationKeys(): INgxViewBuilderContentTranslationKey[] {
    const structure = this.getMutableStructureSource();

    if (!structure) {
      return [];
    }

    const localization = this.localizationService.ensureLocalization(structure);

    const texts = this.localizationService.getEffectiveTexts(structure);

    const languages = Array.from(
      new Set([...localization.languages, ...Object.keys(texts)]),
    ).filter((language) => language !== localization.defaultLanguage);

    return this.localizationService.getTranslationEntries(structure).map((entry) => {
      const translations: Record<string, string> = {};

      languages.forEach((language) => {
        const value = texts[language]?.[entry.key];
        if (typeof value === 'string' && value.trim()) {
          translations[language] = value;
        }
      });

      return {
        key: entry.key,

        label: entry.label,

        source: entry.sourceValue,

        translations,

        missing: languages.filter((language) => !translations[language]),
      };
    });
  }

  /** The view's translations with the host's on top, per language. */
  getContentTranslations(): Record<string, Record<string, string>> {
    return this.localizationService.getEffectiveTexts(this.getMutableStructureSource());
  }

  /**
   * Content translations from the host, `{ lv: { 'elements.orders.columnsConfig[0].label': 'Vārds' } }`.
   *
   * They are kept apart from the view as well as written into it, so they can be supplied
   * before the view loads and still apply after it is replaced. On a key the view also
   * translates, the host's text wins. `getContentTranslationKeys()` lists the keys.
   */
  setContentTranslations(translations: Record<string, Record<string, string>>, merge = true): void {
    this.localizationService.setHostTexts(this.normalizeTranslations(translations), merge);

    const structure = this.getMutableStructureSource();

    if (!structure) return;

    const localization = this.localizationService.ensureLocalization(structure);

    const currentTexts = localization.texts ?? {};

    if (!merge) {
      localization.texts = this.normalizeTranslations(translations);

      if (this.shouldRebuildFromStructureSource()) {
        this.setStructure(structure);
        return;
      }

      this.scheduleStructureChanged();

      return;
    }

    const patch = this.normalizeTranslations(translations);

    const nextTexts: Record<string, Record<string, string>> = {};

    Object.keys(currentTexts).forEach((language) => {
      nextTexts[language] = { ...(currentTexts[language] ?? {}) };
    });

    Object.keys(patch).forEach((language) => {
      nextTexts[language] = {
        ...(nextTexts[language] ?? {}),

        ...(patch[language] ?? {}),
      };

      if (!localization.languages.includes(language)) {
        localization.languages.push(language);
      }
    });

    localization.texts = nextTexts;

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return;
    }

    this.scheduleStructureChanged();
  }

  requestTabChange(tab: NgxViewBuilderBuilderTabCode): void {
    this.onTabChangeRequested.fire({ tab });
  }

  notifyTabChanged(tab: NgxViewBuilderBuilderTabCode): void {
    this.onTabChanged.fire({ tab });
  }

  notifyCurrentPageChanged(pageIndex: number, pageName: string | null): void {
    this.onCurrentPageChanged.fire({
      pageIndex,

      pageName,

      currentPageIndex: pageIndex,

      currentPageName: pageName,
    });

    void this.triggerEngine.handleEvent('pageChanged', {
      pageIndex,

      pageName,

      currentPageIndex: pageIndex,

      currentPageName: pageName,
    });
  }

  notifyDialogClosed(
    pageIndex: number,

    pageName: string | null,

    dialogTitle?: string | null,

    reason: NgxViewBuilderDialogCloseReason = 'close-button',
  ): void {
    this.onDialogClosed.fire({
      pageIndex,

      pageName,

      currentPageIndex: pageIndex,

      currentPageName: pageName,

      dialogTitle: dialogTitle ?? null,

      reason,

      timestamp: Date.now(),
    });

    void this.triggerEngine.handleEvent('dialogClosed', {
      pageIndex,

      pageName,

      currentPageIndex: pageIndex,

      currentPageName: pageName,

      dialogTitle: dialogTitle ?? null,

      reason,
    });
  }

  notifyValidationResult(isValid: boolean, issues: INgxViewBuilderValidationIssue[]): void {
    const eventPayload = {
      isValid,

      issues: issues ?? [],
    };

    this.onValidated.fire(eventPayload);

    this.onValidating.fire(eventPayload);

    void this.triggerEngine.handleEvent('validated', eventPayload);
  }

  showToast(payload: INgxViewBuilderToastPayload): void {
    this.runtimeToastService.show(payload ?? {});
  }

  /**
   * `validateData()` or `validateData(options)` validates the view on screen and shows its
   * messages, like the Validate button. `validateData(structure, data, options?)` validates
   * a given structure headlessly, without touching the view.
   */
  async validateData(
    formJson?: IStructure | string | INgxViewBuilderValidateDataOptions | null,

    dataJson?: Record<string, unknown> | string | null,

    options?: INgxViewBuilderValidateDataOptions,
  ): Promise<INgxViewBuilderValidationEvent> {
    // validateData() / validateData(options): the view on screen, exactly like Validate.
    if (formJson === undefined || formJson === null || this.isValidateOptionsObject(formJson)) {
      return this.validateCurrentView(
        (formJson as INgxViewBuilderValidateDataOptions | null | undefined) ?? options,
      );
    }

    const parsedStructure = this.parseStructureInput(formJson as IStructure | string);

    if (!parsedStructure) {
      return this.createValidationResult(
        false,

        [this.createInputValidationIssue('formJson is invalid or incomplete.')],

        options,
      );
    }

    const parsedData = this.parseDataInput(dataJson);

    if (parsedData === null) {
      return this.createValidationResult(
        false,

        [this.createInputValidationIssue('dataJson is invalid. Must be a JSON object.')],

        options,
      );
    }

    if (!this.isValidationSandbox) {
      // A given structure is built in a throwaway instance, so validating it never
      // replaces the structure or the data of the view this instance renders.
      const sandboxInjector = createEnvironmentInjector(
        createValidationSandboxProviders(),
        this.environmentInjector,
      );
      try {
        const sandbox = sandboxInjector.get(NgxViewBuilderApiService);
        this.replayInheritedRegistrationsInto(sandbox);
        const result = await sandbox.validateData(parsedStructure, parsedData, {
          ...options,
          emitValidationEvent: false,
        });
        return this.createValidationResult(result.isValid, result.issues, options);
      } finally {
        sandboxInjector.destroy();
      }
    }

    try {
      this.rendererService.toModel(parsedStructure);

      this.dataService.setData(parsedData);

      this.rendererService.applyInitialData();

      this.rendererService.applyDependencies();

      await this.preloadValidationOptionDataSources();

      await this.evaluateExpressionsForValidation();

      // A throwaway sandbox: nothing is shown, so the skipped elements can simply be included.
      await this.validatorService.evaluateAllValidators(this.resolveValidatorScope(options));

      const issues = this.collectValidationIssues(options);

      return this.createValidationResult(issues.length === 0, issues, options);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to execute validation.';

      return this.createValidationResult(
        false,

        [this.createInputValidationIssue(errorMessage)],

        options,
      );
    }
  }

  private resolveValidatorScope(
    options?: INgxViewBuilderValidateDataOptions,
  ): { includeHidden: boolean; includeDisabled: boolean } | undefined {
    const includeHidden = Boolean(options?.includeHidden);
    const includeDisabled = Boolean(options?.includeDisabled);
    return includeHidden || includeDisabled ? { includeHidden, includeDisabled } : undefined;
  }

  private isValidateOptionsObject(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }
    const keys = Object.keys(value as Record<string, unknown>);
    return (
      keys.length === 0 ||
      keys.every((key) => ['emitValidationEvent', 'includeHidden', 'includeDisabled'].includes(key))
    );
  }

  private async validateCurrentView(
    options?: INgxViewBuilderValidateDataOptions | null,
  ): Promise<INgxViewBuilderValidationEvent> {
    await this.validatorService.validateForm();
    const scope = this.resolveValidatorScope(options ?? undefined);
    if (!scope) {
      const issues = this.collectValidationIssues(options ?? undefined);
      return this.createValidationResult(issues.length === 0, issues, options ?? undefined);
    }
    // Hidden or disabled elements must not keep errors on screen after the call, so the
    // view is validated once more the normal way once their issues are collected.
    await this.validatorService.evaluateAllValidators(scope);
    const issues = this.collectValidationIssues(options ?? undefined);
    await this.validatorService.evaluateAllValidators();
    return this.createValidationResult(issues.length === 0, issues, options ?? undefined);
  }

  notifyComplete(
    isValid: boolean,

    data: Record<string, unknown>,

    issues: INgxViewBuilderValidationIssue[],
  ): void {
    this.onComplete.fire({
      isValid,

      data: data ?? {},

      issues: issues ?? [],
    });

    void this.triggerEngine.handleEvent('completed', {
      isValid,

      data: data ?? {},

      issues: issues ?? [],
    });
  }

  notifySaveRequested(source: NgxViewBuilderSaveRequestedSource = 'api'): void {
    this.scheduleStructureChanged();

    this.onSaveRequested.fire({
      source,

      timestamp: Date.now(),
    });

    void this.triggerEngine.handleEvent('saveRequested', {
      source,

      timestamp: Date.now(),
    });
  }

  registerRenderRoot(root: HTMLElement | ShadowRoot | null): void {
    this.renderRoot = root;
    this.runtimeToastService.setStyleHost(root);
  }

  getRenderRoot(): HTMLElement | ShadowRoot | null {
    return this.renderRoot;
  }

  notifyBeforeRender(tab: NgxViewBuilderBuilderTabCode): void {
    this.onBeforeRender.fire({
      tab,

      root: this.renderRoot,

      phase: 'beforeRender',
    });

    void this.triggerEngine.handleEvent('beforeLoad', {
      tab,

      root: this.renderRoot,

      phase: 'beforeRender',
    });
  }

  notifyRender(tab: NgxViewBuilderBuilderTabCode): void {
    this.onRender.fire({
      tab,

      root: this.renderRoot,

      phase: 'render',
    });

    this.emitElementRenderLifecycle(tab, 'render');

    this.processService.ensureInitialized();

    void this.rulesEngine.evaluate('init', {
      tab,

      root: this.renderRoot,

      phase: 'render',
    });

    void this.triggerEngine.handleEvent('onLoad', {
      tab,

      root: this.renderRoot,

      phase: 'render',
    });
  }

  notifyAfterRender(tab: NgxViewBuilderBuilderTabCode): void {
    this.onAfterRender.fire({
      tab,

      root: this.renderRoot,

      phase: 'afterRender',
    });

    this.emitElementRenderLifecycle(tab, 'afterRender');

    void this.triggerEngine.handleEvent('afterLoad', {
      tab,

      root: this.renderRoot,

      phase: 'afterRender',
    });
  }

  notifyDynamicTableRowAdded(event: Omit<INgxViewBuilderRepeaterRowEvent, 'timestamp'>): void {
    this.onDynamicTableRowAdded.fire({ ...event, timestamp: Date.now() });
  }

  notifyDynamicTableRowRemoved(event: Omit<INgxViewBuilderRepeaterRowEvent, 'timestamp'>): void {
    this.onDynamicTableRowRemoved.fire({ ...event, timestamp: Date.now() });
  }

  notifyDynamicPanelItemAdded(event: Omit<INgxViewBuilderRepeaterRowEvent, 'timestamp'>): void {
    this.onDynamicPanelItemAdded.fire({ ...event, timestamp: Date.now() });
  }

  notifyDynamicPanelItemRemoved(event: Omit<INgxViewBuilderRepeaterRowEvent, 'timestamp'>): void {
    this.onDynamicPanelItemRemoved.fire({ ...event, timestamp: Date.now() });
  }

  notifyFileUploadFilesAdded(event: Omit<INgxViewBuilderFileUploadFilesEvent, 'timestamp'>): void {
    this.onFileUploadFilesAdded.fire({ ...event, timestamp: Date.now() });
  }

  notifyFileUploadFileRemoved(event: Omit<INgxViewBuilderFileUploadFilesEvent, 'timestamp'>): void {
    this.onFileUploadFileRemoved.fire({ ...event, timestamp: Date.now() });
  }

  notifyElementTabChanged(event: Omit<INgxViewBuilderElementTabChangedEvent, 'timestamp'>): void {
    this.onElementTabChanged.fire({ ...event, timestamp: Date.now() });
  }

  notifyAccordionItemToggled(event: Omit<INgxViewBuilderAccordionItemToggledEvent, 'timestamp'>): void {
    this.onAccordionItemToggled.fire({ ...event, timestamp: Date.now() });
  }

  setStructure(rawStructure: IStructure): void {
    // Host entry point that bypasses BuilderModel, so it has to migrate too.
    const structure = this.structureMigrationService.migrate(rawStructure);
    if (!structure) {
      return;
    }

    this.captureStructureSource(structure);
    const runtimeVariableSync = this.ensureRuntimeVariableDefinitions(structure);

    if (this.builderAdapter) {
      // The template library lives on the edited structure, but an exported structure only
      // carries the templates its elements use. Library templates the incoming structure
      // does not define are kept, so loading a view does not empty the Templates tab.
      const liveStructure = this.getBuilderStructureModel() as IStructure | null;
      if (liveStructure) {
        const incoming = this.readStructureTemplates(structure);
        const incomingNames = new Set(incoming.map((template) => template.name));
        const kept = this.readStructureTemplates(liveStructure).filter(
          (template) => !incomingNames.has(template.name),
        );
        if (kept.length > 0) {
          this.writeStructureTemplates(structure, [...incoming, ...kept]);
        }
      }
      // The builder renders from the models syncStructure builds; a second set from
      // toModel would take over the element lookup and leave every later property write
      // landing on models the canvas never shows.
      this.builderAdapter.syncStructure(structure);
    } else {
      // A view already on screen goes through the same render lifecycle the runtime
      // component runs for a new [pageJson], so render listeners see the reload too.
      const isRenderedView = Boolean(this.renderRoot) && Boolean(this.parentNgxViewBuilderApi);
      if (isRenderedView) {
        this.notifyBeforeRender('preview' as NgxViewBuilderBuilderTabCode);
      }
      this.structureRenderer().toModel(structure);
      if (isRenderedView) {
        this.notifyRender('preview' as NgxViewBuilderBuilderTabCode);
        setTimeout(() => this.notifyAfterRender('preview' as NgxViewBuilderBuilderTabCode), 0);
      }
    }

    this.runtimeVariablesService.setMappings(runtimeVariableSync.definitions);

    this.processService.ensureInitialized();

    void this.rulesEngine.evaluate('init', {
      structure,
    });

    this.scheduleStructureChanged();
  }

  getStructure(): IStructure | null {
    const delegatedApi = this.resolveStructureDelegateApi();
    if (delegatedApi) {
      return delegatedApi.getStructure();
    }

    const sourceStructure = this.getStructureSourceValue();

    if (sourceStructure) {
      return sourceStructure;
    }

    const structureModel = this.getCurrentStructureModel();

    if (!structureModel) {
      return null;
    }

    return this.rendererService.toObject(structureModel as any);
  }

  getStructureModel(): IStructure | null {
    const delegatedApi = this.resolveStructureDelegateApi();
    if (delegatedApi) {
      return delegatedApi.getStructureModel();
    }

    return (this.getCurrentStructureModel() as IStructure | null) ?? null;
  }

  updateStructure(updater: (structure: IStructure) => void): boolean {
    const delegatedApi = this.resolveStructureDelegateApi();
    if (delegatedApi) {
      return delegatedApi.updateStructure(updater);
    }

    if (this.getBuilderStructureModel()) {
      // The builder's live models would change behind the canvas's back; the change is
      // made on a plain copy and loaded back like any other structure, so the canvas,
      // the properties panel and the undo history all see it.
      const copy = this.getStructure();

      if (!copy || typeof updater !== 'function') {
        return false;
      }

      const templates = this.readStructureTemplates(
        this.getBuilderStructureModel() as IStructure,
      );

      updater(copy);

      // The export keeps only templates in use; the rest of the library is carried over.
      if (!Array.isArray(copy.settings?.templates) || copy.settings.templates.length === 0) {
        this.writeStructureTemplates(copy, templates);
      }

      // Bracketed like an AI batch: the state before is pushed first (it may never have
      // been), then the change, so Undo steps back exactly over this update.
      this.builderAdapter?.captureHistoryCheckpoint();

      this.setStructure(copy);

      this.builderAdapter?.captureHistoryCheckpoint();

      return true;
    }

    const structure = this.getMutableStructureSource();

    if (!structure || typeof updater !== 'function') {
      return false;
    }

    updater(structure);

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return true;
    }

    this.scheduleStructureChanged();

    return true;
  }

  getSettings(): IStructure['settings'] | null {
    const structure = this.getStructure();

    if (!structure?.settings) {
      return null;
    }

    return {
      ...structure.settings,
    };
  }

  getSetting(settingKey: string): unknown {
    const structure = this.getMutableStructureSource();

    if (!structure?.settings) {
      return undefined;
    }

    const normalizedSettingKey = String(settingKey ?? '').trim();

    if (!normalizedSettingKey) {
      return undefined;
    }

    return get(structure.settings as Record<string, unknown>, normalizedSettingKey);
  }

  setSetting(settingKey: string, value: unknown): boolean {
    // The plain source, not the live model: a rebuild serializes it, and live models of
    // repeaters and tables point back at their parents.
    const structure = this.getMutableStructureSource();

    const normalizedSettingKey = String(settingKey ?? '').trim();

    if (!structure || !normalizedSettingKey) {
      return false;
    }

    const settings = this.ensureStructureSettingsModel(structure);

    const previousValue = get(settings as Record<string, unknown>, normalizedSettingKey);

    if (isEqual(previousValue, value)) {
      return true;
    }

    set(settings as Record<string, unknown>, normalizedSettingKey, value);

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return true;
    }

    this.scheduleStructureChanged();

    return true;
  }

  patchSettings(settingsPatch: Record<string, unknown> | null | undefined): boolean {
    const structure = this.getMutableStructureSource();

    if (!structure || !settingsPatch || typeof settingsPatch !== 'object') {
      return false;
    }

    const settings = this.ensureStructureSettingsModel(structure);

    let hasChanges = false;

    Object.entries(settingsPatch).forEach(([settingKey, value]) => {
      const normalizedSettingKey = String(settingKey ?? '').trim();

      if (!normalizedSettingKey) {
        return;
      }

      const previousValue = get(settings as Record<string, unknown>, normalizedSettingKey);

      if (isEqual(previousValue, value)) {
        return;
      }

      set(settings as Record<string, unknown>, normalizedSettingKey, value);

      hasChanges = true;
    });

    if (!hasChanges) {
      return true;
    }

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return true;
    }

    this.scheduleStructureChanged();

    return true;
  }

  replaceSettings(settings: IStructure['settings'] | null | undefined): boolean {
    const structure = this.getMutableStructureSource();

    if (!structure || !settings) {
      return false;
    }

    structure.settings = {
      ...settings,
    };

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return true;
    }

    this.scheduleStructureChanged();

    return true;
  }

  updateSettings(updater: (settings: IStructure['settings']) => void): boolean {
    const structure = this.getMutableStructureSource();

    if (!structure || typeof updater !== 'function') {
      return false;
    }

    const settings = this.ensureStructureSettingsModel(structure);

    updater(settings);

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(structure);
      return true;
    }

    this.scheduleStructureChanged();

    return true;
  }

  setData(data: Record<string, unknown>): void {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      delegatedApi.setData(data);
      return;
    }

    this.dataService.setData(data);
  }

  /**
   * The view's data as the host sees it. The library keeps its own state next to it under
   * `__` keys (`__variables`, `__route`, `__external`); those are left out unless
   * `includeInternal` asks for them, e.g. to build an expression context.
   */
  getData(options?: { includeInternal?: boolean }): Record<string, unknown> {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getData(options);
    }

    const data = this.dataService.getData();

    if (options?.includeInternal) {
      return data;
    }

    return Object.fromEntries(Object.entries(data ?? {}).filter(([key]) => !key.startsWith('__')));
  }

  setTableSettings(
    identifier: string,

    settings: INgxViewBuilderTableColumnSetting[],

    options?: {
      tableName?: string | null;

      elementName?: string | null;

      source?: 'host' | 'localStorage' | 'dataSource' | 'user';
    },
  ): void {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      delegatedApi.setTableSettings(identifier, settings, options);
      return;
    }

    const normalizedIdentifier = String(identifier ?? '').trim();

    const normalizedElementName = String(options?.elementName ?? normalizedIdentifier).trim();

    const normalizedTableName = String(options?.tableName ?? normalizedIdentifier).trim();

    const normalizedSettings = this.normalizeTableSettings(settings);

    if (!normalizedIdentifier && !normalizedElementName && !normalizedTableName) {
      return;
    }

    if (normalizedIdentifier) {
      this.tableSettingsStore.set(normalizedIdentifier, normalizedSettings);
    }

    if (normalizedElementName) {
      this.tableSettingsStore.set(normalizedElementName, normalizedSettings);
    }

    if (normalizedTableName) {
      this.tableSettingsStore.set(normalizedTableName, normalizedSettings);
    }

    const changedEvent = {
      tableName: normalizedTableName,

      elementName: normalizedElementName,

      settings: this.cloneTableSettings(normalizedSettings),

      source: options?.source ?? 'host',
    } satisfies INgxViewBuilderTableSettingsEvent;
    this.onTableSettingsChanged.fire(changedEvent);
    this.parentNgxViewBuilderApi?.onTableSettingsChanged.fire({
      ...changedEvent,
      settings: this.cloneTableSettings(changedEvent.settings),
    });

    const appliedEvent = {
      tableName: normalizedTableName,

      elementName: normalizedElementName,

      settings: this.cloneTableSettings(normalizedSettings),

      source: options?.source ?? 'host',
    } satisfies INgxViewBuilderTableSettingsAppliedEvent;
    this.onTableSettingsApplied.fire(appliedEvent);
    this.parentNgxViewBuilderApi?.onTableSettingsApplied.fire({
      ...appliedEvent,
      settings: this.cloneTableSettings(appliedEvent.settings),
    });
  }

  getTableSettings(identifier: string): INgxViewBuilderTableColumnSetting[] | null {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getTableSettings(identifier);
    }

    const normalizedIdentifier = String(identifier ?? '').trim();

    if (!normalizedIdentifier) {
      return null;
    }

    const settings = this.tableSettingsStore.get(normalizedIdentifier);

    return settings ? this.cloneTableSettings(settings) : null;
  }

  requestTableSettings(
    tableName: string,

    elementName: string,

    currentSettings: INgxViewBuilderTableColumnSetting[],
  ): void {
    const requestEvent = {
      tableName: String(tableName ?? '').trim(),

      elementName: String(elementName ?? '').trim(),

      currentSettings: this.cloneTableSettings(currentSettings),
    } satisfies INgxViewBuilderTableSettingsRequestEvent;
    this.onTableSettingsRequested.fire(requestEvent);
    this.parentNgxViewBuilderApi?.onTableSettingsRequested.fire({
      ...requestEvent,
      currentSettings: this.cloneTableSettings(requestEvent.currentSettings),
    });
  }

  setTableFilters(
    identifier: string,

    filters: unknown[],

    options?: {
      tableName?: string | null;

      elementName?: string | null;

      source?: 'host' | 'user' | 'savedFilter';

      savedFilter?: INgxViewBuilderTableSavedFilter | null;
    },
  ): void {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      delegatedApi.setTableFilters(identifier, filters, options);
      return;
    }

    const normalizedIdentifier = String(identifier ?? '').trim();
    const normalizedElementName = String(options?.elementName ?? normalizedIdentifier).trim();
    const normalizedTableName = String(options?.tableName ?? normalizedIdentifier).trim();
    const normalizedFilters = this.cloneTableFilters(filters);
    const normalizedSavedFilter = this.normalizeTableSavedFilter(options?.savedFilter ?? null);

    if (!normalizedIdentifier && !normalizedElementName && !normalizedTableName) {
      return;
    }

    if (normalizedIdentifier) {
      this.tableFiltersStore.set(normalizedIdentifier, normalizedFilters);
    }

    if (normalizedElementName) {
      this.tableFiltersStore.set(normalizedElementName, normalizedFilters);
    }

    if (normalizedTableName) {
      this.tableFiltersStore.set(normalizedTableName, normalizedFilters);
    }

    const changedEvent = {
      tableName: normalizedTableName,
      elementName: normalizedElementName,
      filters: this.cloneTableFilters(normalizedFilters),
      source: options?.source ?? 'host',
      savedFilter: normalizedSavedFilter ? this.cloneTableSavedFilter(normalizedSavedFilter) : null,
    } satisfies INgxViewBuilderTableFiltersEvent;
    this.onTableFiltersChanged.fire(changedEvent);
    this.parentNgxViewBuilderApi?.onTableFiltersChanged.fire({
      ...changedEvent,
      filters: this.cloneTableFilters(changedEvent.filters),
      savedFilter: changedEvent.savedFilter
        ? this.cloneTableSavedFilter(changedEvent.savedFilter)
        : null,
    });

    const appliedEvent = {
      tableName: normalizedTableName,
      elementName: normalizedElementName,
      filters: this.cloneTableFilters(normalizedFilters),
      source: options?.source ?? 'host',
      savedFilter: normalizedSavedFilter ? this.cloneTableSavedFilter(normalizedSavedFilter) : null,
    } satisfies INgxViewBuilderTableFiltersAppliedEvent;
    this.onTableFiltersApplied.fire(appliedEvent);
    this.parentNgxViewBuilderApi?.onTableFiltersApplied.fire({
      ...appliedEvent,
      filters: this.cloneTableFilters(appliedEvent.filters),
      savedFilter: appliedEvent.savedFilter
        ? this.cloneTableSavedFilter(appliedEvent.savedFilter)
        : null,
    });
  }

  getTableFilters(identifier: string): unknown[] | null {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getTableFilters(identifier);
    }

    const normalizedIdentifier = String(identifier ?? '').trim();

    if (!normalizedIdentifier) {
      return null;
    }

    const filters = this.tableFiltersStore.get(normalizedIdentifier);

    return filters ? this.cloneTableFilters(filters) : null;
  }

  setTableSavedFilters(
    identifier: string,

    filters: INgxViewBuilderTableSavedFilter[],

    options?: {
      tableName?: string | null;

      elementName?: string | null;

      source?: 'host' | 'localStorage' | 'dataSource' | 'user';
    },
  ): void {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      delegatedApi.setTableSavedFilters(identifier, filters, options);
      return;
    }

    const normalizedIdentifier = String(identifier ?? '').trim();
    const normalizedElementName = String(options?.elementName ?? normalizedIdentifier).trim();
    const normalizedTableName = String(options?.tableName ?? normalizedIdentifier).trim();
    const normalizedFilters = this.normalizeTableSavedFilters(filters);
    if (!normalizedIdentifier && !normalizedElementName && !normalizedTableName) {
      return;
    }
    if (normalizedIdentifier) {
      this.tableSavedFiltersStore.set(normalizedIdentifier, normalizedFilters);
    }
    if (normalizedElementName) {
      this.tableSavedFiltersStore.set(normalizedElementName, normalizedFilters);
    }
    if (normalizedTableName) {
      this.tableSavedFiltersStore.set(normalizedTableName, normalizedFilters);
    }
    const changedEvent = {
      tableName: normalizedTableName,
      elementName: normalizedElementName,
      filters: this.cloneTableSavedFilters(normalizedFilters),
      source: options?.source ?? 'host',
    } satisfies INgxViewBuilderTableSavedFiltersEvent;
    this.onTableSavedFiltersChanged.fire(changedEvent);
    this.parentNgxViewBuilderApi?.onTableSavedFiltersChanged.fire({
      ...changedEvent,
      filters: this.cloneTableSavedFilters(changedEvent.filters),
    });
  }

  getTableSavedFilters(identifier: string): INgxViewBuilderTableSavedFilter[] | null {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getTableSavedFilters(identifier);
    }

    const normalizedIdentifier = String(identifier ?? '').trim();
    if (!normalizedIdentifier) {
      return null;
    }
    const filters = this.tableSavedFiltersStore.get(normalizedIdentifier);
    return filters ? this.cloneTableSavedFilters(filters) : null;
  }

  requestTableSavedFilters(
    tableName: string,

    elementName: string,

    currentFilters: INgxViewBuilderTableSavedFilter[],
  ): void {
    const requestEvent = {
      tableName: String(tableName ?? '').trim(),
      elementName: String(elementName ?? '').trim(),
      currentFilters: this.cloneTableSavedFilters(currentFilters),
    } satisfies INgxViewBuilderTableSavedFiltersRequestEvent;
    this.onTableSavedFiltersRequested.fire(requestEvent);
    this.parentNgxViewBuilderApi?.onTableSavedFiltersRequested.fire({
      ...requestEvent,
      currentFilters: this.cloneTableSavedFilters(requestEvent.currentFilters),
    });
  }

  requestTableSavedFilterSave(
    tableName: string,

    elementName: string,

    filter: INgxViewBuilderTableSavedFilter,

    currentFilters: INgxViewBuilderTableSavedFilter[],
  ): void {
    const normalizedFilter = this.normalizeTableSavedFilter(filter);

    if (!normalizedFilter) {
      return;
    }

    const requestEvent = {
      tableName: String(tableName ?? '').trim(),
      elementName: String(elementName ?? '').trim(),
      filter: this.cloneTableSavedFilter(normalizedFilter),
      currentFilters: this.cloneTableSavedFilters(currentFilters),
    } satisfies INgxViewBuilderTableSavedFilterSaveRequestedEvent;
    this.onTableSavedFilterSaveRequested.fire(requestEvent);
    this.parentNgxViewBuilderApi?.onTableSavedFilterSaveRequested.fire({
      ...requestEvent,
      filter: this.cloneTableSavedFilter(requestEvent.filter),
      currentFilters: this.cloneTableSavedFilters(requestEvent.currentFilters),
    });
  }

  requestTableSettingsSave(
    tableName: string,

    elementName: string,

    settings: INgxViewBuilderTableColumnSetting[],
  ): void {
    const requestEvent = {
      tableName: String(tableName ?? '').trim(),
      elementName: String(elementName ?? '').trim(),
      settings: this.cloneTableSettings(settings),
    } satisfies INgxViewBuilderTableSettingsSaveRequestedEvent;
    this.onTableSettingsSaveRequested.fire(requestEvent);
    this.parentNgxViewBuilderApi?.onTableSettingsSaveRequested.fire({
      ...requestEvent,
      settings: this.cloneTableSettings(requestEvent.settings),
    });
  }

  markPristine(): void {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      delegatedApi.markPristine();
      return;
    }

    this.dataService.markPristine();
  }

  isDirty(): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.isDirty();
    }

    return this.dataService.isDirty();
  }

  private registerScopedChildApi(api: NgxViewBuilderApiService): void {
    if (this.scopedChildApis.includes(api)) {
      return;
    }
    this.scopedChildApis = [...this.scopedChildApis, api];
    // A runtime or <nvb-scope> instance gets its own services, so everything the host
    // registered on the root before it existed is replayed into it.
    this.replayInheritedRegistrationsInto(api);
  }

  private replayInheritedRegistrationsInto(api: NgxViewBuilderApiService): void {
    this.inheritedRegistrations.forEach(({ method, args }) => {
      api.invokeBridgedMethod(method, args);
    });
  }

  /**
   * Two kinds of root calls have to reach the instance-scoped services a runtime view or
   * <nvb-scope> creates for itself:
   *
   * - registrations and host-wide settings (functions, validator types, elements, context,
   *   theme…) are recorded, applied to every live child and replayed into later ones;
   * - calls about "the view" (structure, values, lookup, validation…) go to the active
   *   child view whenever the root does not own a view itself, which only the designer does.
   */
  private readonly inheritedRegistrations: { method: string; args: unknown[] }[] = [];

  private bridgedCallDepth = 0;

  private installScopeBridging(): void {
    const target = this as unknown as Record<string, (...args: unknown[]) => unknown>;

    INHERITED_API_METHODS.forEach((method) => {
      const original = target[method];
      if (typeof original !== 'function') {
        return;
      }
      target[method] = (...args: unknown[]) => {
        const isOutermost = this.bridgedCallDepth === 0;
        this.bridgedCallDepth += 1;
        try {
          const result = original.apply(this, args);
          if (isOutermost) {
            this.recordInheritedRegistration(method, args);
            this.scopedChildApis.forEach((child) => child.invokeBridgedMethod(method, args));
          }
          return result;
        } finally {
          this.bridgedCallDepth -= 1;
        }
      };
    });

    VIEW_DELEGATED_API_METHODS.forEach((method) => {
      const original = target[method];
      if (typeof original !== 'function') {
        return;
      }
      target[method] = (...args: unknown[]) => {
        const delegate = this.resolveViewDelegateApi();
        if (delegate) {
          return delegate.invokeBridgedMethod(method, args);
        }
        return original.apply(this, args);
      };
    });
  }

  /**
   * A setting the host changes again (the language every time a person switches it)
   * would otherwise pile up one replay entry per call. Only its last value matters, and a
   * full replace of the content translations makes the earlier ones irrelevant too.
   */
  private recordInheritedRegistration(method: string, args: unknown[]): void {
    const replacesEarlier =
      method === 'setLanguage' || (method === 'setContentTranslations' && args[1] === false);
    if (replacesEarlier) {
      for (let index = this.inheritedRegistrations.length - 1; index >= 0; index -= 1) {
        if (this.inheritedRegistrations[index].method === method) {
          this.inheritedRegistrations.splice(index, 1);
        }
      }
    }
    this.inheritedRegistrations.push({ method, args });
  }

  private invokeBridgedMethod(method: string, args: unknown[]): unknown {
    const fn = (this as unknown as Record<string, (...args: unknown[]) => unknown>)[method];
    return typeof fn === 'function' ? fn.apply(this, args) : undefined;
  }

  private resolveViewDelegateApi(): NgxViewBuilderApiService | null {
    if (this.builderAdapter) {
      return null;
    }
    return this.resolveScopedChildApi();
  }

  private unregisterScopedChildApi(api: NgxViewBuilderApiService): void {
    this.scopedChildApis = this.scopedChildApis.filter((candidate) => candidate !== api);
  }

  private resolveScopedChildApi(): NgxViewBuilderApiService | null {
    if (this.parentNgxViewBuilderApi) {
      return null;
    }
    return this.scopedChildApis.at(-1) ?? null;
  }

  /**
   * In the designer the root owns the edited view, and a preview runtime inside it must
   * not take over getStructure(). A root setStructure() made while a runtime view is on
   * screen goes to that view, so it no longer pins the root to a structure of its own.
   */
  private resolveStructureDelegateApi(): NgxViewBuilderApiService | null {
    return this.resolveViewDelegateApi();
  }

  async reloadDataSource(
    elementNameOrPath: string,

    dataSourceName?: string,

    runtimeContext?: Record<string, unknown>,
  ): Promise<unknown | null> {
    const resolvedElement = this.resolveElementModel(elementNameOrPath);

    const elementRecord =
      resolvedElement && typeof resolvedElement === 'object'
        ? (resolvedElement as Record<string, unknown>)
        : null;

    let sourceName = String(dataSourceName ?? '').trim();

    if (!sourceName && elementRecord) {
      sourceName = String(elementRecord['tableDataSourceName'] ?? '').trim();

      if (!sourceName) {
        const elementDataSource = elementRecord['dataSource'];

        if (elementDataSource && typeof elementDataSource === 'object') {
          sourceName = String((elementDataSource as Record<string, unknown>)['name'] ?? '').trim();
        }
      }

      if (!sourceName) {
        sourceName = String(elementRecord['dataSourceName'] ?? '').trim();
      }
    }

    if (!sourceName) {
      sourceName = elementRecord ? '' : String(elementNameOrPath ?? '').trim();
    }

    if (!sourceName) {
      return null;
    }

    const contextElement = this.isElementModel(resolvedElement) ? resolvedElement : undefined;

    try {
      return await firstValueFrom(
        this.dataSourceService.reloadDataSource$(sourceName, contextElement, runtimeContext),
      );
    } catch {
      return null;
    }
  }

  async reloadElementDataSource(
    elementNameOrPath: string,

    runtimeContext?: Record<string, unknown>,
  ): Promise<unknown | null> {
    return this.reloadDataSource(elementNameOrPath, undefined, runtimeContext);
  }

  async reloadElementsByDataSource(
    dataSourceName: string,

    runtimeContext?: Record<string, unknown>,
  ): Promise<unknown[]> {
    const normalizedName = String(dataSourceName ?? '').trim();

    if (!normalizedName) {
      return [];
    }

    const elements = this.resolveDataSourceConsumerElements(normalizedName);

    if (elements.length === 0) {
      const result = await this.reloadDataSource(normalizedName, undefined, runtimeContext);
      return result === null ? [] : [result];
    }

    const results: unknown[] = [];

    for (const element of elements) {
      const result = await this.reloadDataSource(element.name, normalizedName, runtimeContext);

      if (result !== null) {
        results.push(result);
      }
    }

    return results;
  }

  private resolveDataSourceConsumerElements(dataSourceName: string): ElementBaseModel[] {
    const found = new Map<string, ElementBaseModel>();
    const visited = new WeakSet<object>();
    const skippedKeys = new Set([
      'dataService',
      'modelService',
      'structureService',
      'parentElement',
      'onDataSourceChanged',
      'onOptionChanged',
      'onValueChanging',
      'onValueChanged',
    ]);
    const visit = (value: unknown): void => {
      if (!value || typeof value !== 'object' || visited.has(value)) {
        return;
      }
      visited.add(value);
      const record = value as Record<string, unknown>;
      if (this.elementUsesDataSource(record, dataSourceName) && this.isElementModel(value)) {
        const key = String(record['name'] ?? '').trim();
        if (key) {
          found.set(key, value);
        }
      }
      Object.entries(record).forEach(([key, child]) => {
        if (skippedKeys.has(key)) {
          return;
        }
        if (Array.isArray(child)) {
          child.forEach(visit);
        } else if (child && typeof child === 'object') {
          visit(child);
        }
      });
    };
    const structure =
      this.structureService.getPreviewStructure() ?? this.structureService.getStructure();
    Object.values(structure?.elements ?? {}).forEach(visit);
    return Array.from(found.values());
  }

  private elementUsesDataSource(record: Record<string, unknown>, dataSourceName: string): boolean {
    const directNames = [
      record['tableDataSourceName'],
      record['dataSourceName'],
      record['columnSettingsDataSourceName'],
      record['headerMenuDataSourceName'],
    ];
    if (directNames.some((value) => String(value ?? '').trim() === dataSourceName)) {
      return true;
    }
    const dataSource = record['dataSource'] as Record<string, unknown> | undefined;
    return String(dataSource?.['name'] ?? '').trim() === dataSourceName;
  }

  setRuntimeVariableDefinitions(
    definitions: IRuntimeVariableDefinition[],

    replace = true,
  ): void {
    const structure = this.getCurrentStructureModel() as IStructure | null;

    if (!structure) {
      return;
    }

    if (!structure.settings) {
      structure.settings = {
        width: '1182',

        language: 'en',
      } as never;
    }

    const availableDataSourceNames = this.getRuntimeVariableDataSourceNames(structure);

    const normalizedIncoming = this.normalizeRuntimeVariableDefinitions(
      definitions,

      availableDataSourceNames,
    );

    if (replace) {
      structure.settings['variables'] = normalizedIncoming;
    } else {
      const existing = Array.isArray(structure.settings['variables'])
        ? (structure.settings['variables'] as IRuntimeVariableDefinition[])
        : [];

      structure.settings['variables'] = this.normalizeRuntimeVariableDefinitions(
        [...existing, ...normalizedIncoming],

        availableDataSourceNames,
      );
    }

    const finalMappings = this.normalizeRuntimeVariableDefinitions(
      Array.isArray(structure.settings['variables'])
        ? (structure.settings['variables'] as IRuntimeVariableDefinition[])
        : [],

      availableDataSourceNames,
    );

    structure.settings['variables'] = finalMappings;

    // The captured source is what getStructure() and the structure-change sync read, so it
    // has to carry the same definitions or the next sync puts the old ones back.
    if (this.sourceStructureSnapshot) {
      this.sourceStructureSnapshot.settings = {
        ...(this.sourceStructureSnapshot.settings ?? {}),
        variables: cloneValue(finalMappings),
      } as IStructure['settings'];
    }

    this.runtimeVariablesService.setMappings(finalMappings);

    this.scheduleStructureChanged();
  }

  getRuntimeVariableDefinitions(): IRuntimeVariableDefinition[] {
    const structure = this.getCurrentStructureModel() as IStructure | null;

    const mappings = Array.isArray(structure?.settings?.['variables'])
      ? (structure?.settings?.['variables'] as IRuntimeVariableDefinition[])
      : [];

    return this.normalizeRuntimeVariableDefinitions(
      mappings,

      this.getRuntimeVariableDataSourceNames(structure),
    );
  }

  setRuntimeVariableContext(values: Record<string, unknown>, merge = true): void {
    this.runtimeVariablesService.setExternalVariables(values, merge);
  }

  getRuntimeVariableContext(): Record<string, unknown> {
    return this.runtimeVariablesService.getExternalVariables();
  }

  clearRuntimeVariableContext(): void {
    this.runtimeVariablesService.clearExternalVariables();
  }

  configureRuntimeVariables(
    config: INgxViewBuilderRuntimeVariablesConfig | null | undefined,
  ): void {
    if (!config || typeof config !== 'object') {
      return;
    }

    if (Array.isArray(config.mappings)) {
      this.setRuntimeVariableDefinitions(config.mappings, true);
    }

    if (config.external && typeof config.external === 'object') {
      this.setRuntimeVariableContext(config.external, config.mergeExternal !== false);
    }
  }

  async setValue(dataPath: string, value: unknown): Promise<void> {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      await delegatedApi.setValue(dataPath, value);
      return;
    }

    const oldValue = this.dataService.getValue(dataPath);

    this.dataService.onValueChanging.fire({
      sender: null as any,

      dataPath,

      newValue: value,

      oldValue,

      trigger: 'programmatic',
    });

    // DataService dispatches onValueChanged asynchronously from onValueChanging listener.

    await Promise.resolve();
  }

  setElementValue(elementDataPath: string, value: unknown): Promise<void> {
    return this.setValue(elementDataPath, value);
  }

  getElementValue(elementDataPath: string): unknown {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getElementValue(elementDataPath);
    }

    return this.dataService.getValue(elementDataPath);
  }

  setElementErrors(
    elementNameOrPath: string,

    errors: string | readonly string[] | null | undefined,
  ): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.setElementErrors(elementNameOrPath, errors);
    }

    const resolvedElement = this.resolveElementModel(elementNameOrPath);

    if (!this.isElementModel(resolvedElement)) {
      return false;
    }

    this.validatorService.setExternalElementErrors(resolvedElement, errors);

    return true;
  }

  clearElementErrors(elementNameOrPath: string): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.clearElementErrors(elementNameOrPath);
    }

    const resolvedElement = this.resolveElementModel(elementNameOrPath);

    if (!this.isElementModel(resolvedElement)) {
      return false;
    }

    this.validatorService.clearExternalElementErrors(resolvedElement);

    return true;
  }

  getElementErrors(elementNameOrPath: string): string[] {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getElementErrors(elementNameOrPath);
    }

    const resolvedElement = this.resolveElementModel(elementNameOrPath);

    if (!this.isElementModel(resolvedElement)) {
      return [];
    }

    return Array.isArray(resolvedElement.errors) ? [...resolvedElement.errors] : [];
  }

  /** Merges values into the current data; every key goes through the same path as setValue. */
  async setElementsData(data: Record<string, unknown>): Promise<void> {
    if (!data || typeof data !== 'object') {
      return;
    }
    for (const [dataPath, value] of Object.entries(data)) {
      await this.setValue(dataPath, value);
    }
  }

  /**
   * The view as an AI tool definition: one argument per field a person fills in, with
   * types, choices and limits. Hand it to your own assistant (MCP, function calling) and
   * pass what it sends back to applyToolInput().
   */
  toToolSchema(options?: INgxViewBuilderToolSchemaOptions): INgxViewBuilderToolSchema {
    return buildViewToolSchema(this.getStructure(), options);
  }

  /**
   * Fills the view from an AI tool call. Only fields the tool schema offers are written;
   * anything else is reported back, never applied. Nothing is submitted: the person
   * still reviews the form and presses Submit themselves.
   *
   * The result names fields and validation messages, never the values in the form, so
   * it can go back to the model without handing it more personal data than it sent.
   */
  async applyToolInput(
    input: Record<string, unknown> | null | undefined,
    options?: INgxViewBuilderToolSchemaOptions & { validate?: boolean },
  ): Promise<INgxViewBuilderToolInputResult> {
    const schema = this.toToolSchema(options);
    const properties = (schema.inputSchema['properties'] ?? {}) as Record<string, Record<string, unknown>>;
    const applied: string[] = [];
    const ignored: { field: string; reason: string }[] = [];

    const write = async (path: string, value: unknown, fieldSchema: Record<string, unknown> | undefined): Promise<void> => {
      if (!fieldSchema) {
        ignored.push({ field: path, reason: 'not a field this tool fills' });

        return;
      }

      const nested = fieldSchema['properties'] as Record<string, Record<string, unknown>> | undefined;

      if (fieldSchema['type'] === 'object' && nested) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          ignored.push({ field: path, reason: 'expected an object' });

          return;
        }

        for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
          await write(`${path}.${key}`, child, nested[key]);
        }

        return;
      }

      const coerced = coerceToolValue(value, fieldSchema);

      if (coerced.error) {
        ignored.push({ field: path, reason: coerced.error });

        return;
      }

      await this.setValue(path, coerced.value);
      applied.push(path);
    };

    for (const [key, value] of Object.entries(input && typeof input === 'object' ? input : {})) {
      await write(key, value, properties[key]);
    }

    if (options?.validate === false) {
      return { applied, ignored };
    }

    const validation = await this.validateData({ emitValidationEvent: false });

    return {
      applied,
      ignored,
      isValid: validation.isValid,
      issues: validation.issues.map((issue) => ({ field: issue.dataPath || issue.elementName, errors: issue.errors })),
    };
  }

  /**
   * Offers the view to an AI agent built into the browser (WebMCP,
   * `navigator.modelContext`), so the agent can fill it for the person using the page.
   * Off until the host calls this; returns the function that takes the tool away again.
   * A browser without WebMCP gets a no-op.
   */
  registerWebMcpTool(options?: INgxViewBuilderToolSchemaOptions): () => void {
    const modelContext = (globalThis.navigator as unknown as { modelContext?: INgxViewBuilderWebMcpModelContext } | undefined)
      ?.modelContext;

    if (!modelContext || typeof modelContext.registerTool !== 'function') {
      return () => undefined;
    }

    const schema = this.toToolSchema(options);
    let registration: { unregister?: () => void } | void;

    try {
      registration = modelContext.registerTool({
        name: schema.name,
        description: schema.description,
        inputSchema: schema.inputSchema,
        annotations: { readOnlyHint: false, destructiveHint: false },
        execute: async (input: Record<string, unknown>) => {
          const result = await this.applyToolInput(input, options);

          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        },
      });
    } catch {
      return () => undefined;
    }

    return () => {
      try {
        if (registration && typeof registration.unregister === 'function') {
          registration.unregister();
        } else {
          modelContext.unregisterTool?.(schema.name);
        }
      } catch {
        // The page is going away or the agent already dropped the tool.
      }
    };
  }

  setApplicationLocale(locale: string): void {
    if (!this.applicationLocaleService.setLocale(locale)) {
      return;
    }

    this.lastStructureChangeSnapshot = null;
    this.scheduleStructureChanged();
  }

  getApplicationLocale(): string {
    return this.applicationLocaleService.getLocale();
  }

  setLocale(locale: string): void {
    const nextLocale = this.normalizeLocaleCode(locale);

    // The formatter switches right away, not only when a view is (re)rendered with the
    // saved setting; that is what getApplicationLocale() reports.
    if (nextLocale) {
      this.applicationLocaleService.setLocale(nextLocale);
    }

    const creatorStructure = this.getMutableStructureSource();

    if (!creatorStructure?.settings) {
      return;
    }

    if (String(creatorStructure.settings.locale ?? '') === nextLocale) {
      return;
    }

    if (nextLocale) {
      creatorStructure.settings.locale = nextLocale;
    } else {
      delete creatorStructure.settings.locale;
    }

    if (this.shouldRebuildFromStructureSource()) {
      this.setStructure(creatorStructure);
      return;
    }

    this.scheduleStructureChanged();
  }

  setTheme(theme: NgxViewBuilderThemeMode | Record<string, string>): void {
    if (typeof theme === 'string') {
      this.setThemeMode(theme);

      this.setCssVariables(this.resolveThemeModeVariables(theme));

      return;
    }

    this.setCssVariables(theme);
  }

  private normalizeCustomThemeDefinition(
    theme: INgxViewBuilderCustomThemeDefinition | null | undefined,
  ): INgxViewBuilderCustomThemeDefinition | null {
    if (!theme || typeof theme !== 'object') {
      return null;
    }

    const shared = this.normalizeCssVariablesMap(theme.shared);

    const light = this.normalizeCssVariablesMap(theme.light);

    const dark = this.normalizeCssVariablesMap(theme.dark);

    if (
      Object.keys(shared).length === 0 &&
      Object.keys(light).length === 0 &&
      Object.keys(dark).length === 0
    ) {
      return null;
    }

    return {
      mergeWithDefaults: theme.mergeWithDefaults !== false,

      shared,

      light,

      dark,
    };
  }

  private normalizeCssVariablesMap(value: unknown): Record<string, string> {
    if (!value || typeof value !== 'object') {
      return {};
    }

    const normalized: Record<string, string> = {};

    Object.keys(value as Record<string, unknown>).forEach((name) => {
      const rawValue = (value as Record<string, unknown>)[name];

      if (rawValue === undefined || rawValue === null) {
        return;
      }

      normalized[name.startsWith('--') ? name : `--${name}`] = String(rawValue);
    });

    return normalized;
  }

  private resolveThemeModeVariables(mode: NgxViewBuilderThemeMode): Record<string, string> {
    const defaults = resolveThemeVariables(mode);

    const customTheme = this.currentCustomTheme;

    if (!customTheme) {
      return defaults;
    }

    const shared = { ...(customTheme.shared ?? {}) };

    const scoped =
      mode === 'dark' ? { ...(customTheme.dark ?? {}) } : { ...(customTheme.light ?? {}) };

    if (Object.keys(shared).length === 0 && Object.keys(scoped).length === 0) {
      return defaults;
    }

    if (customTheme.mergeWithDefaults === false) {
      return {
        ...shared,

        ...scoped,
      };
    }

    return {
      ...defaults,

      ...shared,

      ...scoped,
    };
  }

  registerElementGroup(group: INgxViewBuilderCustomElementGroup): void {
    const code = String(group?.code ?? '').trim();

    const label = String(group?.label ?? '').trim();

    if (!code || !label) {
      return;
    }

    const normalizedGroup = {
      code,

      label,

      icon: String(group?.icon ?? 'extension').trim() || 'extension',

      order: group?.order,
    } as ElementGroup;

    this.customElementGroups.set(code, normalizedGroup);

    this.builderAdapter?.registerElementGroup(normalizedGroup);
  }

  registerCustomElements(elements: INgxViewBuilderCustomElementDefinition[]): void {
    if (!Array.isArray(elements) || elements.length === 0) {
      return;
    }

    elements.forEach((element) => {
      this.registerCustomElement(element);
    });
  }

  registerCustomElement(definition: INgxViewBuilderCustomElementDefinition): void {
    const type = String(definition?.type ?? '').trim();

    const label = String(definition?.label ?? '').trim();

    if (!type || !label) {
      return;
    }

    const groupCode = String(definition?.groupCode ?? DEFAULT_CUSTOM_GROUP_CODE).trim();

    const existingGroup =
      this.customElementGroups.get(groupCode) ??
      this.builderAdapter?.getElementGroupByCode(groupCode);

    if (!existingGroup) {
      this.registerElementGroup({
        code: groupCode,

        label:
          groupCode === DEFAULT_CUSTOM_GROUP_CODE
            ? DEFAULT_CUSTOM_GROUP_LABEL
            : this.toHumanReadableLabel(groupCode),

        icon: 'extension',
      });
    }

    const resolvedComponent =
      definition.component ??
      this.runtimeComponentRegistry.getComponent(type) ??
      this.builderAdapter?.getElementComponent(type) ??
      null;

    if (!resolvedComponent) {
      console.warn(`[NgxViewBuilderApi] Custom element "${type}" has no Angular component.`);

      return;
    }

    const icon = String(definition?.icon ?? 'extension').trim() || 'extension';

    const normalizedDefinition: INgxViewBuilderCustomElementDefinition = {
      ...definition,

      type,

      label,

      icon,

      groupCode,

      component: resolvedComponent,

      aliases: Array.from(
        new Set(
          (definition?.aliases ?? [])

            .map((alias) => String(alias ?? '').trim())

            .filter((alias) => alias.length > 0 && alias !== type),
        ),
      ),
    };

    this.customElementDefinitions.set(type, normalizedDefinition);

    this.runtimeComponentRegistry.registerComponent(type, resolvedComponent);

    // Runtime views and <nvb-scope> build models through their own ModelService, which
    // never sees the builder adapter, so the model class is registered here as well.
    if (definition?.model) {
      this.modelService.registerModel(type, definition.model);
    }

    if (normalizedDefinition.allowInTableCell) {
      this.tableCellElementRegistry.register({
        type,
        label: normalizedDefinition.label,
        order: normalizedDefinition.order,
      });
    }

    const normalizedProperties =
      definition?.properties && typeof definition.properties === 'object'
        ? this.normalizePropertyMap(definition.properties)
        : null;

    if (normalizedProperties) {
      this.customElementProperties.set(type, normalizedProperties);
    }

    (normalizedDefinition.aliases ?? []).forEach((aliasRaw) => {
      const alias = String(aliasRaw ?? '').trim();

      if (alias) {
        this.runtimeComponentRegistry.registerComponent(alias, resolvedComponent);

        if (definition?.model) {
          this.modelService.registerModel(alias, definition.model);
        }

        if (normalizedProperties) {
          this.customElementProperties.set(alias, normalizedProperties);
        }
      }
    });

    this.applyCustomElementToBuilder(normalizedDefinition);
  }

  private applyCustomElementToBuilder(definition: INgxViewBuilderCustomElementDefinition): void {
    if (!this.builderAdapter || !definition.component) {
      return;
    }

    this.builderAdapter.registerElement({
      type: definition.type,

      label: definition.label,

      icon: String(definition.icon ?? 'extension').trim() || 'extension',

      groupCode: String(definition.groupCode ?? DEFAULT_CUSTOM_GROUP_CODE).trim(),

      order: definition.order,

      component: definition.component,
    } as IElementRef);

    this.builderAdapter.registerComponent(definition.type, definition.component);

    if (definition.model) {
      this.builderAdapter.registerModel(definition.type, definition.model);
    }

    const properties = this.customElementProperties.get(definition.type);

    if (properties) {
      this.builderAdapter.registerElementProperties(definition.type, properties, true);
    }

    (definition.aliases ?? []).forEach((alias) => {
      const normalizedAlias = String(alias ?? '').trim();

      if (!normalizedAlias) {
        return;
      }

      this.builderAdapter?.registerComponent(normalizedAlias, definition.component!);

      if (definition.model) {
        this.builderAdapter?.registerModel(normalizedAlias, definition.model);
      }

      const aliasProperties = this.customElementProperties.get(normalizedAlias);

      if (aliasProperties) {
        this.builderAdapter?.registerElementProperties(normalizedAlias, aliasProperties, true);
      }
    });
  }

  registerElementProperties(
    type: string,

    properties: Record<string, PropertyModel | Partial<PropertyModel>>,

    merge = true,
  ): void {
    const normalizedType = String(type ?? '').trim();

    if (!normalizedType) {
      return;
    }

    const normalizedProperties = this.normalizePropertyMap(
      properties as unknown as Record<string, Record<string, unknown>>,
    );

    const current = merge ? (this.customElementProperties.get(normalizedType) ?? {}) : {};

    const nextProperties = {
      ...current,

      ...normalizedProperties,
    };

    this.customElementProperties.set(normalizedType, nextProperties);

    this.builderAdapter?.registerElementProperties(normalizedType, normalizedProperties, merge);
  }

  registerElementPropertiesMap(
    map: Record<string, Record<string, PropertyModel | Partial<PropertyModel>>>,

    merge = true,
  ): void {
    if (!map || typeof map !== 'object') {
      return;
    }

    Object.keys(map).forEach((typeKey) => {
      this.registerElementProperties(typeKey, map[typeKey] ?? {}, merge);
    });
  }

  registerGlobalElementProperties(
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,

    merge = true,
  ): void {
    const normalizedProperties = this.normalizePropertyMap(
      properties as unknown as Record<string, Record<string, unknown>>,
    );

    this.globalElementProperties = merge
      ? {
          ...this.globalElementProperties,

          ...normalizedProperties,
        }
      : normalizedProperties;

    this.builderAdapter?.registerGlobalProperties(normalizedProperties, merge);
  }

  registerExpressionFunctions(functions: IJexlFunctionRegistration[]): void {
    this.expressionService.registerCustomFunctions(functions ?? []);
  }

  registerExpressionFunction(functionDefinition: IJexlFunctionRegistration): void {
    if (!functionDefinition) {
      return;
    }

    this.expressionService.registerCustomFunctions([functionDefinition]);
  }

  registerValidatorTypes(definitions: INgxViewBuilderValidatorTypeRegistration[]): void {
    this.validatorService.registerValidatorTypes(definitions ?? []);
  }

  registerValidatorType(definition: INgxViewBuilderValidatorTypeRegistration): void {
    if (!definition) {
      return;
    }

    this.validatorService.registerValidatorType(definition);
  }

  getRegisteredValidatorTypes(): INgxViewBuilderValidatorTypeDescriptor[] {
    return this.validatorService.getRegisteredValidatorTypes();
  }

  clearRegisteredValidatorTypes(): void {
    this.validatorService.clearRegisteredValidatorTypes();
  }

  registerSvgIcon(name: string, svgMarkup: string, overwrite = true): boolean {
    return this.iconSvgService.registerSvgIcon(name, svgMarkup, overwrite);
  }

  registerSvgIcons(icons: Record<string, string>, overwrite = true): string[] {
    return this.iconSvgService.registerSvgIcons(icons, overwrite);
  }

  clearRegisteredSvgIcons(): void {
    this.iconSvgService.clearRegisteredSvgIcons();
  }

  async registerSvgIconDirectory(
    config: INgxViewBuilderSvgIconDirectoryConfig,
  ): Promise<INgxViewBuilderSvgIconDirectoryLoadResult> {
    const result = await this.iconSvgService.registerSvgIconDirectory(config);

    return {
      loaded: [...(result.loaded ?? [])],

      failed: [...(result.failed ?? [])],
    };
  }

  async registerSvgIconDirectories(
    configs: INgxViewBuilderSvgIconDirectoryConfig[],
  ): Promise<INgxViewBuilderSvgIconDirectoryLoadResult[]> {
    if (!Array.isArray(configs) || configs.length === 0) {
      return [];
    }

    return await Promise.all(configs.map((config) => this.registerSvgIconDirectory(config)));
  }

  registerExtensions(config: INgxViewBuilderExtensionsConfig | null | undefined): void {
    if (!config || typeof config !== 'object') {
      return;
    }

    const normalizedConfig = this.normalizeExtensionsConfig(config);

    this.registerConfiguredSvgIcons(normalizedConfig);

    this.registerConfiguredDictionaries(normalizedConfig);

    this.registerConfiguredElementGroups(normalizedConfig);

    this.registerConfiguredCustomElements(normalizedConfig);

    this.registerConfiguredGlobalProperties(normalizedConfig);

    this.registerConfiguredElementProperties(normalizedConfig);

    this.registerConfiguredExpressionFunctions(normalizedConfig);

    this.registerConfiguredValidatorTypes(normalizedConfig);

    this.registerConfiguredRuntimeVariables(normalizedConfig);

    this.registerConfiguredBuilderTabs(normalizedConfig);

    this.registerConfiguredPropertyPanels(normalizedConfig);

    this.registerConfiguredDataSourceEditorExtensions(normalizedConfig);

    this.registerConfiguredFeaturePacks(normalizedConfig);

    this.registerConfiguredTriggers(normalizedConfig);

    this.registerConfiguredRules(normalizedConfig);

    this.registerConfiguredProcess(normalizedConfig);

    this.registerConfiguredFragments(normalizedConfig);
  }

  async registerExtensionsAsync(
    config: INgxViewBuilderExtensionsConfig | null | undefined,
  ): Promise<void> {
    if (!config || typeof config !== 'object') {
      return;
    }

    const normalizedConfig = this.normalizeExtensionsConfig(config);

    await this.registerConfiguredSvgIconsAsync(normalizedConfig);

    this.registerConfiguredDictionaries(normalizedConfig);

    this.registerConfiguredElementGroups(normalizedConfig);

    this.registerConfiguredCustomElements(normalizedConfig);

    this.registerConfiguredGlobalProperties(normalizedConfig);

    this.registerConfiguredElementProperties(normalizedConfig);

    this.registerConfiguredExpressionFunctions(normalizedConfig);

    this.registerConfiguredValidatorTypes(normalizedConfig);

    this.registerConfiguredRuntimeVariables(normalizedConfig);

    this.registerConfiguredBuilderTabs(normalizedConfig);

    this.registerConfiguredPropertyPanels(normalizedConfig);

    this.registerConfiguredDataSourceEditorExtensions(normalizedConfig);

    this.registerConfiguredFeaturePacks(normalizedConfig);

    this.registerConfiguredTriggers(normalizedConfig);

    this.registerConfiguredRules(normalizedConfig);

    this.registerConfiguredProcess(normalizedConfig);

    this.registerConfiguredFragments(normalizedConfig);
  }

  private registerConfiguredSvgIcons(config: INgxViewBuilderExtensionsConfig): void {
    if (config.svgIcons && typeof config.svgIcons === 'object') {
      this.registerSvgIcons(config.svgIcons);
    }

    if (config.svgIconDirectory) {
      void this.registerSvgIconDirectory(config.svgIconDirectory);
    }

    if (Array.isArray(config.svgIconDirectories) && config.svgIconDirectories.length > 0) {
      void this.registerSvgIconDirectories(config.svgIconDirectories);
    }
  }

  private async registerConfiguredSvgIconsAsync(
    config: INgxViewBuilderExtensionsConfig,
  ): Promise<void> {
    if (config.svgIcons && typeof config.svgIcons === 'object') {
      this.registerSvgIcons(config.svgIcons);
    }

    const tasks: Promise<unknown>[] = [];

    if (config.svgIconDirectory) {
      tasks.push(this.registerSvgIconDirectory(config.svgIconDirectory));
    }

    if (Array.isArray(config.svgIconDirectories) && config.svgIconDirectories.length > 0) {
      tasks.push(this.registerSvgIconDirectories(config.svgIconDirectories));
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }

  private registerConfiguredDictionaries(config: INgxViewBuilderExtensionsConfig): void {
    if (config.uiDictionaries) {
      this.setUiDictionaries(config.uiDictionaries);
    }
  }

  private registerConfiguredElementGroups(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.elementGroups) || config.elementGroups.length === 0) {
      return;
    }

    config.elementGroups.forEach((group) => {
      this.registerElementGroup(group);
    });
  }

  private registerConfiguredCustomElements(config: INgxViewBuilderExtensionsConfig): void {
    if (Array.isArray(config.elements) && config.elements.length > 0) {
      this.registerCustomElements(config.elements);
    }
  }

  private registerConfiguredGlobalProperties(config: INgxViewBuilderExtensionsConfig): void {
    if (!config.globalProperties || typeof config.globalProperties !== 'object') {
      return;
    }

    this.registerGlobalElementProperties(this.normalizePropertyMap(config.globalProperties));
  }

  private registerConfiguredElementProperties(config: INgxViewBuilderExtensionsConfig): void {
    if (!config.elementProperties || typeof config.elementProperties !== 'object') {
      return;
    }

    const normalizedMap: Record<string, Record<string, PropertyModel>> = {};

    Object.keys(config.elementProperties).forEach((typeKey) => {
      const normalizedType = String(typeKey ?? '').trim();

      if (!normalizedType) {
        return;
      }

      normalizedMap[normalizedType] = this.normalizePropertyMap(
        config.elementProperties?.[typeKey] ?? {},
      );
    });

    this.registerElementPropertiesMap(normalizedMap);
  }

  private registerConfiguredExpressionFunctions(config: INgxViewBuilderExtensionsConfig): void {
    if (Array.isArray(config.expressionFunctions) && config.expressionFunctions.length > 0) {
      this.registerExpressionFunctions(config.expressionFunctions);
    }
  }

  private registerConfiguredValidatorTypes(config: INgxViewBuilderExtensionsConfig): void {
    if (Array.isArray(config.validatorTypes) && config.validatorTypes.length > 0) {
      this.registerValidatorTypes(config.validatorTypes);
    }
  }

  private registerConfiguredRuntimeVariables(config: INgxViewBuilderExtensionsConfig): void {
    if (Array.isArray(config.runtimeVariables)) {
      this.setRuntimeVariableDefinitions(config.runtimeVariables, true);
    }

    if (config.runtimeVariableContext && typeof config.runtimeVariableContext === 'object') {
      this.setRuntimeVariableContext(config.runtimeVariableContext, true);
    }
  }

  private registerConfiguredBuilderTabs(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.builderTabs) || config.builderTabs.length === 0) {
      return;
    }

    this.builderTabRegistry.registerTabs(config.builderTabs);
  }

  private registerConfiguredPropertyPanels(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.propertyPanels) || config.propertyPanels.length === 0) {
      return;
    }

    this.propertyPanelRegistry.registerPanels(config.propertyPanels);
  }

  private registerConfiguredDataSourceEditorExtensions(
    config: INgxViewBuilderExtensionsConfig,
  ): void {
    this.dataSourceEditorExtensionRegistry.registerExtensions(config.dataSourceEditorExtensions);
  }

  private registerConfiguredFeaturePacks(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.featurePacks) || config.featurePacks.length === 0) {
      return;
    }

    this.featurePackRegistry.registerFeaturePacks(config.featurePacks);
  }

  private registerConfiguredTriggers(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.triggers) || config.triggers.length === 0) {
      return;
    }

    this.triggerEngine.registerTriggers(config.triggers);
  }

  private registerConfiguredRules(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.rules) || config.rules.length === 0) {
      return;
    }

    this.rulesEngine.registerRules(config.rules);
  }

  private registerConfiguredProcess(config: INgxViewBuilderExtensionsConfig): void {
    if (!config.process || typeof config.process !== 'object') {
      return;
    }

    this.processService.registerProcess(config.process);
  }

  private registerConfiguredFragments(config: INgxViewBuilderExtensionsConfig): void {
    if (!Array.isArray(config.fragments) || config.fragments.length === 0) {
      return;
    }

    this.fragmentService.registerFragments(config.fragments);
  }

  private normalizeExtensionsConfig(
    config: INgxViewBuilderExtensionsConfig,
  ): INgxViewBuilderExtensionsConfig {
    const normalized: INgxViewBuilderExtensionsConfig = {
      ...config,
    };

    const packs = Array.isArray(config.featurePacks) ? config.featurePacks : [];

    if (packs.length === 0) {
      return normalized;
    }

    const merged: INgxViewBuilderExtensionsConfig = {
      ...normalized,

      elementGroups: [...(normalized.elementGroups ?? [])],

      elements: [...(normalized.elements ?? [])],

      builderTabs: [...(normalized.builderTabs ?? [])],

      propertyPanels: [...(normalized.propertyPanels ?? [])],

      dataSourceEditorExtensions: [...(normalized.dataSourceEditorExtensions ?? [])],

      triggers: [...(normalized.triggers ?? [])],

      rules: [...(normalized.rules ?? [])],

      fragments: [...(normalized.fragments ?? [])],

      expressionFunctions: [...(normalized.expressionFunctions ?? [])],

      validatorTypes: [...(normalized.validatorTypes ?? [])],

      runtimeVariables: [...(normalized.runtimeVariables ?? [])],

      uiDictionaries: { ...(normalized.uiDictionaries ?? {}) },

      svgIcons: { ...(normalized.svgIcons ?? {}) },
    };

    packs.forEach((pack) => {
      if (!pack || typeof pack !== 'object') {
        return;
      }

      merged.elementGroups?.push(...(pack.elementGroups ?? []));

      merged.elements?.push(...(pack.elements ?? []));

      merged.builderTabs?.push(...(pack.builderTabs ?? []));

      merged.propertyPanels?.push(...(pack.propertyPanels ?? []));

      merged.dataSourceEditorExtensions?.push(...(pack.dataSourceEditorExtensions ?? []));

      merged.triggers?.push(...(pack.triggers ?? []));

      merged.rules?.push(...(pack.rules ?? []));

      merged.fragments?.push(...(pack.fragments ?? []));

      merged.expressionFunctions?.push(...(pack.expressionFunctions ?? []));

      merged.validatorTypes?.push(...(pack.validatorTypes ?? []));

      merged.runtimeVariables?.push(...(pack.runtimeVariables ?? []));

      if (pack.globalProperties && typeof pack.globalProperties === 'object') {
        merged.globalProperties = {
          ...(merged.globalProperties ?? {}),

          ...pack.globalProperties,
        };
      }

      if (pack.elementProperties && typeof pack.elementProperties === 'object') {
        merged.elementProperties = {
          ...(merged.elementProperties ?? {}),

          ...pack.elementProperties,
        };
      }

      if (pack.runtimeVariableContext && typeof pack.runtimeVariableContext === 'object') {
        merged.runtimeVariableContext = {
          ...(merged.runtimeVariableContext ?? {}),

          ...pack.runtimeVariableContext,
        };
      }

      if (pack.process) {
        merged.process = this.cloneUnknown(pack.process);
      }

      if (pack.uiDictionaries && typeof pack.uiDictionaries === 'object') {
        // Merged per language and key: two packs that both bring English keep both sets.
        const dictionaries = { ...(merged.uiDictionaries ?? {}) };
        Object.entries(pack.uiDictionaries).forEach(([language, entries]) => {
          dictionaries[language] = { ...(dictionaries[language] ?? {}), ...(entries ?? {}) };
        });
        merged.uiDictionaries = dictionaries;
      }

      if (pack.svgIcons && typeof pack.svgIcons === 'object') {
        merged.svgIcons = {
          ...(merged.svgIcons ?? {}),

          ...pack.svgIcons,
        };
      }
    });

    return merged;
  }

  setTemplateActionMap(map: Record<string, string>): void {
    this.templateEngineService.setTemplateActionMap(map);
  }

  registerTemplateActionDataSource(functionName: string, dataSourceName: string): void {
    this.templateEngineService.registerTemplateActionDataSource(functionName, dataSourceName);
  }

  getTemplates(): ITemplateDefinition[] {
    // The live structure: an exported one only carries the templates an element uses.
    return this.templateEngineService.getTemplates(this.getTemplateStructure());
  }

  setTemplates(templates: INgxViewBuilderTemplateInput[], replace = true): void {
    this.loadTemplates(templates, replace);
  }

  loadTemplates(templates: INgxViewBuilderTemplateInput[], replace = true): void {
    const normalizedTemplates = this.normalizeApiTemplates(templates ?? []);

    let nextTemplates: ITemplateDefinition[] = [];

    const applied = this.mutateStructureTemplates((current) => {
      nextTemplates = replace
        ? normalizedTemplates
        : this.mergeTemplatesByName(current, normalizedTemplates);
      return nextTemplates;
    });

    if (!applied) {
      return;
    }

    this.onTemplatesLoaded.fire({
      templates: nextTemplates.map((template) => this.toApiTemplate(template)),

      replace,

      timestamp: Date.now(),
    });
  }

  upsertTemplate(template: INgxViewBuilderTemplateInput): void {
    this.saveTemplate(template);
  }

  saveTemplate(template: INgxViewBuilderTemplateInput, previousCode?: string): void {
    const normalizedTemplate = this.normalizeApiTemplate(template);

    if (!normalizedTemplate) {
      return;
    }

    const previousTemplateCode = String(previousCode ?? '').trim();

    const applied = this.mutateStructureTemplates((current) =>
      this.sortTemplatesByName([
        ...current.filter((item) => {
          if (previousTemplateCode && item.name === previousTemplateCode) {
            return false;
          }

          return item.name !== normalizedTemplate.name;
        }),
        normalizedTemplate,
      ]),
    );

    if (!applied) {
      return;
    }

    this.onTemplateSaved.fire({
      template: this.toApiTemplate(normalizedTemplate),

      previousCode: previousTemplateCode || undefined,

      timestamp: Date.now(),
    });
  }

  removeTemplate(name: string): void {
    this.deleteTemplate(name);
  }

  deleteTemplate(code: string): void {
    const normalizedCode = String(code ?? '').trim();

    if (!normalizedCode) {
      return;
    }

    const applied = this.mutateStructureTemplates((current) =>
      current.filter((template) => template.name !== normalizedCode),
    );

    if (!applied) {
      return;
    }

    this.onTemplateDeleted.fire({
      code: normalizedCode,

      timestamp: Date.now(),
    });
  }

  /** The structure templates are read from and written to: the builder's live one if any. */
  private getTemplateStructure(): IStructure | null {
    return (this.getBuilderStructureModel() as IStructure | null) ?? this.getStructure();
  }

  /**
   * In the builder the template list is changed on the live structure the canvas and the
   * Templates tab edit. Rebuilding it from getStructure() would go through an export that
   * keeps only the templates an element uses, and every other template would be lost. A
   * runtime view rebuilds from its captured source, which keeps them all.
   */
  private mutateStructureTemplates(
    mutate: (current: ITemplateDefinition[]) => ITemplateDefinition[],
  ): boolean {
    const builderStructure = this.getBuilderStructureModel() as IStructure | null;

    if (builderStructure) {
      this.writeTemplatesEverywhere(
        builderStructure,
        mutate(this.readStructureTemplates(builderStructure)),
      );

      this.scheduleStructureChanged();

      return true;
    }

    const structure = this.getStructure();

    if (!structure) {
      return false;
    }

    this.writeTemplatesEverywhere(structure, mutate(this.readStructureTemplates(structure)));

    this.setStructure(structure);

    return true;
  }

  setSidebarTemplates(templates: INgxViewBuilderSidebarLibraryItem[], replace = true): void {
    this.loadSidebarGroups(templates, replace);
  }

  loadSidebarGroups(groups: INgxViewBuilderSidebarGroupInput[], replace = true): void {
    const normalizedTemplates = (groups ?? [])

      .map((item) => this.normalizeSidebarLibraryItem(item))

      .filter((item): item is INgxViewBuilderSidebarLibraryItem => item !== null);

    this.eventService.onSidebarGroupsSetRequested.fire({
      payload: {
        templates: normalizedTemplates,

        replace,
      },
    });

    this.onSidebarGroupsLoaded.fire({
      groups: normalizedTemplates,

      replace,

      timestamp: Date.now(),
    });
  }

  setSidebarGroups(groups: INgxViewBuilderSidebarGroupInput[], replace = true): void {
    this.loadSidebarGroups(groups, replace);
  }

  saveSidebarGroup(group: INgxViewBuilderSidebarGroupInput, previousCode?: string): void {
    const normalizedGroup = this.normalizeSidebarLibraryItem(group);

    if (!normalizedGroup) {
      return;
    }

    const previousGroupCode = String(previousCode ?? '').trim();

    if (previousGroupCode && previousGroupCode !== String(normalizedGroup.id ?? '').trim()) {
      this.eventService.onSidebarGroupDeleteRequested.fire({
        payload: {
          code: previousGroupCode,
        },
      });
    }

    this.eventService.onSidebarGroupsSetRequested.fire({
      payload: {
        templates: [normalizedGroup],

        replace: false,
      },
    });

    this.onSidebarGroupSaved.fire({
      group: normalizedGroup,

      previousCode: previousGroupCode || undefined,

      timestamp: Date.now(),
    });
  }

  upsertSidebarGroup(group: INgxViewBuilderSidebarGroupInput): void {
    this.saveSidebarGroup(group);
  }

  deleteSidebarGroup(code: string): void {
    const normalizedCode = String(code ?? '').trim();

    if (!normalizedCode) {
      return;
    }

    this.eventService.onSidebarGroupDeleteRequested.fire({
      payload: {
        code: normalizedCode,
      },
    });

    this.onSidebarGroupDeleted.fire({
      code: normalizedCode,

      timestamp: Date.now(),
    });
  }

  removeSidebarGroup(code: string): void {
    this.deleteSidebarGroup(code);
  }

  private normalizeApiTemplates(templates: INgxViewBuilderTemplateInput[]): ITemplateDefinition[] {
    return (templates ?? [])
      .map((template) => this.normalizeApiTemplate(template))
      .filter((template): template is ITemplateDefinition => template !== null);
  }

  private normalizeApiTemplate(
    template: INgxViewBuilderTemplateInput | null | undefined,
  ): ITemplateDefinition | null {
    if (!template || typeof template !== 'object') {
      return null;
    }

    const source = template as Record<string, unknown>;

    const name = String(source['code'] ?? source['name'] ?? '').trim();

    if (!name) {
      return null;
    }

    const title = String(source['title'] ?? '').trim();

    const description = String(source['description'] ?? '').trim();

    const css = String(source['css'] ?? '').trim();

    const requestBodyJson = String(source['requestBodyJson'] ?? '').trim();

    const extraJsonSettings = String(source['extraJsonSettings'] ?? '').trim();

    const tags = Array.isArray(source['tags'])
      ? source['tags'].map((tag) => String(tag ?? '').trim()).filter((tag) => tag.length > 0)
      : [];

    const normalized: ITemplateDefinition = {
      ...source,

      name,

      title: title || undefined,

      description: description || undefined,

      // `html` is accepted as a synonym: it is what most hosts call the markup.
      content: String(source['content'] ?? source['html'] ?? ''),

      css: css || undefined,

      requestBodyJson: requestBodyJson || undefined,

      extraJsonSettings: extraJsonSettings || undefined,

      tags: tags.length > 0 ? tags : undefined,
    };

    delete (normalized as Record<string, unknown>)['code'];

    return normalized;
  }

  private readStructureTemplates(structure: IStructure | null | undefined): ITemplateDefinition[] {
    const source = structure?.settings?.templates;

    if (!Array.isArray(source)) {
      return [];
    }

    return this.normalizeApiTemplates(source as INgxViewBuilderTemplateInput[]);
  }

  /**
   * Writes to the configured template store (localStorage by default) as well as the
   * structure. getTemplates() falls back to that store when the structure has none, so
   * deleting the last template only from the structure brought it straight back.
   */
  private writeTemplatesEverywhere(structure: IStructure, templates: ITemplateDefinition[]): void {
    this.templateEngineService.replaceTemplates(templates, structure);
    this.writeStructureTemplates(structure, templates);
  }

  private writeStructureTemplates(
    structure: IStructure | null | undefined,

    templates: ITemplateDefinition[],
  ): void {
    if (!structure || typeof structure !== 'object') {
      return;
    }

    if (!structure.settings || typeof structure.settings !== 'object') {
      structure.settings = {
        width: '1182',

        language: 'en',
      };
    }

    structure.settings.templates = this.sortTemplatesByName(templates).map((template) => ({
      ...template,
    }));
  }

  private mergeTemplatesByName(
    existingTemplates: ITemplateDefinition[],

    incomingTemplates: ITemplateDefinition[],
  ): ITemplateDefinition[] {
    const byName = new Map<string, ITemplateDefinition>();

    existingTemplates.forEach((template) => {
      byName.set(template.name, template);
    });

    incomingTemplates.forEach((template) => {
      byName.set(template.name, template);
    });

    return this.sortTemplatesByName(Array.from(byName.values()));
  }

  private sortTemplatesByName(templates: ITemplateDefinition[]): ITemplateDefinition[] {
    return [...(templates ?? [])].sort((left, right) =>
      String(left.name ?? '').localeCompare(String(right.name ?? '')),
    );
  }

  private toApiTemplate(template: ITemplateDefinition): INgxViewBuilderTemplateDefinition {
    const code = String(template?.name ?? '').trim();

    return {
      ...template,

      code,

      name: code,

      content: String(template?.content ?? ''),
    };
  }

  setUiTranslations(dictionaries: UiDictionaries, merge = true): void {
    this.setUiDictionaries(dictionaries, merge);
  }

  switchToTab(tab: NgxViewBuilderBuilderTabCode): void {
    this.requestTabChange(tab);
  }

  private normalizeTableSettings(
    settings: INgxViewBuilderTableColumnSetting[] | null | undefined,
  ): INgxViewBuilderTableColumnSetting[] {
    if (!Array.isArray(settings)) {
      return [];
    }

    return settings

      .map((entry, index) => {
        const key = String(entry?.key ?? '').trim();

        if (!key) {
          return null;
        }

        const rawOrder = Number(entry?.order ?? index);

        return {
          key,

          label: String(entry?.label ?? '').trim(),

          visible: entry?.visible !== false,

          order: Number.isFinite(rawOrder) ? rawOrder : index,

          width: String(entry?.width ?? '').trim(),
        } as INgxViewBuilderTableColumnSetting;
      })

      .filter((entry): entry is INgxViewBuilderTableColumnSetting => Boolean(entry))

      .sort((a, b) => a.order - b.order)

      .map((entry, index) => ({
        ...entry,

        order: index,
      }));
  }

  private cloneTableSettings(
    settings: INgxViewBuilderTableColumnSetting[] | null | undefined,
  ): INgxViewBuilderTableColumnSetting[] {
    return this.normalizeTableSettings(settings ?? []);
  }

  private cloneTableFilters(filters: unknown[] | null | undefined): unknown[] {
    if (!Array.isArray(filters)) {
      return [];
    }

    return filters.map((entry) => this.cloneUnknown(entry));
  }

  private normalizeTableSavedFilter(
    filter: INgxViewBuilderTableSavedFilter | null | undefined,
  ): INgxViewBuilderTableSavedFilter | null {
    return this.normalizeTableSavedFilters(filter ? [filter] : [])[0] ?? null;
  }

  private normalizeTableSavedFilters(
    filters: INgxViewBuilderTableSavedFilter[] | null | undefined,
  ): INgxViewBuilderTableSavedFilter[] {
    if (!Array.isArray(filters)) {
      return [];
    }
    return filters
      .map((entry, index) => {
        const id = String(entry?.id ?? '').trim() || `saved-filter-${index + 1}`;
        const name = String(entry?.name ?? '').trim();
        if (!name) {
          return null;
        }
        return {
          id,
          name,
          description: String(entry?.description ?? '').trim(),
          code: String(entry?.code ?? '').trim(),
          filters: Array.isArray(entry?.filters) ? [...entry.filters] : [],
        } as INgxViewBuilderTableSavedFilter;
      })
      .filter((entry): entry is INgxViewBuilderTableSavedFilter => Boolean(entry));
  }

  private cloneTableSavedFilters(
    filters: INgxViewBuilderTableSavedFilter[] | null | undefined,
  ): INgxViewBuilderTableSavedFilter[] {
    return this.normalizeTableSavedFilters(filters).map((entry) => ({
      ...entry,
      filters: Array.isArray(entry.filters) ? [...entry.filters] : [],
    }));
  }

  private cloneTableSavedFilter(
    filter: INgxViewBuilderTableSavedFilter | null | undefined,
  ): INgxViewBuilderTableSavedFilter | null {
    const normalized = this.normalizeTableSavedFilter(filter);

    if (!normalized) {
      return null;
    }

    return {
      ...normalized,
      filters: Array.isArray(normalized.filters) ? [...normalized.filters] : [],
    };
  }

  /**
   * Reports a structure change once per burst of work. Evaluating a large view flips
   * hundreds of element properties in a row (visibility, read-only state), and each one
   * lands here; serializing the whole structure for every one of them made switching to
   * the preview of a 1,500 element form take seconds. The snapshot comparison below then
   * decides whether anything actually changed.
   */
  notifyStructureChanged(): void {
    // An explicit call from the host always emits, even when the snapshot did not change.
    this.lastStructureChangeSnapshot = null;
    this.scheduleStructureChanged();
  }

  private scheduleStructureChanged(): void {
    if (this.structureChangeScheduled) {
      return;
    }
    this.structureChangeScheduled = true;
    setTimeout(() => {
      this.structureChangeScheduled = false;
      this.emitStructureChanged();
    }, 0);
  }

  private emitStructureChanged(): void {
    const sourceStructure = this.getStructureSourceValue();

    if (sourceStructure) {
      const runtimeVariableSync = this.ensureRuntimeVariableDefinitions(sourceStructure);

      if (runtimeVariableSync.changed) {
        this.runtimeVariablesService.setMappings(runtimeVariableSync.definitions, false);
      }

      const snapshot = JSON.stringify(sourceStructure);

      if (snapshot === this.lastStructureChangeSnapshot) {
        return;
      }

      this.lastStructureChangeSnapshot = snapshot;

      this.processService.ensureInitialized();

      this.onStructureChanged.fire({
        structure: this.cloneUnknown(sourceStructure),
      });
      return;
    }

    const structureModel = this.getCurrentStructureModel();

    if (!structureModel) return;

    const runtimeVariableSync = this.ensureRuntimeVariableDefinitions(
      structureModel as unknown as IStructure,
    );

    if (runtimeVariableSync.changed) {
      this.runtimeVariablesService.setMappings(runtimeVariableSync.definitions, false);
    }

    const snapshot = this.rendererService.toJson(structureModel as any);

    if (snapshot === this.lastStructureChangeSnapshot) {
      return;
    }

    this.lastStructureChangeSnapshot = snapshot;

    const structure = this.rendererService.toObject(structureModel as any);

    this.processService.ensureInitialized();

    this.onStructureChanged.fire({ structure });
  }

  getElement(nameOrPath: string): unknown {
    return this.resolveElementModel(nameOrPath);
  }

  getElementModel(nameOrPath: string): ElementBaseModel | null {
    return this.resolveElementLookup(nameOrPath)?.element ?? null;
  }

  getElementByDataPath(dataPath: string): ElementBaseModel | null {
    return this.resolveElementByDataPath(dataPath);
  }

  getElementBySchemaPath(schemaPath: string): ElementBaseModel | null {
    return this.resolveElementBySchemaPath(schemaPath);
  }

  getElementLookup(nameOrPath: string): INgxViewBuilderElementLookupResult | null {
    return this.resolveElementLookup(nameOrPath);
  }

  getRenderedElements(): INgxViewBuilderElementLookupResult[] {
    const renderedEntries = this.collectRenderedDomEntries();

    if (renderedEntries.length > 0) {
      return renderedEntries.map((entry) =>
        this.createElementLookupResult(entry.element, entry.dom, {
          elementName: entry.elementName,
          elementDataPath: entry.elementDataPath,
        }),
      );
    }

    return this.collectRenderableElements().map((element) =>
      this.createElementLookupResult(element),
    );
  }

  getElementName(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementName || null;
  }

  getElementDataPath(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementDataPath || null;
  }

  getElementSchemaPath(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementSchemaPath || null;
  }

  getElementType(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementType || null;
  }

  getElementId(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementId ?? null;
  }

  getElementTestId(nameOrPath: string): string | null {
    return this.resolveElementLookup(nameOrPath)?.elementTestId ?? null;
  }

  getElementProperty(nameOrPath: string, propertyKey: string): unknown {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.getElementProperty(nameOrPath, propertyKey);
    }

    const element = this.getElementModel(nameOrPath) as Record<string, unknown> | null;

    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!element || !normalizedPropertyKey) {
      return undefined;
    }

    return get(element, normalizedPropertyKey);
  }

  setElementProperty(nameOrPath: string, propertyKey: string, value: unknown): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.setElementProperty(nameOrPath, propertyKey, value);
    }

    const element = this.getElementModel(nameOrPath);

    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!element || !normalizedPropertyKey) {
      return false;
    }

    const hasChanges = this.applyElementPropertyMutation(element, normalizedPropertyKey, value);

    if (!hasChanges) {
      return true;
    }

    this.flushElementPropertyChanges(element, [normalizedPropertyKey]);

    this.scheduleStructureChanged();

    return true;
  }

  setElementProperties(
    nameOrPath: string,

    propertyPatch: Record<string, unknown> | null | undefined,
  ): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.setElementProperties(nameOrPath, propertyPatch);
    }

    const element = this.getElementModel(nameOrPath);

    if (!element || !propertyPatch || typeof propertyPatch !== 'object') {
      return false;
    }

    let hasChanges = false;

    const changedKeys: string[] = [];

    Object.entries(propertyPatch).forEach(([propertyKey, value]) => {
      const normalizedPropertyKey = String(propertyKey ?? '').trim();

      if (!normalizedPropertyKey) {
        return;
      }

      if (this.applyElementPropertyMutation(element, normalizedPropertyKey, value)) {
        hasChanges = true;

        changedKeys.push(normalizedPropertyKey);
      }
    });

    if (!hasChanges) {
      return true;
    }

    this.flushElementPropertyChanges(element, changedKeys);

    this.scheduleStructureChanged();

    return true;
  }

  updateElement(nameOrPath: string, updater: (element: ElementBaseModel) => void): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.updateElement(nameOrPath, updater);
    }

    const element = this.getElementModel(nameOrPath);

    if (!element || typeof updater !== 'function') {
      return false;
    }

    const before = this.snapshotElementProperties(element);

    updater(element);

    const changedKeys = this.diffElementProperties(before, this.snapshotElementProperties(element));

    this.announceElementPropertyChanges(element, changedKeys);

    this.scheduleStructureChanged();

    return true;
  }

  refreshElement(nameOrPath: string): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.refreshElement(nameOrPath);
    }

    const element = this.getElementModel(nameOrPath);

    if (!element) {
      return false;
    }

    // The host may have written the model directly, so the element re-reads every property.
    this.flushElementPropertyChanges(element, Object.keys(this.snapshotElementProperties(element)));

    this.scheduleStructureChanged();

    return true;
  }

  /** Comparable per-key snapshot of an element's own properties (no parent links). */
  private snapshotElementProperties(element: ElementBaseModel): Record<string, string> {
    const snapshot: Record<string, string> = {};
    Object.keys(element as unknown as Record<string, unknown>).forEach((key) => {
      if (key === 'parentElement' || key.startsWith('__')) {
        return;
      }
      const value = (element as unknown as Record<string, unknown>)[key];
      if (typeof value === 'function') {
        return;
      }
      try {
        const seen = new WeakSet<object>();
        snapshot[key] = JSON.stringify(value, (innerKey, innerValue) => {
          if (innerKey === 'parentElement') {
            return undefined;
          }
          if (innerValue && typeof innerValue === 'object') {
            if (seen.has(innerValue)) {
              return undefined;
            }
            seen.add(innerValue);
          }
          return innerValue;
        }) ?? 'undefined';
      } catch {
        snapshot[key] = `#${String(value)}`;
      }
    });
    return snapshot;
  }

  private diffElementProperties(
    before: Record<string, string>,
    after: Record<string, string>,
  ): string[] {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    return [...keys].filter((key) => before[key] !== after[key]);
  }

  /** Runs the same notifications a setElementProperty() write does, for keys written directly. */
  private announceElementPropertyChanges(
    element: ElementBaseModel,
    propertyKeys: readonly string[],
  ): void {
    if (propertyKeys.length === 0) {
      return;
    }
    const schemaPath = String(element.schemaPath ?? element.dataPath ?? element.name ?? '');
    propertyKeys.forEach((key) => {
      const value = get(element as unknown as Record<string, unknown>, key);
      this.mirrorPropertyToSource(element, key, value, value === undefined);
      this.structureService.onElementChanged.fire({
        schemaPath,
        key,
        newValue: value,
        sender: element,
      });
    });
    this.flushElementPropertyChanges(element, propertyKeys);
  }

  /**
   * Live handle for one element: values, properties, per element subscriptions
   * and - for a dynamicTable / dynamicPanel - row and column control.
   *
   * The handle resolves the model on every call, so it keeps working across
   * re-renders and across repeater rows being added or removed.
   */
  element(nameOrPath: string): INgxViewBuilderElementApi {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.element(nameOrPath);
    }

    return this.createElementApi(nameOrPath, null);
  }

  /** Alias of `element()` for hosts that prefer the longer name. */
  getElementApi(nameOrPath: string): INgxViewBuilderElementApi {
    return this.element(nameOrPath);
  }

  /**
   * Only the properties that actually hold a value. Model classes materialise
   * every declared field as an own `undefined` property, so logging a raw model
   * buries the useful keys - this is the version meant for `console.log`.
   */
  describeElement(
    nameOrPath: string,
    options?: IDescribeElementOptions,
  ): Record<string, unknown> | null {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.describeElement(nameOrPath, options);
    }

    return describeElementModel(this.getElementModel(nameOrPath), options);
  }

  /**
   * Removes the value at `dataPath` from the data object instead of writing
   * `null` over it: the key is gone from `getData()` and from the submitted JSON.
   */
  clearValue(dataPath: string, options?: INgxViewBuilderClearValueOptions): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.clearValue(dataPath, options);
    }

    const normalizedPath = String(dataPath ?? '').trim();

    if (!normalizedPath) {
      return false;
    }

    const element = this.resolveElementByDataPath(normalizedPath);

    return this.clearValueInternal(normalizedPath, element, options);
  }

  clearValues(dataPaths: readonly string[], options?: INgxViewBuilderClearValueOptions): number {
    if (!Array.isArray(dataPaths)) {
      return 0;
    }

    return dataPaths.reduce(
      (clearedCount, dataPath) => (this.clearValue(dataPath, options) ? clearedCount + 1 : clearedCount),
      0,
    );
  }

  /** Same as `clearValue()` but addressed by element name. */
  clearElementValue(
    elementNameOrPath: string,
    options?: INgxViewBuilderClearValueOptions,
  ): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.clearElementValue(elementNameOrPath, options);
    }

    const element = this.getElementModel(elementNameOrPath);

    const targetPath =
      String(element?.dataPath ?? '').trim() || String(elementNameOrPath ?? '').trim();

    if (!targetPath) {
      return false;
    }

    return this.clearValueInternal(targetPath, element, options);
  }

  /** Back to the element's `defaultValue`, or cleared when it has none. */
  async resetElementValue(elementNameOrPath: string): Promise<boolean> {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.resetElementValue(elementNameOrPath);
    }

    const element = this.getElementModel(elementNameOrPath);

    const targetPath =
      String(element?.dataPath ?? '').trim() || String(elementNameOrPath ?? '').trim();

    if (!targetPath) {
      return false;
    }

    const defaultValue = element?.defaultValue;

    if (defaultValue === undefined || defaultValue === null || defaultValue === '') {
      return this.clearValueInternal(targetPath, element);
    }

    await this.setValue(targetPath, cloneValue(defaultValue));

    return true;
  }

  /** Empties the whole data object. */
  clearData(): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.clearData();
    }

    this.dataService.setData({});

    return true;
  }

  /**
   * Deletes the property from the element model, so it reads back as `undefined`
   * rather than as `null`. The counterpart of `setElementProperty`.
   */
  removeElementProperty(nameOrPath: string, propertyKey: string): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.removeElementProperty(nameOrPath, propertyKey);
    }

    const element = this.getElementModel(nameOrPath);

    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!element || !normalizedPropertyKey) {
      return false;
    }

    if (this.applyElementPropertyRemoval(element, normalizedPropertyKey)) {
      this.flushElementPropertyChanges(element, [normalizedPropertyKey]);

      this.scheduleStructureChanged();
    }

    return true;
  }

  removeElementProperties(nameOrPath: string, propertyKeys: readonly string[]): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.removeElementProperties(nameOrPath, propertyKeys);
    }

    const element = this.getElementModel(nameOrPath);

    if (!element || !Array.isArray(propertyKeys)) {
      return false;
    }

    let hasChanges = false;

    const changedKeys: string[] = [];

    propertyKeys.forEach((propertyKey) => {
      const normalizedPropertyKey = String(propertyKey ?? '').trim();

      if (!normalizedPropertyKey) {
        return;
      }

      if (this.applyElementPropertyRemoval(element, normalizedPropertyKey)) {
        hasChanges = true;

        changedKeys.push(normalizedPropertyKey);
      }
    });

    if (hasChanges) {
      this.flushElementPropertyChanges(element, changedKeys);

      this.scheduleStructureChanged();
    }

    return true;
  }

  /**
   * Puts the property back to the value the element type ships with, ignoring
   * any host defaults registered through `defaults()`.
   */
  resetElementProperty(nameOrPath: string, propertyKey: string): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.resetElementProperty(nameOrPath, propertyKey);
    }

    const element = this.getElementModel(nameOrPath);

    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!element || !normalizedPropertyKey) {
      return false;
    }

    if (this.applyElementPropertyReset(element, normalizedPropertyKey)) {
      this.flushElementPropertyChanges(element, [normalizedPropertyKey]);

      this.scheduleStructureChanged();
    }

    return true;
  }

  /** Resets the listed properties, or every built-in one when none are listed. */
  resetElementProperties(nameOrPath: string, propertyKeys?: readonly string[]): boolean {
    const delegatedApi = this.resolveScopedChildApi();
    if (delegatedApi) {
      return delegatedApi.resetElementProperties(nameOrPath, propertyKeys);
    }

    const element = this.getElementModel(nameOrPath);

    if (!element) {
      return false;
    }

    const keys =
      Array.isArray(propertyKeys) && propertyKeys.length > 0
        ? propertyKeys
        : Object.keys(this.modelService.getBuiltInDefaults(String(element.type ?? '').trim())).filter(
            (key) => !PROTECTED_ELEMENT_PROPERTY_KEYS.has(key),
          );

    let hasChanges = false;

    const changedKeys: string[] = [];

    keys.forEach((propertyKey) => {
      const normalizedPropertyKey = String(propertyKey ?? '').trim();

      if (!normalizedPropertyKey || PROTECTED_ELEMENT_PROPERTY_KEYS.has(normalizedPropertyKey)) {
        return;
      }

      if (this.applyElementPropertyReset(element, normalizedPropertyKey)) {
        hasChanges = true;

        changedKeys.push(normalizedPropertyKey);
      }
    });

    if (hasChanges) {
      this.flushElementPropertyChanges(element, changedKeys);

      this.scheduleStructureChanged();
    }

    return true;
  }

  /**
   * Host defaults for newly created elements, keyed by element type, with `*`
   * standing for every type:
   *
   * ```ts
   * api.defaults({
   *   select: { options: [...], showSearch: false },
   *   '*': { width: '50%' },
   * });
   * ```
   *
   * A default only fills a property the saved structure does not carry itself,
   * so an author edited value always wins. Called without an argument it just
   * returns what is registered.
   */
  defaults(
    defaults?: INgxViewBuilderElementDefaults | null,
    options?: INgxViewBuilderElementDefaultsOptions,
  ): INgxViewBuilderElementDefaults {
    if (defaults !== undefined && defaults !== null) {
      this.setElementDefaults(defaults, options);
    }

    return this.elementDefaultsService.getAll();
  }

  setElementDefaults(
    defaults: INgxViewBuilderElementDefaults | null | undefined,
    options?: INgxViewBuilderElementDefaultsOptions,
  ): boolean {
    // The defaults store itself is a root singleton, so it is written once here
    // no matter which API instance the host is holding. Applying them to elements
    // that already exist is per instance though: every runtime on the page has
    // its own StructureService, hence the fan out to the scoped children.
    const changedTypes = this.elementDefaultsService.set(defaults, options?.merge !== false);

    if (changedTypes.length === 0) {
      return false;
    }

    if (options?.applyToExisting !== false) {
      this.applyElementDefaultsToStructures(changedTypes);
    }

    this.emitElementDefaultsChanged(changedTypes);

    return true;
  }

  setElementTypeDefaults(
    type: string,
    patch: Record<string, unknown>,
    options?: INgxViewBuilderElementDefaultsOptions,
  ): boolean {
    const normalizedType = String(type ?? '').trim();

    if (!normalizedType) {
      return false;
    }

    return this.setElementDefaults({ [normalizedType]: patch }, options);
  }

  setElementTypeDefault(
    type: string,
    propertyKey: string,
    value: unknown,
    options?: INgxViewBuilderElementDefaultsOptions,
  ): boolean {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!normalizedPropertyKey) {
      return false;
    }

    return this.setElementTypeDefaults(type, { [normalizedPropertyKey]: value }, options);
  }

  getElementDefaults(type?: string): INgxViewBuilderElementDefaults | Record<string, unknown> {
    const normalizedType = String(type ?? '').trim();

    if (!normalizedType) {
      return this.elementDefaultsService.getAll();
    }

    return this.elementDefaultsService.getForType(normalizedType) ?? {};
  }

  /** The values a type ships with, before any host default is layered on. */
  getElementTypeBuiltInDefaults(type: string): Record<string, unknown> {
    return cloneValue(this.modelService.getBuiltInDefaults(type));
  }

  clearElementDefaults(type?: string): boolean {
    const clearedTypes = this.elementDefaultsService.clear(type);

    if (clearedTypes.length === 0) {
      return false;
    }

    this.emitElementDefaultsChanged(clearedTypes);

    return true;
  }

  private applyElementDefaultsToStructures(changedTypes: readonly string[]): void {
    this.applyElementDefaultsToExistingElements(changedTypes);

    this.scopedChildApis.forEach((childApi) => {
      childApi.applyElementDefaultsToExistingElements(changedTypes);
    });
  }

  private emitElementDefaultsChanged(changedTypes: readonly string[]): void {
    const event: INgxViewBuilderElementDefaultsEvent = {
      defaults: this.elementDefaultsService.getAll(),

      changedTypes: [...changedTypes],
    };

    this.onElementDefaultsChanged.fire(event);

    this.parentNgxViewBuilderApi?.onElementDefaultsChanged.fire(event);
  }

  private clearValueInternal(
    dataPath: string,

    element: ElementBaseModel | null | undefined,

    options?: INgxViewBuilderClearValueOptions,
  ): boolean {
    const normalizedPath = String(dataPath ?? '').trim();

    if (!normalizedPath) {
      return false;
    }

    const oldValue = this.dataService.getValue(normalizedPath);

    if (element) {
      // Mirrors what the input models do when the user empties a field: the model
      // keeps rendering its own `value`, so clearing data alone would leave the
      // old text on screen.
      element.value = null;
    }

    // `onClearValue` unsets the key (instead of writing null over it) and then
    // re-fires `onValueChanged`, which is what validators, triggers and rules
    // listen to. Sending it with a null sender deliberately bypasses the
    // readOnly / disabled guard - a programmatic clear is not a user gesture.
    this.dataService.onClearValue.fire({
      dataPath: normalizedPath,

      sender: null,

      oldValue,

      trigger: 'programmatic',
    });

    if (element && options?.clearErrors !== false) {
      this.validatorService.clearExternalElementErrors(element);
    }

    return true;
  }

  private applyElementPropertyRemoval(element: ElementBaseModel, propertyKey: string): boolean {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!normalizedPropertyKey) {
      return false;
    }

    const targetElement = element as Record<string, unknown>;

    const previousValue = get(targetElement, normalizedPropertyKey);

    if (previousValue === undefined && !has(targetElement, normalizedPropertyKey)) {
      return false;
    }

    this.structureService.onElementChanging.fire({
      schemaPath: String(element.schemaPath ?? element.dataPath ?? element.name ?? ''),

      key: normalizedPropertyKey,

      newValue: undefined,

      oldValue: previousValue,

      sender: element,
    });

    unset(targetElement, normalizedPropertyKey);

    this.syncInteractionBaseState(targetElement, normalizedPropertyKey, undefined);

    this.mirrorPropertyToSource(element, normalizedPropertyKey, undefined, true);

    this.structureService.onElementChanged.fire({
      schemaPath: String(element.schemaPath ?? element.dataPath ?? element.name ?? ''),

      key: normalizedPropertyKey,

      newValue: undefined,

      sender: element,
    });

    return true;
  }

  private applyElementPropertyReset(element: ElementBaseModel, propertyKey: string): boolean {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!normalizedPropertyKey) {
      return false;
    }

    const builtInDefaults = this.modelService.getBuiltInDefaults(String(element.type ?? '').trim());

    const defaultValue = builtInDefaults[normalizedPropertyKey];

    if (defaultValue === undefined) {
      return this.applyElementPropertyRemoval(element, normalizedPropertyKey);
    }

    return this.applyElementPropertyMutation(
      element,
      normalizedPropertyKey,
      cloneValue(defaultValue),
    );
  }

  /**
   * Pushes freshly registered defaults onto elements that already exist, but only
   * where the element still carries the type's built-in value for that key -
   * anything the author or the host set explicitly is left alone.
   */
  private applyElementDefaultsToExistingElements(changedTypes: readonly string[]): void {
    const affectedTypes = new Set(changedTypes.map((type) => String(type ?? '').trim()));

    if (affectedTypes.size === 0) {
      return;
    }

    const appliesToEveryType = affectedTypes.has(NGX_VIEW_BUILDER_ANY_ELEMENT_TYPE);

    let hasChanges = false;

    // element -> keys written, so every touched model can be flushed once, after
    // all of its keys are in place (see flushElementPropertyChanges).
    const touched = new Map<ElementBaseModel, string[]>();

    this.forEachElementModelDeep((element) => {
      const elementType = String(element?.type ?? '').trim();

      if (!elementType || (!appliesToEveryType && !affectedTypes.has(elementType))) {
        return;
      }

      const typeDefaults = this.elementDefaultsService.getForType(elementType);

      if (!typeDefaults) {
        return;
      }

      const builtInDefaults = this.modelService.getBuiltInDefaults(elementType);

      Object.entries(typeDefaults).forEach(([propertyKey, defaultValue]) => {
        if (PROTECTED_ELEMENT_PROPERTY_KEYS.has(propertyKey)) {
          return;
        }

        const currentValue = get(element as Record<string, unknown>, propertyKey);

        const isUntouched =
          currentValue === undefined || isEqual(currentValue, builtInDefaults[propertyKey]);

        if (!isUntouched) {
          return;
        }

        if (this.applyElementPropertyMutation(element, propertyKey, cloneValue(defaultValue))) {
          hasChanges = true;

          touched.set(element, [...(touched.get(element) ?? []), propertyKey]);
        }
      });
    });

    touched.forEach((propertyKeys, element) => {
      this.flushElementPropertyChanges(element, propertyKeys);
    });

    if (hasChanges) {
      this.scheduleStructureChanged();
    }
  }

  /** Every live element model, including repeater columns and panel templates. */
  private forEachElementModelDeep(visitor: (element: ElementBaseModel) => void): void {
    const seen = new WeakSet<object>();

    const visit = (candidate: unknown): void => {
      if (!candidate || typeof candidate !== 'object' || seen.has(candidate as object)) {
        return;
      }

      seen.add(candidate as object);

      if (Array.isArray(candidate)) {
        candidate.forEach((entry) => visit(entry));

        return;
      }

      if (this.isElementModel(candidate)) {
        visitor(candidate as ElementBaseModel);
      }

      const record = candidate as Record<string, unknown>;

      visit(record['columns']);

      visit(record['template']);

      if (record['template'] && typeof record['template'] === 'object') {
        Object.values(record['template'] as Record<string, unknown>).forEach((entry) =>
          visit(entry),
        );
      }
    };

    Object.values(this.structureService.flatModelMap ?? {}).forEach((entry) => visit(entry));

    Object.values(this.getBuilderFlatModelMap()).forEach((entry) => visit(entry));

    const previewElements = this.structureService.getPreviewStructure()?.elements;

    if (previewElements && typeof previewElements === 'object') {
      Object.values(previewElements).forEach((entry) => visit(entry));
    }

    const runtimeElements = this.structureService.getStructure()?.elements;

    if (runtimeElements && typeof runtimeElements === 'object') {
      Object.values(runtimeElements).forEach((entry) => visit(entry));
    }
  }

  private isRepeaterElement(element: ElementBaseModel | null | undefined): boolean {
    return REPEATER_ELEMENT_TYPES.has(String(element?.type ?? '').trim());
  }

  private resolveRepeaterPath(element: ElementBaseModel | null | undefined): string {
    return String(element?.dataPath ?? element?.name ?? '').trim();
  }

  private getRepeaterRows(element: ElementBaseModel | null | undefined): Record<string, unknown>[] {
    const arrayPath = this.resolveRepeaterPath(element);

    const fromData = arrayPath ? this.dataService.getValue(arrayPath) : undefined;

    if (Array.isArray(fromData)) {
      return fromData as Record<string, unknown>[];
    }

    return Array.isArray(element?.value) ? (element.value as Record<string, unknown>[]) : [];
  }

  /** The column definitions of a dynamicTable, or the template of a dynamicPanel. */
  private resolveRepeaterColumns(element: ElementBaseModel | null | undefined): ElementBaseModel[] {
    // A repeater defined by its `template` still carries an empty `columns` array.
    if (Array.isArray(element?.columns) && element.columns.length > 0) {
      return element.columns as ElementBaseModel[];
    }

    const template = element?.template;

    if (template && typeof template === 'object') {
      return Object.values(template as Record<string, ElementBaseModel>);
    }

    return [];
  }

  private resolveRepeaterColumn(
    element: ElementBaseModel | null | undefined,

    columnName: string,
  ): ElementBaseModel | null {
    const normalizedColumnName = String(columnName ?? '').trim();

    if (!normalizedColumnName) {
      return null;
    }

    return (
      this.resolveRepeaterColumns(element).find(
        (column) => String(column?.name ?? '').trim() === normalizedColumnName,
      ) ?? null
    );
  }

  /**
   * Matches every live instance of a nested template element. `el1` plus
   * `['el6', 'el8']` becomes `/^el1\[(\d+)\]\.el6\[(\d+)\]\.el8$/`, which is
   * what the flat model map is keyed by - one entry per combination of rows.
   */
  private buildTemplateInstanceMatcher(
    rootPath: string,

    templatePath: readonly string[],
  ): RegExp | null {
    const normalizedRoot = String(rootPath ?? '').trim();

    const normalizedNames = templatePath
      .map((name) => String(name ?? '').trim())
      .filter((name) => name.length > 0);

    if (!normalizedRoot || normalizedNames.length !== templatePath.length) {
      return null;
    }

    const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const pattern = normalizedNames.reduce(
      (accumulated, name) => `${accumulated}\\[(\\d+)\\]\\.${escape(name)}`,
      escape(normalizedRoot),
    );

    return new RegExp(`^${pattern}$`);
  }

  /**
   * Every model already built from one template element, across every ancestor
   * row, ordered by row index (outermost first).
   */
  private collectTemplateInstanceModels(
    rootElement: ElementBaseModel | null | undefined,

    templatePath: readonly string[],
  ): ElementBaseModel[] {
    const matcher = this.buildTemplateInstanceMatcher(
      this.resolveRepeaterPath(rootElement),
      templatePath,
    );

    if (!matcher) {
      return [];
    }

    const flatModelMap = this.structureService.flatModelMap ?? {};

    return Object.keys(flatModelMap)
      .filter((dataPath) => matcher.test(dataPath))
      .sort((left, right) => this.compareDataPathIndexes(left, right))
      .map((dataPath) => flatModelMap[dataPath])
      .filter((model): model is ElementBaseModel => this.isElementModel(model));
  }

  private compareDataPathIndexes(left: string, right: string): number {
    const leftIndexes = this.extractDataPathIndexes(left);

    const rightIndexes = this.extractDataPathIndexes(right);

    const length = Math.max(leftIndexes.length, rightIndexes.length);

    for (let position = 0; position < length; position += 1) {
      const difference = (leftIndexes[position] ?? -1) - (rightIndexes[position] ?? -1);

      if (difference !== 0) {
        return difference;
      }
    }

    return left.localeCompare(right);
  }

  private extractDataPathIndexes(dataPath: string): number[] {
    return Array.from(String(dataPath ?? '').matchAll(/\[(\d+)\]/g)).map((match) =>
      Number(match[1]),
    );
  }

  /**
   * Splits `el1[1].el6[0].el8` into the repeater hops that led to it, so a value
   * event can say which row of which repeater the change happened in.
   */
  private buildRowPath(dataPath: string): INgxViewBuilderRowPathEntry[] {
    const normalizedPath = String(dataPath ?? '').trim();

    if (!normalizedPath) {
      return [];
    }

    const entries: INgxViewBuilderRowPathEntry[] = [];

    let consumedPath = '';

    normalizedPath.split('.').forEach((segment) => {
      const match = /^([^[\]]+)((?:\[\d+\])*)$/.exec(segment);

      if (!match) {
        consumedPath = consumedPath ? `${consumedPath}.${segment}` : segment;

        return;
      }

      const name = match[1];

      consumedPath = consumedPath ? `${consumedPath}.${name}` : name;

      Array.from(match[2].matchAll(/\[(\d+)\]/g)).forEach((indexMatch) => {
        consumedPath = `${consumedPath}[${indexMatch[1]}]`;

        entries.push({
          name,

          index: Number(indexMatch[1]),

          dataPath: consumedPath,
        });
      });
    });

    return entries;
  }

  private buildRepeaterRowSeed(
    element: ElementBaseModel | null | undefined,

    values?: Record<string, unknown>,
  ): Record<string, unknown> {
    const seed: Record<string, unknown> = {};

    this.resolveRepeaterColumns(element).forEach((column) => {
      const columnName = String(column?.name ?? '').trim();

      if (!columnName) {
        return;
      }

      if (REPEATER_ELEMENT_TYPES.has(String(column?.type ?? '').trim())) {
        seed[columnName] = [];

        return;
      }

      const defaultValue = column?.defaultValue;

      seed[columnName] =
        defaultValue === undefined || defaultValue === null || defaultValue === ''
          ? undefined
          : cloneValue(defaultValue);
    });

    if (values && typeof values === 'object') {
      Object.entries(values).forEach(([key, value]) => {
        seed[key] = value;
      });
    }

    return seed;
  }

  private async writeRepeaterRows(
    element: ElementBaseModel,

    rows: Record<string, unknown>[],
  ): Promise<boolean> {
    const arrayPath = this.resolveRepeaterPath(element);

    if (!arrayPath) {
      return false;
    }

    // Routed through the public setValue (and therefore through onValueChanging)
    // rather than straight at DataService, so a programmatic row change reaches
    // onValueChanged listeners, triggers and rules exactly like a typed one.
    await this.setValue(arrayPath, rows);

    element.value = rows;

    // The rendered dynamicTable / dynamicPanel reloads itself off onDataMutated,
    // which the setValue above fired; these are the same follow-ups the element
    // runs after its own add / delete button.
    this.rendererService.applyDependencies();

    this.rendererService.applyExpressions();

    this.validatorService.evaluateAllValidators();

    return true;
  }

  private notifyRepeaterRowChange(
    element: ElementBaseModel,

    added: boolean,

    rowIndex: number,

    row: Record<string, unknown> | null,

    rows: Record<string, unknown>[],
  ): void {
    const payload = {
      elementName: String(element?.name ?? ''),

      elementDataPath: this.resolveRepeaterPath(element),

      elementType: String(element?.type ?? ''),

      element,

      rowIndex,

      row,

      rows,

      total: rows.length,
    };

    const isPanel = String(element?.type ?? '').trim() === 'dynamicPanel';

    if (added) {
      if (isPanel) {
        this.notifyDynamicPanelItemAdded(payload);
      } else {
        this.notifyDynamicTableRowAdded(payload);
      }

      return;
    }

    if (isPanel) {
      this.notifyDynamicPanelItemRemoved(payload);
    } else {
      this.notifyDynamicTableRowRemoved(payload);
    }
  }

  private createRepeaterApi(
    resolveElement: () => ElementBaseModel | null,
  ): INgxViewBuilderRepeaterApi {
    const service = this;

    const rowsOf = (): Record<string, unknown>[] => service.getRepeaterRows(resolveElement());

    const cloneRows = (): Record<string, unknown>[] => rowsOf().map((row) => ({ ...(row ?? {}) }));

    const insertAt = async (
      index: number,
      values?: Record<string, unknown>,
    ): Promise<number> => {
      const element = resolveElement();

      if (!element) {
        return -1;
      }

      const rows = cloneRows();

      const normalizedIndex = Number.isFinite(index)
        ? Math.max(0, Math.min(Math.floor(index), rows.length))
        : rows.length;

      const row = service.buildRepeaterRowSeed(element, values);

      rows.splice(normalizedIndex, 0, row);

      const written = await service.writeRepeaterRows(element, rows);

      if (!written) {
        return -1;
      }

      service.notifyRepeaterRowChange(element, true, normalizedIndex, row, rows);

      return normalizedIndex;
    };

    return {
      get supported(): boolean {
        return service.isRepeaterElement(resolveElement());
      },

      count(): number {
        return rowsOf().length;
      },

      get(): Record<string, unknown>[] {
        return cloneRows();
      },

      async set(rows: Record<string, unknown>[]): Promise<boolean> {
        const element = resolveElement();

        if (!element) {
          return false;
        }

        const normalizedRows = Array.isArray(rows)
          ? rows.filter((row) => row && typeof row === 'object').map((row) => ({ ...row }))
          : [];

        return service.writeRepeaterRows(element, normalizedRows);
      },

      add(values?: Record<string, unknown>): Promise<number> {
        return insertAt(Number.POSITIVE_INFINITY, values);
      },

      insert(index: number, values?: Record<string, unknown>): Promise<number> {
        return insertAt(index, values);
      },

      async remove(index: number): Promise<boolean> {
        const element = resolveElement();

        if (!element) {
          return false;
        }

        const rows = cloneRows();

        const normalizedIndex = Math.floor(Number(index));

        if (!Number.isFinite(normalizedIndex) || normalizedIndex < 0 || normalizedIndex >= rows.length) {
          return false;
        }

        const [removedRow] = rows.splice(normalizedIndex, 1);

        const written = await service.writeRepeaterRows(element, rows);

        if (!written) {
          return false;
        }

        service.notifyRepeaterRowChange(
          element,
          false,
          normalizedIndex,
          (removedRow ?? null) as Record<string, unknown> | null,
          rows,
        );

        return true;
      },

      async move(fromIndex: number, toIndex: number): Promise<boolean> {
        const element = resolveElement();

        if (!element) {
          return false;
        }

        const rows = cloneRows();

        const from = Math.floor(Number(fromIndex));

        const to = Math.floor(Number(toIndex));

        if (
          !Number.isFinite(from) ||
          !Number.isFinite(to) ||
          from < 0 ||
          to < 0 ||
          from >= rows.length ||
          to >= rows.length ||
          from === to
        ) {
          return false;
        }

        const [movedRow] = rows.splice(from, 1);

        rows.splice(to, 0, movedRow);

        return service.writeRepeaterRows(element, rows);
      },

      async clear(): Promise<boolean> {
        const element = resolveElement();

        if (!element) {
          return false;
        }

        return service.writeRepeaterRows(element, []);
      },

      at(index: number): INgxViewBuilderRepeaterRowApi {
        return service.createRepeaterRowApi(resolveElement, index);
      },

      all(): INgxViewBuilderRepeaterRowApi[] {
        return rowsOf().map((_row, rowIndex) =>
          service.createRepeaterRowApi(resolveElement, rowIndex),
        );
      },
    };
  }

  private createRepeaterRowApi(
    resolveElement: () => ElementBaseModel | null,

    index: number,
  ): INgxViewBuilderRepeaterRowApi {
    const service = this;

    const normalizedIndex = Math.floor(Number(index));

    const readRow = (): Record<string, unknown> | null => {
      const rows = service.getRepeaterRows(resolveElement());

      if (normalizedIndex < 0 || normalizedIndex >= rows.length) {
        return null;
      }

      return (rows[normalizedIndex] ?? null) as Record<string, unknown> | null;
    };

    const writeRow = async (values: Record<string, unknown>, merge: boolean): Promise<boolean> => {
      const element = resolveElement();

      if (!element || !values || typeof values !== 'object') {
        return false;
      }

      const rows = service.getRepeaterRows(element).map((row) => ({ ...(row ?? {}) }));

      if (normalizedIndex < 0 || normalizedIndex >= rows.length) {
        return false;
      }

      rows[normalizedIndex] = merge ? { ...rows[normalizedIndex], ...values } : { ...values };

      return service.writeRepeaterRows(element, rows);
    };

    return {
      get index(): number {
        return normalizedIndex;
      },

      get(): Record<string, unknown> | null {
        const row = readRow();

        return row ? { ...row } : null;
      },

      set(values: Record<string, unknown>): Promise<boolean> {
        return writeRow(values, false);
      },

      patch(values: Record<string, unknown>): Promise<boolean> {
        return writeRow(values, true);
      },

      remove(): Promise<boolean> {
        return service.createRepeaterApi(resolveElement).remove(normalizedIndex);
      },

      cell(columnName: string): INgxViewBuilderElementApi {
        return service.createRepeaterCellApi(resolveElement, normalizedIndex, columnName);
      },
    };
  }

  private createRepeaterCellApi(
    resolveElement: () => ElementBaseModel | null,

    rowIndex: number,

    columnName: string,
  ): INgxViewBuilderElementApi {
    const arrayPath = this.resolveRepeaterPath(resolveElement());

    const normalizedColumnName = String(columnName ?? '').trim();

    const cellPath = arrayPath ? `${arrayPath}[${rowIndex}].${normalizedColumnName}` : '';

    return this.createElementApi(cellPath, null);
  }

  private createElementColumnApi(
    resolveElement: () => ElementBaseModel | null,

    templatePath: readonly string[],
  ): INgxViewBuilderElementColumnApi {
    const service = this;

    const normalizedPath = templatePath
      .map((name) => String(name ?? '').trim())
      .filter((name) => name.length > 0);

    const normalizedColumnName = normalizedPath.at(-1) ?? '';

    /**
     * Walks the definition chain: `el1` -> template `el6` -> template `el8`.
     * Works the same for a dynamicTable's `columns` and a dynamicPanel's
     * `template`, so a panel nested in a panel nested in a table resolves in one
     * expression.
     */
    const resolveColumn = (): ElementBaseModel | null =>
      normalizedPath.reduce<ElementBaseModel | null>(
        (current, name) => (current ? service.resolveRepeaterColumn(current, name) : null),
        resolveElement(),
      );

    const resolveInstances = (): ElementBaseModel[] =>
      service.collectTemplateInstanceModels(resolveElement(), normalizedPath);

    /**
     * A row model is a *copy* of the column definition taken when the row was
     * built, so writing only the definition would leave every existing row on the
     * old value. Both are written, the definition first.
     */
    const writeToColumnAndCells = (
      propertyKeys: readonly string[],

      mutate: (target: ElementBaseModel) => boolean,
    ): boolean => {
      const column = resolveColumn();

      if (!column) {
        return false;
      }

      const touched: ElementBaseModel[] = [];

      if (mutate(column)) {
        touched.push(column);
      }

      resolveInstances().forEach((instanceModel) => {
        if (instanceModel === column) {
          return;
        }

        if (mutate(instanceModel)) {
          touched.push(instanceModel);
        }
      });

      if (touched.length === 0) {
        return true;
      }

      // Flushed after every target is written, so a rendered row that swaps its
      // model reference cannot swallow the keys still to come.
      touched.forEach((target) => service.flushElementPropertyChanges(target, propertyKeys));

      service.scheduleStructureChanged();

      return true;
    };

    return {
      get name(): string {
        return normalizedColumnName;
      },

      get exists(): boolean {
        return Boolean(resolveColumn());
      },

      get model(): ElementBaseModel | null {
        return resolveColumn();
      },

      get templatePath(): string[] {
        return [...normalizedPath];
      },

      column(childColumnName: string): INgxViewBuilderElementColumnApi {
        return service.createElementColumnApi(resolveElement, [
          ...normalizedPath,
          childColumnName,
        ]);
      },

      getProperty(propertyKey: string): unknown {
        const column = resolveColumn() as Record<string, unknown> | null;

        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!column || !normalizedPropertyKey) {
          return undefined;
        }

        return get(column, normalizedPropertyKey);
      },

      setProperty(propertyKey: string, value: unknown): boolean {
        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!normalizedPropertyKey) {
          return false;
        }

        return writeToColumnAndCells([normalizedPropertyKey], (target) =>
          service.applyElementPropertyMutation(target, normalizedPropertyKey, cloneValue(value)),
        );
      },

      setProperties(propertyPatch: Record<string, unknown>): boolean {
        if (!propertyPatch || typeof propertyPatch !== 'object') {
          return false;
        }

        return writeToColumnAndCells(Object.keys(propertyPatch), (target) => {
          let hasChanges = false;

          Object.entries(propertyPatch).forEach(([propertyKey, value]) => {
            const normalizedPropertyKey = String(propertyKey ?? '').trim();

            if (!normalizedPropertyKey) {
              return;
            }

            if (
              service.applyElementPropertyMutation(
                target,
                normalizedPropertyKey,
                cloneValue(value),
              )
            ) {
              hasChanges = true;
            }
          });

          return hasChanges;
        });
      },

      removeProperty(propertyKey: string): boolean {
        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!normalizedPropertyKey) {
          return false;
        }

        return writeToColumnAndCells([normalizedPropertyKey], (target) =>
          service.applyElementPropertyRemoval(target, normalizedPropertyKey),
        );
      },

      resetProperty(propertyKey: string): boolean {
        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!normalizedPropertyKey) {
          return false;
        }

        return writeToColumnAndCells([normalizedPropertyKey], (target) =>
          service.applyElementPropertyReset(target, normalizedPropertyKey),
        );
      },

      setOptions(options: unknown): boolean {
        const column = resolveColumn();

        if (!column) {
          return false;
        }

        service.applyElementOptions(column, options);

        service.flushElementPropertyChanges(column, ['options']);

        resolveInstances().forEach((instanceModel) => {
          if (instanceModel === column) {
            return;
          }

          service.applyElementOptions(instanceModel, options);

          service.flushElementPropertyChanges(instanceModel, ['options']);
        });

        service.scheduleStructureChanged();

        return true;
      },

      setRequired(required = true): boolean {
        return this.setProperty('required', Boolean(required));
      },

      setDisabled(disabled = true): boolean {
        return this.setProperty('disabled', Boolean(disabled));
      },

      setReadOnly(readOnly = true): boolean {
        return this.setProperty('readOnly', Boolean(readOnly));
      },

      setHidden(hidden = true): boolean {
        return this.setProperty('hidden', Boolean(hidden));
      },

      setLabel(label: string): boolean {
        return this.setProperty('label', label);
      },

      cells(): INgxViewBuilderElementApi[] {
        return resolveInstances().map((instanceModel) =>
          service.createElementApi(instanceModel.dataPath ?? null, instanceModel),
        );
      },

      instances(): INgxViewBuilderElementApi[] {
        return this.cells();
      },

      describe(options?: IDescribeElementOptions): Record<string, unknown> | null {
        return describeElementModel(resolveColumn(), options);
      },
    };
  }

  /**
   * Feeds options to whatever the element accepts: the models that own a data
   * source expose `setOptions()` and normalise label / value mapping there, the
   * rest just carry an `options` array.
   */
  private applyElementOptions(element: ElementBaseModel, options: unknown): boolean {
    if (!element) {
      return false;
    }

    const target = element as ElementBaseModel & {
      setOptions?: (result: unknown) => void;

      dataSourceLoaded?: boolean;

      afterDataSourceLoad?: { fire?: () => void };
    };

    if (typeof target.setOptions === 'function') {
      target.setOptions(cloneValue(options));
    } else if (Array.isArray(options)) {
      target['options'] = cloneValue(options);
    } else {
      return false;
    }

    target.dataSourceLoaded = true;

    target.afterDataSourceLoad?.fire?.();

    return true;
  }

  private subscribeToElementValueEvent(
    emitter: EventEmitter<IElementValueChangedEvent> | EventEmitter<IElementValueChangingEvent>,

    resolveElement: () => ElementBaseModel | null,

    resolveTarget: () => string,

    callback: (event: INgxViewBuilderElementValueEvent) => void,

    options?: INgxViewBuilderElementSubscriptionOptions,
  ): NgxViewBuilderUnsubscribe {
    if (typeof callback !== 'function') {
      return () => undefined;
    }

    const includeChildren = options?.includeChildren !== false;

    return (emitter as EventEmitter<IElementValueChangedEvent>).add((event) => {
      const targetPath = this.resolveSubscriptionTargetPath(resolveElement(), resolveTarget());

      if (!this.matchesElementSubscription(event, resolveElement(), targetPath, includeChildren)) {
        return;
      }

      callback(this.createElementValueEventPayload(event, targetPath));
    });
  }

  private resolveSubscriptionTargetPath(
    element: ElementBaseModel | null,

    fallbackTarget: string,
  ): string {
    const fromElement = String(element?.dataPath ?? '').trim();

    if (fromElement) {
      return fromElement;
    }

    return String(fallbackTarget ?? '').trim();
  }

  private matchesElementSubscription(
    event: IElementValueChangedEvent | IElementValueChangingEvent,

    element: ElementBaseModel | null,

    targetPath: string,

    includeChildren: boolean,
  ): boolean {
    const eventPath = String(event?.elementDataPath ?? '').trim();

    if (targetPath && eventPath) {
      if (eventPath === targetPath) {
        return true;
      }

      if (
        includeChildren &&
        (eventPath.startsWith(`${targetPath}[`) || eventPath.startsWith(`${targetPath}.`))
      ) {
        return true;
      }

      return false;
    }

    // No data path to match on (element not rendered yet): fall back to the name,
    // which is unique among top level elements.
    const targetName = String(element?.name ?? targetPath ?? '').trim();

    if (!targetName) {
      return false;
    }

    const eventName = String(event?.element?.name ?? event?.sender?.name ?? '').trim();

    return Boolean(eventName) && eventName === targetName;
  }

  private createElementValueEventPayload(
    event: IElementValueChangedEvent | IElementValueChangingEvent,

    targetPath: string,
  ): INgxViewBuilderElementValueEvent {
    const eventElement = event?.element ?? event?.sender ?? null;

    const eventPath = String(event?.elementDataPath ?? '').trim();

    return {
      name: String(eventElement?.name ?? '').trim() || null,

      dataPath: eventPath,

      value: event?.newValue,

      oldValue: event?.oldValue,

      trigger: event?.trigger,

      rowIndex: this.extractRowIndex(eventPath, targetPath, eventElement),

      indexPath: this.extractDataPathIndexes(eventPath),

      rowPath: this.buildRowPath(eventPath),

      element: eventElement,

      api: event?.api ?? this.createElementApi(eventPath, eventElement),
    };
  }

  private extractRowIndex(
    eventPath: string,

    targetPath: string,

    element: ElementBaseModel | null,
  ): number | null {
    if (targetPath && eventPath.startsWith(`${targetPath}[`)) {
      const parsed = Number(eventPath.slice(targetPath.length + 1).split(']')[0]);

      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }

    return Number.isFinite(element?.index) ? Number(element?.index) : null;
  }

  private createElementApi(
    nameOrPath: string | null | undefined,

    element: ElementBaseModel | null | undefined,
  ): INgxViewBuilderElementApi {
    const service = this;

    const resolveTarget = (): string =>
      String(element?.dataPath ?? '').trim() ||
      String(element?.name ?? '').trim() ||
      String(nameOrPath ?? '').trim();

    const resolveElement = (): ElementBaseModel | null =>
      element ?? service.getElementModel(resolveTarget()) ?? null;

    const setPropertyOnResolvedElement = (propertyKey: string, value: unknown): boolean => {
      const resolvedElement = resolveElement();

      const normalizedPropertyKey = String(propertyKey ?? '').trim();

      if (!resolvedElement || !normalizedPropertyKey) {
        return service.setElementProperty(resolveTarget(), propertyKey, value);
      }

      const hasChanges = service.applyElementPropertyMutation(
        resolvedElement,
        normalizedPropertyKey,
        value,
      );

      if (hasChanges) {
        service.flushElementPropertyChanges(resolvedElement, [normalizedPropertyKey]);

        service.scheduleStructureChanged();
      }

      return true;
    };

    const setPropertiesOnResolvedElement = (
      propertyPatch: Record<string, unknown> | null | undefined,
    ): boolean => {
      const resolvedElement = resolveElement();

      if (!resolvedElement || !propertyPatch || typeof propertyPatch !== 'object') {
        return service.setElementProperties(resolveTarget(), propertyPatch);
      }

      let hasChanges = false;

      const changedKeys: string[] = [];

      Object.entries(propertyPatch).forEach(([propertyKey, value]) => {
        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!normalizedPropertyKey) {
          return;
        }

        if (service.applyElementPropertyMutation(resolvedElement, normalizedPropertyKey, value)) {
          hasChanges = true;

          changedKeys.push(normalizedPropertyKey);
        }
      });

      if (hasChanges) {
        service.flushElementPropertyChanges(resolvedElement, changedKeys);

        service.scheduleStructureChanged();
      }

      return true;
    };

    return {
      get name(): string | null {
        return String(resolveElement()?.name ?? '').trim() || null;
      },

      get dataPath(): string {
        return String(resolveElement()?.dataPath ?? nameOrPath ?? '').trim();
      },

      get model(): ElementBaseModel | null {
        return resolveElement();
      },

      get exists(): boolean {
        return Boolean(resolveElement());
      },

      get type(): string | null {
        return String(resolveElement()?.type ?? '').trim() || null;
      },

      get rows(): INgxViewBuilderRepeaterApi {
        return service.createRepeaterApi(resolveElement);
      },

      getProperty(propertyKey: string): unknown {
        const resolvedElement = resolveElement() as Record<string, unknown> | null;

        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!resolvedElement || !normalizedPropertyKey) {
          return service.getElementProperty(resolveTarget(), propertyKey);
        }

        return get(resolvedElement, normalizedPropertyKey);
      },

      setProperty(propertyKey: string, value: unknown): boolean {
        return setPropertyOnResolvedElement(propertyKey, value);
      },

      setProperties(propertyPatch: Record<string, unknown>): boolean {
        return setPropertiesOnResolvedElement(propertyPatch);
      },

      setLabel(label: string): boolean {
        return setPropertyOnResolvedElement('label', label);
      },

      update(updater: (element: ElementBaseModel) => void): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return service.updateElement(resolveTarget(), updater);
        }

        if (typeof updater !== 'function') {
          return false;
        }

        const before = service.snapshotElementProperties(resolvedElement);

        updater(resolvedElement);

        service.announceElementPropertyChanges(
          resolvedElement,
          service.diffElementProperties(before, service.snapshotElementProperties(resolvedElement)),
        );

        service.scheduleStructureChanged();

        return true;
      },

      refresh(): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return service.refreshElement(resolveTarget());
        }

        service.flushElementPropertyChanges(
          resolvedElement,
          Object.keys(service.snapshotElementProperties(resolvedElement)),
        );

        service.scheduleStructureChanged();

        return true;
      },

      getValue(): unknown {
        return service.getElementValue(resolveTarget());
      },

      setValue(value: unknown): Promise<void> {
        return service.setElementValue(resolveTarget(), value);
      },

      setErrors(errors: string | readonly string[] | null | undefined): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return service.setElementErrors(resolveTarget(), errors);
        }

        service.validatorService.setExternalElementErrors(resolvedElement, errors);

        return true;
      },

      clearErrors(): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return service.clearElementErrors(resolveTarget());
        }

        service.validatorService.clearExternalElementErrors(resolvedElement);

        return true;
      },

      getErrors(): string[] {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return service.getElementErrors(resolveTarget());
        }

        return Array.isArray(resolvedElement.errors) ? [...resolvedElement.errors] : [];
      },

      removeProperty(propertyKey: string): boolean {
        const resolvedElement = resolveElement();

        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!resolvedElement || !normalizedPropertyKey) {
          return service.removeElementProperty(resolveTarget(), propertyKey);
        }

        if (service.applyElementPropertyRemoval(resolvedElement, normalizedPropertyKey)) {
          service.flushElementPropertyChanges(resolvedElement, [normalizedPropertyKey]);

          service.scheduleStructureChanged();
        }

        return true;
      },

      removeProperties(propertyKeys: readonly string[]): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement || !Array.isArray(propertyKeys)) {
          return service.removeElementProperties(resolveTarget(), propertyKeys);
        }

        let hasChanges = false;

        const changedKeys: string[] = [];

        propertyKeys.forEach((propertyKey) => {
          const normalizedPropertyKey = String(propertyKey ?? '').trim();

          if (!normalizedPropertyKey) {
            return;
          }

          if (service.applyElementPropertyRemoval(resolvedElement, normalizedPropertyKey)) {
            hasChanges = true;

            changedKeys.push(normalizedPropertyKey);
          }
        });

        if (hasChanges) {
          service.flushElementPropertyChanges(resolvedElement, changedKeys);

          service.scheduleStructureChanged();
        }

        return true;
      },

      resetProperty(propertyKey: string): boolean {
        const resolvedElement = resolveElement();

        const normalizedPropertyKey = String(propertyKey ?? '').trim();

        if (!resolvedElement || !normalizedPropertyKey) {
          return service.resetElementProperty(resolveTarget(), propertyKey);
        }

        if (service.applyElementPropertyReset(resolvedElement, normalizedPropertyKey)) {
          service.flushElementPropertyChanges(resolvedElement, [normalizedPropertyKey]);

          service.scheduleStructureChanged();
        }

        return true;
      },

      resetProperties(propertyKeys?: readonly string[]): boolean {
        return service.resetElementProperties(resolveTarget(), propertyKeys);
      },

      setRequired(required = true): boolean {
        return setPropertyOnResolvedElement('required', Boolean(required));
      },

      setDisabled(disabled = true): boolean {
        return setPropertyOnResolvedElement('disabled', Boolean(disabled));
      },

      setReadOnly(readOnly = true): boolean {
        return setPropertyOnResolvedElement('readOnly', Boolean(readOnly));
      },

      setHidden(hidden = true): boolean {
        return setPropertyOnResolvedElement('hidden', Boolean(hidden));
      },

      setOptions(options: unknown): boolean {
        const resolvedElement = resolveElement();

        if (!resolvedElement) {
          return false;
        }

        if (!service.applyElementOptions(resolvedElement, options)) {
          return false;
        }

        service.flushElementPropertyChanges(resolvedElement, ['options']);

        service.scheduleStructureChanged();

        return true;
      },

      clearValue(options?: INgxViewBuilderClearValueOptions): boolean {
        const resolvedElement = resolveElement();

        const targetPath =
          String(resolvedElement?.dataPath ?? '').trim() || resolveTarget();

        if (!targetPath) {
          return false;
        }

        return service.clearValueInternal(targetPath, resolvedElement, options);
      },

      reset(): Promise<boolean> {
        return service.resetElementValue(resolveTarget());
      },

      onValueChanged(
        callback: (event: INgxViewBuilderElementValueEvent) => void,

        options?: INgxViewBuilderElementSubscriptionOptions,
      ): NgxViewBuilderUnsubscribe {
        return service.subscribeToElementValueEvent(
          service.onElementValueChanged,
          resolveElement,
          resolveTarget,
          callback,
          options,
        );
      },

      onValueChanging(
        callback: (event: INgxViewBuilderElementValueEvent) => void,

        options?: INgxViewBuilderElementSubscriptionOptions,
      ): NgxViewBuilderUnsubscribe {
        return service.subscribeToElementValueEvent(
          service.onElementValueChanging,
          resolveElement,
          resolveTarget,
          callback,
          options,
        );
      },

      onPropertyChanged(
        callback: (event: INgxViewBuilderElementPropertyEvent) => void,
      ): NgxViewBuilderUnsubscribe {
        if (typeof callback !== 'function') {
          return () => undefined;
        }

        return service.onElementPropertyChanged.add((event) => {
          const resolvedElement = resolveElement();

          const targetName =
            String(resolvedElement?.name ?? '').trim() || resolveTarget();

          const targetPath = String(resolvedElement?.dataPath ?? '').trim();

          const eventName = String(event?.elementName ?? '').trim();

          const eventPath = String(event?.elementDataPath ?? '').trim();

          const matches = targetPath
            ? eventPath === targetPath
            : Boolean(eventName) && eventName === targetName;

          if (!matches) {
            return;
          }

          callback({
            name: eventName || null,

            dataPath: eventPath,

            propertyKey: String(event?.propertyKey ?? ''),

            value: event?.newValue,

            oldValue: event?.oldValue,

            element: event?.element ?? null,
          });
        });
      },

      column(columnName: string): INgxViewBuilderElementColumnApi {
        return service.createElementColumnApi(resolveElement, [columnName]);
      },

      cell(rowIndex: number, columnName: string): INgxViewBuilderElementApi {
        return service.createRepeaterCellApi(resolveElement, rowIndex, columnName);
      },

      describe(options?: IDescribeElementOptions): Record<string, unknown> | null {
        return describeElementModel(resolveElement(), options);
      },
    };
  }

  getElementDom(nameOrPath: string): HTMLElement | null {
    return this.resolveElementLookup(nameOrPath)?.elementDom ?? null;
  }

  getElementDomById(id: string): HTMLElement | null {
    const root = this.renderRoot;

    const normalizedId = String(id ?? '').trim();

    if (!root || !normalizedId) {
      return null;
    }

    return root.querySelector(`[id="${this.escapeSelector(normalizedId)}"]`);
  }

  getElementDomByTestId(testId: string): HTMLElement | null {
    const root = this.renderRoot;

    const normalizedTestId = String(testId ?? '').trim();

    if (!root || !normalizedTestId) {
      return null;
    }

    return root.querySelector(`[data-testid="${this.escapeSelector(normalizedTestId)}"]`);
  }

  queryRenderDom(selector: string): HTMLElement | null {
    const root = this.renderRoot;

    const normalizedSelector = String(selector ?? '').trim();

    if (!root || !normalizedSelector) {
      return null;
    }

    return root.querySelector(normalizedSelector) as HTMLElement | null;
  }

  queryRenderDomAll(selector: string): HTMLElement[] {
    const root = this.renderRoot;

    const normalizedSelector = String(selector ?? '').trim();

    if (!root || !normalizedSelector) {
      return [];
    }

    return Array.from(root.querySelectorAll(normalizedSelector)) as HTMLElement[];
  }

  private ensureStructureSettingsModel(structure: IStructure): IStructure['settings'] {
    if (!structure.settings) {
      structure.settings = {
        width: '1182',

        language: this.uiTranslationService.getLanguage() || 'en',
      };
    }

    return structure.settings;
  }

  private applyElementPropertyMutation(
    element: ElementBaseModel,

    propertyKey: string,

    value: unknown,
  ): boolean {
    const normalizedPropertyKey = String(propertyKey ?? '').trim();

    if (!normalizedPropertyKey) {
      return false;
    }

    const targetElement = element as Record<string, unknown>;

    const previousValue = get(targetElement, normalizedPropertyKey);

    if (isEqual(previousValue, value)) {
      return false;
    }

    this.structureService.onElementChanging.fire({
      schemaPath: String(element.schemaPath ?? element.dataPath ?? element.name ?? ''),

      key: normalizedPropertyKey,

      newValue: value,

      oldValue: previousValue,

      sender: element,
    });

    set(targetElement, normalizedPropertyKey, value);

    this.syncInteractionBaseState(targetElement, normalizedPropertyKey, value);

    this.mirrorPropertyToSource(element, normalizedPropertyKey, value);

    this.structureService.onElementChanged.fire({
      schemaPath: String(element.schemaPath ?? element.dataPath ?? element.name ?? ''),

      key: normalizedPropertyKey,

      newValue: value,

      sender: element,
    });

    return true;
  }

  /**
   * Makes a property write visible on screen.
   *
   * Mutating the model is not enough for an element rendered inside a repeater
   * row: the row holds its model by reference, so it needs a fresh reference to
   * notice. This is the same two step ExpressionService performs after it writes
   * visibleIf / disableIf results - swap the reference, then announce the keys -
   * and it is run once per element, after every key has been written, so a multi
   * key patch never writes half of itself into a reference that was already
   * replaced.
   */
  private flushElementPropertyChanges(
    element: ElementBaseModel | null | undefined,

    propertyKeys: readonly string[],
  ): void {
    if (!element || propertyKeys.length === 0) {
      return;
    }

    const elementNameOrPath = String(
      element.dataPath ?? element.name ?? element.schemaPath ?? '',
    ).trim();

    if (this.isRepeaterRowInstanceModel(element)) {
      this.structureService.refreshRowElementReference(element);
    }

    propertyKeys.forEach((propertyKey) => {
      const normalizedPropertyKey = String(propertyKey ?? '').trim();

      if (!normalizedPropertyKey) {
        return;
      }

      this.eventService.afterPropertyChanged.fire({
        payload: {
          elementNameOrPath,

          propertyKey: normalizedPropertyKey,

          value: get(element as Record<string, unknown>, normalizedPropertyKey),
        },
      });
    });
  }

  /**
   * Containers, repeaters and logic cache an element's own disabled / read-only state as
   * its "base" and recompute the visible state from it (base || parent || logic). A host
   * write is a new base, otherwise the next recompute puts the old one back.
   */
  private syncInteractionBaseState(
    element: Record<string, unknown>,
    propertyKey: string,
    value: unknown,
  ): void {
    if (propertyKey === 'disabled') {
      element['__pfBaseDisabled'] = Boolean(value);
    } else if (propertyKey === 'readOnly') {
      element['__pfBaseReadOnly'] = Boolean(value);
    }
  }

  /**
   * A runtime renders from a captured copy of the structure, which is also what
   * getStructure() and onStructureChanged report. A property written on the live model is
   * written there too, so a host that saves the structure after an API change keeps it.
   * Row instances of a repeater are per-row copies and stay out of the definition.
   */
  private mirrorPropertyToSource(
    element: ElementBaseModel,
    propertyKey: string,
    value: unknown,
    remove = false,
  ): void {
    if (!this.sourceStructureSnapshot || this.isRepeaterRowInstanceModel(element)) {
      return;
    }
    const definition = this.findSourceElementDefinition(element);
    if (!definition) {
      return;
    }
    if (remove) {
      unset(definition, propertyKey);
    } else {
      set(definition, propertyKey, cloneValue(value));
    }
  }

  private findSourceElementDefinition(
    element: ElementBaseModel | null | undefined,
  ): Record<string, unknown> | null {
    const name = String(element?.name ?? '').trim();
    const elements = this.sourceStructureSnapshot?.elements as
      | Record<string, Record<string, unknown>>
      | undefined;
    if (!name || !elements) {
      return null;
    }
    const parent = element?.parentElement as ElementBaseModel | null | undefined;
    const parentType = String(parent?.type ?? '').trim();
    if (parent && ['dynamicPanel', 'objectPanel', 'dynamicTable'].includes(parentType)) {
      const parentDefinition = this.findSourceElementDefinition(parent);
      const columns = parentDefinition?.['columns'];
      if (Array.isArray(columns)) {
        const column = columns.find(
          (candidate) => String((candidate as Record<string, unknown>)?.['name'] ?? '') === name,
        );
        if (column) {
          return column as Record<string, unknown>;
        }
      }
      const template = parentDefinition?.['template'] as
        | Record<string, Record<string, unknown>>
        | undefined;
      return template?.[name] ?? null;
    }
    return elements[name] ?? null;
  }

  /** True for a model that a dynamicTable / dynamicPanel built for one of its rows. */
  private isRepeaterRowInstanceModel(element: ElementBaseModel | null | undefined): boolean {
    const parentPath = String(element?.parentElement?.dataPath ?? '').trim();

    const elementPath = String(element?.dataPath ?? '').trim();

    if (!parentPath || !elementPath) {
      return false;
    }

    return (
      REPEATER_ELEMENT_TYPES.has(String(element?.parentElement?.type ?? '').trim()) &&
      elementPath.startsWith(`${parentPath}[`)
    );
  }

  private getElementPropertyChangeCacheKey(
    element: ElementBaseModel | null | undefined,

    propertyKey: string,
  ): string {
    const elementKey =
      String(element?.schemaPath ?? '').trim() ||
      String(element?.dataPath ?? '').trim() ||
      String(element?.name ?? '').trim();

    return `${elementKey}::${String(propertyKey ?? '').trim()}`;
  }

  private resolveElementLookup(nameOrPath: string): INgxViewBuilderElementLookupResult | null {
    const normalized = String(nameOrPath ?? '').trim();

    if (!normalized) {
      return null;
    }

    const resolved = this.resolveElementModel(normalized);

    if (this.isElementModel(resolved)) {
      return this.createElementLookupResult(resolved);
    }

    const dom = this.getElementDomById(normalized) ?? this.getElementDomByTestId(normalized);

    if (!dom) {
      return null;
    }

    const element = this.resolveElementFromDom(dom);

    return this.createElementLookupResult(element, dom);
  }

  private resolveElementFromDom(dom: HTMLElement | null | undefined): ElementBaseModel | null {
    if (!dom) {
      return null;
    }

    const elementDataPath = String(dom.getAttribute('data-nvb-data-path') ?? '').trim();

    if (elementDataPath) {
      const resolvedByDataPath = this.resolveElementByDataPath(elementDataPath);

      if (resolvedByDataPath) {
        return resolvedByDataPath;
      }
    }

    const elementName = String(dom.getAttribute('data-nvb-element-name') ?? '').trim();

    if (!elementName) {
      return null;
    }

    const resolvedByName = this.resolveElementModel(elementName);

    return this.isElementModel(resolvedByName) ? resolvedByName : null;
  }

  private createElementLookupResult(
    element: ElementBaseModel | null | undefined,

    dom?: HTMLElement | null,

    fallback?: {
      elementName?: string;

      elementDataPath?: string;
    },
  ): INgxViewBuilderElementLookupResult {
    const resolvedElement = element ?? null;

    const resolvedDom =
      dom ?? (resolvedElement ? this.resolveElementDomByModel(resolvedElement) : null) ?? null;

    const elementName =
      String(fallback?.elementName ?? '').trim() || String(resolvedElement?.name ?? '').trim();

    const elementDataPath =
      String(fallback?.elementDataPath ?? '').trim() ||
      String(resolvedElement?.dataPath ?? '').trim();

    const elementSchemaPath = String(resolvedElement?.schemaPath ?? '').trim();

    const elementType = String(resolvedElement?.type ?? '').trim();

    // The wrapper carries no id of its own; the element's control does (DOM instrumentation).
    const elementId =
      String(resolvedDom?.id ?? '').trim() ||
      String(resolvedDom?.querySelector?.('[data-nvb-dom-id]')?.id ?? '').trim() ||
      null;

    const elementTestId =
      String(resolvedDom?.getAttribute('data-testid') ?? '').trim() ||
      (elementName ? `nvb-element-${elementName}` : null);

    return {
      key: elementDataPath || elementSchemaPath || elementName,

      elementName,

      elementDataPath,

      elementSchemaPath,

      elementType,

      elementId,

      elementTestId,

      element: resolvedElement,

      host: resolvedElement,

      elementDom: resolvedDom,

      dom: resolvedDom,
    };
  }

  private parseStructureInput(value: IStructure | string): IStructure | null {
    if (!value) {
      return null;
    }

    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as IStructure;

        return parsed && typeof parsed === 'object'
          ? this.structureMigrationService.migrate(parsed)
          : null;
      } catch {
        return null;
      }
    }

    if (typeof value !== 'object') {
      return null;
    }

    return this.structureMigrationService.migrate(value);
  }

  private parseDataInput(
    value: Record<string, unknown> | string | null | undefined,
  ): Record<string, unknown> | null {
    if (value === null || value === undefined) {
      return {};
    }

    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as Record<string, unknown>;

        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return null;
        }

        return { ...parsed };
      } catch {
        return null;
      }
    }

    if (typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    return { ...value };
  }

  private async evaluateExpressionsForValidation(): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[];

    for (const element of elements) {
      await this.expressionService.evaluateStartingElement(element);
    }
  }

  private async preloadValidationOptionDataSources(): Promise<void> {
    const elements = Object.values(this.structureService.flatModelMap ?? {}) as ElementBaseModel[];

    const tasks = elements

      .filter((element) => this.shouldLoadValidationOptionDataSource(element))

      .map(async (element) => {
        const elementSource = this.resolveOptionDataSourceRef(element);

        if (!elementSource) {
          return;
        }

        const source = this.dataSourceService.getSource(String(elementSource.name ?? ''));

        if (!source) {
          return;
        }

        elementSource.source = source;

        try {
          const result = await firstValueFrom(
            this.dataSourceService.getData$(elementSource, true, element, undefined, true),
          );

          this.emitValidationDataSourceChanged(element, source, result);
        } catch (error) {
          this.emitValidationDataSourceChanged(element, source, []);

          console.error(
            `[NgxViewBuilderApiService] Validation data source "${elementSource.name}" failed.`,

            error,
          );
        }
      });

    await Promise.all(tasks);
  }

  private shouldLoadValidationOptionDataSource(element: ElementBaseModel): boolean {
    if (!element) {
      return false;
    }

    const type = String(element.type ?? '')
      .trim()

      .toLowerCase();

    if (type !== 'select' && type !== 'multiselect' && type !== 'radio' && type !== 'checkbox') {
      return false;
    }

    if (!this.isDataPathMaterialized(element.dataPath)) {
      return false;
    }

    return this.resolveOptionDataSourceRef(element) !== null;
  }

  private resolveOptionDataSourceRef(element: ElementBaseModel): IElementDataSource | null {
    const sourceValue = (element as Record<string, unknown>)['dataSource'];

    if (!sourceValue || typeof sourceValue !== 'object' || Array.isArray(sourceValue)) {
      return null;
    }

    const source = sourceValue as IElementDataSource;

    const sourceName = String(source.name ?? '').trim();

    const sourceUseFor = String(source.useFor ?? '')
      .trim()

      .toLowerCase();

    if (!sourceName || sourceUseFor !== 'option') {
      return null;
    }

    return source;
  }

  private emitValidationDataSourceChanged(
    element: ElementBaseModel,

    dataSource: unknown,

    result: unknown,
  ): void {
    const eventHolder = (element as Record<string, unknown>)['onDataSourceChanged'] as
      | { fire?: (payload: { dataSource: unknown; result: unknown }) => void }
      | undefined;

    if (!eventHolder || typeof eventHolder.fire !== 'function') {
      return;
    }

    eventHolder.fire({
      dataSource,

      result,
    });
  }

  private isDataPathMaterialized(dataPath?: string): boolean {
    if (!dataPath || !dataPath.includes('[')) {
      return true;
    }

    const indexRegex = /\[(\d+)\]/g;

    let match: RegExpExecArray | null = null;

    while ((match = indexRegex.exec(dataPath)) !== null) {
      const arrayPath = dataPath.slice(0, match.index);

      const rowIndex = Number(match[1]);

      const arrayValue = this.dataService.getValue(arrayPath);

      if (!Array.isArray(arrayValue) || arrayValue.length <= rowIndex) {
        return false;
      }
    }

    return true;
  }

  private collectValidationIssues(
    options?: INgxViewBuilderValidateDataOptions,
  ): INgxViewBuilderValidationIssue[] {
    const includeHidden = Boolean(options?.includeHidden);

    const includeDisabled = Boolean(options?.includeDisabled);

    return Object.values(this.structureService.flatModelMap ?? {})

      .filter((entry) => {
        const element = entry as ElementBaseModel;

        if (!element) {
          return false;
        }

        if (!includeHidden && Boolean(element.hidden)) {
          return false;
        }

        if (
          !includeDisabled &&
          (Boolean(element.disabled) ||
            Boolean((element as Record<string, unknown>)['__pfInteractionLocked']))
        ) {
          return false;
        }

        return Array.isArray(element.errors) && element.errors.length > 0;
      })

      .map((entry) => {
        const element = entry as ElementBaseModel;

        return {
          elementName: String(element.name ?? ''),

          dataPath: String(element.dataPath ?? ''),

          errors: [...(element.errors ?? [])],
        } as INgxViewBuilderValidationIssue;
      });
  }

  private createValidationResult(
    isValid: boolean,

    issues: INgxViewBuilderValidationIssue[],

    options?: INgxViewBuilderValidateDataOptions,
  ): INgxViewBuilderValidationEvent {
    const result: INgxViewBuilderValidationEvent = {
      isValid,

      issues: issues ?? [],
    };

    if (options?.emitValidationEvent !== false) {
      this.notifyValidationResult(result.isValid, result.issues);
    }

    return result;
  }

  private createInputValidationIssue(message: string): INgxViewBuilderValidationIssue {
    return {
      elementName: '$input',

      dataPath: '',

      errors: [String(message ?? 'Invalid validation data.')],
    };
  }

  private normalizeSidebarLibraryItem(value: unknown): INgxViewBuilderSidebarLibraryItem | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    const raw = value as Record<string, unknown>;

    const rawElement = raw['element'];

    if (!rawElement || typeof rawElement !== 'object' || Array.isArray(rawElement)) {
      return null;
    }

    const element = this.cloneUnknown(rawElement as Record<string, unknown>);

    const elementName = String(element?.['name'] ?? '').trim();

    const rawType = String(raw['type'] ?? '').trim();

    const elementType = String(element?.['type'] ?? '').trim();

    const type = rawType || elementType;

    if (!type) {
      return null;
    }

    const rawLabel = String(raw['label'] ?? '').trim();

    const elementLabel = String(element?.['label'] ?? '').trim();

    const label = rawLabel || elementLabel || elementName || this.toHumanReadableLabel(type);

    const rawIcon = String(raw['icon'] ?? '').trim();

    const icon = rawIcon || this.builderAdapter?.getElementIcon(type, 'widgets') || 'widgets';

    const rawIconSvg = String(raw['iconSvg'] ?? '').trim();

    const iconSvg = rawIconSvg || this.builderAdapter?.getElementIconSvg(type, 'widgets') || '';

    const id =
      String(raw['id'] ?? raw['code'] ?? '').trim() || this.createSidebarLibraryItemId();

    const createdAt = String(raw['createdAt'] ?? '').trim() || new Date().toISOString();

    const rawSegmentRows = raw['segmentRows'];

    const rawSegmentTabRows = raw['segmentTabRows'];

    const rawSegmentElements = raw['segmentElements'];

    const segmentRows = Array.isArray(rawSegmentRows)
      ? this.cloneUnknown(rawSegmentRows as unknown[])
      : undefined;

    const segmentTabRows =
      rawSegmentTabRows &&
      typeof rawSegmentTabRows === 'object' &&
      !Array.isArray(rawSegmentTabRows)
        ? this.cloneUnknown(rawSegmentTabRows as Record<string, unknown[]>)
        : undefined;

    const segmentElements =
      rawSegmentElements &&
      typeof rawSegmentElements === 'object' &&
      !Array.isArray(rawSegmentElements)
        ? this.cloneUnknown(rawSegmentElements as Record<string, Record<string, unknown>>)
        : undefined;

    return {
      id,

      label,

      type,

      icon,

      iconSvg,

      element,

      segmentRows,

      segmentTabRows,

      segmentElements,

      createdAt,
    };
  }

  private createSidebarLibraryItemId(): string {
    return createUuid();
  }

  private normalizeRuntimeVariableDefinitions(
    definitions: IRuntimeVariableDefinition[] | null | undefined,

    availableDataSourceNames?: string[],
  ): IRuntimeVariableDefinition[] {
    if (!Array.isArray(definitions)) {
      return [];
    }

    return definitions

      .map((definition) => {
        const name = String(definition?.name ?? '').trim();

        if (!name) {
          return null;
        }

        const sourceType = String(definition?.sourceType ?? '')
          .trim()

          .toLowerCase();

        const normalizedSourceType =
          sourceType === 'route' ||
          sourceType === 'external' ||
          sourceType === 'constant' ||
          sourceType === 'expression' ||
          sourceType === 'manual'
            ? sourceType
            : sourceType === 'datasource'
              ? 'dataSource'
              : undefined;

        const normalized: IRuntimeVariableDefinition = {
          name,

          title: String(definition?.title ?? '').trim(),

          sourceType: normalizedSourceType,

          source: String(definition?.source ?? '').trim(),

          expression: String(definition?.expression ?? '').trim(),

          constantValue:
            definition?.constantValue === undefined
              ? undefined
              : this.cloneUnknown(definition.constantValue),

          fallbackValue:
            definition?.fallbackValue === undefined
              ? undefined
              : this.cloneUnknown(definition.fallbackValue),

          includeInDataJson: Boolean(definition?.includeInDataJson),

          targetPath: String(definition?.targetPath ?? '').trim(),

          refreshOnChange: Boolean(definition?.refreshOnChange),

          refreshPaths: Array.isArray(definition?.refreshPaths)
            ? Array.from(
                new Set(
                  definition.refreshPaths

                    .map((path) => String(path ?? '').trim())

                    .filter((path) => Boolean(path)),
                ),
              )
            : [],
        };

        if (normalized.sourceType === 'dataSource' && !normalized.source) {
          normalized.source = this.resolveDefaultRuntimeVariableDataSource(
            name,

            availableDataSourceNames,
          );
        }

        return normalized;
      })

      .filter((definition): definition is IRuntimeVariableDefinition => definition !== null);
  }

  private ensureRuntimeVariableDefinitions(structure: IStructure | null | undefined): {
    definitions: IRuntimeVariableDefinition[];

    changed: boolean;
  } {
    if (!structure?.settings) {
      return {
        definitions: [],

        changed: false,
      };
    }

    const currentDefinitions = Array.isArray(structure.settings['variables'])
      ? (structure.settings['variables'] as IRuntimeVariableDefinition[])
      : [];

    const normalizedDefinitions = this.normalizeRuntimeVariableDefinitions(
      currentDefinitions,

      this.getRuntimeVariableDataSourceNames(structure),
    );

    const changed =
      JSON.stringify(currentDefinitions ?? []) !== JSON.stringify(normalizedDefinitions ?? []);

    if (changed) {
      structure.settings['variables'] = normalizedDefinitions;
    }

    return {
      definitions: normalizedDefinitions,

      changed,
    };
  }

  private getRuntimeVariableDataSourceNames(structure?: IStructure | null | undefined): string[] {
    const sources = Array.isArray(structure?.dataSources) ? structure.dataSources : [];

    const uniqueNames = new Set<string>();

    sources.forEach((source) => {
      const name = String(source?.name ?? '').trim();

      if (name) {
        uniqueNames.add(name);
      }
    });

    return Array.from(uniqueNames);
  }

  private resolveDefaultRuntimeVariableDataSource(
    variableName: string,

    availableDataSourceNames?: string[],
  ): string {
    const normalizedVariableName = String(variableName ?? '').trim();

    const availableNames = Array.isArray(availableDataSourceNames) ? availableDataSourceNames : [];

    if (availableNames.length === 0) {
      return '';
    }

    if (normalizedVariableName && availableNames.includes(normalizedVariableName)) {
      return normalizedVariableName;
    }

    return availableNames[0] ?? '';
  }

  private normalizePropertyMap(
    value: Record<string, Record<string, unknown>>,
  ): Record<string, PropertyModel> {
    const normalized: Record<string, PropertyModel> = {};

    if (!value || typeof value !== 'object') {
      return normalized;
    }

    Object.keys(value).forEach((key) => {
      const name = String(key ?? '').trim();

      if (!name) {
        return;
      }

      const item = value[key];

      if (!item) {
        return;
      }

      normalized[name] = item instanceof PropertyModel ? item : new PropertyModel(item);
    });

    return normalized;
  }

  private normalizeDataSourceTypeSettings(
    settings: INgxViewBuilderDataSourceTypeSettings | null | undefined,
  ): INgxViewBuilderDataSourceTypeSettings {
    return {
      enableWebsocket: Boolean(settings?.enableWebsocket),
      enableEventStream: Boolean(settings?.enableEventStream),
    };
  }

  private normalizeAiAssistantConfig(
    config: INgxViewBuilderAiAssistantConfig | null | undefined,
  ): INgxViewBuilderAiAssistantConfig {
    const backendUrl = String(config?.backendUrl ?? '').trim();

    if (!backendUrl) {
      return {};
    }

    return {
      backendUrl,
    };
  }

  private cloneUnknown<T>(value: T): T {
    return cloneValue(value);
  }

  private toHumanReadableLabel(value: string): string {
    return String(value ?? '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')

      .replace(/[_\-]+/g, ' ')

      .trim()

      .replace(/^./, (char) => char.toUpperCase());
  }

  private normalizeTranslations(
    translations: Record<string, Record<string, string>>,
  ): Record<string, Record<string, string>> {
    const normalized: Record<string, Record<string, string>> = {};

    if (!translations || typeof translations !== 'object') {
      return normalized;
    }

    Object.keys(translations).forEach((language) => {
      const dictionary = translations[language];

      if (!dictionary || typeof dictionary !== 'object') {
        return;
      }

      normalized[language] = {};

      Object.keys(dictionary).forEach((key) => {
        normalized[language][key] = String(dictionary[key] ?? '');
      });
    });

    return normalized;
  }

  private initializeProjectLayers(): void {
    const normalizedLayers = this.projectLayers
      .filter((layer): layer is INgxViewBuilderProjectLayer => this.isProjectLayer(layer))
      .sort((left, right) => {
        const leftOrder = Number(left.order ?? 0);
        const rightOrder = Number(right.order ?? 0);

        if (leftOrder !== rightOrder) {
          return leftOrder - rightOrder;
        }

        return String(left.id ?? '').localeCompare(String(right.id ?? ''));
      });

    normalizedLayers.forEach((layer) => {
      const context: INgxViewBuilderProjectLayerContext = {
        api: this,

        layer,
      };

      this.registerProjectLayerExtensions(layer);

      this.bindProjectLayerHandlers(layer, context);

      if (typeof layer.setup === 'function') {
        void Promise.resolve(layer.setup(context));
      }
    });
  }

  private registerProjectLayerExtensions(layer: INgxViewBuilderProjectLayer): void {
    const source = layer.extensions;

    if (!source) {
      return;
    }

    const resolvedConfig = typeof source === 'function' ? source() : source;

    void Promise.resolve(resolvedConfig).then((config) => {
      void this.registerExtensionsAsync(config);
    });
  }

  private bindProjectLayerHandlers(
    layer: INgxViewBuilderProjectLayer,

    context: INgxViewBuilderProjectLayerContext,
  ): void {
    if (typeof layer.onValueChanging === 'function') {
      this.onValueChanging.add((event) => {
        layer.onValueChanging?.(event, context);
      });
    }

    if (typeof layer.onValueChanged === 'function') {
      this.onValueChanged.add((event) => {
        layer.onValueChanged?.(event, context);
      });
    }

    if (typeof layer.onElementValueChanging === 'function') {
      this.onElementValueChanging.add((event) => {
        layer.onElementValueChanging?.(event, context);
      });
    }

    if (typeof layer.onElementValueChanged === 'function') {
      this.onElementValueChanged.add((event) => {
        layer.onElementValueChanged?.(event, context);
      });
    }

    if (typeof layer.onElementPropertyChanging === 'function') {
      this.onElementPropertyChanging.add((event) => {
        layer.onElementPropertyChanging?.(event, context);
      });
    }

    if (typeof layer.onElementPropertyChanged === 'function') {
      this.onElementPropertyChanged.add((event) => {
        layer.onElementPropertyChanged?.(event, context);
      });
    }

    if (typeof layer.onDataSourceLoading === 'function') {
      this.onDataSourceLoading.add((event) => {
        layer.onDataSourceLoading?.(event, context);
      });
    }

    if (typeof layer.onDataSourceLoaded === 'function') {
      this.onDataSourceLoaded.add((event) => {
        layer.onDataSourceLoaded?.(event, context);
      });
    }

    if (typeof layer.onDataSourceLoadFailed === 'function') {
      this.onDataSourceLoadFailed.add((event) => {
        layer.onDataSourceLoadFailed?.(event, context);
      });
    }

    if (typeof layer.onDataSourceReloaded === 'function') {
      this.onDataSourceReloaded.add((event) => {
        layer.onDataSourceReloaded?.(event, context);
      });
    }

    if (typeof layer.onStructureChanged === 'function') {
      this.onStructureChanged.add((event) => {
        layer.onStructureChanged?.(event, context);
      });
    }

    if (typeof layer.onLanguageChanged === 'function') {
      this.onLanguageChanged.add((event) => {
        layer.onLanguageChanged?.(event, context);
      });
    }

    if (typeof layer.onTabChanged === 'function') {
      this.onTabChanged.add((event) => {
        layer.onTabChanged?.(event, context);
      });
    }

    if (typeof layer.onTabChangeRequested === 'function') {
      this.onTabChangeRequested.add((event) => {
        layer.onTabChangeRequested?.(event, context);
      });
    }

    if (typeof layer.onValidated === 'function') {
      this.onValidated.add((event) => {
        layer.onValidated?.(event, context);
      });
    }

    if (typeof layer.onValidating === 'function') {
      this.onValidating.add((event) => {
        layer.onValidating?.(event, context);
      });
    }

    if (typeof layer.onComplete === 'function') {
      this.onComplete.add((event) => {
        layer.onComplete?.(event, context);
      });
    }

    if (typeof layer.onSaveRequested === 'function') {
      this.onSaveRequested.add((event) => {
        layer.onSaveRequested?.(event, context);
      });
    }

    if (typeof layer.onBeforeRender === 'function') {
      this.onBeforeRender.add((event) => {
        layer.onBeforeRender?.(event, context);
      });
    }

    if (typeof layer.onRender === 'function') {
      this.onRender.add((event) => {
        layer.onRender?.(event, context);
      });
    }

    if (typeof layer.onAfterRender === 'function') {
      this.onAfterRender.add((event) => {
        layer.onAfterRender?.(event, context);
      });
    }

    if (typeof layer.onElementRender === 'function') {
      this.onElementRender.add((event) => {
        layer.onElementRender?.(event, context);
      });
    }

    if (typeof layer.onElementAfterRender === 'function') {
      this.onElementAfterRender.add((event) => {
        layer.onElementAfterRender?.(event, context);
      });
    }

    if (typeof layer.onTriggerHandling === 'function') {
      this.onTriggerHandling.add((event) => {
        layer.onTriggerHandling?.(event, context);
      });
    }

    if (typeof layer.onTriggerHandled === 'function') {
      this.onTriggerHandled.add((event) => {
        layer.onTriggerHandled?.(event, context);
      });
    }

    if (typeof layer.onRuleEvaluating === 'function') {
      this.onRuleEvaluating.add((event) => {
        layer.onRuleEvaluating?.(event, context);
      });
    }

    if (typeof layer.onRuleEvaluated === 'function') {
      this.onRuleEvaluated.add((event) => {
        layer.onRuleEvaluated?.(event, context);
      });
    }

    if (typeof layer.onCurrentPageChanged === 'function') {
      this.onCurrentPageChanged.add((event) => {
        layer.onCurrentPageChanged?.(event, context);
      });
    }

    if (typeof layer.onDialogClosed === 'function') {
      this.onDialogClosed.add((event) => {
        layer.onDialogClosed?.(event, context);
      });
    }
  }

  private isProjectLayer(value: unknown): value is INgxViewBuilderProjectLayer {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const layer = value as Record<string, unknown>;

    return String(layer['id'] ?? '').trim().length > 0;
  }

  private emitElementRenderLifecycle(
    tab: NgxViewBuilderBuilderTabCode,

    phase: Extract<NgxViewBuilderRenderPhase, 'render' | 'afterRender'>,
  ): void {
    const renderedEntries = this.collectRenderedDomEntries();

    if (renderedEntries.length > 0) {
      const total = renderedEntries.length;

      renderedEntries.forEach((entry, index) => {
        const lookup = this.createElementLookupResult(entry.element, entry.dom, {
          elementName: entry.elementName,

          elementDataPath: entry.elementDataPath,
        });

        const payload: INgxViewBuilderRenderEvent = {
          tab,

          root: this.renderRoot,

          phase,

          elementName: lookup.elementName || undefined,

          elementDataPath: lookup.elementDataPath || undefined,

          elementSchemaPath: lookup.elementSchemaPath || undefined,

          elementType: lookup.elementType || undefined,

          elementId: lookup.elementId,

          elementTestId: lookup.elementTestId,

          element: lookup.element,

          host: lookup.host,

          elementDom: lookup.elementDom,

          dom: lookup.dom,

          index,

          total,
        };

        if (phase === 'render') {
          this.onRender.fire(payload);

          this.onElementRender.fire(payload);

          return;
        }

        this.onAfterRender.fire(payload);

        this.onElementAfterRender.fire(payload);
      });

      return;
    }

    const elements = this.collectRenderableElements();

    const total = elements.length;

    elements.forEach((element, index) => {
      const lookup = this.createElementLookupResult(element);

      const payload: INgxViewBuilderRenderEvent = {
        tab,

        root: this.renderRoot,

        phase,

        elementName: lookup.elementName || undefined,

        elementDataPath: lookup.elementDataPath || undefined,

        elementSchemaPath: lookup.elementSchemaPath || undefined,

        elementType: lookup.elementType || undefined,

        elementId: lookup.elementId,

        elementTestId: lookup.elementTestId,

        element: lookup.element,

        host: lookup.host,

        elementDom: lookup.elementDom,

        dom: lookup.dom,

        index,

        total,
      };

      if (phase === 'render') {
        this.onRender.fire(payload);

        this.onElementRender.fire(payload);

        return;
      }

      this.onAfterRender.fire(payload);

      this.onElementAfterRender.fire(payload);
    });
  }

  private collectRenderedDomEntries(): Array<{
    element: ElementBaseModel | null;

    dom: HTMLElement;

    elementName: string;

    elementDataPath: string;
  }> {
    const root = this.renderRoot;

    if (!root) {
      return [];
    }

    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-nvb-element-name]'));

    if (nodes.length === 0) {
      return [];
    }

    const seen = new Set<string>();

    const entries: Array<{
      element: ElementBaseModel | null;

      dom: HTMLElement;

      elementName: string;

      elementDataPath: string;
    }> = [];

    nodes.forEach((dom, index) => {
      const elementName = String(dom.getAttribute('data-nvb-element-name') ?? '').trim();

      const elementDataPath = String(dom.getAttribute('data-nvb-data-path') ?? '').trim();

      if (!elementName && !elementDataPath) {
        return;
      }

      const dedupeKey = `${elementName}|${elementDataPath}|${index}`;

      if (seen.has(dedupeKey)) {
        return;
      }

      seen.add(dedupeKey);

      const resolvedByName = this.resolveElementModel(elementName);

      const resolvedElement =
        this.resolveMutationEventElement(undefined, elementDataPath) ??
        (this.isElementModel(resolvedByName) ? resolvedByName : null);

      entries.push({
        element: resolvedElement,

        dom,

        elementName:
          elementName || String(resolvedElement?.name ?? '').trim() || `element-${index + 1}`,

        elementDataPath: elementDataPath || String(resolvedElement?.dataPath ?? '').trim(),
      });
    });

    return entries;
  }

  private collectRenderableElements(): ElementBaseModel[] {
    const rawElements = this.orderedModelCandidates();

    const seenKeys = new Set<string>();

    const elements: ElementBaseModel[] = [];

    rawElements.forEach((entry) => {
      if (!this.isElementModel(entry)) {
        return;
      }

      const name = String(entry.name ?? '').trim();

      const dataPath = String(entry.dataPath ?? '').trim();

      const schemaPath = String(entry.schemaPath ?? '').trim();

      const dedupeKey = `${name}|${dataPath}|${schemaPath}`;

      if (!name || seenKeys.has(dedupeKey)) {
        return;
      }

      seenKeys.add(dedupeKey);

      elements.push(entry);
    });

    return elements.sort((a, b) =>
      `${String(a.schemaPath ?? '')}|${String(a.dataPath ?? '')}|${String(a.name ?? '')}`.localeCompare(
        `${String(b.schemaPath ?? '')}|${String(b.dataPath ?? '')}|${String(b.name ?? '')}`,
      ),
    );
  }

  private resolveElementDomByModel(element: ElementBaseModel): HTMLElement | null {
    const root = this.renderRoot;

    if (!root) {
      return null;
    }

    const elementName = String(element?.name ?? '').trim();

    const elementDataPath = String(element?.dataPath ?? '').trim();

    const selectors: string[] = [];

    if (elementName) {
      selectors.push(`[data-nvb-element-name="${this.escapeSelector(elementName)}"]`);

      selectors.push(`[data-testid="nvb-element-${this.escapeSelector(elementName)}"]`);

      selectors.push(`[id="${this.escapeSelector(elementName)}"]`);
    }

    if (elementDataPath) {
      selectors.push(`[data-nvb-data-path="${this.escapeSelector(elementDataPath)}"]`);
    }

    for (const selector of selectors) {
      const node = root.querySelector(selector) as HTMLElement | null;

      if (node) {
        return node;
      }
    }

    return null;
  }

  private resolveMutationEventElement(
    sender: ElementBaseModel | null | undefined,

    dataPath: string | undefined,
  ): ElementBaseModel | null {
    if (this.isElementModel(sender)) {
      return sender;
    }

    const normalizedPath = String(dataPath ?? '').trim();

    if (!normalizedPath) {
      return null;
    }

    const directResolved = this.resolveElementModel(normalizedPath);

    if (this.isElementModel(directResolved)) {
      return directResolved;
    }

    return this.resolveElementByDataPath(normalizedPath);
  }

  private resolveElementByDataPath(dataPath: string): ElementBaseModel | null {
    const normalizedPath = String(dataPath ?? '').trim();

    if (!normalizedPath) {
      return null;
    }

    const normalizedLookupPath = this.normalizeDataPathForLookup(normalizedPath);

    const builderFlatModelMap = this.getBuilderFlatModelMap();

    // With a builder attached its map is the one the canvas renders; the runtime map can
    // hold models from before an undo or a reload of the structure.
    const directCandidates = this.builderAdapter
      ? [
          builderFlatModelMap[normalizedPath],

          builderFlatModelMap[normalizedLookupPath],

          this.structureService.flatModelMap?.[normalizedPath],

          this.structureService.flatModelMap?.[normalizedLookupPath],
        ]
      : [
          this.structureService.flatModelMap?.[normalizedPath],

          builderFlatModelMap[normalizedPath],

          this.structureService.flatModelMap?.[normalizedLookupPath],

          builderFlatModelMap[normalizedLookupPath],
        ];

    for (const candidate of directCandidates) {
      if (this.isElementModel(candidate)) {
        return candidate;
      }
    }

    const allCandidates = this.builderAdapter
      ? [
          ...Object.values(builderFlatModelMap),

          ...Object.values(this.structureService.flatModelMap ?? {}),
        ]
      : [
          ...Object.values(this.structureService.flatModelMap ?? {}),

          ...Object.values(builderFlatModelMap),
        ];

    for (const candidate of allCandidates) {
      if (!this.isElementModel(candidate)) {
        continue;
      }

      const candidatePath = String(candidate.dataPath ?? '').trim();

      if (!candidatePath) {
        continue;
      }

      if (
        candidatePath === normalizedPath ||
        this.normalizeDataPathForLookup(candidatePath) === normalizedLookupPath
      ) {
        return candidate;
      }
    }

    return null;
  }

  private resolveElementBySchemaPath(schemaPath: string): ElementBaseModel | null {
    const normalizedSchemaPath = String(schemaPath ?? '').trim();

    if (!normalizedSchemaPath) {
      return null;
    }

    const allCandidates = this.orderedModelCandidates();

    for (const candidate of allCandidates) {
      if (!this.isElementModel(candidate)) {
        continue;
      }

      const candidateSchemaPath = String(candidate.schemaPath ?? '').trim();

      if (candidateSchemaPath === normalizedSchemaPath) {
        return candidate;
      }
    }

    return null;
  }

  private normalizeDataPathForLookup(value: string): string {
    return String(value ?? '')
      .trim()

      .replace(/\[\d+\]/g, '[0]');
  }

  private isElementModel(value: unknown): value is ElementBaseModel {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const element = value as Record<string, unknown>;

    const name = String(element['name'] ?? '').trim();

    const type = String(element['type'] ?? '').trim();

    return Boolean(name && type);
  }

  private resolveElementModel(nameOrPath: string): unknown {
    const normalized = String(nameOrPath ?? '').trim();

    if (!normalized) {
      return null;
    }

    const builderFlatModelMap = this.getBuilderFlatModelMap();

    if (this.builderAdapter && builderFlatModelMap[normalized]) {
      return builderFlatModelMap[normalized];
    }

    const fromPreviewFlatMap = this.structureService.flatModelMap?.[normalized];

    if (fromPreviewFlatMap) {
      return fromPreviewFlatMap;
    }

    const fromFlatMap = builderFlatModelMap[normalized];

    if (fromFlatMap) {
      return fromFlatMap;
    }

    const fromPreviewStructure =
      this.structureService.getPreviewStructure()?.elements?.[normalized];

    if (fromPreviewStructure) {
      return fromPreviewStructure;
    }

    const fromRuntimeStructure = this.structureService.getStructure()?.elements?.[normalized];

    if (fromRuntimeStructure) {
      return fromRuntimeStructure;
    }

    const builderStructureModel = this.getBuilderStructureModel();

    const fromStructure = this.getStructureElement(builderStructureModel, normalized);

    if (fromStructure) {
      return fromStructure;
    }

    const fromDataPath = this.resolveElementByDataPath(normalized);

    if (fromDataPath) {
      return fromDataPath;
    }

    const fromSchemaPath = this.resolveElementBySchemaPath(normalized);

    if (fromSchemaPath) {
      return fromSchemaPath;
    }

    return this.resolveUniqueElementByName(normalized);
  }

  /**
   * A child of an objectPanel is keyed by its data path (`address.city`) and defined in
   * the panel's template, so the lookups above miss its bare name. The name is accepted
   * when exactly one element carries it; rows of a dynamic table or panel repeat their
   * children's names, and for those the caller has to pass the data path.
   */
  private resolveUniqueElementByName(name: string): ElementBaseModel | null {
    // Keyed by data path: with the builder attached its model and the preview's both
    // describe the same element, and the first one (the builder's) wins.
    const matches = new Map<string, ElementBaseModel>();
    for (const candidate of this.orderedModelCandidates()) {
      if (!this.isElementModel(candidate) || String(candidate.name ?? '') !== name) {
        continue;
      }
      const dataPath = String(candidate.dataPath ?? '');
      if (!matches.has(dataPath)) {
        matches.set(dataPath, candidate);
      }
    }
    return matches.size === 1 ? [...matches.values()][0] : null;
  }

  private getBuilderStructureModel(): unknown | null {
    return this.builderAdapter?.getStructureModel() ?? null;
  }

  /** Every model the lookups may match, the builder's first whenever it is attached. */
  private orderedModelCandidates(): unknown[] {
    const runtimeModels = Object.values(this.structureService.flatModelMap ?? {});
    const builderModels = Object.values(this.getBuilderFlatModelMap());
    return this.builderAdapter
      ? [...builderModels, ...runtimeModels]
      : [...runtimeModels, ...builderModels];
  }

  private getBuilderFlatModelMap(): Record<string, unknown> {
    return this.builderAdapter?.getFlatModelMap() ?? {};
  }

  private getStructureSourceValue(): IStructure | null {
    if (this.getBuilderStructureModel()) {
      return null;
    }

    return this.sourceStructureSnapshot ? this.cloneUnknown(this.sourceStructureSnapshot) : null;
  }

  private getMutableStructureSource(): IStructure | null {
    if (this.getBuilderStructureModel()) {
      return this.getCurrentStructureModel() as IStructure | null;
    }

    if (this.sourceStructureSnapshot) {
      return this.cloneUnknown(this.sourceStructureSnapshot);
    }

    const structureModel = this.getCurrentStructureModel();

    if (!structureModel) {
      return null;
    }

    return this.rendererService.toObject(structureModel as any);
  }

  private shouldRebuildFromStructureSource(): boolean {
    return !this.getBuilderStructureModel() && Boolean(this.sourceStructureSnapshot);
  }

  captureStructureSource(structure: IStructure | null | undefined): void {
    if (structure) {
      this.hostDefaultDataSources.forEach(({ dataSources, overwriteExisting }) => {
        this.applyDefaultDataSourcesTo(structure, dataSources, overwriteExisting);
      });
    }
    this.sourceStructureSnapshot = structure ? this.cloneUnknown(structure) : null;
  }

  clearCapturedStructureSource(): void {
    this.sourceStructureSnapshot = null;
  }

  private getCurrentStructureModel(): unknown | null {
    return (
      this.getBuilderStructureModel() ??
      this.structureService.getPreviewStructure() ??
      this.structureService.getStructure() ??
      null
    );
  }

  private getStructureElement(
    structureModel: unknown,

    elementName: string,
  ): ElementBaseModel | Record<string, unknown> | null {
    if (!structureModel || typeof structureModel !== 'object') {
      return null;
    }

    const elements = (structureModel as { elements?: Record<string, unknown> }).elements;

    if (!elements || typeof elements !== 'object') {
      return null;
    }

    return (elements[elementName] ?? null) as ElementBaseModel | Record<string, unknown> | null;
  }

  private escapeSelector(value: string): string {
    return value.replace(/["\\]/g, '\\$&');
  }

  private resolveLanguageCandidates(options: INgxViewBuilderLanguageResolveOptions): string[] {
    const candidates: string[] = [];

    const pushCandidate = (value: unknown): void => {
      const normalized = this.normalizeLocaleCode(value);

      if (!normalized || candidates.includes(normalized)) {
        return;
      }

      candidates.push(normalized);
    };

    if (typeof options.hostLanguageResolver === 'function') {
      try {
        pushCandidate(options.hostLanguageResolver());
      } catch {}
    }

    pushCandidate(options.hostLanguageCode);

    if (typeof document !== 'undefined') {
      pushCandidate(document.documentElement?.lang);
    }

    if (typeof navigator !== 'undefined') {
      (navigator.languages ?? []).forEach((language) => {
        pushCandidate(language);
      });

      pushCandidate(navigator.language);
    }

    return candidates;
  }

  private normalizeSupportedLanguages(supportedLanguages: string[] | undefined): string[] {
    if (!Array.isArray(supportedLanguages)) {
      return [];
    }

    return Array.from(
      new Set(
        supportedLanguages

          .map((language) => this.toLanguageCode(language))

          .filter((language): language is string => Boolean(language)),
      ),
    );
  }

  private normalizeLocaleCode(value: unknown): string {
    const normalized = String(value ?? '')
      .trim()

      .replace(/_/g, '-');

    if (!normalized) {
      return '';
    }

    const segments = normalized

      .split('-')

      .map((segment) => segment.trim())

      .filter((segment) => Boolean(segment));

    if (segments.length === 0) {
      return '';
    }

    const [language, ...rest] = segments;

    const normalizedLanguage = language.toLowerCase();

    const normalizedRest = rest.map((segment) => {
      if (segment.length === 2) {
        return segment.toUpperCase();
      }

      return segment;
    });

    return [normalizedLanguage, ...normalizedRest].join('-');
  }

  private toLanguageCode(value: unknown): string {
    const locale = this.normalizeLocaleCode(value);

    if (!locale) {
      return '';
    }

    return locale.split('-')[0].toLowerCase();
  }
}
