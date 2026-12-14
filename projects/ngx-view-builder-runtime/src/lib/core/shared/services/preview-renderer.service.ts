import { Injectable, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import { IElementDataSource, IStructure } from '../interfaces/structure.interface';
import { HeaderModel } from '../models/structure/header.model';
import { StructureModel } from '../models/structure/structure.model';
import { SettingsModel } from '../models/structure/settings.model';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataSourceModel } from '../models/structure/data-source.model';
import { RendererService } from './renderer.service';
import { CURRENT_SCHEMA_VERSION } from '../interfaces/structure-migration.interface';
import {
  buildElementRowRuntimeContext,
  resolveElementRowScopedPath,
} from '../utils/row-scope';
import { ElementTypesEnum } from '../enums/element-types.enum';
import { UiTranslationService } from './ui-translation.service';

@Injectable({
  providedIn: 'root',
})
export class PreviewRendererService extends RendererService {
  private readonly uiTranslationService = inject(UiTranslationService);

  private isDataSourceValueWatcherBound = false;

  private elementDataSourceSubscriptions = new Map<string, Subscription>();

  stopPreviewDataSources(): void {
    this.clearElementDataSourceSubscriptions();
  }

  /**
   * Forgets the values the last runtime session left on its models. Leaving the runtime
   * throws its data away, but the models live on until the next session rebuilds them,
   * and an expression reading a field that has no data falls back to the field's own
   * value. A variable `{number1} + {number2}` recomputed on the way back into the
   * builder Preview therefore found the old 3 and 4, brought back 7, and every field
   * reading it came back with the old result. A new session starts from the data and
   * the defaults only.
   */
  clearSessionValues(): void {
    const models = new Set<unknown>([
      ...Object.values(this.structureService.flatModelMap ?? {}),
      ...Object.values(this.structureService.getPreviewStructure()?.elements ?? {}),
    ]);
    models.forEach((model) => {
      if (model && typeof model === 'object' && 'value' in model) {
        (model as ElementBaseModel).value = undefined;
      }
    });
  }

  override toModel(structureJson: IStructure): void {
    this.clearElementDataSourceSubscriptions();
    const resolvedStructure = this.resolveIncomingStructure(structureJson);
    if (!resolvedStructure) {
      return;
    }
    const localizedStructure = this.localizationService.applyTranslations(resolvedStructure);
    this.structureService.flatModelMap = {};
    const pages = this.mapLayoutModel(localizedStructure);
    const elementModels = this.mapToModel(localizedStructure.elements, localizedStructure.pages);
    this.localizationService.applyTranslationsToModels(
      localizedStructure,
      this.structureService.flatModelMap as Record<string, unknown>,
    );
    const dataSources = this.mapDataSourceModel(localizedStructure.dataSources);
    queueMicrotask(() => {
      this.applyInitialData();
      this.applyDependencies();
      this.applyDataSources();
      this.applyExpressions();
    });
    const structureModel = new StructureModel({
      schemaVersion: localizedStructure.schemaVersion ?? CURRENT_SCHEMA_VERSION,
      header: localizedStructure.header ? new HeaderModel(localizedStructure.header) : undefined,
      pages,
      elements: elementModels,
      settings: new SettingsModel(localizedStructure.settings),
      dataSources,
      localization: localizedStructure.localization,
    });
    this.structureService.setPreviewStructure(structureModel);
  }

  applyDataSources(): void {
    Object.values(this.structureService.flatModelMap).forEach((element: ElementBaseModel) => {
      this.loadElementDataSource(element);
    });
    this.bindDataSourceValueWatcher();
  }

  /**
   * Loads the data source of a model created after the preview was built: a row that a
   * dynamic panel or table adds when it renders, or when the person presses Add.
   * `applyDataSources` only reaches the models that existed then, and a row whose source
   * does not read the repeater's own path is not reloaded by the data change either, so
   * its select waited for options forever with the spinner running. A source that
   * already answered the same request comes from the cache.
   */
  loadDataSourceFor(element: ElementBaseModel | null | undefined): void {
    if (element?.dataSource?.name) {
      this.loadElementDataSource(element);
    }
  }

  override getDataSource(name: string): DataSourceModel | undefined {
    return this.structureService
      .getPreviewStructure()
      ?.dataSources?.find((source) => source.name === name);
  }

