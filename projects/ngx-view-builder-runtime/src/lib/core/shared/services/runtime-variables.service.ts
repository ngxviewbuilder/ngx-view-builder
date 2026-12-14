import { Injectable, inject, signal } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { get, isEqual } from 'lodash-es';
import { filter, firstValueFrom, Subscription } from 'rxjs';
import {
  IRuntimeVariableDefinition,
  RuntimeVariableSourceType,
} from '../interfaces/structure.interface';
import { IValueChangedEvent, IValueMutationEvent } from '../interfaces/event.interface';
import { DataService } from './data.service';
import { DataSourceService } from './data-source.service';
import { StateService } from './state.service';
import { StructureService } from './structure.service';
import { ExpressionService } from './expression.service';
import { IRuntimeRouteVariables } from './runtime-variables.types';
import { cloneRecord, cloneValue } from '../utils/value-utils';

export type { IRuntimeRouteVariables } from './runtime-variables.types';

@Injectable({
  providedIn: 'root',
})
export class RuntimeVariablesService {
  private router = inject(Router, { optional: true });

  private dataService = inject(DataService);

  private dataSourceService = inject(DataSourceService);

  private structureService = inject(StructureService);

  private expressionService = inject(ExpressionService);

  private routeVariables = signal<IRuntimeRouteVariables>(this.createEmptyVariables());

  private variableMappings = signal<IRuntimeVariableDefinition[]>([]);

  private externalVariables = signal<Record<string, unknown>>({});

  private projectedDataPaths = new Set<string>();

  private refreshVersion = 0;

  private syncStarted = false;

  private navigationSubscription: Subscription | null = null;

  private valueChangedHandler: ((event: IValueChangedEvent) => void) | null = null;

  private dataMutationHandler: ((event: IValueMutationEvent) => void) | null = null;

  private liveDataSourceSubscriptions = new Map<string, Subscription>();

  private liveDataSourceSubscriptionKeys = new Map<string, string>();

