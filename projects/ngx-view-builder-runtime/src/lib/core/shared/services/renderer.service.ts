import { inject, Injectable } from '@angular/core';
import {
  IBaseElement,
  IDataSource,
  IStructure,
  ITemplateDefinition,
} from '../interfaces/structure.interface';
import { RowModel } from '../models/structure/row.model';
import { PageModel } from '../models/structure/page.model';
import { ColumnModel } from '../models/structure/column.model';
import { ModelService } from './model.service';
import { HeaderModel } from '../models/structure/header.model';
import { ExpressionService } from './expression.service';
import { EventService } from './event.service';
import { StructureService } from './structure.service';
import { StructureModel } from '../models/structure/structure.model';
import { SettingsModel } from '../models/structure/settings.model';
import { getIgnoredKeys } from '../utils/ignore-in-json.decorator';
import { DataService } from './data.service';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { has, isEqual } from 'lodash-es';
import { DataSourceModel } from '../models/structure/data-source.model';
import { DataSourceService } from './data-source.service';
import { ValidatorService } from './validator.service';
import { LocalizationService } from './localization.service';
import { NgxViewBuilderFragmentService } from './ngx-view-builder-fragment.service';
import { TemplateEngineService } from './template-engine.service';
import { StructureMigrationService } from './structure-migration.service';
import { CURRENT_SCHEMA_VERSION } from '../interfaces/structure-migration.interface';
import { pruneStructureSettings } from '../utils/structure-settings';
import { cloneValue } from '../utils/value-utils';
import {
  emptyTemplateContainerValue,
  isTemplateContainerType,
  templateRowPath,
} from '../utils/template-container';
import { NVB_TEXT_CONTEXT_KEY } from '../utils/runtime-numbering-context';

@Injectable({
  providedIn: 'root',
})
export class RendererService {
  modelService = inject(ModelService);

  expressionService = inject(ExpressionService);

  eventService = inject(EventService);

  structureService = inject(StructureService);

  dataService = inject(DataService);

  dataSourceService = inject(DataSourceService);

  validatorService = inject(ValidatorService);

  localizationService = inject(LocalizationService);

  fragmentService = inject(NgxViewBuilderFragmentService);

  templateEngineService = inject(TemplateEngineService);

  structureMigrationService = inject(StructureMigrationService);

  private readonly warnedDependencyCycles = new Set<string>();

  private readonly selfReferenceSafeExpressionKeys = new Set<string>([
    'disableIf',
    'visibleIf',
    'requireIf',
    'readonlyIf',
  ]);

  /**
   * The one place raw structure JSON is prepared for rendering. Every `toModel`
   * implementation goes through here, so a structure can never reach the renderer
   * unmigrated - including the ones that skip `BuilderModel`, such as the JSON editor
   * and the AI panel.
   *
   * Cheap to call repeatedly: a structure already at the current schema version
   * short-circuits without cloning. Returns null when the JSON was written by a newer
   * runtime and the host chose to refuse it.
   */
  protected resolveIncomingStructure(structureJson: IStructure): IStructure | null {
    const migrated = this.structureMigrationService.migrate(structureJson);
    if (!migrated) {
      return null;
    }
    return this.fragmentService.resolveStructure(migrated);
  }

  toModel(structureJson: IStructure): void {
    const resolvedStructure = this.resolveIncomingStructure(structureJson);
    if (!resolvedStructure) {
      return;
    }
    const localizedStructure = this.localizationService.applyTranslations(resolvedStructure);
    this.structureService.flatModelMap = {};
    const dataSources = this.mapDataSourceModel(localizedStructure.dataSources);
    const pages = this.mapLayoutModel(localizedStructure);
    const elementModels = this.mapToModel(localizedStructure.elements, localizedStructure.pages);
    this.localizationService.applyTranslationsToModels(
      localizedStructure,
      this.structureService.flatModelMap as Record<string, unknown>,
    );
    queueMicrotask(() => {
      this.applyInitialData();
      this.applyDependencies();
      this.applyExpressions();
    });
    const sructureModel = new StructureModel({
      schemaVersion: localizedStructure.schemaVersion ?? CURRENT_SCHEMA_VERSION,
      header: localizedStructure.header ? new HeaderModel(localizedStructure.header) : undefined,
      pages,
      elements: elementModels,
      settings: new SettingsModel(localizedStructure.settings),
      dataSources: dataSources,
      localization: localizedStructure.localization,
    });
    this.structureService.setPreviewStructure(sructureModel);
  }

  mapDataSourceModel(dataSources: IDataSource[] | undefined): DataSourceModel[] {
    const modelDataSources: DataSourceModel[] = [];
    dataSources?.forEach((source) => {
      modelDataSources.push(new DataSourceModel(source));
    });
    return modelDataSources;
  }