  private loadElementDataSource(element: ElementBaseModel, forceReload = false): void {
    const subscriptionKey = this.resolveElementDataSourceSubscriptionKey(element);
    if (this.shouldSkipAutoElementDataSourceLoading(element)) {
      this.unsubscribeElementDataSource(subscriptionKey);
      return;
    }
    if (!element?.dataSource?.name) {
      this.unsubscribeElementDataSource(subscriptionKey);
      return;
    }
    if (!this.isDataPathMaterialized(element.dataPath)) {
      this.unsubscribeElementDataSource(subscriptionKey);
      return;
    }
    const sourceName = element.dataSource.name;
    const dataSource = this.getDataSource(sourceName);
    if (!dataSource) {
      this.unsubscribeElementDataSource(subscriptionKey);
      return;
    }
    this.unsubscribeElementDataSource(subscriptionKey);
    element.dataSource.source = dataSource;
    const runtimeContext = this.buildElementDataSourceRuntimeContext(element);
    const subscription = this.dataSourceService
      .getData$(element.dataSource as IElementDataSource, forceReload, element, runtimeContext)
      .subscribe({
        next: (result) => {
          element['onDataSourceChanged']?.fire({
            dataSource,
            result,
          });
        },
        error: (error) => {
          element['onDataSourceChanged']?.fire({
            dataSource,
            result: [],
          });
          console.error(`[PreviewRendererService] Data source "${sourceName}" failed.`, error);
        },
        complete: () => {
          this.unsubscribeElementDataSource(subscriptionKey);
        },
      });
    this.elementDataSourceSubscriptions.set(subscriptionKey, subscription);
  }

  private bindDataSourceValueWatcher(): void {
    if (this.isDataSourceValueWatcherBound) {
      return;
    }
    this.isDataSourceValueWatcherBound = true;
    this.eventService.afterPropertyChanged.add(() => {
      this.dataSourcePropertyVersion++;
    });
    this.dataService.onDataMutated.add((event) => {
      this.reloadElementsWatching(event.dataPath);
    });
    // `__language` is answered by the data service rather than stored in the
    // data, so switching language fires no mutation of its own. Without this a
    // source keyed by language - `/api/common/ref-codes/{__language}/{code}` -
    // would keep the options it loaded in the language the view opened in.
    this.uiTranslationService.onLanguageChanged.add(() => {
      this.reloadElementsWatching('__language');
    });
  }

  private reloadElementsWatching(dataPath: string): void {
    this.modelsWithDataSource().forEach((element: ElementBaseModel) => {
      if (!this.isElementUsingDataPath(element, dataPath)) {
        return;
      }
      this.loadElementDataSource(element, true);
    });
  }

  /**
   * The models with a data source of their own, the only ones a data change can reload,
   * in model map order. Every data change used to ask every model, thousands on a large
   * form. The list is kept while the model map and the announced element properties stay
   * as they were, and taken afresh in the next task at the latest.
   */
  private dataSourceModels: {
    map: Record<string, unknown>;
    mapVersion: number;
    propertyVersion: number;
    models: ElementBaseModel[];
  } | null = null;

  private dataSourcePropertyVersion = 0;

  private modelsWithDataSource(): ElementBaseModel[] {
    const map = this.structureService.flatModelMap;
    const mapVersion = this.structureService.modelMapVersion;
    const cached = this.dataSourceModels;
    if (
      cached &&
      cached.map === map &&
      cached.mapVersion === mapVersion &&
      cached.propertyVersion === this.dataSourcePropertyVersion
    ) {
      return cached.models;
    }
    const models = (Object.values(map) as ElementBaseModel[]).filter((element) =>
      Boolean(element?.dataSource?.name),
    );
    if (!cached) {
      setTimeout(() => {
        this.dataSourceModels = null;
      }, 0);
    }
    this.dataSourceModels = {
      map,
      mapVersion,
      propertyVersion: this.dataSourcePropertyVersion,
      models,
    };
    return models;
  }

