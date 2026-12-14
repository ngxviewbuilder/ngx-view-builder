import {
  AfterViewInit,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  Renderer2,
  ViewEncapsulation,
  ChangeDetectionStrategy,
  untracked,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { RuntimePreview } from '../core/runtime/components/runtime-preview/runtime-preview';
import type {
  INgxViewBuilderBuilderSettings,
  INgxViewBuilderExternalConfig,
} from '../core/shared/interfaces/ngx-view-builder-settings.interface';
import { BuilderModel } from '../core/shared/models/structure/builder.model';
import { IValueChangedEvent } from '../core/shared/interfaces/event.interface';
import { IStructure, NgxViewBuilderThemeMode } from '../core/shared/interfaces/structure.interface';
import { NgxViewBuilderApiService } from '../core/shared/services/ngx-view-builder-api.service';
import { bridgeNgxViewBuilderApiEvents } from '../core/shared/services/ngx-view-builder-api-event-bridge';
import type {
  INgxViewBuilderCustomThemeDefinition,
  INgxViewBuilderExtensionsConfig,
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
} from '../core/shared/services/ngx-view-builder-api.service';
import type { UiDictionaries } from '../core/shared/services/ui-translation.service';
import { RuntimeVariablesService } from '../core/shared/services/runtime-variables.service';
import { DomInstrumentationService } from '../core/shared/services/dom-instrumentation.service';
import { PreviewRendererService } from '../core/shared/services/preview-renderer.service';
import { DataService } from '../core/shared/services/data.service';
import { DataSourceService } from '../core/shared/services/data-source.service';
import { MarkupSecurityService } from '../core/shared/services/markup-security.service';
import { cssVariableDeclarations } from '../core/shared/utils/css-variables';
import { ConfirmDialog } from '../core/shared/components/confirm-dialog/confirm-dialog';
import { resolveThemeVariables } from '../core/shared/constants/theme-variables';
import { StateService } from '../core/shared/services/state.service';
import { NGX_VIEW_BUILDER_RUNTIME_INSTANCE_PROVIDERS } from '../core/shared/providers/ngx-view-builder-instance.providers';
import { RuntimeRenderSettingsService } from '../core/runtime/services/runtime-render-settings.service';
import { RuntimeLazyElementLoaderService } from '../core/runtime/services/runtime-lazy-element-loader.service';
import { NGX_VIEW_BUILDER_RUNTIME_PREVIEW_TAB } from './ngx-view-builder-runtime.constants';
import { INgxViewBuilderRuntimeViewportSettings } from './ngx-view-builder-runtime.types';
import { applyViewportBreakpoints } from '../core/shared/utils/viewport-breakpoints';

@Component({
  selector: 'ngx-view-builder-runtime',
  exportAs: 'nvbRuntime',
  imports: [RuntimePreview, ConfirmDialog],
  templateUrl: './ngx-view-builder-runtime.html',
  styleUrl: './ngx-view-builder-runtime.css',
  encapsulation: ViewEncapsulation.ShadowDom,
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: NGX_VIEW_BUILDER_RUNTIME_INSTANCE_PROVIDERS,
})
export class NgxViewBuilderRuntime implements OnInit, AfterViewInit, OnDestroy {
  model = input<BuilderModel | null>(null);
  pageJson = input<IStructure | string | null>(null);
  dataJson = input<Record<string, unknown> | string | null>(null);
  language = input<string | null>(null);
  theme = input<NgxViewBuilderThemeMode | null>(null);
  uiDictionaries = input<UiDictionaries | null>(null);
  contentTranslations = input<Record<string, Record<string, string>> | null>(null);
  cssVariables = input<Record<string, string> | null>(null);
  externalConfig = input<INgxViewBuilderExternalConfig | null>(null);
  externalConfigUrl = input<string | null>(null);
  viewportSettings = input<INgxViewBuilderRuntimeViewportSettings | null>(null);
  runtimeSettings = input<INgxViewBuilderBuilderSettings | null>(null);

  /**
   * False until the first structure is on screen. Before that the preview would draw with
   * default settings (page navigation, empty page) for a frame, which reads as a flicker.
   */
  protected readonly structureRendered = signal(false);

  valueChanged = output<IValueChangedEvent>();
  structureChanged = output<IStructure>();
  languageChanged = output<string>();
  tableSettingsChanged = output<INgxViewBuilderTableSettingsEvent>();
  tableSettingsApplied = output<INgxViewBuilderTableSettingsAppliedEvent>();
  tableSettingsRequested = output<INgxViewBuilderTableSettingsRequestEvent>();
  tableSettingsSaveRequested = output<INgxViewBuilderTableSettingsSaveRequestedEvent>();
  tableFiltersChanged = output<INgxViewBuilderTableFiltersEvent>();
  tableFiltersApplied = output<INgxViewBuilderTableFiltersAppliedEvent>();
  tableSavedFiltersChanged = output<INgxViewBuilderTableSavedFiltersEvent>();
  tableSavedFiltersRequested = output<INgxViewBuilderTableSavedFiltersRequestEvent>();
  tableSavedFilterSaveRequested = output<INgxViewBuilderTableSavedFilterSaveRequestedEvent>();

  resolvedViewportSettings = computed(() => {
    return this.viewportSettings() ?? this.runtimeSettings()?.viewportSettings ?? null;
  });

  resolvedPreviewSettings = computed(() => {
    const runtimePreviewSettings = this.runtimeSettings()?.preview;
    if (!runtimePreviewSettings) {
      return { mode: 'runtime' as const };
    }
    const configuredMode = String(runtimePreviewSettings.mode ?? '')
      .trim()
      .toLowerCase();
    if (configuredMode === 'default' || configuredMode === 'runtime') {
      return runtimePreviewSettings;
    }
    return {
      ...runtimePreviewSettings,
      mode: 'runtime' as const,
    };
  });

  private readonly documentRef = inject(DOCUMENT);
  private readonly renderer = inject(Renderer2);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  /**
   * This view's own API. The root service you inject sends view calls to the view created
   * last, so with several views on a page call this one to reach exactly this view.
   */
  get api(): NgxViewBuilderApiService {
    return this.ngxViewBuilderApiService;
  }

  // The host application injects the root NgxViewBuilderApiService  bridge this
  // component's isolated instance to it so root-level subscriptions receive events.
  private readonly hostNgxViewBuilderApiService = inject(NgxViewBuilderApiService, {
    skipSelf: true,
    optional: true,
  });
  private disposeApiEventBridge: (() => void) | null = null;
  private readonly runtimeVariablesService = inject(RuntimeVariablesService);
  private readonly domInstrumentationService = inject(DomInstrumentationService);
  private readonly previewRendererService = inject(PreviewRendererService);
  private readonly dataService = inject(DataService);
  private readonly dataSourceService = inject(DataSourceService);
  private readonly runtimeRenderSettingsService = inject(RuntimeRenderSettingsService);
  private readonly runtimeLazyElementLoaderService = inject(RuntimeLazyElementLoaderService);
  private readonly internalModel = new BuilderModel();

  private lastStructureJson: string | null = null;
  private lastDataJson: string | null = null;
  private customCssStyleElement: HTMLStyleElement | null = null;
  private cssVariablesStyleElement: HTMLStyleElement | null = null;
  private customCssLinkElements = new Map<string, HTMLLinkElement>();
  private markupSecurityService = inject(MarkupSecurityService);
  private mutationObserver: MutationObserver | null = null;
  private inheritedThemeObserver: MutationObserver | null = null;
  private themeSwitchRafHandle: number | null = null;
  private externalConfigRequestId = 0;
  private isInstrumentingDom = false;
  private activeThemeMode: NgxViewBuilderThemeMode = 'dark';
  private lastAppliedThemePreset: NgxViewBuilderThemeMode | null = null;
  private customThemeDefinition: INgxViewBuilderCustomThemeDefinition | null = null;
  private appliedCssVariableKeys = new Set<string>();
  private appliedCssVariablesSnapshot: Record<string, string> = {};
  private isRuntimeInitialized = false;
  private isViewInitialized = false;
  private pendingAfterRenderNotify = false;
  private renderRequestId = 0;

  getDataSnapshot(): Record<string, unknown> {
    return this.cloneDataSnapshot(this.ngxViewBuilderApiService.getData() ?? {});
  }

  setLanguage(language: string): void {
    this.ngxViewBuilderApiService.setLanguage(language);
  }

  getLanguage(): string {
    return this.ngxViewBuilderApiService.getLanguage();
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
    this.ngxViewBuilderApiService.setTableSettings(identifier, settings, options);
  }

  getTableSettings(identifier: string): INgxViewBuilderTableColumnSetting[] | null {
    return this.ngxViewBuilderApiService.getTableSettings(identifier);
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
    this.ngxViewBuilderApiService.setTableFilters(identifier, filters, options);
  }

  getTableFilters(identifier: string): unknown[] | null {
    return this.ngxViewBuilderApiService.getTableFilters(identifier);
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
    this.ngxViewBuilderApiService.setTableSavedFilters(identifier, filters, options);
  }

  getTableSavedFilters(identifier: string): INgxViewBuilderTableSavedFilter[] | null {
    return this.ngxViewBuilderApiService.getTableSavedFilters(identifier);
  }

  flushPendingInputState(): void {
    const shadowRoot = this.hostElement.nativeElement.shadowRoot;
    const activeElement = shadowRoot?.activeElement;
    if (activeElement instanceof HTMLElement && typeof activeElement.blur === 'function') {
      activeElement.blur();
    }
  }

  private cloneDataSnapshot(value: Record<string, unknown>): Record<string, unknown> {
    try {
      if (typeof structuredClone === 'function') {
        return structuredClone(value);
      }
    } catch {}
    return JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>;
  }

  private readonly apiValueChangedHandler = (event: IValueChangedEvent): void => {
    this.valueChanged.emit(event);
  };

  private readonly apiStructureChangedHandler = (event: { structure: IStructure }): void => {
    this.structureChanged.emit(event.structure);
  };

  private readonly apiLanguageChangedHandler = (event: { language: string }): void => {
    this.languageChanged.emit(event.language);
  };

  private readonly apiTableSettingsChangedHandler = (
    event: INgxViewBuilderTableSettingsEvent,
  ): void => {
    this.tableSettingsChanged.emit(event);
    this.tableSettingsApplied.emit(event);
  };

  private readonly apiTableSettingsRequestedHandler = (
    event: INgxViewBuilderTableSettingsRequestEvent,
  ): void => {
    this.tableSettingsRequested.emit(event);
  };

  private readonly apiTableSettingsSaveRequestedHandler = (
    event: INgxViewBuilderTableSettingsSaveRequestedEvent,
  ): void => {
    this.tableSettingsSaveRequested.emit(event);
  };

  private readonly apiTableFiltersChangedHandler = (
    event: INgxViewBuilderTableFiltersEvent,
  ): void => {
    this.tableFiltersChanged.emit(event);
    this.tableFiltersApplied.emit(event);
  };

  private readonly apiTableSavedFiltersChangedHandler = (
    event: INgxViewBuilderTableSavedFiltersEvent,
  ): void => {
    this.tableSavedFiltersChanged.emit(event);
  };

  private readonly apiTableSavedFiltersRequestedHandler = (
    event: INgxViewBuilderTableSavedFiltersRequestEvent,
  ): void => {
    this.tableSavedFiltersRequested.emit(event);
  };

  private readonly apiTableSavedFilterSaveRequestedHandler = (
    event: INgxViewBuilderTableSavedFilterSaveRequestedEvent,
  ): void => {
    this.tableSavedFilterSaveRequested.emit(event);
  };

  private readonly apiCssVariablesChangedHandler = (event: {
    cssVariables: Record<string, string>;
  }): void => {
    // Variables from the host (the cssVariables input, runtimeSettings or the API) refine the
    // active theme. Applied on their own they would replace it: one brand color passed in
    // dark mode used to bring back every light-theme color.
    this.applyCssVariables({
      ...this.resolveThemePresetVariables(this.activeThemeMode),
      ...event.cssVariables,
    });
  };

  private readonly apiCustomCssChangedHandler = (event: { cssText: string }): void => {
    this.applyCustomCss(event.cssText);
  };

  private readonly apiCustomCssUrlsChangedHandler = (event: { urls: string[] }): void => {
    this.applyCustomCssUrls(event.urls);
  };

  private readonly apiThemeModeChangedHandler = (event: {
    theme: NgxViewBuilderThemeMode;
  }): void => {
    this.applyThemePreset(event.theme);
  };

  private readonly apiCustomThemeChangedHandler = (event: {
    theme: INgxViewBuilderCustomThemeDefinition | null;
  }): void => {
    this.customThemeDefinition = event.theme;
    this.applyThemePreset(this.activeThemeMode, true);
    this.reapplyHostCssVariables();
  };

  constructor() {
    this.ngxViewBuilderApiService.onValueChanged.add(this.apiValueChangedHandler);
    this.ngxViewBuilderApiService.onStructureChanged.add(this.apiStructureChangedHandler);
    this.ngxViewBuilderApiService.onLanguageChanged.add(this.apiLanguageChangedHandler);
    this.ngxViewBuilderApiService.onTableSettingsChanged.add(this.apiTableSettingsChangedHandler);
    this.ngxViewBuilderApiService.onTableSettingsRequested.add(
      this.apiTableSettingsRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableSettingsSaveRequested.add(
      this.apiTableSettingsSaveRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableFiltersChanged.add(this.apiTableFiltersChangedHandler);
    this.ngxViewBuilderApiService.onTableSavedFiltersChanged.add(
      this.apiTableSavedFiltersChangedHandler,
    );
    this.ngxViewBuilderApiService.onTableSavedFiltersRequested.add(
      this.apiTableSavedFiltersRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableSavedFilterSaveRequested.add(
      this.apiTableSavedFilterSaveRequestedHandler,
    );
    this.ngxViewBuilderApiService.onCssVariablesChanged.add(this.apiCssVariablesChangedHandler);
    this.ngxViewBuilderApiService.onCustomCssChanged.add(this.apiCustomCssChangedHandler);
    this.ngxViewBuilderApiService.onCustomCssUrlsChanged.add(this.apiCustomCssUrlsChangedHandler);
    this.ngxViewBuilderApiService.onThemeModeChanged.add(this.apiThemeModeChangedHandler);
    this.ngxViewBuilderApiService.onCustomThemeChanged.add(this.apiCustomThemeChangedHandler);
    const existingCssVariables = this.ngxViewBuilderApiService.getCssVariables();
    if (Object.keys(existingCssVariables).length > 0) {
      this.applyCssVariables(existingCssVariables);
    }
    this.applyCustomCss(this.ngxViewBuilderApiService.getCustomCss());
    this.applyCustomCssUrls(this.ngxViewBuilderApiService.getCustomCssUrls());
    this.customThemeDefinition = this.ngxViewBuilderApiService.getCustomTheme();
    const existingThemeMode = this.ngxViewBuilderApiService.getThemeMode();
    if (existingThemeMode) {
      this.applyThemePreset(existingThemeMode);
    }

    effect(() => {
      const runtimeState = this.resolveRuntimeState();
      if (!runtimeState) {
        return;
      }
      untracked(() => {
        if (!this.isRuntimeInitialized) {
          this.applyModelDerivedSettings(runtimeState.model);
          return;
        }
        const structureChanged = runtimeState.structureJson !== this.lastStructureJson;
        const dataChanged = runtimeState.dataJson !== this.lastDataJson;
        if (!structureChanged && !dataChanged) {
          this.applyModelDerivedSettings(runtimeState.model);
          return;
        }
        this.lastStructureJson = runtimeState.structureJson;
        this.lastDataJson = runtimeState.dataJson;
        this.applyModelDerivedSettings(runtimeState.model);
        void this.renderRuntime(runtimeState.model);
      });
    });

    effect(() => {
      const dictionaries = this.uiDictionaries();
      if (dictionaries) {
        untracked(() => this.ngxViewBuilderApiService.setUiDictionaries(dictionaries));
      }
    });

    // The API calls run untracked: they read the language signal themselves, and a tracked
    // read would re-run the effect after api.setLanguage() and put the input's value back.
    effect(() => {
      const translations = this.contentTranslations();
      if (translations) {
        untracked(() => this.ngxViewBuilderApiService.setContentTranslations(translations));
      }
    });

    effect(() => {
      const directLanguage = String(this.language() ?? '').trim();
      if (directLanguage) {
        untracked(() => this.ngxViewBuilderApiService.setLanguage(directLanguage));
      }
    });

    effect(() => {
      const explicitTheme = this.theme() ?? this.runtimeSettings()?.theme ?? null;
      untracked(() => {
        if (explicitTheme) {
          this.applyThemePreset(explicitTheme);
          this.reapplyHostCssVariables();
          return;
        }
        this.syncThemeFromHostIfNeeded();
        this.reapplyHostCssVariables();
      });
    });

    effect(() => {
      const settings = this.runtimeSettings();
      if (!settings) {
        return;
      }
      const runtimeState = this.resolveRuntimeState();
      untracked(() => {
        this.dataSourceService.setAllowedOrigins(settings.dataSources?.allowedOrigins ?? null);
        this.applyBuilderSettings(settings);
        if (runtimeState) {
          this.applyModelDerivedSettings(runtimeState.model);
        }
      });
    });

    effect(() => {
      const config = this.externalConfig();
      if (!config) {
        return;
      }
      untracked(() => this.applyExternalConfig(config));
    });

    effect(() => {
      const configUrl = String(this.externalConfigUrl() ?? '').trim();
      if (!configUrl) {
        return;
      }
      untracked(() => {
        void this.loadExternalConfig(configUrl);
      });
    });
  }

  ngOnInit(): void {
    StateService.isEditor.set(false);
    StateService.isPreview.set(false);
    StateService.allowRuntimeVariableDataSources.set(true);
    this.disposeApiEventBridge = bridgeNgxViewBuilderApiEvents(
      this.ngxViewBuilderApiService,
      this.hostNgxViewBuilderApiService,
    );
    this.runtimeVariablesService.startSync();
    this.applyDefaultCssVariables(this.activeThemeMode);
    this.renderer.setAttribute(this.hostElement.nativeElement, 'data-theme', this.activeThemeMode);
    this.setupInheritedThemeSync();
    this.isRuntimeInitialized = true;
    queueMicrotask(() => {
      const runtimeState = this.resolveRuntimeState();
      if (!runtimeState) {
        return;
      }
      this.lastStructureJson = runtimeState.structureJson;
      this.lastDataJson = runtimeState.dataJson;
      this.applyModelDerivedSettings(runtimeState.model);
      void this.renderRuntime(runtimeState.model);
    });
  }

  ngAfterViewInit(): void {
    this.isViewInitialized = true;
    this.reapplyRuntimeThemeArtifacts();
    this.setupDomInstrumentation();
    this.instrumentDomSoon();
  }

  ngOnDestroy(): void {
    StateService.isPreview.set(false);
    StateService.allowRuntimeVariableDataSources.set(false);
    this.disposeApiEventBridge?.();
    this.disposeApiEventBridge = null;
    this.ngxViewBuilderApiService.onValueChanged.remove(this.apiValueChangedHandler);
    this.ngxViewBuilderApiService.onStructureChanged.remove(this.apiStructureChangedHandler);
    this.ngxViewBuilderApiService.onLanguageChanged.remove(this.apiLanguageChangedHandler);
    this.ngxViewBuilderApiService.onTableSettingsChanged.remove(
      this.apiTableSettingsChangedHandler,
    );
    this.ngxViewBuilderApiService.onTableSettingsRequested.remove(
      this.apiTableSettingsRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableSettingsSaveRequested.remove(
      this.apiTableSettingsSaveRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableFiltersChanged.remove(this.apiTableFiltersChangedHandler);
    this.ngxViewBuilderApiService.onTableSavedFiltersChanged.remove(
      this.apiTableSavedFiltersChangedHandler,
    );
    this.ngxViewBuilderApiService.onTableSavedFiltersRequested.remove(
      this.apiTableSavedFiltersRequestedHandler,
    );
    this.ngxViewBuilderApiService.onTableSavedFilterSaveRequested.remove(
      this.apiTableSavedFilterSaveRequestedHandler,
    );
    this.ngxViewBuilderApiService.onCssVariablesChanged.remove(this.apiCssVariablesChangedHandler);
    this.ngxViewBuilderApiService.onCustomCssChanged.remove(this.apiCustomCssChangedHandler);
    this.ngxViewBuilderApiService.onCustomCssUrlsChanged.remove(
      this.apiCustomCssUrlsChangedHandler,
    );
    this.ngxViewBuilderApiService.onThemeModeChanged.remove(this.apiThemeModeChangedHandler);
    this.ngxViewBuilderApiService.onCustomThemeChanged.remove(this.apiCustomThemeChangedHandler);
    this.runtimeVariablesService.stopSync();
    this.mutationObserver?.disconnect();
    this.inheritedThemeObserver?.disconnect();
    this.mutationObserver = null;
    this.inheritedThemeObserver = null;
    this.customCssStyleElement?.remove();
    this.customCssStyleElement = null;
    this.cssVariablesStyleElement?.remove();
    this.cssVariablesStyleElement = null;
    this.customCssLinkElements.forEach((link) => link.remove());
    this.customCssLinkElements.clear();
    if (this.themeSwitchRafHandle !== null) {
      cancelAnimationFrame(this.themeSwitchRafHandle);
      this.themeSwitchRafHandle = null;
    }
    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-switching');
  }

  private async renderRuntime(model: BuilderModel): Promise<void> {
    const structure = model?.getJson?.();
    if (!structure) {
      return;
    }
    const requestId = ++this.renderRequestId;
    const runtimeStructure = this.deepCloneData(structure) as IStructure;
    if (!this.runtimeRenderSettingsService.isLazyElementRenderingEnabled()) {
      await this.preloadRuntimeElementComponents(runtimeStructure);
      if (requestId !== this.renderRequestId) {
        return;
      }
    }
    this.ngxViewBuilderApiService.notifyBeforeRender(NGX_VIEW_BUILDER_RUNTIME_PREVIEW_TAB as any);
    this.dataSourceService.resetObservableCache();
    this.ngxViewBuilderApiService.captureStructureSource(runtimeStructure);
    this.previewRendererService.toModel(runtimeStructure);
    this.structureRendered.set(true);
    this.runtimeVariablesService.setMappings(
      Array.isArray(runtimeStructure.settings?.variables)
        ? runtimeStructure.settings.variables
        : [],
      false,
    );
    this.dataService.setData(
      this.deepCloneData(this.ensureDataObject(model.getDataJson?.() ?? {})),
    );
    this.runtimeVariablesService.refresh();
    this.ngxViewBuilderApiService.notifyTabChanged(NGX_VIEW_BUILDER_RUNTIME_PREVIEW_TAB as any);
    this.ngxViewBuilderApiService.notifyRender(NGX_VIEW_BUILDER_RUNTIME_PREVIEW_TAB as any);
    this.pendingAfterRenderNotify = true;
    queueMicrotask(() => {
      void this.dataSourceService.applyPendingReturnReloads();
    });
    if (this.isViewInitialized) {
      this.instrumentDomSoon();
    }
  }

  private async preloadRuntimeElementComponents(structure: IStructure): Promise<void> {
    await this.runtimeLazyElementLoaderService.preloadStructure(structure);
  }

  private applyModelDerivedSettings(model: BuilderModel): void {
    const structure = model?.getJson?.();
    const settings = structure?.settings;
    if (!settings || typeof settings !== 'object') {
      return;
    }
    applyViewportBreakpoints(settings as Record<string, unknown>);
    const runtimeLazyOverride = this.runtimeSettings()?.lazyElementRendering;
    const structureLazyValue = settings['lazyElementRendering'];
    this.runtimeRenderSettingsService.setLazyElementRenderingEnabled(
      typeof runtimeLazyOverride === 'boolean' ? runtimeLazyOverride : structureLazyValue,
    );
    if (!this.uiDictionaries()) {
      const dictionaries = settings['uiDictionaries'] as UiDictionaries | undefined;
      if (dictionaries) {
        this.ngxViewBuilderApiService.setUiDictionaries(dictionaries);
      }
    }
    const hasExplicitTheme = Boolean(this.theme() || this.runtimeSettings()?.theme);
    const hasExplicitCssVariables = Boolean(
      this.cssVariables() || this.runtimeSettings()?.cssVariables,
    );
    if (!hasExplicitCssVariables && !hasExplicitTheme) {
      const themeVariables = settings['themeVariables'] as Record<string, string> | undefined;
      if (themeVariables) {
        this.ngxViewBuilderApiService.setCssVariables(themeVariables);
      }
    }
    if (!hasExplicitTheme) {
      const configuredTheme = settings['theme'] as NgxViewBuilderThemeMode | undefined;
      if (configuredTheme) {
        this.applyThemePreset(configuredTheme);
      }
    }
    if (!this.language()) {
      const language = String(settings['language'] ?? '').trim();
      if (language) {
        // Only the view's default: a language the host picked with api.setLanguage() stays.
        this.ngxViewBuilderApiService.applyViewDefaultLanguage(language);
      }
    }
    if (!this.runtimeSettings()?.templateActionMap) {
      const templateActionMap = settings['templateActionMap'] as Record<string, string> | undefined;
      if (templateActionMap) {
        this.ngxViewBuilderApiService.setTemplateActionMap(templateActionMap);
      }
    }
    if (!this.runtimeSettings()?.customCss) {
      const customCss = settings['customCss'] as string | undefined;
      if (customCss !== undefined) {
        this.ngxViewBuilderApiService.setCustomCss(customCss);
      }
    }
    if (!this.runtimeSettings()?.customTheme) {
      const customTheme = settings['customTheme'] as
        | INgxViewBuilderCustomThemeDefinition
        | undefined;
      if (customTheme !== undefined) {
        this.ngxViewBuilderApiService.setCustomTheme(customTheme);
      }
    }
    if (!this.runtimeSettings()?.customCssUrls) {
      const customCssUrls = settings['customCssUrls'] as string[] | undefined;
      if (Array.isArray(customCssUrls)) {
        this.ngxViewBuilderApiService.setCustomCssUrls(customCssUrls);
      }
    }
    if (!this.runtimeSettings()?.extensions) {
      const extensions = settings['extensions'] as INgxViewBuilderExtensionsConfig | undefined;
      if (extensions) {
        this.ngxViewBuilderApiService.registerExtensions(extensions);
      }
    }
  }

  private applyBuilderSettings(settings: INgxViewBuilderBuilderSettings): void {
    if (typeof settings.lazyElementRendering === 'boolean') {
      this.runtimeRenderSettingsService.setLazyElementRenderingEnabled(
        settings.lazyElementRendering,
      );
    }
    if (settings.uiDictionaries) {
      this.ngxViewBuilderApiService.setUiDictionaries(settings.uiDictionaries);
    }
    if (settings.contentTranslations) {
      this.ngxViewBuilderApiService.setContentTranslations(settings.contentTranslations);
    }
    const hasDirectThemeInput = Boolean(this.theme());
    if (!hasDirectThemeInput) {
      if (settings.theme) {
        this.applyThemePreset(settings.theme);
      } else {
        this.syncThemeFromHostIfNeeded();
      }
    }
    if (settings.cssVariables) {
      this.ngxViewBuilderApiService.setCssVariables(settings.cssVariables);
    }
    if (settings.customTheme !== undefined) {
      this.ngxViewBuilderApiService.setCustomTheme(settings.customTheme);
    }
    if (settings.templateActionMap) {
      this.ngxViewBuilderApiService.setTemplateActionMap(settings.templateActionMap);
    }
    if (Array.isArray(settings.runtimeVariables)) {
      this.ngxViewBuilderApiService.setRuntimeVariableDefinitions(settings.runtimeVariables, true);
    }
    if (settings.runtimeVariableContext && typeof settings.runtimeVariableContext === 'object') {
      this.ngxViewBuilderApiService.setRuntimeVariableContext(
        settings.runtimeVariableContext,
        true,
      );
    }
    if (settings.extensions) {
      this.ngxViewBuilderApiService.registerExtensions(settings.extensions);
    }
    const defaultDataSources = settings.defaultDataSources ?? settings.dataSourceDefinitions;
    if (Array.isArray(defaultDataSources)) {
      this.ngxViewBuilderApiService.setDefaultDataSources(defaultDataSources);
    }
    if (settings.customCss !== undefined) {
      this.ngxViewBuilderApiService.setCustomCss(settings.customCss);
    }
    if (settings.customCssUrls !== undefined) {
      this.ngxViewBuilderApiService.setCustomCssUrls(settings.customCssUrls);
    }
    if (settings.language) {
      this.ngxViewBuilderApiService.setLanguage(settings.language);
    }
    if (settings.locale) {
      this.ngxViewBuilderApiService.setApplicationLocale(settings.locale);
    }
    if (settings.propertyHints) {
      this.ngxViewBuilderApiService.setPropertyHints(settings.propertyHints);
    }
    if (settings.propertyTypeHints) {
      this.ngxViewBuilderApiService.setPropertyTypeHints(settings.propertyTypeHints);
    }
    this.reapplyHostCssVariables();
  }

  private applyExternalConfig(config: INgxViewBuilderExternalConfig): void {
    const settings = config.settings ?? (config as unknown as INgxViewBuilderBuilderSettings);
    this.applyBuilderSettings(settings);
    if (config.templateActionMap) {
      this.ngxViewBuilderApiService.setTemplateActionMap(config.templateActionMap);
    }
    if (config.customCss !== undefined) {
      this.ngxViewBuilderApiService.setCustomCss(config.customCss);
    }
    if (config.customTheme !== undefined) {
      this.ngxViewBuilderApiService.setCustomTheme(config.customTheme);
    }
    if (config.customCssUrls !== undefined) {
      this.ngxViewBuilderApiService.setCustomCssUrls(config.customCssUrls);
    }
    if (config.extensions) {
      this.ngxViewBuilderApiService.registerExtensions(config.extensions);
    }
  }

  private async loadExternalConfig(configUrl: string): Promise<void> {
    const requestId = ++this.externalConfigRequestId;
    try {
      const response = await fetch(configUrl, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const parsed = (await response.json()) as
        | INgxViewBuilderExternalConfig
        | INgxViewBuilderBuilderSettings;
      if (requestId !== this.externalConfigRequestId) {
        return;
      }
      if (!parsed || typeof parsed !== 'object') {
        return;
      }
      const hasExternalShape =
        Object.prototype.hasOwnProperty.call(parsed, 'settings') ||
        Object.prototype.hasOwnProperty.call(parsed, 'templateActionMap') ||
        Object.prototype.hasOwnProperty.call(parsed, 'customCss') ||
        Object.prototype.hasOwnProperty.call(parsed, 'customCssUrls') ||
        Object.prototype.hasOwnProperty.call(parsed, 'extensions');
      if (hasExternalShape) {
        this.applyExternalConfig(parsed as INgxViewBuilderExternalConfig);
        return;
      }
      this.applyBuilderSettings(parsed as INgxViewBuilderBuilderSettings);
    } catch (error) {
      console.warn('[NgxViewBuilderRuntime] Failed to load external config.', {
        configUrl,
        error: error instanceof Error ? error.message : error,
      });
    }
  }

  private applyCustomCss(cssText: string | undefined): void {
    const normalized = this.markupSecurityService.sanitizeCssText(String(cssText ?? ''));
    const root = this.getStyleRoot();
    if (!root) {
      return;
    }
    if (!normalized.trim()) {
      if (this.customCssStyleElement) {
        this.customCssStyleElement.remove();
        this.customCssStyleElement = null;
      }
      return;
    }
    if (!this.customCssStyleElement) {
      this.customCssStyleElement = this.documentRef.createElement('style');
      this.customCssStyleElement.setAttribute('data-ngx-view-builder-custom-css', 'true');
    }
    if (this.customCssStyleElement.parentNode !== root) {
      root.appendChild(this.customCssStyleElement);
    }
    this.customCssStyleElement.textContent = normalized;
  }

  private applyCustomCssUrls(urls: string[] | undefined): void {
    const root = this.getStyleRoot();
    if (!root) {
      return;
    }
    const normalizedUrls = Array.from(
      new Set(
        (urls ?? [])
          .map((url) => this.markupSecurityService.sanitizeIframeUrl(String(url ?? '').trim()))
          .filter((url): url is string => Boolean(url)),
      ),
    );
    const nextSet = new Set(normalizedUrls);
    Array.from(this.customCssLinkElements.keys()).forEach((existingUrl) => {
      if (nextSet.has(existingUrl)) {
        return;
      }
      this.customCssLinkElements.get(existingUrl)?.remove();
      this.customCssLinkElements.delete(existingUrl);
    });
    normalizedUrls.forEach((url) => {
      if (this.customCssLinkElements.has(url)) {
        const existingLink = this.customCssLinkElements.get(url) ?? null;
        if (existingLink && existingLink.parentNode !== root) {
          root.appendChild(existingLink);
        }
        return;
      }
      const link = this.documentRef.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.setAttribute('data-ngx-view-builder-custom-css-url', url);
      root.appendChild(link);
      this.customCssLinkElements.set(url, link);
    });
  }

  private applyCssVariables(cssVariables: Record<string, string>): void {
    if (!cssVariables || typeof cssVariables !== 'object') {
      return;
    }
    this.syncThemeArtifactsRoot();
    const keys = Object.keys(cssVariables);
    const nextSnapshot: Record<string, string> = {};
    keys.forEach((key) => {
      nextSnapshot[key] = String(cssVariables[key]);
    });
    const currentKeys = Object.keys(this.appliedCssVariablesSnapshot);
    const isSameSnapshot =
      currentKeys.length === keys.length &&
      keys.every((key) => this.appliedCssVariablesSnapshot[key] === nextSnapshot[key]);
    if (isSameSnapshot) {
      return;
    }
    this.applyCssVariablesToElement(
      this.hostElement.nativeElement,
      nextSnapshot,
      this.appliedCssVariableKeys,
    );
    const shadowRoot = this.hostElement.nativeElement.shadowRoot;
    const rootElement = shadowRoot?.querySelector('.nvb-root') as HTMLElement | null;
    this.applyCssVariablesToElement(rootElement, nextSnapshot, this.appliedCssVariableKeys);
    this.updateCssVariableStyleElement(nextSnapshot);
    this.appliedCssVariableKeys = new Set(keys);
    this.appliedCssVariablesSnapshot = nextSnapshot;
  }

  private applyDefaultCssVariables(mode: NgxViewBuilderThemeMode): void {
    const defaults = this.resolveThemePresetVariables(mode);
    Object.keys(defaults).forEach((key) => {
      const existing = this.hostElement.nativeElement.style.getPropertyValue(key);
      if (existing && String(existing).trim().length > 0) {
        return;
      }
      this.renderer.setStyle(this.hostElement.nativeElement, key, defaults[key]);
    });
  }

  private applyThemePreset(mode: NgxViewBuilderThemeMode, force = false): void {
    const themeMode = this.normalizeThemeMode(mode);
    if (!force && this.lastAppliedThemePreset === themeMode) {
      return;
    }
    this.activeThemeMode = themeMode;
    this.renderer.setAttribute(this.hostElement.nativeElement, 'data-theme', themeMode);
    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-light');
    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-dark');
    this.renderer.addClass(this.hostElement.nativeElement, `nvb-theme-${themeMode}`);
    this.scheduleThemeSwitchUnlock();
    this.lastAppliedThemePreset = themeMode;
    const themeVariables = this.resolveThemePresetVariables(themeMode);
    this.applyCssVariables(themeVariables);
    this.ngxViewBuilderApiService.setThemeMode(themeMode);
    this.ngxViewBuilderApiService.setCssVariables(themeVariables);
    // The host's own variables go back on top of the new theme.
    this.reapplyHostCssVariables();
  }

  private reapplyHostCssVariables(): void {
    const cssVariables = this.cssVariables() ?? this.runtimeSettings()?.cssVariables ?? null;
    if (!cssVariables || typeof cssVariables !== 'object') {
      return;
    }
    this.ngxViewBuilderApiService.setCssVariables(cssVariables);
  }

  private reapplyRuntimeThemeArtifacts(): void {
    this.syncThemeArtifactsRoot();
    this.applyCustomCss(this.ngxViewBuilderApiService.getCustomCss());
    this.applyCustomCssUrls(this.ngxViewBuilderApiService.getCustomCssUrls());
    this.updateCssVariableStyleElement(this.appliedCssVariablesSnapshot);
  }

  private getStyleRoot(): HTMLElement | ShadowRoot | null {
    return this.hostElement.nativeElement.shadowRoot ?? this.hostElement.nativeElement;
  }

  private syncThemeArtifactsRoot(): void {
    const root = this.getStyleRoot();
    if (!root) {
      return;
    }
    if (this.customCssStyleElement && this.customCssStyleElement.parentNode !== root) {
      root.appendChild(this.customCssStyleElement);
    }
    if (this.cssVariablesStyleElement && this.cssVariablesStyleElement.parentNode !== root) {
      root.appendChild(this.cssVariablesStyleElement);
    }
    this.customCssLinkElements.forEach((link) => {
      if (link.parentNode !== root) {
        root.appendChild(link);
      }
    });
  }

  private applyCssVariablesToElement(
    element: HTMLElement | null,
    cssVariables: Record<string, string>,
    previousKeys: Set<string>,
  ): void {
    if (!element) {
      return;
    }
    Object.keys(cssVariables).forEach((key) => {
      this.renderer.setStyle(element, key, cssVariables[key]);
    });
    previousKeys.forEach((oldKey) => {
      if (!Object.prototype.hasOwnProperty.call(cssVariables, oldKey)) {
        this.renderer.removeStyle(element, oldKey);
      }
    });
  }

  private updateCssVariableStyleElement(cssVariables: Record<string, string>): void {
    const root = this.getStyleRoot();
    if (!root) {
      return;
    }
    const keys = Object.keys(cssVariables);
    if (keys.length === 0) {
      this.cssVariablesStyleElement?.remove();
      this.cssVariablesStyleElement = null;
      return;
    }
    if (!this.cssVariablesStyleElement) {
      this.cssVariablesStyleElement = this.documentRef.createElement('style');
      this.cssVariablesStyleElement.setAttribute('data-ngx-view-builder-css-variables', 'true');
    }
    if (this.cssVariablesStyleElement.parentNode !== root) {
      root.appendChild(this.cssVariablesStyleElement);
    }
    const declarations = cssVariableDeclarations(cssVariables);
    this.cssVariablesStyleElement.textContent = `:host { ${declarations} } .nvb-root { ${declarations} }`;
  }

  private resolveThemePresetVariables(mode: NgxViewBuilderThemeMode): Record<string, string> {
    const defaults = resolveThemeVariables(mode);
    const customTheme = this.customThemeDefinition;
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

  private scheduleThemeSwitchUnlock(): void {
    this.renderer.addClass(this.hostElement.nativeElement, 'nvb-theme-switching');
    if (this.themeSwitchRafHandle !== null) {
      cancelAnimationFrame(this.themeSwitchRafHandle);
      this.themeSwitchRafHandle = null;
    }
    this.themeSwitchRafHandle = requestAnimationFrame(() => {
      this.themeSwitchRafHandle = requestAnimationFrame(() => {
        this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-switching');
        this.themeSwitchRafHandle = null;
      });
    });
  }

  private setupInheritedThemeSync(): void {
    const root = this.documentRef?.documentElement;
    if (!root) {
      return;
    }
    this.syncThemeFromHostIfNeeded();
    this.inheritedThemeObserver?.disconnect();
    this.inheritedThemeObserver = new MutationObserver(() => {
      this.syncThemeFromHostIfNeeded();
    });
    this.inheritedThemeObserver.observe(root, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }

  private syncThemeFromHostIfNeeded(): void {
    if (this.hasExplicitThemeOverride()) {
      return;
    }
    const inheritedTheme = this.resolveInheritedThemeMode();
    this.applyThemePreset(inheritedTheme);
  }

  private resolveInheritedThemeMode(): NgxViewBuilderThemeMode {
    const fromRoot = this.documentRef?.documentElement?.getAttribute('data-theme');
    if (!String(fromRoot ?? '').trim()) {
      return this.activeThemeMode;
    }
    return this.normalizeThemeMode(fromRoot);
  }

  private hasExplicitThemeOverride(): boolean {
    if (this.theme()) {
      return true;
    }
    if (this.runtimeSettings()?.theme) {
      return true;
    }
    return false;
  }

  private normalizeThemeMode(value: unknown): NgxViewBuilderThemeMode {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'dark'
      ? 'dark'
      : 'light';
  }

  private setupDomInstrumentation(): void {
    const root = this.getInstrumentationRoot();
    if (!root) {
      return;
    }
    this.ngxViewBuilderApiService.registerRenderRoot(root);
    this.mutationObserver = new MutationObserver(() => {
      this.instrumentDomSafely(root);
    });
    this.mutationObserver.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
    });
    this.instrumentDomSafely(root);
  }

  private instrumentDomSoon(): void {
    queueMicrotask(() => {
      const root = this.getInstrumentationRoot();
      if (!root) {
        return;
      }
      this.instrumentDomSafely(root);
      this.ngxViewBuilderApiService.registerRenderRoot(root);
      // Notify afterRender only once per render cycle  ngAfterViewInit and
      // renderRuntime() both schedule this microtask around the initial render.
      if (!this.pendingAfterRenderNotify) {
        return;
      }
      this.pendingAfterRenderNotify = false;
      this.ngxViewBuilderApiService.notifyAfterRender(NGX_VIEW_BUILDER_RUNTIME_PREVIEW_TAB as any);
    });
  }

  private instrumentDomSafely(root: HTMLElement | ShadowRoot): void {
    if (this.isInstrumentingDom) {
      return;
    }
    this.isInstrumentingDom = true;
    this.mutationObserver?.disconnect();
    try {
      this.domInstrumentationService.instrument(root);
    } finally {
      this.mutationObserver?.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
      });
      this.isInstrumentingDom = false;
    }
  }

  private getInstrumentationRoot(): HTMLElement | ShadowRoot | null {
    return this.hostElement.nativeElement.shadowRoot ?? this.hostElement.nativeElement;
  }

  private resolveRuntimeState(): {
    model: BuilderModel;
    structureJson: string;
    dataJson: string;
  } | null {
    const hasDirectStructureInput = this.pageJson() !== null;
    const hasDirectDataInput = this.dataJson() !== null;
    const useDetachedModel = hasDirectStructureInput || hasDirectDataInput;
    const incomingModel = this.model();
    const runtimeModel = useDetachedModel
      ? this.internalModel
      : (incomingModel ?? this.internalModel);

    if (useDetachedModel && incomingModel) {
      if (!hasDirectStructureInput) {
        const inheritedStructureJson = this.serializeStructure(incomingModel.getJson?.());
        if (inheritedStructureJson) {
          runtimeModel.setJson(inheritedStructureJson);
        }
      }
      if (!hasDirectDataInput) {
        runtimeModel.setDataJson(this.serializeData(incomingModel.getDataJson?.() ?? {}));
      }
    }

    if (hasDirectStructureInput) {
      const directStructureJson = this.normalizeStructureJsonInput(this.pageJson());
      if (!directStructureJson) {
        return null;
      }
      runtimeModel.setJson(directStructureJson);
    }
    if (hasDirectDataInput) {
      const directDataJson = this.normalizeDataJsonInput(this.dataJson());
      runtimeModel.setDataJson(directDataJson ?? '{}');
    }

    const structureJson = this.serializeStructure(runtimeModel.getJson?.());
    if (!structureJson) {
      return null;
    }

    const dataJson = this.serializeData(runtimeModel.getDataJson?.() ?? {});
    return {
      model: runtimeModel,
      structureJson,
      dataJson,
    };
  }

  private normalizeStructureInput(value: IStructure | string | null): IStructure | null {
    if (!value) {
      return null;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as IStructure;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (error) {
        console.warn('[NgxViewBuilderRuntime] Failed to parse pageJson.', {
          error: error instanceof Error ? error.message : error,
        });
        return null;
      }
    }
    return value;
  }

  private normalizeStructureJsonInput(value: IStructure | string | null): string | null {
    const normalized = this.normalizeStructureInput(value);
    if (!normalized) {
      return null;
    }
    try {
      return JSON.stringify(normalized);
    } catch (error) {
      console.warn('[NgxViewBuilderRuntime] Failed to serialize pageJson.', {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }

  private normalizeDataInput(
    value: Record<string, unknown> | string | null,
  ): Record<string, unknown> | null {
    if (!value) {
      return null;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as Record<string, unknown>;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (error) {
        console.warn('[NgxViewBuilderRuntime] Failed to parse dataJson.', {
          error: error instanceof Error ? error.message : error,
        });
        return null;
      }
    }
    return value;
  }

  private normalizeDataJsonInput(value: Record<string, unknown> | string | null): string | null {
    const normalized = this.normalizeDataInput(value);
    if (!normalized) {
      return null;
    }
    try {
      return JSON.stringify(normalized);
    } catch (error) {
      console.warn('[NgxViewBuilderRuntime] Failed to serialize dataJson.', {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }

  private serializeStructure(value: IStructure | null | undefined): string | null {
    if (!value) {
      return null;
    }
    try {
      return JSON.stringify(value);
    } catch (error) {
      console.warn('[NgxViewBuilderRuntime] Failed to serialize runtime structure.', {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }

  private serializeData(value: Record<string, unknown> | null | undefined): string {
    try {
      return JSON.stringify(this.ensureDataObject(value));
    } catch (error) {
      console.warn('[NgxViewBuilderRuntime] Failed to serialize runtime data.', {
        error: error instanceof Error ? error.message : error,
      });
      return '{}';
    }
  }

  private ensureDataObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }
    return value as Record<string, unknown>;
  }

  private deepCloneData<T>(data: T): T {
    if (data === null || data === undefined || typeof data !== 'object') {
      return data;
    }
    try {
      if (typeof structuredClone === 'function') {
        return structuredClone(data);
      }
    } catch {}
    try {
      return JSON.parse(JSON.stringify(data)) as T;
    } catch {
      return data;
    }
  }
}