  mapLayoutModel(structure: IStructure): PageModel[] {
    return structure.pages.map(
      (page, pageIndex) =>
        new PageModel({
          // Page level interaction state has to survive the round trip, otherwise a page
          // marked read only in the JSON silently comes back editable on every load.
          ...page,
          name: page.name,
          rows: page.rows.map((row, rowIndex) => this.mapRow(row, rowIndex)),
        }),
    );
  }

  mapRow(row: any, parentIndex: number): RowModel {
    return new RowModel({
      parentIndex,
      columns: (Array.isArray(row?.columns) ? row.columns : []).map((column: any, columnIndex: number) =>
        this.mapColumn(column, columnIndex),
      ),
    });
  }

  mapColumn(column: any, parentIndex: number): ColumnModel {
    const tabRows =
      column.tabRows && typeof column.tabRows === 'object'
        ? Object.keys(column.tabRows).reduce(
            (accumulator: Record<string, RowModel[]>, tabKey: string) => {
              const rows = Array.isArray(column.tabRows[tabKey]) ? column.tabRows[tabKey] : [];
              accumulator[tabKey] = rows.map((row: any, rowIndex: number) =>
                this.mapRow(row, rowIndex),
              );
              return accumulator;
            },
            {},
          )
        : undefined;
    return new ColumnModel({
      elementRef: column.elementRef,
      parentIndex,
      rows: column.rows
        ? column.rows.map((row: any, rowIndex: number) => this.mapRow(row, rowIndex))
        : [],
      tabRows,
    });
  }

  getDataSource(name: string): DataSourceModel | undefined {
    return this.structureService.structure?.dataSources?.find((src) => src.name === name);
  }

  /**
   * Builds one model per element. Children of a dynamic or object panel live in that
   * panel's `template` and get their models from it, under the panel's data path.
   */
  mapToModel(
    elements: Record<string, any>,
    // Kept for callers that still pass the pages; the data paths no longer depend on layout.
    _pages?: IStructure['pages'],
  ): Record<string, ElementBaseModel> {
    const modelElements: Record<string, ElementBaseModel> = {};
    Object.keys(elements).forEach((key) => {
      const raw = elements[key];
      const elementPath = key;
      const defaultValue = isTemplateContainerType(raw?.type)
        ? (raw.value ?? emptyTemplateContainerValue(raw?.type))
        : raw?.type === 'dynamicTable'
          ? (raw.value ?? [])
          : null;
      const mainInstance = this.modelService.createModel(raw.type, {
        ...raw,
        dataPath: elementPath,
        // Where the element is in the schema, which stays flat whatever its data path.
        schemaPath: key,
        dependsOn: [],
        errors: [],
        value: defaultValue,
      });
      this.structureService.flatModelMap[elementPath] = mainInstance;
      if (isTemplateContainerType(raw.type) && raw.template && typeof raw.template === 'object') {
        this.convertTemplateToModels(raw.template, mainInstance, elementPath, elementPath);
      }
      if (raw.type === 'dynamicTable' && raw.columns && Array.isArray(raw.columns)) {
        this.convertColumnsToModels(raw.columns, mainInstance, elementPath);
      }
      modelElements[key] = mainInstance;
    });
    return modelElements;
  }

  convertTemplateToModels(
    templateObj: any,
    parentInstance: any,
    parentPath: string,
    templateElementParentDataPath?: string,
  ): void {
    Object.keys(templateObj).forEach((key) => {
      const raw = templateObj[key];
      const elementName = raw?.name ?? key;
      const dataPath = `${templateRowPath(parentPath, 0, parentInstance?.type)}.${elementName}`;
      const schemaPath = `${parentPath}.template.${key}`;
      const defaultValue = isTemplateContainerType(raw?.type)
        ? (raw.value ?? emptyTemplateContainerValue(raw?.type))
        : raw?.type === 'dynamicTable'
          ? (raw.value ?? [])
          : null;
      const instance = this.modelService.createModel(raw.type, {
        ...raw,
        dataPath,
        schemaPath,
        dependsOn: [],
        errors: [],
        parentElement: parentInstance,
        value: defaultValue,
        isTemplateElement: true,
        templateElementParentDataPath: templateElementParentDataPath,
      });
      this.structureService.flatModelMap[dataPath] = instance;
      templateObj[key] = instance;
      if (raw.template) {
        this.convertTemplateToModels(
          raw.template,
          instance,
          dataPath,
          templateElementParentDataPath ?? parentPath,
        );
      }
      if (raw.columns) {
        this.convertColumnsToModels(
          raw.columns,
          instance,
          dataPath,
          true,
          templateElementParentDataPath ?? parentPath,
        );
      }
    });
  }