  private isElementUsingDataPath(element: ElementBaseModel, dataPath: string): boolean {
    if (this.shouldSkipAutoElementDataSourceLoading(element)) {
      return false;
    }
    if (!element?.dataSource?.name) {
      return false;
    }
    if (!this.isDataPathMaterialized(element.dataPath)) {
      return false;
    }
    if (element.dataSource.refreshOnChange === false) {
      return false;
    }
    const explicitRefreshPaths = this.resolveConfiguredRefreshPaths(element);
    if (explicitRefreshPaths.some((path) => this.isPathMatch(path, dataPath))) {
      return true;
    }
    if (explicitRefreshPaths.length > 0) {
      return false;
    }
    const source = this.getDataSource(element.dataSource.name);
    const sourceType = String(source?.type ?? '').toLowerCase();
    if (!source) {
      return false;
    }
    if (sourceType === 'local') {
      const localMode = String(source.params?.['localMode'] ?? 'json').toLowerCase();
      if (localMode !== 'datapath') {
        return false;
      }
      const rawPath = String(source.params?.['dataPath'] ?? '').trim();
      if (!rawPath) {
        return false;
      }
      const watchedPath =
        rawPath.includes('row.') || rawPath.includes('panel.')
          ? this.expressionService.replacePlaceholder(element, rawPath)
          : rawPath;
      return this.isPathMatch(watchedPath, dataPath);
    }
    if (sourceType !== 'rest') {
      return false;
    }
    const url = String(source.params?.['url'] ?? '');
    const payloadTemplate = source.params?.['body'] ?? source.params?.['payload'] ?? undefined;
    const placeholders = Array.from(
      new Set([
        ...this.expressionService.extractDependenciesFromExpression(url, element),
        ...this.extractDependenciesFromUnknown(payloadTemplate, element),
      ]),
    );
    if (placeholders.length === 0) {
      return false;
    }
    const mappedParams = new Map<string, string>();
    if (Array.isArray(element.dataSource.params)) {
      element.dataSource.params.forEach((rawParam) => {
        const name = String(rawParam.name ?? '').trim();
        const value = String(rawParam.value ?? '').trim();
        const isPlainValue = Boolean(rawParam.isPlainValue);
        if (name && value && !isPlainValue) {
          mappedParams.set(name, this.resolveWatchPath(element, value));
        }
      });
    }
    return placeholders.some((placeholder) => {
      const watchedPath =
        mappedParams.get(placeholder) ?? this.resolveWatchPath(element, placeholder);
      return this.isPathMatch(watchedPath, dataPath);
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

  private extractDependenciesFromUnknown(value: unknown, element: ElementBaseModel): string[] {
    if (typeof value === 'string') {
      return this.expressionService.extractDependenciesFromExpression(value, element);
    }
    if (Array.isArray(value)) {
      return Array.from(
        new Set(value.flatMap((item) => this.extractDependenciesFromUnknown(item, element))),
      );
    }
    if (value && typeof value === 'object') {
      return Array.from(
        new Set(
          Object.values(value as Record<string, unknown>).flatMap((item) =>
            this.extractDependenciesFromUnknown(item, element),
          ),
        ),
      );
    }
    return [];
  }

  private resolveConfiguredRefreshPaths(element: ElementBaseModel): string[] {
    const configured = Array.isArray(element?.dataSource?.refreshPaths)
      ? element.dataSource.refreshPaths
      : [];
    return configured
      .map((path) => this.resolveWatchPath(element, path))
      .filter((path) => path.length > 0);
  }

  private resolveWatchPath(element: ElementBaseModel, path: string): string {
    const normalized = this.normalizePath(path);
    if (!normalized) {
      return '';
    }
    const contextualPath =
      normalized.includes('row.') || normalized.includes('panel.')
        ? this.normalizePath(this.expressionService.replacePlaceholder(element, normalized))
        : normalized;
    return resolveElementRowScopedPath(element, contextualPath, (dataPath) =>
      this.dataService.getValue(dataPath),
    );
  }

  private buildElementDataSourceRuntimeContext(
    element: ElementBaseModel,
  ): Record<string, unknown> | undefined {
    return (
      buildElementRowRuntimeContext(element, (dataPath) => this.dataService.getValue(dataPath)) ??
      undefined
    );
  }

  private normalizePath(path: unknown): string {
    const normalized = String(path ?? '').trim();
    if (!normalized) {
      return '';
    }
    const exactTokenMatch = normalized.match(/^\{([^}]+)\}$/);
    if (exactTokenMatch) {
      return String(exactTokenMatch[1] ?? '').trim();
    }
    return normalized;
  }

  private isPathMatch(watchedPath: string, changedPath: string): boolean {
    const watched = this.normalizePath(watchedPath);
    const changed = this.normalizePath(changedPath);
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

  /**
   * Elements that fetch their own rows (with their paging, sorting and filters in the
   * request) are left alone here. Loading them from this side as well sent every table
   * request twice: once from the table, once from here, with the answer from here
   * thrown away because the table never reads `onDataSourceChanged`.
   */
  private shouldSkipAutoElementDataSourceLoading(
    element: ElementBaseModel | null | undefined,
  ): boolean {
    const type = String(element?.type ?? '').trim();
    return type === ElementTypesEnum.LIST_GRID || type === ElementTypesEnum.TABLE;
  }

  private resolveElementDataSourceSubscriptionKey(element: ElementBaseModel | null | undefined): string {
    return String(element?.dataPath ?? element?.name ?? '')
      .trim();
  }

  private unsubscribeElementDataSource(subscriptionKey: string): void {
    const normalizedKey = String(subscriptionKey ?? '').trim();
    if (!normalizedKey) {
      return;
    }
    this.elementDataSourceSubscriptions.get(normalizedKey)?.unsubscribe();
    this.elementDataSourceSubscriptions.delete(normalizedKey);
  }

  private clearElementDataSourceSubscriptions(): void {
    Array.from(this.elementDataSourceSubscriptions.keys()).forEach((subscriptionKey) => {
      this.unsubscribeElementDataSource(subscriptionKey);
    });
  }
}