  startSync(): void {
    if (this.syncStarted) {
      this.refresh();
      return;
    }

    this.syncStarted = true;
    this.bindDataValueWatcher();
    this.bindDataMutationWatcher();
    this.refresh();

    if (!this.router) {
      return;
    }

    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.refresh();
      });
  }

  stopSync(): void {
    if (this.valueChangedHandler) {
      this.dataService.onValueChanged.remove(this.valueChangedHandler);
      this.valueChangedHandler = null;
    }
    if (this.dataMutationHandler) {
      this.dataService.onDataMutated.remove(this.dataMutationHandler);
      this.dataMutationHandler = null;
    }
    this.navigationSubscription?.unsubscribe();
    this.navigationSubscription = null;
    this.clearLiveDataSourceSubscriptions();
    // A refresh started before the stop is still awaiting its expressions and data
    // sources, and it finishes by writing `__variables` back. Bumping the version
    // makes those late writes bail out, so they cannot repopulate the data the host
    // clears right after this call.
    this.refreshVersion += 1;
    this.syncStarted = false;
  }

  /**
   * Drops everything a runtime session accumulated. Writers such as `sumValue` and
   * `pushValue` park their result in `__variables`, and that is session state, not
   * part of the view: leaving the runtime has to take it along, otherwise the next
   * session keeps adding onto the previous total.
   *
   * External variables survive - the host sets those through the API, so they belong
   * to the host's lifetime rather than to one runtime session.
   */
  resetState(): void {
    this.refreshVersion += 1;
    this.routeVariables.set(this.createEmptyVariables());
    const staleProjectedPaths = Array.from(this.projectedDataPaths);
    this.projectedDataPaths = new Set<string>();
    staleProjectedPaths.forEach((path) => {
      void this.dataService.deleteValue(path);
    });
    void this.dataService.deleteValue('__variables');
    void this.dataService.deleteValue('__route');
    void this.dataService.deleteValue('__external');
  }

  getRouteVariables(): IRuntimeRouteVariables {
    return this.routeVariables();
  }

  getExternalVariables(): Record<string, unknown> {
    return cloneRecord(this.externalVariables());
  }

  setMappings(mappings: IRuntimeVariableDefinition[] | null | undefined, refresh = true): void {
    this.variableMappings.set(this.normalizeMappings(mappings));
    if (refresh) {
      this.refresh();
    }
  }

  setExternalVariables(values: Record<string, unknown> | null | undefined, merge = true): void {
    const normalized = this.normalizeExternalVariables(values);
    if (merge) {
      this.externalVariables.set({
        ...this.externalVariables(),
        ...normalized,
      });
    } else {
      this.externalVariables.set(normalized);
    }
    this.refresh();
  }

  clearExternalVariables(): void {
    this.externalVariables.set({});
    this.refresh();
  }

  refresh(): void {
    void this.refreshInternal();
  }

  private async refreshInternal(): Promise<void> {
    const version = ++this.refreshVersion;
    const rootSnapshot = this.router?.routerState?.snapshot?.root ?? null;
    const nextRouteVariables = this.buildRouteVariables(rootSnapshot);
    const nextExternalVariables = cloneRecord(this.externalVariables());

    this.routeVariables.set(nextRouteVariables);
    void this.dataService.setValue('__route', nextRouteVariables);
    void this.dataService.setValue('__external', nextExternalVariables);

    if (version !== this.refreshVersion) {
      return;
    }

    const customVariables = await this.resolveCustomVariables(
      nextRouteVariables,
      nextExternalVariables,
    );

    if (version !== this.refreshVersion) {
      return;
    }

    // Values an action or setValue()/pushValue() parked in __variables are session state;
    // a refresh (every navigation, even a query string change) recomputes the defined
    // variables but must not drop those.
    const currentVariables = this.dataService.getValue('__variables');
    const sessionVariables =
      currentVariables && typeof currentVariables === 'object' && !Array.isArray(currentVariables)
        ? { ...(currentVariables as Record<string, unknown>) }
        : {};
    delete sessionVariables['route'];
    delete sessionVariables['external'];

    const definedCustomVariables = Object.fromEntries(
      Object.entries(customVariables).filter(
        ([name, value]) => value !== undefined || !(name in sessionVariables),
      ),
    );

    const variablesPayload: Record<string, unknown> = {
      ...sessionVariables,
      route: nextRouteVariables,
      external: nextExternalVariables,
      ...definedCustomVariables,
    };

    await this.dataService.setValue('__variables', variablesPayload);
    await this.syncProjectedVariables(customVariables);
    this.syncLiveDataSourceSubscriptions(
      nextRouteVariables,
      nextExternalVariables,
      customVariables,
    );
  }

  private bindDataValueWatcher(): void {
    if (this.valueChangedHandler) {
      return;
    }
    this.valueChangedHandler = (event: IValueChangedEvent) => {
      this.handleDataValueChanged(event);
    };
    this.dataService.onValueChanged.add(this.valueChangedHandler);
  }

  private bindDataMutationWatcher(): void {
    if (this.dataMutationHandler) {
      return;
    }
    this.dataMutationHandler = (event: IValueMutationEvent) => {
      this.handleDataMutation(event);
    };
    this.dataService.onDataMutated.add(this.dataMutationHandler);
  }

  private handleDataValueChanged(event: IValueChangedEvent): void {
    if (!this.syncStarted || !this.hasReactiveMappings()) {
      return;
    }
    const dataPath = String(event?.dataPath ?? '').trim();
    if (!this.shouldRefreshForDataPath(dataPath)) {
      return;
    }
    this.refresh();
  }

  private handleDataMutation(event: IValueMutationEvent): void {
    if (!this.syncStarted || !this.hasReactiveMappings()) {
      return;
    }
    const trigger = String(event?.trigger ?? '')
      .trim()
      .toLowerCase();
    const isProgrammaticTrigger = !trigger || trigger === 'programmatic' || trigger === 'load';
    if (!isProgrammaticTrigger || event?.sender) {
      return;
    }
    const dataPath = String(event?.dataPath ?? '').trim();
    if (!this.shouldRefreshForDataPath(dataPath)) {
      return;
    }
    this.refresh();
  }

  private shouldRefreshForDataPath(dataPath: string): boolean {
    const normalizedPath = this.normalizeWrappedPath(dataPath);
    if (!normalizedPath) {
      return false;
    }
    if (this.isReservedDataPath(normalizedPath) || this.isProjectedDataPath(normalizedPath)) {
      return false;
    }
    return (
      this.isPathReferencedByExpressionMappings(normalizedPath) ||
      this.isPathReferencedByDataSourceMappings(normalizedPath)
    );
  }

  private isPathReferencedByExpressionMappings(changedPath: string): boolean {
    return this.variableMappings().some((mapping) => {
      const sourceType = this.normalizeSourceType(
        mapping,
        String(mapping?.source ?? '').trim(),
        String(mapping?.expression ?? '').trim(),
      );
      if (sourceType !== 'expression') {
        return false;
      }
      const expressionText = String(mapping?.expression ?? mapping?.source ?? '').trim();
      const dependencies = this.extractExpressionDependencies(expressionText);
      if (dependencies.length === 0) {
        return false;
      }
      return dependencies.some((dependencyPath) => this.isPathMatch(dependencyPath, changedPath));
    });
  }

  private extractExpressionDependencies(expression: string): string[] {
    const normalizedExpression = this.normalizeExpression(expression);
    if (!normalizedExpression) {
      return [];
    }
    const dependencies = new Set<string>();
    this.collectExpressionDependenciesFromPattern(
      normalizedExpression,
      /\{([^}]+)\}/g,
      dependencies,
    );
    this.collectExpressionDependenciesFromPattern(
      normalizedExpression,
      /getVal\s*\(\s*["']([^"']+)["']\s*\)/g,
      dependencies,
    );
    return Array.from(dependencies);
  }

  private collectExpressionDependenciesFromPattern(
    expression: string,
    pattern: RegExp,
    dependencies: Set<string>,
  ): void {
    let match: RegExpExecArray | null = pattern.exec(expression);
    while (match) {
      const dependencyPath = this.normalizeExpressionDependencyToken(String(match[1] ?? ''));
      if (dependencyPath) {
        dependencies.add(dependencyPath);
      }
      match = pattern.exec(expression);
    }
    pattern.lastIndex = 0;
  }

  private normalizeExpressionDependencyToken(token: string): string {
    const normalizedToken = this.normalizeWrappedPath(token);
    if (!normalizedToken) {
      return '';
    }
    const lowerToken = normalizedToken.toLowerCase();
    if (
      lowerToken === 'route' ||
      lowerToken.startsWith('route.') ||
      lowerToken === '__route' ||
      lowerToken.startsWith('__route.') ||
      lowerToken === 'external' ||
      lowerToken.startsWith('external.') ||
      lowerToken === '__external' ||
      lowerToken.startsWith('__external.') ||
      lowerToken === 'vars' ||
      lowerToken.startsWith('vars.') ||
      lowerToken === 'variables' ||
      lowerToken.startsWith('variables.') ||
      lowerToken === '__variables' ||
      lowerToken.startsWith('__variables.')
    ) {
      return '';
    }
    return normalizedToken.replace(/^data\./, '');
  }

  private isPathMatch(watchedPath: string, changedPath: string): boolean {
    const watched = this.normalizeWrappedPath(watchedPath);
    const changed = this.normalizeWrappedPath(changedPath);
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

  private hasReactiveMappings(): boolean {
    return this.variableMappings().some((mapping) => {
      const sourceType = this.normalizeSourceType(
        mapping,
        String(mapping?.source ?? '').trim(),
        String(mapping?.expression ?? '').trim(),
      );
      if (sourceType === 'expression') {
        return true;
      }
      return (
        sourceType === 'dataSource' &&
        Boolean(mapping?.refreshOnChange) &&
        this.resolveDataSourceRefreshPaths(mapping).length > 0
      );
    });
  }

  private isPathReferencedByDataSourceMappings(changedPath: string): boolean {
    return this.variableMappings().some((mapping) => {
      const sourceType = this.normalizeSourceType(
        mapping,
        String(mapping?.source ?? '').trim(),
        String(mapping?.expression ?? '').trim(),
      );
      if (sourceType !== 'dataSource' || !Boolean(mapping?.refreshOnChange)) {
        return false;
      }
      const refreshPaths = this.resolveDataSourceRefreshPaths(mapping);
      if (refreshPaths.length === 0) {
        return false;
      }
      return refreshPaths.some((refreshPath) => this.isPathMatch(refreshPath, changedPath));
    });
  }

  private isReservedDataPath(dataPath: string): boolean {
    return (
      dataPath.startsWith('__route') ||
      dataPath.startsWith('__external') ||
      dataPath.startsWith('__variables')
    );
  }

  private isProjectedDataPath(dataPath: string): boolean {
    for (const projectedPath of this.projectedDataPaths) {
      if (
        dataPath === projectedPath ||
        dataPath.startsWith(`${projectedPath}.`) ||
        dataPath.startsWith(`${projectedPath}[`)
      ) {
        return true;
      }
    }
    return false;
  }

  private buildRouteVariables(rootSnapshot: ActivatedRouteSnapshot | null): IRuntimeRouteVariables {
    if (!rootSnapshot) {
      return this.createEmptyVariables();
    }

    const params: Record<string, unknown> = {};
    const queryParams: Record<string, unknown> = {};
    const data: Record<string, unknown> = {};
    let fragment: string | null = null;
    let snapshot: ActivatedRouteSnapshot | null = rootSnapshot;

    while (snapshot) {
      if (snapshot.params && typeof snapshot.params === 'object') {
        Object.assign(params, snapshot.params);
      }
      if (snapshot.queryParams && typeof snapshot.queryParams === 'object') {
        Object.assign(queryParams, snapshot.queryParams);
      }
      if (snapshot.data && typeof snapshot.data === 'object') {
        Object.assign(data, snapshot.data);
      }
      if (fragment === null && typeof snapshot.fragment === 'string') {
        fragment = snapshot.fragment;
      }
      snapshot = snapshot.firstChild ?? null;
    }

    const id = params['id'] ?? queryParams['id'];

    return {
      url: String(this.router?.url ?? ''),
      id,
      params,
      queryParams,
      data,
      fragment,
      state: this.readNavigationState(),
    };
  }

  private createEmptyVariables(): IRuntimeRouteVariables {
    return {
      url: String(this.router?.url ?? ''),
      id: undefined,
      params: {},
      queryParams: {},
      data: {},
      fragment: null,
      state: {},
    };
  }

  /**
   * Reads the state the current navigation was given via Angular Router's
   * `NavigationExtras.state` (Angular mirrors it into `history.state`). Filters out
   * Angular's own `navigationId` bookkeeping key so only the caller's payload remains.
   */
  private readNavigationState(): Record<string, unknown> {
    if (typeof window === 'undefined' || !window.history) {
      return {};
    }
    const rawState = window.history.state as unknown;
    if (typeof rawState !== 'object' || rawState === null || Array.isArray(rawState)) {
      return {};
    }
    const { navigationId: _navigationId, ...state } = rawState as Record<string, unknown>;
    return state;
  }

  private normalizeMappings(
    mappings: IRuntimeVariableDefinition[] | null | undefined,
  ): IRuntimeVariableDefinition[] {
    if (!Array.isArray(mappings)) {
      return [];
    }

    return mappings
      .map((mapping) => {
        const name = String(mapping?.name ?? '').trim();
        if (!name) {
          return null;
        }

        const title = String(mapping?.title ?? '').trim();
        const source = String(mapping?.source ?? '').trim();
        const expression = String(mapping?.expression ?? '').trim();
        const sourceType = this.normalizeSourceType(mapping, source, expression);
        const includeInDataJson = Boolean(mapping?.includeInDataJson);
        const targetPath = String(mapping?.targetPath ?? '').trim();

        const normalized: IRuntimeVariableDefinition = {
          name,
          title,
          sourceType,
          includeInDataJson,
          targetPath,
          refreshOnChange: Boolean(mapping?.refreshOnChange),
          refreshPaths: this.normalizeRefreshPaths(mapping?.refreshPaths),
        };

        if (sourceType === 'route') {
          normalized.source = source || 'route.id';
        } else if (sourceType === 'external') {
          normalized.source = source || 'external';
        } else if (sourceType === 'expression') {
          normalized.expression = expression || source;
        } else if (sourceType === 'constant') {
          normalized.constantValue = cloneValue(mapping?.constantValue);
        } else if (sourceType === 'dataSource') {
          normalized.source = source || this.resolveDefaultDataSourceSource(name);
        }

        if (mapping?.fallbackValue !== undefined) {
          normalized.fallbackValue = cloneValue(mapping.fallbackValue);
        }

        return normalized;
      })
      .filter((mapping): mapping is IRuntimeVariableDefinition => mapping !== null);
  }

  private normalizeSourceType(
    mapping: IRuntimeVariableDefinition,
    source: string,
    expression: string,
  ): RuntimeVariableSourceType {
    const explicit = String(mapping?.sourceType ?? '')
      .trim()
      .toLowerCase();

    if (
      explicit === 'route' ||
      explicit === 'external' ||
      explicit === 'constant' ||
      explicit === 'expression' ||
      explicit === 'manual' ||
      explicit === 'datasource'
    ) {
      return explicit === 'datasource' ? 'dataSource' : (explicit as RuntimeVariableSourceType);
    }

    if (expression.length > 0) {
      return 'expression';
    }

    if (mapping?.constantValue !== undefined) {
      return 'constant';
    }

    const lowerSource = source.toLowerCase();
    if (
      lowerSource === 'external' ||
      lowerSource.startsWith('external.') ||
      lowerSource.startsWith('__external.')
    ) {
      return 'external';
    }

    if (
      lowerSource === 'datasource' ||
      lowerSource.startsWith('datasource.') ||
      lowerSource.startsWith('__datasource.')
    ) {
      return 'dataSource';
    }

    return 'route';
  }

  private resolveDataSourceRefreshPaths(mapping: IRuntimeVariableDefinition): string[] {
    return this.normalizeRefreshPaths(mapping?.refreshPaths);
  }

  private normalizeRefreshPaths(paths: unknown): string[] {
    if (!Array.isArray(paths)) {
      return [];
    }

    const unique = new Set<string>();
    paths.forEach((path) => {
      const normalizedPath = this.normalizeRefreshPath(path);
      if (!normalizedPath) {
        return;
      }
      unique.add(normalizedPath);
    });
    return Array.from(unique);
  }

  private normalizeRefreshPath(value: unknown): string {
    const normalized = this.normalizeWrappedPath(String(value ?? ''));
    if (!normalized) {
      return '';
    }
    const lowerPath = normalized.toLowerCase();
    if (
      lowerPath === 'route' ||
      lowerPath.startsWith('route.') ||
      lowerPath === '__route' ||
      lowerPath.startsWith('__route.') ||
      lowerPath === 'external' ||
      lowerPath.startsWith('external.') ||
      lowerPath === '__external' ||
      lowerPath.startsWith('__external.') ||
      lowerPath === 'vars' ||
      lowerPath.startsWith('vars.') ||
      lowerPath === 'variables' ||
      lowerPath.startsWith('variables.') ||
      lowerPath === '__variables' ||
      lowerPath.startsWith('__variables.')
    ) {
      return '';
    }
    if (lowerPath === 'data') {
      return '';
    }
    if (lowerPath.startsWith('data.')) {
      return normalized.slice('data.'.length);
    }
    if (lowerPath.startsWith('data[')) {
      return normalized.slice('data'.length);
    }
    return normalized;
  }

  private async resolveCustomVariables(
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const mappings = this.variableMappings();
    const mappingNames = new Set<string>();
    mappings.forEach((mapping) => {
      const name = String(mapping?.name ?? '').trim();
      if (!name) {
        return;
      }
      mappingNames.add(name);
    });

    const result = this.getExistingCustomVariables(mappingNames);
    const deferredMappings: IRuntimeVariableDefinition[] = [];

    for (const mapping of mappings) {
      const name = String(mapping?.name ?? '').trim();
      if (!name) {
        continue;
      }

      const sourceType = this.normalizeSourceType(
        mapping,
        String(mapping?.source ?? '').trim(),
        String(mapping?.expression ?? '').trim(),
      );

      if (sourceType === 'expression' || sourceType === 'dataSource') {
        deferredMappings.push(mapping);
        continue;
      }

      const value = await this.resolveMappingValue(
        mapping,
        routeVariables,
        externalVariables,
        result,
      );
      result[name] = this.resolveFallbackValue(value, mapping?.fallbackValue);
    }

    const maxPasses = Math.max(deferredMappings.length, 1);
    for (let passIndex = 0; passIndex < maxPasses; passIndex += 1) {
      let changed = false;

      for (const mapping of deferredMappings) {
        const name = String(mapping?.name ?? '').trim();
        if (!name) {
          continue;
        }

        const value = await this.resolveMappingValue(
          mapping,
          routeVariables,
          externalVariables,
          result,
        );
        const nextValue = this.resolveFallbackValue(value, mapping?.fallbackValue);
        if (!isEqual(result[name], nextValue)) {
          changed = true;
        }
        result[name] = nextValue;
      }

      if (!changed) {
        break;
      }
    }

    return result;
  }

  private getExistingCustomVariables(allowedNames: Set<string>): Record<string, unknown> {
    const currentVariables = this.dataService.getValue('__variables');
    if (
      !currentVariables ||
      typeof currentVariables !== 'object' ||
      Array.isArray(currentVariables)
    ) {
      return {};
    }

    return Object.entries(currentVariables as Record<string, unknown>).reduce(
      (result, [rawName, value]) => {
        const name = String(rawName ?? '').trim();
        if (!name || !allowedNames.has(name) || name === 'route' || name === 'external') {
          return result;
        }
        if (name.startsWith('__')) {
          return result;
        }
        result[name] = cloneValue(value);
        return result;
      },
      {} as Record<string, unknown>,
    );
  }

  private async resolveMappingValue(
    mapping: IRuntimeVariableDefinition,
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
    resolvedVariables: Record<string, unknown>,
  ): Promise<unknown> {
    const variableName = String(mapping?.name ?? '').trim();
    const sourceType = this.normalizeSourceType(
      mapping,
      String(mapping?.source ?? '').trim(),
      String(mapping?.expression ?? '').trim(),
    );

    if (sourceType === 'constant') {
      return cloneValue(mapping?.constantValue);
    }

    if (sourceType === 'manual') {
      return cloneValue(this.dataService.getValue(`__variables.${variableName}`));
    }

    if (sourceType === 'expression') {
      return await this.resolveExpressionValue(
        String(mapping?.expression ?? '').trim(),
        routeVariables,
        externalVariables,
        resolvedVariables,
      );
    }

    if (sourceType === 'external') {
      return this.resolveExternalValue(externalVariables, String(mapping?.source ?? '').trim());
    }

    if (sourceType === 'dataSource') {
      if (!this.isRuntimeVariableDataSourceExecutionAllowed()) {
        return cloneValue(this.dataService.getValue(`__variables.${variableName}`));
      }
      if (this.isLiveDataSourceSource(String(mapping?.source ?? '').trim())) {
        return cloneValue(this.dataService.getValue(`__variables.${variableName}`));
      }
      return await this.resolveDataSourceValue(
        String(mapping?.source ?? '').trim(),
        routeVariables,
        externalVariables,
        resolvedVariables,
      );
    }

    return this.resolveRouteValue(routeVariables, String(mapping?.source ?? '').trim());
  }

  private async resolveDataSourceValue(
    sourcePath: string,
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
    resolvedVariables: Record<string, unknown>,
  ): Promise<unknown> {
    const sourceName = this.normalizeDataSourceName(sourcePath);
    if (!sourceName) {
      return undefined;
    }

    const runtimeContext = this.buildExpressionContext(
      routeVariables,
      externalVariables,
      resolvedVariables,
    );

    try {
      return await firstValueFrom(
        this.dataSourceService.getData$(sourceName, false, undefined, runtimeContext),
      );
    } catch {
      return undefined;
    }
  }

  private isRuntimeVariableDataSourceExecutionAllowed(): boolean {
    return StateService.allowRuntimeVariableDataSources();
  }

  private isLiveDataSourceSource(sourcePath: string): boolean {
    const sourceName = this.normalizeDataSourceName(sourcePath);
    if (!sourceName) {
      return false;
    }
    const source = this.dataSourceService.getSource(sourceName);
    const type = String(source?.type ?? '').trim().toLowerCase();
    return type === 'websocket' || type === 'sse';
  }

  private normalizeDataSourceName(sourcePath: string): string {
    const normalizedSourcePath = this.normalizeWrappedPath(sourcePath);
    if (!normalizedSourcePath) {
      return '';
    }
    if (/^__?datasource$/i.test(normalizedSourcePath)) {
      return '';
    }
    return normalizedSourcePath.replace(/^__?datasource\./i, '').trim();
  }

  /**
   * Only a data source that the variable actually names is used. Falling back to
   * "the first source in the structure" silently filled the variable with an
   * unrelated payload, which reads as the variable being broken rather than
   * unconfigured.
   */
  private resolveDefaultDataSourceSource(variableName: string): string {
    const normalizedVariableName = String(variableName ?? '').trim();
    if (!normalizedVariableName) {
      return '';
    }
    return this.getAvailableDataSourceNames().includes(normalizedVariableName)
      ? normalizedVariableName
      : '';
  }

  private getAvailableDataSourceNames(): string[] {
    const previewSources = this.structureService.getPreviewStructure()?.dataSources;
    const structureSources = this.structureService.getStructure()?.dataSources;
    const sourceList = Array.isArray(previewSources)
      ? previewSources
      : Array.isArray(structureSources)
        ? structureSources
        : [];
    const uniqueNames = new Set<string>();
    sourceList.forEach((source) => {
      const name = String(source?.name ?? '').trim();
      if (name) {
        uniqueNames.add(name);
      }
    });
    return Array.from(uniqueNames);
  }

  private resolveRouteValue(routeVariables: IRuntimeRouteVariables, sourcePath: string): unknown {
    const normalizedSourcePath = this.normalizeWrappedPath(sourcePath);
    if (!normalizedSourcePath) {
      return undefined;
    }

    const normalizedSource = normalizedSourcePath.toLowerCase();
    if (
      normalizedSource === 'id' ||
      normalizedSource === 'route.id' ||
      normalizedSource === '__route.id'
    ) {
      return routeVariables.id;
    }
    if (
      normalizedSource === 'url' ||
      normalizedSource === 'route.url' ||
      normalizedSource === '__route.url'
    ) {
      return routeVariables.url;
    }
    if (
      normalizedSource === 'fragment' ||
      normalizedSource === 'route.fragment' ||
      normalizedSource === '__route.fragment'
    ) {
      return routeVariables.fragment;
    }
    if (normalizedSource === 'route' || normalizedSource === '__route') {
      return routeVariables;
    }

    const path = normalizedSourcePath.replace(/^__route\./, '').replace(/^route\./, '');
    const nestedValue = get(routeVariables as unknown as Record<string, unknown>, path);
    if (nestedValue !== undefined) {
      return nestedValue;
    }
    if (
      !path.includes('.') &&
      path !== 'params' &&
      path !== 'queryParams' &&
      path !== 'data' &&
      path !== 'url' &&
      path !== 'fragment'
    ) {
      return routeVariables.params?.[path];
    }
    return undefined;
  }

  private resolveExternalValue(
    externalVariables: Record<string, unknown>,
    sourcePath: string,
  ): unknown {
    const normalizedSourcePath = this.normalizeWrappedPath(sourcePath);
    if (!normalizedSourcePath) {
      return externalVariables;
    }

    const normalizedSource = normalizedSourcePath.toLowerCase();
    if (normalizedSource === 'external' || normalizedSource === '__external') {
      return externalVariables;
    }

    const path = normalizedSourcePath.replace(/^__external\./, '').replace(/^external\./, '');
    const nestedValue = get(externalVariables, path);
    if (nestedValue !== undefined) {
      return nestedValue;
    }
    if (Object.prototype.hasOwnProperty.call(externalVariables, path)) {
      return externalVariables[path];
    }
    return undefined;
  }

  private syncLiveDataSourceSubscriptions(
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
    resolvedVariables: Record<string, unknown>,
  ): void {
    const desiredKeys = new Set<string>();

    for (const mapping of this.variableMappings()) {
      const variableName = String(mapping?.name ?? '').trim();
      const sourceType = this.normalizeSourceType(
        mapping,
        String(mapping?.source ?? '').trim(),
        String(mapping?.expression ?? '').trim(),
      );
      if (!variableName || sourceType !== 'dataSource') {
        continue;
      }
      const sourceName = this.normalizeDataSourceName(String(mapping?.source ?? '').trim());
      if (!sourceName || !this.isLiveDataSourceSource(sourceName)) {
        continue;
      }

      desiredKeys.add(variableName);
      const resolvedVariablesWithoutSelf = {
        ...resolvedVariables,
      };
      delete resolvedVariablesWithoutSelf[variableName];
      const runtimeContext = this.buildExpressionContext(
        routeVariables,
        externalVariables,
        resolvedVariablesWithoutSelf,
      );
      const subscriptionKey = JSON.stringify({
        sourceName,
        runtimeContext,
      });
      const currentSubscriptionKey = this.liveDataSourceSubscriptionKeys.get(variableName);
      if (currentSubscriptionKey === subscriptionKey && this.liveDataSourceSubscriptions.has(variableName)) {
        continue;
      }

      this.unsubscribeLiveDataSource(variableName);

      const subscription = this.dataSourceService
        .getDataStream$(sourceName, false, undefined, runtimeContext)
        .subscribe({
          next: (value) => {
            void this.applyLiveDataSourceVariableValue(mapping, value);
          },
          error: () => {
            this.unsubscribeLiveDataSource(variableName);
            void this.applyLiveDataSourceVariableValue(mapping, undefined);
          },
          complete: () => {
            this.unsubscribeLiveDataSource(variableName);
          },
        });

      this.liveDataSourceSubscriptions.set(variableName, subscription);
      this.liveDataSourceSubscriptionKeys.set(variableName, subscriptionKey);
    }

    Array.from(this.liveDataSourceSubscriptions.keys()).forEach((variableName) => {
      if (desiredKeys.has(variableName)) {
        return;
      }
      this.unsubscribeLiveDataSource(variableName);
    });
  }

  private async applyLiveDataSourceVariableValue(
    mapping: IRuntimeVariableDefinition,
    value: unknown,
  ): Promise<void> {
    const variableName = String(mapping?.name ?? '').trim();
    if (!variableName) {
      return;
    }

    const nextValue = this.resolveFallbackValue(value, mapping?.fallbackValue);
    const currentValue = cloneValue(this.dataService.getValue(`__variables.${variableName}`));
    if (isEqual(currentValue, nextValue)) {
      return;
    }

    const currentVariables = this.dataService.getValue('__variables');
    const nextVariables: Record<string, unknown> =
      currentVariables && typeof currentVariables === 'object' && !Array.isArray(currentVariables)
        ? cloneRecord(currentVariables as Record<string, unknown>)
        : {};

    if (nextValue === undefined) {
      delete nextVariables[variableName];
    } else {
      nextVariables[variableName] = cloneValue(nextValue);
    }
    await this.dataService.setValue('__variables', nextVariables);
    await this.syncProjectedVariableValue(mapping, nextValue);
  }

  private async syncProjectedVariableValue(
    mapping: IRuntimeVariableDefinition,
    value: unknown,
  ): Promise<void> {
    if (!Boolean(mapping?.includeInDataJson)) {
      return;
    }
    const variableName = String(mapping?.name ?? '').trim();
    if (!variableName) {
      return;
    }
    const targetPath = this.resolveTargetPath(mapping, variableName);
    if (!targetPath) {
      return;
    }
    if (value === undefined) {
      await this.dataService.deleteValue(targetPath);
      return;
    }
    await this.dataService.setValue(targetPath, cloneValue(value));
  }

  private clearLiveDataSourceSubscriptions(): void {
    Array.from(this.liveDataSourceSubscriptions.keys()).forEach((variableName) => {
      this.unsubscribeLiveDataSource(variableName);
    });
  }

  private unsubscribeLiveDataSource(variableName: string): void {
    this.liveDataSourceSubscriptions.get(variableName)?.unsubscribe();
    this.liveDataSourceSubscriptions.delete(variableName);
    this.liveDataSourceSubscriptionKeys.delete(variableName);
  }

  private async resolveExpressionValue(
    expression: string,
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
    resolvedVariables: Record<string, unknown>,
  ): Promise<unknown> {
    const normalizedExpression = this.normalizeExpression(expression);
    if (!normalizedExpression) {
      return undefined;
    }

    const context = this.buildExpressionContext(
      routeVariables,
      externalVariables,
      resolvedVariables,
    );
    const preparedExpression = this.resolveExpressionPlaceholders(normalizedExpression);

    try {
      // The shared preparation is what turns `countArray(tasks, status == "OPEN")`
      // into a per-item predicate; evaluating it directly would resolve `status`
      // once against the outer scope instead.
      const result = await this.expressionService.runPropertyCondition(context, preparedExpression);
      // Arithmetic over a field that has no value yet produces NaN. Reporting that
      // as the variable's value would render the literal text "NaN"; treat it as
      // "not resolved" so the configured fallback applies instead.
      if (typeof result === 'number' && !Number.isFinite(result)) {
        return undefined;
      }
      return result;
    } catch {
      return undefined;
    }
  }

  private buildExpressionContext(
    routeVariables: IRuntimeRouteVariables,
    externalVariables: Record<string, unknown>,
    resolvedVariables: Record<string, unknown>,
  ): Record<string, unknown> {
    const dataSnapshot = cloneRecord(this.dataService.getData());
    const variablesPayload = {
      route: routeVariables,
      external: externalVariables,
      ...resolvedVariables,
    };
    const variableAliases = Object.entries(resolvedVariables).reduce(
      (aliases, [rawName, value]) => {
        const name = String(rawName ?? '').trim();
        if (!name || name === 'route' || name === 'external' || name.startsWith('__')) {
          return aliases;
        }
        if (Object.prototype.hasOwnProperty.call(dataSnapshot, name)) {
          return aliases;
        }
        aliases[name] = value;
        return aliases;
      },
      {} as Record<string, unknown>,
    );

    return {
      ...dataSnapshot,
      ...variableAliases,
      data: dataSnapshot,
      route: routeVariables,
      __route: routeVariables,
      external: externalVariables,
      __external: externalVariables,
      vars: resolvedVariables,
      variables: resolvedVariables,
      __variables: variablesPayload,
    };
  }

  private resolveExpressionPlaceholders(expression: string): string {
    return expression.replace(/\{([^}]+)\}/g, (_fullToken, token: string) =>
      this.normalizeExpressionToken(token),
    );
  }

  private normalizeExpressionToken(token: string): string {
    const normalized = this.normalizeWrappedPath(token);
    if (!normalized) {
      return '';
    }

    if (normalized === '__route') {
      return 'route';
    }
    if (normalized.startsWith('__route.')) {
      return `route.${normalized.slice('__route.'.length)}`;
    }
    if (normalized === '__external') {
      return 'external';
    }
    if (normalized.startsWith('__external.')) {
      return `external.${normalized.slice('__external.'.length)}`;
    }
    if (normalized === '__variables') {
      return 'vars';
    }
    if (normalized.startsWith('__variables.')) {
      return `vars.${normalized.slice('__variables.'.length)}`;
    }
    // `{v1}` naming another variable has to read the value this refresh just
    // computed. Through `getVal()` it would read `__variables.v1` from the store,
    // which still holds the previous run, so `v2 = {v1} * 2` lagged one change
    // behind. An element of the same name still wins.
    if (this.isOwnVariableToken(normalized)) {
      return `vars.${normalized}`;
    }
    // Everything else is an element or a data path, and those resolve exactly the
    // way they do in element expressions - through `getVal()`, which also reaches a
    // field the user has not touched yet. A bare identifier would only see the data
    // snapshot and silently evaluate to `undefined`.
    return `getVal(${JSON.stringify(normalized)})`;
  }

  private isOwnVariableToken(token: string): boolean {
    const rootKey = token.split(/[.[]/)[0];
    if (!rootKey || this.structureService.flatModelMap?.[rootKey]) {
      return false;
    }
    const data = this.dataService.getData();
    // A variable shipped with the data JSON sits at its own name in the data too;
    // only data the variable did not put there makes the name a field.
    if (
      data &&
      Object.prototype.hasOwnProperty.call(data, rootKey) &&
      !this.projectedDataPaths.has(rootKey)
    ) {
      return false;
    }
    return this.variableMappings().some(
      (mapping) => String(mapping?.name ?? '').trim() === rootKey,
    );
  }

  private resolveFallbackValue(resolvedValue: unknown, fallbackValue: unknown): unknown {
    if (this.hasMeaningfulValue(resolvedValue)) {
      return resolvedValue;
    }
    return cloneValue(fallbackValue);
  }

  private async syncProjectedVariables(customVariables: Record<string, unknown>): Promise<void> {
    const nextProjectedPaths = new Set<string>();

    for (const mapping of this.variableMappings()) {
      if (!Boolean(mapping?.includeInDataJson)) {
        continue;
      }

      const variableName = String(mapping?.name ?? '').trim();
      if (!variableName) {
        continue;
      }

      const targetPath = this.resolveTargetPath(mapping, variableName);
      if (!targetPath) {
        continue;
      }

      nextProjectedPaths.add(targetPath);
      const variableValue = cloneValue(customVariables[variableName]);

      if (variableValue === undefined) {
        await this.dataService.deleteValue(targetPath);
      } else {
        await this.dataService.setValue(targetPath, variableValue);
      }
    }

    for (const stalePath of this.projectedDataPaths) {
      if (nextProjectedPaths.has(stalePath)) {
        continue;
      }
      await this.dataService.deleteValue(stalePath);
    }

    this.projectedDataPaths = nextProjectedPaths;
  }

  private resolveTargetPath(mapping: IRuntimeVariableDefinition, variableName: string): string {
    const targetPath = String(mapping?.targetPath ?? '').trim();
    return targetPath || variableName;
  }

  /**
   * A wrapped token is left wrapped on purpose: `{el1}` has to go through the same
   * placeholder resolution as `{el1} + 5`, otherwise a variable that is nothing but
   * an element reference resolves against the raw data snapshot and reports no
   * dependency, so it never recomputes when that element changes.
   */
  private normalizeExpression(expression: string): string {
    return String(expression ?? '').trim();
  }

  private normalizeWrappedPath(path: string): string {
    return String(path ?? '')
      .trim()
      .replace(/^\{/, '')
      .replace(/\}$/, '')
      .trim();
  }

  private hasMeaningfulValue(value: unknown): boolean {
    if (value === undefined || value === null) {
      return false;
    }
    if (typeof value === 'string') {
      return value.trim().length > 0;
    }
    return true;
  }

  private normalizeExternalVariables(
    values: Record<string, unknown> | null | undefined,
  ): Record<string, unknown> {
    if (!values || typeof values !== 'object' || Array.isArray(values)) {
      return {};
    }
    return cloneRecord(values);
  }
}