  convertColumnsToModels(
    columns: IBaseElement[],
    parentInstance: any,
    parentPath: string,
    isTemplateElement?: boolean,
    templateElementParentDataPath?: string,
  ): void {
    columns.forEach((column, index) => {
      const raw: any = column as any;
      const elementName = raw?.name ?? `column${index + 1}`;
      const dataPath = `${parentPath}[0].${elementName}`;
      const schemaPath = `${parentPath}.columns[${index}]`;
      const defaultValue = isTemplateContainerType(raw?.type)
        ? (raw.value ?? emptyTemplateContainerValue(raw?.type))
        : raw?.type === 'dynamicTable'
          ? (raw.value ?? [])
          : null;
      const instance = this.modelService.createModel(column.type, {
        ...column,
        dataPath,
        schemaPath,
        index: 0,
        dependsOn: [],
        errors: [],
        parentElement: parentInstance,
        value: defaultValue,
        isTemplateElement: isTemplateElement,
        templateElementParentDataPath: templateElementParentDataPath,
      });
      this.structureService.flatModelMap[dataPath] = instance;
      columns[index] = instance as any;
      if (raw?.template) {
        this.convertTemplateToModels(
          raw.template,
          instance,
          dataPath,
          templateElementParentDataPath ?? parentPath,
        );
      }
      if (raw?.columns) {
        this.convertColumnsToModels(
          raw.columns,
          instance,
          dataPath,
          true,
          templateElementParentDataPath ?? parentPath,
        );
      }
    });
  }

  applyExpressions(): void {
    void this.expressionService.evaluateAllExpressionsInDependencyOrder();
  }

  applyDependencies(): void {
    Object.values(this.structureService.flatModelMap).forEach((element) => {
      this.applyPendingDependencies(element);
      this.expressionService.expressionKeys.forEach((key) => {
        if (element[key]) {
          const dependencies = this.expressionService.extractDependenciesFromExpression(
            element[key],
            element,
          );
          dependencies.forEach((dataPath: string) => {
            this.registerDependencyOnPath(dataPath, element.dataPath, key);
          });
        }
      });
    });
  }

  applyElementDependencies(element: any): void {
    this.applyPendingDependencies(element);
    this.expressionService.expressionKeys.forEach((key) => {
      if (element[key]) {
        const dependencies = this.expressionService.extractDependenciesFromExpression(
          element[key],
          element,
        );
        dependencies.forEach((dataPath: string) => {
          this.registerDependencyOnPath(dataPath, element.dataPath, key);
        });
      }
    });
  }

  /**
   * Dependencies on a path whose model does not exist yet, kept until it does. A repeater
   * builds a row's models one by one in template order, so `groupTotal` reading
   * `{panel.packages}` registered before the row's `packages` panel existed, the edge
   * was dropped, and the total never ran again when the lines below it were computed:
   * every group but the first submitted 0. Kept per model map; a new map starts empty.
   */
  private pendingDependencies = new Map<string, { dependentPath: string; expressionKey: string }[]>();

  private pendingDependenciesMap: Record<string, unknown> | null = null;

  private registerDependencyOnPath(
    dataPath: string,
    dependentPath: string,
    expressionKey: string,
  ): void {
    const source = this.structureService.flatModelMap[dataPath];
    if (source) {
      this.registerDependency(source, dependentPath, expressionKey);
      return;
    }
    const sourcePath = String(dataPath ?? '').trim();
    const normalizedDependentPath = String(dependentPath ?? '').trim();
    if (!sourcePath || !normalizedDependentPath) {
      return;
    }
    const pending = this.pendingDependenciesFor(sourcePath);
    if (
      !pending.some(
        (entry) =>
          entry.dependentPath === normalizedDependentPath && entry.expressionKey === expressionKey,
      )
    ) {
      pending.push({ dependentPath: normalizedDependentPath, expressionKey });
    }
  }

  private pendingDependenciesFor(
    sourcePath: string,
  ): { dependentPath: string; expressionKey: string }[] {
    if (this.pendingDependenciesMap !== this.structureService.flatModelMap) {
      this.pendingDependenciesMap = this.structureService.flatModelMap;
      this.pendingDependencies = new Map();
    }
    let pending = this.pendingDependencies.get(sourcePath);
    if (!pending) {
      pending = [];
      this.pendingDependencies.set(sourcePath, pending);
    }
    return pending;
  }

  private applyPendingDependencies(element: ElementBaseModel | null | undefined): void {
    const sourcePath = String(element?.dataPath ?? '').trim();
    if (
      !sourcePath ||
      this.pendingDependenciesMap !== this.structureService.flatModelMap ||
      this.structureService.flatModelMap[sourcePath] !== element
    ) {
      return;
    }
    const pending = this.pendingDependencies.get(sourcePath);
    if (!pending) {
      return;
    }
    this.pendingDependencies.delete(sourcePath);
    pending.forEach(({ dependentPath, expressionKey }) =>
      this.registerDependency(element as ElementBaseModel, dependentPath, expressionKey),
    );
  }

  private registerDependency(
    element: ElementBaseModel,
    dependentPath: string,
    expressionKey?: string,
  ): void {
    if (!element || !dependentPath) return;
    const sourcePath = String(element.dataPath ?? '').trim();
    const normalizedDependentPath = String(dependentPath ?? '').trim();
    if (!sourcePath || !normalizedDependentPath) {
      return;
    }
    const isSelfReference = sourcePath === normalizedDependentPath;
    // State-only conditions (disableIf/visibleIf/requireIf/readonlyIf) can safely reference the
    // element's own value: they only flip disabled/hidden/required flags, never the value itself,
    // so a self-dependency edge cannot create a mutation loop. Value-writing keys (resetIf,
    // expression) keep the cycle guard since they could otherwise recurse indefinitely.
    const allowSelfReference =
      isSelfReference && !!expressionKey && this.selfReferenceSafeExpressionKeys.has(expressionKey);
    if (isSelfReference && !allowSelfReference) {
      this.warnDependencyCycle(sourcePath, normalizedDependentPath, 'Skipping self dependency.');
      return;
    }
    if (!allowSelfReference && this.createsDependencyCycle(sourcePath, normalizedDependentPath)) {
      this.warnDependencyCycle(
        sourcePath,
        normalizedDependentPath,
        'Skipping cyclic dependency registration.',
      );
      return;
    }
    if (!Array.isArray(element.dependsOn)) {
      element.dependsOn = [];
    }
    if (!element.dependsOn.includes(normalizedDependentPath)) {
      element.dependsOn.push(normalizedDependentPath);
    }
  }

  private createsDependencyCycle(sourcePath: string, dependentPath: string): boolean {
    return this.canReachDependent(dependentPath, sourcePath, new Set<string>());
  }

  private canReachDependent(
    currentPath: string,
    targetPath: string,
    visited: Set<string>,
  ): boolean {
    const normalizedCurrentPath = String(currentPath ?? '').trim();
    const normalizedTargetPath = String(targetPath ?? '').trim();
    if (!normalizedCurrentPath || !normalizedTargetPath) {
      return false;
    }
    if (normalizedCurrentPath === normalizedTargetPath) {
      return true;
    }
    if (visited.has(normalizedCurrentPath)) {
      return false;
    }
    visited.add(normalizedCurrentPath);
    const currentElement = this.structureService.flatModelMap[normalizedCurrentPath] as
      | ElementBaseModel
      | undefined;
    const dependents = Array.isArray(currentElement?.dependsOn) ? currentElement.dependsOn : [];
    return dependents.some((nextPath) =>
      this.canReachDependent(String(nextPath ?? '').trim(), normalizedTargetPath, visited),
    );
  }

  private warnDependencyCycle(sourcePath: string, dependentPath: string, reason: string): void {
    const warningKey = `${sourcePath}->${dependentPath}:${reason}`;
    if (this.warnedDependencyCycles.has(warningKey)) {
      return;
    }
    this.warnedDependencyCycles.add(warningKey);
    if (!this.shouldLogExpressionDependencyDiagnostics()) {
      return;
    }
    console.debug(`[NgxViewBuilder][Expression] ${reason}`, {
      sourcePath,
      dependentPath,
    });
  }

  private shouldLogExpressionDependencyDiagnostics(): boolean {
    if (typeof localStorage === 'undefined') {
      return false;
    }

    try {
      return localStorage.getItem('ngxViewBuilder.debugExpressions') === 'true';
    } catch {
      return false;
    }
  }

  applyInitialData(): void {
    // Thousands of defaults on a large form: one copy of the data for all of them.
    this.dataService.beginWriteBatch();
    try {
      this.applyInitialDataValues();
    } finally {
      this.dataService.endWriteBatch();
    }
    // element.value above is a direct assignment, not routed through dataService.onValueChanged
    // several elements (datepicker, select, etc.) only refresh their cached display on that event
    // or this one, so without firing it they keep showing a stale value after a full rebuild
    // (e.g. a language switch) even though the restored value itself is correct.
    this.eventService.afterPropertyChanged.fire({ payload: null });
  }

  private applyInitialDataValues(): void {
    const data = this.dataService.getData();
    Object.values(this.structureService.flatModelMap).forEach((element) => {
      const dataPath = String(element.dataPath ?? '').trim();
      const hasValueInData = this.hasDataValue(data, dataPath);
      const dataValue = this.dataService.getValue(dataPath);
      const hasMeaningfulDataValue =
        hasValueInData && this.hasMeaningfulInitialDataValue(dataValue);
      const elementValue = hasMeaningfulDataValue
        ? dataValue
        : this.resolveDefaultElementValue(element as Record<string, unknown>);

      element.value = cloneValue(elementValue);

      if (!hasMeaningfulDataValue && elementValue !== undefined && dataPath) {
        void this.dataService.setValue(dataPath, cloneValue(elementValue));
      }

      if (element.type === 'dynamicPanel' && element.template && Array.isArray(elementValue)) {
        elementValue.forEach((item, index) => {
          const indexedDataPath = `${dataPath}[${index}]`;
          const rowItem = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          Object.keys(element.template).forEach((key) => {
            const rawTemplateChild = element.template[key];
            const childDataPath = `${indexedDataPath}.${key}`;
            const childSchemaPath = `${element.schemaPath}.template.${key}`;
            const childRawValue = rowItem[key];
            const childHasValue =
              Object.prototype.hasOwnProperty.call(rowItem, key) &&
              this.hasMeaningfulInitialDataValue(childRawValue);
            const childValue = childHasValue
              ? childRawValue
              : this.resolveDefaultElementValue(rawTemplateChild as Record<string, unknown>);
            const childInstance = this.modelService.createModel(rawTemplateChild.type, {
              ...rawTemplateChild,
              dataPath: childDataPath,
              schemaPath: childSchemaPath,
              dependsOn: [],
              index: index,
              parentElement: element,
              value: cloneValue(childValue),
            });
            this.structureService.flatModelMap[childDataPath] = childInstance;
          });
        });
      } else if (
        element.type === 'dynamicTable' &&
        element?.columns &&
        Array.isArray(elementValue)
      ) {
        elementValue.forEach((item, index) => {
          const indexedDataPath = `${dataPath}[${index}]`;
          const rowItem = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          element.columns.forEach((column: IBaseElement, i: number) => {
            const name = column.name;
            const childDataPath = `${indexedDataPath}.${name}`;
            const childSchemaPath = `${element.schemaPath}.columns[${i}]`;
            const childRawValue = rowItem[name];
            const childHasValue =
              Object.prototype.hasOwnProperty.call(rowItem, name) &&
              this.hasMeaningfulInitialDataValue(childRawValue);
            const childValue = childHasValue
              ? childRawValue
              : this.resolveDefaultElementValue(column as Record<string, unknown>);
            const childInstance = this.modelService.createModel(column.type, {
              ...column,
              dataPath: childDataPath,
              schemaPath: childSchemaPath,
              dependsOn: [],
              index: index,
              parentElement: element,
              value: cloneValue(childValue),
            });
            this.structureService.flatModelMap[childDataPath] = childInstance;
          });
        });
      }
    });
  }

  private hasDataValue(data: Record<string, unknown>, dataPath: string): boolean {
    if (!dataPath) {
      return false;
    }
    if (has(data, dataPath)) {
      return true;
    }
    return Object.prototype.hasOwnProperty.call(data, dataPath);
  }

  private hasMeaningfulInitialDataValue(value: unknown): boolean {
    if (value === null || value === undefined) {
      return false;
    }
    if (typeof value === 'string') {
      return value.trim().length > 0;
    }
    return true;
  }

  private resolveDefaultElementValue(element: Record<string, unknown>): unknown {
    if (!element || typeof element !== 'object') {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(element, 'defaultValue')) {
      return undefined;
    }
    const rawDefaultValue = cloneValue(element['defaultValue']);
    if (!this.shouldEvaluateDefaultExpression(rawDefaultValue)) {
      return rawDefaultValue;
    }
    const expression = this.normalizeDefaultExpression(String(rawDefaultValue ?? ''));
    if (!expression) {
      return rawDefaultValue;
    }
    const evaluatedValue = this.expressionService.evaluateInlineExpression(
      expression,
      element as unknown as ElementBaseModel,
    );
    if (evaluatedValue === undefined) {
      return rawDefaultValue;
    }
    return cloneValue(evaluatedValue);
  }

  private shouldEvaluateDefaultExpression(value: unknown): boolean {
    if (typeof value !== 'string') {
      return false;
    }
    const normalized = value.trim();
    if (!normalized) {
      return false;
    }
    if (normalized.startsWith('=')) {
      return true;
    }
    return normalized.includes('{') && normalized.includes('}');
  }

  private normalizeDefaultExpression(value: string): string {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return '';
    }
    if (normalized.startsWith('=')) {
      return normalized.slice(1).trim();
    }
    return normalized;
  }

  toObject(structure: StructureModel): IStructure {
    const runtimeIgnoredKeys = new Set<string>([
      'dataService',
      'onValueChanging',
      'onValueChanged',
      'onDataMutated',
      'onClearValue',
      'afterDataSourceLoad',
      'onDataSourceChanged',
      // Numbering context the runtime hangs on a model; never part of the view.
      NVB_TEXT_CONTEXT_KEY,
    ]);
    // `dataSource.source` is the resolved data source model the runtime hangs on an
    // element's mapping. A `source` that is text is authored: a variable's route path
    // or data source name, which the export used to drop along with it.
    const isRuntimeSourceModel = (key: string, value: unknown): boolean =>
      key === 'source' && value !== null && typeof value === 'object';
    const clean = (obj: any, seen = new WeakSet()): any => {
      if (obj === null || obj === undefined) return undefined;
      if (typeof obj === 'function') return undefined;
      if (typeof obj === 'string') {
        return obj.trim().length > 0 ? obj : undefined;
      }
      if (typeof obj === 'object') {
        if (seen.has(obj)) return undefined;
        seen.add(obj);
      }
      if (Array.isArray(obj)) {
        const cleanedArray = obj.map((item) => clean(item, seen)).filter((v) => v !== undefined);
        return cleanedArray.length > 0 ? cleanedArray : undefined;
      }
      if (typeof obj === 'object') {
        const ignored = getIgnoredKeys(obj);
        const result: any = {};
        Object.keys(obj).forEach((key) => {
          const rawValue = obj[key];
          if (
            ignored.includes(key) ||
            runtimeIgnoredKeys.has(key) ||
            isRuntimeSourceModel(key, rawValue) ||
            (key === 'listeners' && Array.isArray(rawValue))
          ) {
            return;
          }
          const value = clean(rawValue, seen);
          if (value !== undefined) result[key] = value;
        });
        return Object.keys(result).length > 0 ? result : undefined;
      }
      return obj;
    };
    // Element properties are omitted from the export when they still equal the type's
    // default (declared as field initialisers on the model classes). The runtime
    // re-applies those same defaults through createModel on load, so a slimmed element
    // reconstructs identically  as long as the code default is unchanged. Only values
    // the author actually changed away from the default are written out.
    const defaultBagCache = new Map<string, Record<string, unknown> | null>();
    const buildDefaultBag = (type: string): Record<string, unknown> | null => {
      const normalizedType = String(type ?? '').trim();
      if (!normalizedType) {
        return null;
      }
      if (defaultBagCache.has(normalizedType)) {
        return defaultBagCache.get(normalizedType) ?? null;
      }
      let bag: Record<string, unknown> | null = null;
      try {
        // Built-in defaults only: host defaults from `api.defaults()` must NOT be
        // diffed away, otherwise the exported structure would silently depend on
        // the host configuration that happened to be active while editing.
        const defaultInstance = this.modelService.createModel(normalizedType, {}, {
          skipTypeDefaults: true,
        }) as Record<string, unknown>;
        const ignored = new Set(getIgnoredKeys(defaultInstance));
        bag = {};
        Object.keys(defaultInstance).forEach((key) => {
          if (ignored.has(key) || runtimeIgnoredKeys.has(key)) {
            return;
          }
          bag![key] = defaultInstance[key];
        });
      } catch {
        bag = null;
      }
      defaultBagCache.set(normalizedType, bag);
      return bag;
    };

    const IDENTITY_KEYS = new Set(['name', 'type']);
    const CHILD_ELEMENT_KEYS = new Set(['template', 'columns']);

    const cleanElement = (element: any): any => {
      if (!element || typeof element !== 'object' || Array.isArray(element)) {
        return clean(element);
      }
      const type = String(element.type ?? '').trim();
      const defaults = type ? buildDefaultBag(type) : null;
      if (!defaults) {
        // No defaults to diff against (unknown type / build failure)  keep everything.
        return clean(element);
      }
      const seen = new WeakSet();
      const ignored = getIgnoredKeys(element);
      const result: any = {};
      Object.keys(element).forEach((key) => {
        const rawValue = element[key];
        if (
          ignored.includes(key) ||
          runtimeIgnoredKeys.has(key) ||
          isRuntimeSourceModel(key, rawValue) ||
          (key === 'listeners' && Array.isArray(rawValue))
        ) {
          return;
        }
        if (CHILD_ELEMENT_KEYS.has(key) && rawValue && typeof rawValue === 'object') {
          if (Array.isArray(rawValue)) {
            const cleanedArray = rawValue
              .map((child) => cleanElement(child))
              .filter((child) => child !== undefined);
            if (cleanedArray.length > 0) {
              result[key] = cleanedArray;
            }
          } else {
            const cleanedChildren: any = {};
            Object.keys(rawValue).forEach((childKey) => {
              const cleanedChild = cleanElement(rawValue[childKey]);
              if (cleanedChild !== undefined) {
                cleanedChildren[childKey] = cleanedChild;
              }
            });
            if (Object.keys(cleanedChildren).length > 0) {
              result[key] = cleanedChildren;
            }
          }
          return;
        }
        const cleanedValue = clean(rawValue, seen);
        if (cleanedValue === undefined) {
          return;
        }
        if (!IDENTITY_KEYS.has(key) && key in defaults && isEqual(rawValue, defaults[key])) {
          return;
        }
        result[key] = cleanedValue;
      });
      return Object.keys(result).length > 0 ? result : undefined;
    };

    const processColumn = (column: ColumnModel): any => {
      if (!column) return undefined;
      const result: any = {
        elementRef: column.elementRef,
      };
      if (column.rows && Array.isArray(column.rows) && column.rows.length > 0) {
        result.rows = column.rows.map(processRow).filter((r) => r !== undefined);
      }
      if (column.tabRows && typeof column.tabRows === 'object') {
        const serializedTabRows = Object.keys(column.tabRows).reduce(
          (accumulator: Record<string, unknown>, tabKey: string) => {
            const rows = Array.isArray(column.tabRows?.[tabKey]) ? column.tabRows[tabKey] : [];
            const processedRows = rows.map(processRow).filter((row) => row !== undefined);
            if (processedRows.length > 0) {
              accumulator[tabKey] = processedRows;
            }
            return accumulator;
          },
          {},
        );
        if (Object.keys(serializedTabRows).length > 0) {
          result.tabRows = serializedTabRows;
        }
      }
      return result;
    };
    const processRow = (row: RowModel): any => {
      if (!row || !row.columns || !Array.isArray(row.columns)) {
        return undefined;
      }
      const processedColumns = row.columns.map(processColumn).filter((c) => c !== undefined);
      if (processedColumns.length === 0) {
        return undefined;
      }
      return {
        columns: processedColumns,
      };
    };
    const jsonObject: any = {};
    // Stamped unconditionally: whatever the loaded view declared, the builder writes
    // today's format on export. Deriving it from the model instead would silently drop
    // the version whenever the model was built without one.
    jsonObject.schemaVersion = CURRENT_SCHEMA_VERSION;
    if (structure.settings) {
      jsonObject.settings = clean(
        pruneStructureSettings(structure.settings as Record<string, unknown>),
      );
    }
    if (structure.header) {
      jsonObject.header = clean(structure.header);
    }
    if (structure.pages && Array.isArray(structure.pages) && structure.pages.length > 0) {
      jsonObject.pages = structure.pages
        .map((page: PageModel) => {
          if (!page || !String(page.name ?? '').trim()) {
            return undefined;
          }
          // A page the author added but has not filled yet still has to survive the
          // round trip - dropping row-less pages here made new pages vanish on reload.
          const processedRows = Array.isArray(page.rows)
            ? page.rows.map(processRow).filter((r) => r !== undefined)
            : [];
          // Carry the rest of the page across too, so `status`, `disabled` and `readOnly`
          // survive the export the same way they now survive the import.
          const { rows: _rows, name: _name, ...pageRest } = page as unknown as Record<string, unknown>;
          return {
            ...((clean(pageRest) as Record<string, unknown> | undefined) ?? {}),
            name: page.name,
            rows: processedRows,
          };
        })
        .filter((p) => p !== undefined);
    }
    if (structure.elements) {
      const cleanedElements: any = {};
      Object.keys(structure.elements).forEach((elementKey) => {
        const cleanedElement = cleanElement((structure.elements as any)[elementKey]);
        if (cleanedElement !== undefined) {
          cleanedElements[elementKey] = cleanedElement;
        }
      });
      jsonObject.elements = Object.keys(cleanedElements).length > 0 ? cleanedElements : undefined;
    }
    if (
      structure.dataSources &&
      Array.isArray(structure.dataSources) &&
      structure.dataSources.length > 0
    ) {
      jsonObject.dataSources = clean(structure.dataSources);
    }
    if (structure.localization) {
      jsonObject.localization = clean(structure.localization);
    }
    this.prepareTemplatesForExport(jsonObject, structure as unknown as IStructure);
    return jsonObject as IStructure;
  }
  toJson(structure: StructureModel): string {
    return JSON.stringify(this.toObject(structure), null, 2);
  }

  private prepareTemplatesForExport(
    structure: Record<string, unknown>,
    sourceStructure?: IStructure | null,
  ): void {
    const settings = structure['settings'];
    if (!settings || typeof settings !== 'object') {
      return;
    }

    // The library comes from the structure being exported. The builder edits its own
    // copy while the runtime structure stays empty, so reading that one exported a
    // template as it was in local storage, before the last Save.
    const currentStructure =
      sourceStructure ??
      this.structureService.getStructure() ??
      this.structureService.getPreviewStructure();
    const availableTemplates = this.templateEngineService.getTemplates(currentStructure);
    const templateRegistry = new Map<string, ITemplateDefinition>();

    availableTemplates.forEach((template) => {
      const name = String(template?.name ?? '').trim();
      if (!name) {
        return;
      }
      templateRegistry.set(name, {
        ...template,
        name,
        content: String(template?.content ?? ''),
      });
    });

    const collected = new Map<string, ITemplateDefinition>();
    const modifiedTemplateNames = new Map<string, string>();

    this.collectExportTemplatesFromNode(
      structure['elements'],
      templateRegistry,
      collected,
      modifiedTemplateNames,
      'elements',
    );

    const nextTemplates = Array.from(collected.values()).sort((left, right) =>
      String(left?.name ?? '').localeCompare(String(right?.name ?? '')),
    );

    const targetSettings = settings as Record<string, unknown>;
    if (nextTemplates.length === 0) {
      delete targetSettings['templates'];
      return;
    }

    targetSettings['templates'] = nextTemplates;
  }

  private collectExportTemplatesFromNode(
    value: unknown,
    templateRegistry: Map<string, ITemplateDefinition>,
    collected: Map<string, ITemplateDefinition>,
    modifiedTemplateNames: Map<string, string>,
    path: string,
  ): void {
    if (!value || typeof value !== 'object') {
      return;
    }

    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        this.collectExportTemplatesFromNode(
          item,
          templateRegistry,
          collected,
          modifiedTemplateNames,
          `${path}[${index}]`,
        );
      });
      return;
    }

    const target = value as Record<string, unknown>;

    Object.keys(target).forEach((key) => {
      if (this.isTemplateReferenceKey(key)) {
        this.collectExportTemplateReference(
          target,
          key,
          templateRegistry,
          collected,
          modifiedTemplateNames,
          path,
        );
      }
    });

    Object.entries(target).forEach(([key, child]) => {
      if (key === 'templates') {
        return;
      }

      this.collectExportTemplatesFromNode(
        child,
        templateRegistry,
        collected,
        modifiedTemplateNames,
        `${path}.${key}`,
      );
    });
  }

  private collectExportTemplateReference(
    target: Record<string, unknown>,
    key: string,
    templateRegistry: Map<string, ITemplateDefinition>,
    collected: Map<string, ITemplateDefinition>,
    modifiedTemplateNames: Map<string, string>,
    path: string,
  ): void {
    const templateName = String(target[key] ?? '').trim();
    if (!templateName) {
      return;
    }

    const fallbackKey = this.resolveTemplateFallbackKey(key);
    const fallbackMarkup =
      fallbackKey && typeof target[fallbackKey] === 'string'
        ? String(target[fallbackKey] ?? '')
        : '';
    const normalizedFallbackMarkup = fallbackMarkup.trim();
    const baseTemplate = templateRegistry.get(templateName) ?? null;
    const baseMarkup = baseTemplate ? this.composeTemplateMarkup(baseTemplate) : '';
    const normalizedBaseMarkup = baseMarkup.trim();

    if (normalizedFallbackMarkup && normalizedFallbackMarkup !== normalizedBaseMarkup) {
      const signature = `${templateName}::${normalizedFallbackMarkup}`;
      const exportName =
        modifiedTemplateNames.get(signature) ??
        this.buildModifiedTemplateName(templateName, normalizedFallbackMarkup, path, collected);

      modifiedTemplateNames.set(signature, exportName);
      collected.set(exportName, {
        ...(baseTemplate ?? { content: '' }),
        name: exportName,
        css: undefined,
        content: fallbackMarkup,
      });
      target[key] = exportName;
      if (fallbackKey) {
        delete target[fallbackKey];
      }
      return;
    }

    if (baseTemplate) {
      collected.set(templateName, {
        ...baseTemplate,
        name: templateName,
        content: String(baseTemplate.content ?? ''),
      });
      if (fallbackKey) {
        delete target[fallbackKey];
      }
      return;
    }

    if (normalizedFallbackMarkup) {
      collected.set(templateName, {
        name: templateName,
        css: undefined,
        content: fallbackMarkup,
      });
      if (fallbackKey) {
        delete target[fallbackKey];
      }
    }
  }

  private isTemplateReferenceKey(key: string): boolean {
    const normalizedKey = String(key ?? '').trim();
    return normalizedKey === 'templateName' || normalizedKey.endsWith('TemplateName');
  }

  private resolveTemplateFallbackKey(key: string): string | null {
    const normalizedKey = String(key ?? '').trim();
    if (!normalizedKey) {
      return null;
    }
    if (normalizedKey === 'templateName') {
      return 'template';
    }
    if (normalizedKey.endsWith('TemplateName')) {
      return normalizedKey.slice(0, -4);
    }
    return null;
  }

  private composeTemplateMarkup(template: { content?: string; css?: string }): string {
    const content = String(template?.content ?? '');
    const css = String(template?.css ?? '').trim();
    if (!css) {
      return content;
    }
    return `<style>${css}</style>\n${content}`;
  }

  private buildModifiedTemplateName(
    baseName: string,
    content: string,
    path: string,
    collected: Map<string, ITemplateDefinition>,
  ): string {
    const normalizedBaseName = String(baseName ?? '').trim() || 'template';
    const normalizedPath = String(path ?? '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
    const hash = this.hashText(content);
    let candidate = `${normalizedBaseName}__${normalizedPath || 'custom'}__${hash}`;
    let suffix = 2;

    while (collected.has(candidate)) {
      candidate = `${normalizedBaseName}__${normalizedPath || 'custom'}__${hash}_${suffix}`;
      suffix += 1;
    }

    return candidate;
  }

  private hashText(value: string): string {
    let hash = 0;
    const source = String(value ?? '');
    for (let index = 0; index < source.length; index += 1) {
      hash = (hash * 31 + source.charCodeAt(index)) >>> 0;
    }
    return hash.toString(36);
  }
}
