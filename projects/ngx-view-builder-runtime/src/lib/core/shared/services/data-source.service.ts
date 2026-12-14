import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, inject } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { get } from 'lodash-es';
import { Observable, Subscription, firstValueFrom, of, throwError, timer } from 'rxjs';
import { catchError, filter, map, retry, scan, shareReplay, tap } from 'rxjs/operators';
import { EventEmitter } from '../events/event-emitter';
import { StateService } from './state.service';
import {
  IDataSourceParamMapping,
  IElementDataSource,
  NgxViewBuilderDataSourceType,
  NgxViewBuilderDataSourceTypeEnum,
  NgxViewBuilderWebsocketMessageMode,
  NgxViewBuilderWebsocketMessageModeEnum,
} from '../interfaces/structure.interface';
import { ITableExtendedParam, ITableRequestPayload } from '../interfaces/element/table.interface';
import { ElementTypesEnum } from '../enums/element-types.enum';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataSourceModel } from '../models/structure/data-source.model';
import { DataService } from './data.service';
import { PreparedSource } from './data-source.types';
import { ExpressionService } from './expression.service';
import { SessionStorageService } from './session-storage.service';
import { StructureService } from './structure.service';
import { NGX_VIEW_BUILDER_PROJECT_LAYER } from './ngx-view-builder-project-layer.types';
import type {
  INgxViewBuilderDataSourceLoadFailedEvent,
  INgxViewBuilderDataSourceLoadedEvent,
  INgxViewBuilderDataSourceLoadingEvent,
  INgxViewBuilderDataSourceReloadedEvent,
  INgxViewBuilderWebsocketConnection,
  NgxViewBuilderWebsocketAuthorizer,
  INgxViewBuilderEventStreamConnection,
  NgxViewBuilderEventStreamAuthorizer,
} from './ngx-view-builder-api.types';
import { cloneValue, normalizeStringList } from '../utils/value-utils';
import { resolveElementRowScopedPath } from '../utils/row-scope';

type DataSourceRequestResponseType = 'json' | 'text' | 'blob' | 'arraybuffer';

interface IDataSourceRequestOptions {
  responseType?: DataSourceRequestResponseType;

  observeResponse?: boolean;
}

interface INgxViewBuilderPendingReturnReloadEntry {
  id: string;

  elementNames: string[];

  createdAt: number;
}

/** What a live socket reports: the connection coming and going, and the messages between. */
type ILiveSocketEvent =
  | { kind: 'status'; connected: boolean }
  | { kind: 'message'; payload: unknown; eventType?: string };

type PreparedLiveSource = Extract<
  PreparedSource,
  { type: NgxViewBuilderDataSourceTypeEnum.Websocket | NgxViewBuilderDataSourceTypeEnum.EventStream }
>;

type PreparedEventStream = Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.EventStream }>;

@Injectable({ providedIn: 'root' })
export class DataSourceService implements OnDestroy {
  /** Reconnect backoff; the last value repeats for as long as the server stays away. */
  private static readonly WEBSOCKET_RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000, 30000];

  /** Bounds for an event stream's `retry:`, so a server cannot make the page reconnect in a loop. */
  private static readonly EVENT_STREAM_RETRY_MS = { min: 1000, max: 60000 };

  /** Largest event (or unterminated line) kept from a stream; anything bigger ends the connection. */
  private static readonly EVENT_STREAM_MAX_EVENT_CHARS = 1_000_000;

  /** Cap for `pushValuesInArray`, so a view left open for a day cannot grow without end. */
  private static readonly WEBSOCKET_MAX_BUFFERED_VALUES = 500;

  private readonly maxObservableCacheEntries = 100;

  private readonly pendingReturnReloadsStorageKey = 'ngx-view-builder.pending-return-reloads.v1';

  private readonly pendingReturnReloadTtlMs = 30 * 60 * 1000;

  private http = inject(HttpClient);

  private structureService = inject(StructureService);

  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  private router = inject(Router, { optional: true });

  private observableCache = new Map<string, Observable<unknown>>();

  /** One shared live socket per endpoint, keyed by url + protocols + handshake message. */
  private readonly liveSocketConnections = new Map<string, Observable<ILiveSocketEvent>>();

  /** The open sockets behind those streams, so an action can push a message into one. */
  private readonly liveSockets = new Map<string, WebSocket>();

  /** Host-supplied hook that authorizes every websocket connection; see `setWebsocketAuthorizer`. */
  private websocketAuthorizer: NgxViewBuilderWebsocketAuthorizer | null = null;

  /** Host-supplied hook that authorizes every event stream; see `setEventStreamAuthorizer`. */
  private eventStreamAuthorizer: NgxViewBuilderEventStreamAuthorizer | null = null;

  /**
   * Per event stream connection: the last event id (sent back as `Last-Event-ID` so the
   * server can resume) and the reconnect delay the server asked for with `retry:`.
   */
  private readonly eventStreamResume = new Map<string, { lastEventId?: string; retryMs?: number }>();

  /**
   * Every runtime instance provides its own copy of this service, so an authorizer handed
   * to one instance is invisible to the next. Project layers are app-level providers, which
   * makes them the one place a host can secure all of its sockets at once.
   */
  private readonly projectLayers =
    inject(NGX_VIEW_BUILDER_PROJECT_LAYER, { optional: true }) ?? [];

  private navigationSubscription: Subscription | null = null;

  onDataSourceLoading = new EventEmitter<INgxViewBuilderDataSourceLoadingEvent>();

  onDataSourceLoaded = new EventEmitter<INgxViewBuilderDataSourceLoadedEvent>();

  onDataSourceLoadFailed = new EventEmitter<INgxViewBuilderDataSourceLoadFailedEvent>();

  onDataSourceReloaded = new EventEmitter<INgxViewBuilderDataSourceReloadedEvent>();

  constructor() {
    if (!this.router) {
      return;
    }
    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        void this.applyPendingReturnReloads();
      });
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
    this.navigationSubscription = null;
  }

  resetObservableCache(): void {
    this.observableCache.clear();
  }

  queueReturnReloadForElements(elementNames: string[] | string): void {
    const normalizedNames = this.normalizeElementNames(elementNames);
    if (normalizedNames.length === 0 || typeof sessionStorage === 'undefined') {
      return;
    }
    const queue = this.readPendingReturnReloadEntries();
    queue.push({
      id: `reload-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      elementNames: normalizedNames,
      createdAt: Date.now(),
    });
    this.writePendingReturnReloadEntries(queue);
  }

  async applyPendingReturnReloads(): Promise<void> {
    const queue = this.readPendingReturnReloadEntries();
    if (queue.length === 0) {
      return;
    }
    const handledIds = new Set<string>();
    for (const entry of queue) {
      const handled = await this.applyPendingReturnReloadEntry(entry);
      if (handled) {
        handledIds.add(entry.id);
      }
    }
    if (handledIds.size === 0) {
      return;
    }
    const latestQueue = this.readPendingReturnReloadEntries();
    const remaining = latestQueue.filter((entry) => !handledIds.has(entry.id));
    this.writePendingReturnReloadEntries(remaining);
  }

  reloadDataSource$(
    sourceRef: string | IElementDataSource,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): Observable<unknown> {
    const sourceName = typeof sourceRef === 'string' ? sourceRef : sourceRef?.name;
    return this.getData$(sourceRef, true, contextElement, runtimeContext).pipe(
      tap((result) => {
        if (sourceName && contextElement) {
          this.notifyContextElementDataSourceChanged(sourceName, contextElement, result);
        }
        if (sourceName) {
          this.onDataSourceReloaded.fire({
            sourceName,
            sourceType: this.getSource(sourceName)?.type ?? null,
            contextElementName: String(contextElement?.name ?? '').trim() || null,
            contextElementDataPath: String(contextElement?.dataPath ?? '').trim() || null,
            forceReload: true,
            fromCache: false,
            runtimeContext: runtimeContext ? { ...runtimeContext } : null,
            timestamp: Date.now(),
            result,
          });
        }
      }),
    );
  }

  getData$(
    sourceRef: string | IElementDataSource,
    forceReload = false,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
    allowInEditor = false,
  ): Observable<unknown> {
    return this.getDataInternal$(
      sourceRef,
      forceReload,
      contextElement,
      runtimeContext,
      allowInEditor,
      false,
    );
  }

  getDataStream$(
    sourceRef: string | IElementDataSource,
    forceReload = false,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
    allowInEditor = false,
  ): Observable<unknown> {
    return this.getDataInternal$(
      sourceRef,
      forceReload,
      contextElement,
      runtimeContext,
      allowInEditor,
      true,
    );
  }

  /**
   * Registers the hook that authorizes every websocket connection and reconnection.
   * Pass null to remove it. See `NgxViewBuilderApiService.setWebsocketAuthorizer`, which
   * is the supported way for a host application to reach this.
   */
  setWebsocketAuthorizer(authorizer: NgxViewBuilderWebsocketAuthorizer | null | undefined): void {
    this.websocketAuthorizer = typeof authorizer === 'function' ? authorizer : null;
  }

  /**
   * Registers the hook that authorizes every event stream connection and reconnection.
   * Pass null to remove it. See `NgxViewBuilderApiService.setEventStreamAuthorizer`.
   */
  setEventStreamAuthorizer(authorizer: NgxViewBuilderEventStreamAuthorizer | null | undefined): void {
    this.eventStreamAuthorizer = typeof authorizer === 'function' ? authorizer : null;
  }

  /**
   * Pushes a message into the socket a websocket source already holds open, which is what
   * makes the connection two-way: the source's own `message` parameter is only sent once,
   * at handshake time, so anything the user triggers later has to go through here.
   *
   * Returns false when the source is not a websocket or its socket is not open right now -
   * the caller decides whether that is worth reporting.
   */
  sendWebsocketMessage(
    sourceName: string,
    payload: unknown,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): boolean {
    const normalizedName = String(sourceName ?? '').trim();
    const source = normalizedName ? this.getSource(normalizedName) : undefined;
    if (!source) {
      console.warn(`[DataSourceService] Data source "${normalizedName}" not found.`);
      return false;
    }
    if (this.normalizeSourceType(source.type) !== NgxViewBuilderDataSourceTypeEnum.Websocket) {
      console.warn(`[DataSourceService] Data source "${normalizedName}" is not a websocket.`);
      return false;
    }
    let prepared: PreparedSource;
    try {
      prepared = this.prepareSource(source, null, contextElement, runtimeContext);
    } catch {
      return false;
    }
    if (prepared.type !== NgxViewBuilderDataSourceTypeEnum.Websocket) {
      return false;
    }
    const connectionKey = this.buildWebsocketConnectionKey(prepared);
    const socket = this.liveSockets.get(connectionKey);
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      console.warn(
        `[DataSourceService] Websocket source "${normalizedName}" is not connected, message dropped.`,
      );
      return false;
    }
    try {
      socket.send(typeof payload === 'string' ? payload : JSON.stringify(payload ?? {}));
      return true;
    } catch {
      return false;
    }
  }

  private getDataInternal$(
    sourceRef: string | IElementDataSource,
    forceReload: boolean,
    contextElement: ElementBaseModel | undefined,
    runtimeContext: Record<string, unknown> | undefined,
    allowInEditor: boolean,
    continuous: boolean,
  ): Observable<unknown> {
    if (StateService.isEditor() && !allowInEditor) {
      return of([]);
    }
    const startedAt = Date.now();
    const contextElementName = String(contextElement?.name ?? '').trim() || null;
    const contextElementDataPath = String(contextElement?.dataPath ?? '').trim() || null;
    const runtimePayload = runtimeContext ? { ...runtimeContext } : null;
    const sourceName = typeof sourceRef === 'string' ? sourceRef : sourceRef?.name;
    if (!sourceName) {
      return throwError(() => new Error('Data source name not found.'));
    }
    const source = this.getSource(sourceName);
    if (!source) {
      const error = new Error(`Data source "${sourceName}" nerastas.`);
      this.onDataSourceLoadFailed.fire({
        sourceName,
        sourceType: null,
        contextElementName,
        contextElementDataPath,
        forceReload,
        fromCache: false,
        runtimeContext: runtimePayload,
        startedAt,
        finishedAt: startedAt,
        durationMs: 0,
        error,
        errorMessage: error.message,
      });
      return throwError(() => error);
    }
    const elementSource = typeof sourceRef === 'string' ? null : sourceRef;
    let prepared: PreparedSource;
    try {
      prepared = this.prepareSource(source, elementSource, contextElement, runtimeContext);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to prepare data source.';
      const normalizedError = new Error(message);
      const finishedAt = Date.now();
      this.onDataSourceLoadFailed.fire({
        sourceName,
        sourceType: this.normalizeSourceType(source.type),
        contextElementName,
        contextElementDataPath,
        forceReload,
        fromCache: false,
        runtimeContext: runtimePayload,
        startedAt,
        finishedAt,
        durationMs: finishedAt - startedAt,
        error: normalizedError,
        errorMessage: normalizedError.message,
      });
      return throwError(() => normalizedError);
    }
    const baseEvent = {
      sourceName,
      sourceType: prepared.type,
      contextElementName,
      contextElementDataPath,
      forceReload,
      runtimeContext: runtimePayload,
    } satisfies Omit<INgxViewBuilderDataSourceLoadingEvent, 'startedAt'>;
    const shouldKeepStreamOpen = continuous || this.isLivePreparedSource(prepared);
    const cacheKey = shouldKeepStreamOpen ? `${prepared.cacheKey}|continuous` : prepared.cacheKey;
    // "Reload" means nothing to a socket that is already live - honouring forceReload here
    // would hand the caller a second stream over a third connection instead of the running one.
    const isLiveStream = this.isLivePreparedSource(prepared);
    const cached$ = !forceReload || isLiveStream ? this.getObservableCacheEntry(cacheKey) : null;
    if (cached$) {
      this.onDataSourceLoading.fire({
        ...baseEvent,
        fromCache: true,
        startedAt,
      });
      return cached$.pipe(
        tap({
          next: (result) => {
            const finishedAt = Date.now();
            this.onDataSourceLoaded.fire({
              ...baseEvent,
              fromCache: true,
              startedAt,
              finishedAt,
              durationMs: finishedAt - startedAt,
              result: cloneValue(result),
            });
          },
          error: (error) => {
            const finishedAt = Date.now();
            this.onDataSourceLoadFailed.fire({
              ...baseEvent,
              fromCache: true,
              startedAt,
              finishedAt,
              durationMs: finishedAt - startedAt,
              error,
              errorMessage:
                error instanceof Error ? error.message : 'Failed to fetch data source data.',
            });
          },
        }),
      );
    }
    this.onDataSourceLoading.fire({
      ...baseEvent,
      fromCache: false,
      startedAt,
    });
    const obs$ = this.executePreparedSource(prepared, shouldKeepStreamOpen).pipe(
      tap({
        next: (result) => {
          const finishedAt = Date.now();
          this.onDataSourceLoaded.fire({
            ...baseEvent,
            fromCache: false,
            startedAt,
            finishedAt,
            durationMs: finishedAt - startedAt,
            result: cloneValue(result),
          });
        },
        error: (error) => {
          const finishedAt = Date.now();
          this.onDataSourceLoadFailed.fire({
            ...baseEvent,
            fromCache: false,
            startedAt,
            finishedAt,
            durationMs: finishedAt - startedAt,
            error,
            errorMessage:
              error instanceof Error ? error.message : 'Failed to fetch data source data.',
          });
        },
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
      catchError((err) => {
        this.deleteObservableCacheEntry(cacheKey);
        return throwError(() => err);
      }),
    );
    this.setObservableCacheEntry(cacheKey, obs$);
    return obs$;
  }

  /**
   * Origins data sources may reach (`INgxViewBuilderDataSourceTypeSettings.allowedOrigins`),
   * or null for no restriction. Checked for every REST request, socket and event stream.
   */
  private allowedOrigins: string[] | null = null;

  setAllowedOrigins(origins: readonly string[] | null | undefined): void {
    this.allowedOrigins = origins ? origins.map((origin) => String(origin).trim()).filter(Boolean) : null;
  }

  /** True when `url` is relative, on the page's origin, or on one of the allowed origins. */
  isUrlAllowed(url: string): boolean {
    if (!this.allowedOrigins) {
      return true;
    }
    const base = typeof window === 'undefined' ? undefined : window.location.href;
    let target: URL;
    try {
      target = new URL(url, base);
    } catch {
      return false;
    }
    const pageOrigin = base ? new URL(base).origin : null;
    const targetOrigin = target.origin;
    return this.allowedOrigins.some((allowed) => {
      if (allowed === 'self') {
        return pageOrigin !== null && targetOrigin === pageOrigin;
      }
      try {
        const allowedUrl = new URL(allowed, base);
        // ws(s) and http(s) on the same host are one origin for this purpose.
        return (
          allowedUrl.host === target.host &&
          allowedUrl.protocol.replace(/^ws/, 'http') === target.protocol.replace(/^ws/, 'http')
        );
      } catch {
        return false;
      }
    });
  }

  private originNotAllowed(url: string): Error {
    return new Error(
      `Data source URL "${url}" is outside the allowed origins (runtimeSettings.dataSources.allowedOrigins).`,
    );
  }

  request(
    method: string,
    url: string,
    payload?: unknown,
    options?: IDataSourceRequestOptions,
  ): Observable<unknown> {
    const normalizedMethod = this.normalizeRequestMethod(method);
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(normalizedMethod)) {
      return throwError(() => new Error(`HTTP metodas "${method}" nepalaikomas.`));
    }
    if (!this.isUrlAllowed(url)) {
      return throwError(() => this.originNotAllowed(url));
    }
    const responseType = this.normalizeResponseType(options?.responseType);
    const requestOptions: Record<string, unknown> = {
      responseType,
      observe: options?.observeResponse ? 'response' : 'body',
    };
    if (payload !== undefined && normalizedMethod !== 'GET') {
      requestOptions['body'] = payload ?? {};
    }
    return this.http.request(normalizedMethod, url, requestOptions as never);
  }

  getSource(name: string): DataSourceModel | undefined {
    return (
      this.structureService
        .getPreviewStructure()
        ?.dataSources?.find((source) => source.name === name) ??
      this.structureService.getStructure()?.dataSources?.find((source) => source.name === name)
    );
  }

  private prepareSource(
    source: DataSourceModel,
    elementSource: IElementDataSource | null,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): PreparedSource {
    const sourceType = this.normalizeSourceType(source.type);
    if (sourceType === NgxViewBuilderDataSourceTypeEnum.Local) {
      return this.prepareLocalSource(source, contextElement, runtimeContext);
    }
    if (sourceType === NgxViewBuilderDataSourceTypeEnum.Route) {
      return this.prepareRouteSource(source);
    }
    if (sourceType === NgxViewBuilderDataSourceTypeEnum.Websocket) {
      return this.prepareWebsocketSource(source, elementSource, contextElement, runtimeContext);
    }
    if (sourceType === NgxViewBuilderDataSourceTypeEnum.EventStream) {
      return this.prepareEventStreamSource(source, elementSource, contextElement, runtimeContext);
    }
    return this.prepareRestSource(source, elementSource, contextElement, runtimeContext);
  }

  private prepareRestSource(
    source: DataSourceModel,
    elementSource: IElementDataSource | null,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): PreparedSource {
    const configuredMethod = String(source.params?.['method'] ?? 'GET')
      .trim()
      .toUpperCase();
    const method = this.normalizeRequestMethod(configuredMethod);
    const urlTemplate = String(source.params?.['url'] ?? '').trim();
    if (!urlTemplate) {
      throw new Error(`Data source "${source.name}" does not have a URL.`);
    }
    const resolvedParams = this.resolveParamsForElement(
      elementSource,
      contextElement,
      runtimeContext,
    );
    const { url, hasMissingParams } = this.resolveUrlTemplate(
      urlTemplate,
      resolvedParams,
      runtimeContext,
    );
    if (hasMissingParams) {
      return {
        type: NgxViewBuilderDataSourceTypeEnum.Local,
        data: [],
        cacheKey: `${source.name}|missing-param|${urlTemplate}`,
      };
    }
    const payloadTemplate = this.normalizePayloadTemplate(
      source.params?.['body'] ?? source.params?.['payload'] ?? undefined,
      source.name,
    );
    const payload = this.replacePlaceholders(payloadTemplate, resolvedParams, runtimeContext);
    const mergedPayload = this.mergeTableRequestPayload(
      configuredMethod,
      payload,
      contextElement,
      runtimeContext,
    );
    const responseType = this.resolvePreparedResponseType(source, runtimeContext);
    const observeResponse = this.resolvePreparedObserveResponse(source, runtimeContext);
    return {
      type: NgxViewBuilderDataSourceTypeEnum.Rest,
      method,
      url,
      payload: mergedPayload,
      responseType,
      observeResponse,
      cacheKey: `${source.name}|${configuredMethod}|${url}|${responseType}|${observeResponse}|${JSON.stringify(mergedPayload ?? null)}`,
    };
  }

  private prepareWebsocketSource(
    source: DataSourceModel,
    elementSource: IElementDataSource | null,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): PreparedSource {
    const urlTemplate = String(source.params?.['url'] ?? '').trim();
    if (!urlTemplate) {
      throw new Error(`Data source "${source.name}" does not have a URL.`);
    }
    const resolvedParams = this.resolveParamsForElement(
      elementSource,
      contextElement,
      runtimeContext,
    );
    const { url, hasMissingParams } = this.resolveUrlTemplate(
      urlTemplate,
      resolvedParams,
      runtimeContext,
    );
    if (hasMissingParams) {
      return {
        type: NgxViewBuilderDataSourceTypeEnum.Local,
        data: [],
        cacheKey: `${source.name}|websocket|missing-param|${urlTemplate}`,
      };
    }
    const mergedContext = this.buildRuntimeContext(contextElement, runtimeContext);
    const messageTemplate = this.normalizePayloadTemplate(
      source.params?.['message'] ?? undefined,
      source.name,
    );
    const message = this.replacePlaceholders(
      this.resolveTemplateExpressions(messageTemplate, contextElement, mergedContext),
      resolvedParams,
      mergedContext,
    );
    const protocols = String(source.params?.['protocols'] ?? '')
      .split(',')
      .map((value) => String(value ?? '').trim())
      .filter((value) => value.length > 0);
    const messagePath = String(source.params?.['messagePath'] ?? '').trim();
    const messageMode = this.normalizeWebsocketMessageMode(source.params?.['messageMode']);
    return {
      type: NgxViewBuilderDataSourceTypeEnum.Websocket,
      name: String(source.name ?? '').trim(),
      url,
      protocols,
      message,
      messagePath,
      messageMode,
      cacheKey: `${source.name}|websocket|${url}|${protocols.join(',')}|${messagePath}|${messageMode}|${JSON.stringify(message ?? null)}`,
    };
  }

  private prepareEventStreamSource(
    source: DataSourceModel,
    elementSource: IElementDataSource | null,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): PreparedSource {
    const urlTemplate = String(source.params?.['url'] ?? '').trim();
    if (!urlTemplate) {
      throw new Error(`Data source "${source.name}" does not have a URL.`);
    }
    const resolvedParams = this.resolveParamsForElement(elementSource, contextElement, runtimeContext);
    const { url, hasMissingParams } = this.resolveUrlTemplate(urlTemplate, resolvedParams, runtimeContext);
    if (hasMissingParams) {
      return {
        type: NgxViewBuilderDataSourceTypeEnum.Local,
        data: [],
        cacheKey: `${source.name}|sse|missing-param|${urlTemplate}`,
      };
    }
    const events = String(source.params?.['events'] ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
    const messagePath = String(source.params?.['messagePath'] ?? '').trim();
    const messageMode = this.normalizeWebsocketMessageMode(source.params?.['messageMode']);
    return {
      type: NgxViewBuilderDataSourceTypeEnum.EventStream,
      name: String(source.name ?? '').trim(),
      url,
      events,
      messagePath,
      messageMode,
      cacheKey: `${source.name}|sse|${url}|${events.join(',')}|${messagePath}|${messageMode}`,
    };
  }

  private prepareLocalSource(
    source: DataSourceModel,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): PreparedSource {
    const localMode = String(source.params?.['localMode'] ?? 'json').toLowerCase();
    if (localMode === 'datapath') {
      const rawPath = String(source.params?.['dataPath'] ?? '').trim();
      if (!rawPath) {
        return {
          type: NgxViewBuilderDataSourceTypeEnum.Local,
          data: [],
          cacheKey: `${source.name}|local|datapath|missing-path`,
        };
      }
      const resolvedPath = this.resolveContextualDataPath(rawPath, contextElement);
      const resolvedData = this.dataService.getValue(resolvedPath);
      return {
        type: NgxViewBuilderDataSourceTypeEnum.Local,
        data:
          resolvedData !== undefined
            ? resolvedData
            : this.resolvePathValue(rawPath, runtimeContext),
        cacheKey: `${source.name}|local|datapath|${resolvedPath}`,
      };
    }
    const rawData = source.params?.['dataJson'] ?? source.params?.['data'] ?? '[]';
    let parsedData: unknown = rawData;
    if (typeof rawData === 'string') {
      const jsonText = rawData.trim();
      if (!jsonText) {
        parsedData = [];
      } else {
        try {
          parsedData = JSON.parse(jsonText);
        } catch {
          throw new Error(`Data source "${source.name}" local JSON is invalid.`);
        }
      }
    }
    const mergedContext = this.buildRuntimeContext(contextElement, runtimeContext);
    const withExpressions = this.resolveTemplateExpressions(
      parsedData,
      contextElement,
      mergedContext,
    );
    const withPlaceholders = this.replacePlaceholders(
      withExpressions,
      new Map<string, unknown>(),
      mergedContext,
    );
    const transformedData = this.applyLocalDataFunction(
      source,
      withPlaceholders,
      contextElement,
      mergedContext,
    );
    return {
      type: NgxViewBuilderDataSourceTypeEnum.Local,
      data: transformedData,
      cacheKey: `${source.name}|local|${JSON.stringify(rawData)}|${contextElement?.dataPath ?? ''}`,
    };
  }

  private prepareRouteSource(source: DataSourceModel): PreparedSource {
    const routeDataKey = String(source.params?.['routeDataKey'] ?? '').trim();
    const routeDataPath = String(source.params?.['routeDataPath'] ?? '').trim();
    if (!routeDataKey) {
      return {
        type: NgxViewBuilderDataSourceTypeEnum.Route,
        data: null,
        cacheKey: `${source.name}|route|missing-key`,
      };
    }
    const routeData = this.findRouteData(routeDataKey);
    const value = routeDataPath ? get(routeData, routeDataPath) : routeData;
    return {
      type: NgxViewBuilderDataSourceTypeEnum.Route,
      data: value,
      cacheKey: `${source.name}|route|${routeDataKey}|${routeDataPath}`,
    };
  }

  private executePreparedSource(prepared: PreparedSource, continuous = false): Observable<unknown> {
    if (prepared.type === NgxViewBuilderDataSourceTypeEnum.Rest) {
      return this.request(prepared.method, prepared.url, prepared.payload, {
        responseType: prepared.responseType,
        observeResponse: prepared.observeResponse,
      });
    }
    if (prepared.type === NgxViewBuilderDataSourceTypeEnum.Websocket) {
      return this.openWebsocketStream$(prepared);
    }
    if (prepared.type === NgxViewBuilderDataSourceTypeEnum.EventStream) {
      return this.openEventStream$(prepared);
    }
    return of(cloneValue(prepared.data));
  }

  /**
   * What one source makes of the shared connection: pick its own slice out of every
   * message (`messagePath`) and either replace the value or append to a list.
   */
  private openWebsocketStream$(
    prepared: Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.Websocket }>,
  ): Observable<unknown> {
    return this.liveValues$(prepared, this.resolveSharedWebsocketConnection$(prepared));
  }

  /**
   * An event stream source: the shared connection's events of the types it listens to
   * (all of them when it names none), then the same path and mode as a websocket.
   */
  private openEventStream$(prepared: PreparedEventStream): Observable<unknown> {
    const wanted = new Set(prepared.events);
    const events$ = this.resolveSharedEventStreamConnection$(prepared).pipe(
      filter(
        (event) =>
          event.kind === 'status' || !wanted.size || wanted.has(event.eventType ?? 'message'),
      ),
    );
    return this.liveValues$(prepared, events$);
  }

  /** What a live source makes of its connection: status published, path picked, mode applied. */
  private liveValues$(
    prepared: PreparedLiveSource,
    connection$: Observable<ILiveSocketEvent>,
  ): Observable<unknown> {
    const messages$ = connection$.pipe(
      tap((event) => this.publishWebsocketStatus(prepared, event)),
      filter(
        (event): event is Extract<ILiveSocketEvent, { kind: 'message' }> =>
          event.kind === 'message',
      ),
      map((event) =>
        prepared.messagePath ? get(event.payload, prepared.messagePath) : event.payload,
      ),
    );
    if (prepared.messageMode === NgxViewBuilderWebsocketMessageModeEnum.PushValuesInArray) {
      // A page left open all day would otherwise grow this list until the tab dies.
      return messages$.pipe(
        scan(
          (values: unknown[], value: unknown) =>
            [...values, cloneValue(value)].slice(-DataSourceService.WEBSOCKET_MAX_BUFFERED_VALUES),
          [],
        ),
        map((values) => cloneValue(values)),
      );
    }
    return messages$.pipe(map((value) => cloneValue(value)));
  }

  /**
   * One socket per endpoint, shared by every source that names it and by every element,
   * variable or expression reading those sources. Without this each consumer opened its
   * own connection - two sources on one URL, or one source read from two places, meant
   * the server saw two clients and every message was processed twice.
   *
   * The shared stream also owns reconnecting: `retry` resubscribes the socket with a
   * growing delay, so subscribers stay attached across an outage and simply start
   * receiving again once the server is back.
   */
  private resolveSharedWebsocketConnection$(
    prepared: Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.Websocket }>,
  ): Observable<ILiveSocketEvent> {
    const connectionKey = this.buildWebsocketConnectionKey(prepared);
    const existing$ = this.liveSocketConnections.get(connectionKey);
    if (existing$) {
      return existing$;
    }
    const connection$ = this.createWebsocketConnection$(prepared, connectionKey).pipe(
      retry({
        delay: (_error, retryCount) => timer(this.resolveWebsocketRetryDelay(retryCount)),
        resetOnSuccess: true,
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.liveSocketConnections.set(connectionKey, connection$);
    return connection$;
  }

  /** Two sources pointing at the same endpoint with the same handshake share one socket. */
  private buildWebsocketConnectionKey(
    prepared: Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.Websocket }>,
  ): string {
    return `${prepared.url}|${prepared.protocols.join(',')}|${JSON.stringify(
      prepared.message ?? null,
    )}`;
  }

  private resolveWebsocketRetryDelay(retryCount: number): number {
    const delays = DataSourceService.WEBSOCKET_RECONNECT_DELAYS_MS;
    const index = Math.min(Math.max(retryCount, 1), delays.length) - 1;
    return delays[index];
  }

  /**
   * Publishes what the page can bind to: `{__socket.<source>.connected}` and
   * `{__socket.<source>.lastMessageAt}`. A frozen live view is indistinguishable from a
   * quiet one without this, which is the more dangerous of the two.
   */
  private publishWebsocketStatus(prepared: PreparedLiveSource, event: ILiveSocketEvent): void {
    const sourceName = String(prepared.name ?? '').trim();
    if (!sourceName) {
      return;
    }
    const statusPath = `__socket.${sourceName}`;
    const current = this.dataService.getValue(statusPath) as Record<string, unknown> | undefined;
    const previousConnected = Boolean(current?.['connected']);
    const reconnects = Number(current?.['reconnects'] ?? 0);
    if (event.kind === 'status') {
      const nextStatus = {
        url: prepared.url,
        connected: event.connected,
        lastMessageAt: current?.['lastMessageAt'] ?? null,
        // Only a connection that comes back counts as a reconnect, so the number stays
        // meaningful while the server is simply unreachable.
        reconnects: event.connected && !previousConnected && current ? reconnects + 1 : reconnects,
      };
      void this.dataService.setValue(statusPath, nextStatus);
      return;
    }
    void this.dataService.setValue(statusPath, {
      url: prepared.url,
      connected: true,
      lastMessageAt: Date.now(),
      reconnects,
    });
  }

  /**
   * The raw connection: one socket, every message forwarded as-is, and a close treated
   * as an error so the caller's `retry` can bring it back. Nothing here knows about
   * message paths or modes - that belongs to each source reading this connection.
   */
  private createWebsocketConnection$(
    prepared: Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.Websocket }>,
    connectionKey: string,
  ): Observable<ILiveSocketEvent> {
    return new Observable<ILiveSocketEvent>((subscriber) => {
      if (typeof WebSocket === 'undefined') {
        subscriber.error(new Error('WebSocket is not supported in this environment.'));
        return undefined;
      }
      let socket: WebSocket | null = null;
      let closedByTeardown = false;
      const forgetSocket = (): void => {
        if (this.liveSockets.get(connectionKey) === socket) {
          this.liveSockets.delete(connectionKey);
        }
      };
      const cleanup = (): void => {
        closedByTeardown = true;
        forgetSocket();
        if (!socket) {
          return;
        }
        if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
          socket.close();
        }
        socket = null;
      };
      // Authorization is resolved per attempt rather than once per source: a reconnect
      // after a long outage has to be able to carry a freshly issued token.
      void this.resolveWebsocketConnection(prepared)
        .then((connection) => {
          if (closedByTeardown) {
            return;
          }
          const socketUrl = this.toWebsocketUrl(connection.url);
          if (!this.isUrlAllowed(socketUrl)) {
            subscriber.error(this.originNotAllowed(socketUrl));
            return;
          }
          const openedSocket =
            connection.protocols.length > 0
              ? new WebSocket(socketUrl, connection.protocols)
              : new WebSocket(socketUrl);
          socket = openedSocket;
          openedSocket.onopen = () => {
            this.liveSockets.set(connectionKey, openedSocket);
            subscriber.next({ kind: 'status', connected: true });
            if (
              prepared.message === null ||
              prepared.message === undefined ||
              prepared.message === ''
            ) {
              return;
            }
            openedSocket.send(
              typeof prepared.message === 'string'
                ? prepared.message
                : JSON.stringify(prepared.message),
            );
          };
          openedSocket.onmessage = (event) => {
            subscriber.next({ kind: 'message', payload: this.parseWebsocketPayload(event.data) });
          };
          openedSocket.onerror = () => {
            forgetSocket();
            if (closedByTeardown) {
              return;
            }
            subscriber.next({ kind: 'status', connected: false });
            subscriber.error(new Error(`WebSocket source "${connection.url}" returned an error.`));
          };
          openedSocket.onclose = () => {
            forgetSocket();
            if (closedByTeardown) {
              return;
            }
            // Erroring rather than completing is what lets the shared stream reconnect:
            // a completed stream is final and would leave the view frozen on stale data.
            subscriber.next({ kind: 'status', connected: false });
            subscriber.error(new Error(`WebSocket source "${connection.url}" closed.`));
          };
        })
        .catch((error) => {
          if (closedByTeardown) {
            return;
          }
          subscriber.next({ kind: 'status', connected: false });
          subscriber.error(
            error instanceof Error ? error : new Error('Failed to open WebSocket connection.'),
          );
        });
      return cleanup;
    });
  }

  private isLivePreparedSource(prepared: PreparedSource): prepared is PreparedLiveSource {
    return (
      prepared.type === NgxViewBuilderDataSourceTypeEnum.Websocket ||
      prepared.type === NgxViewBuilderDataSourceTypeEnum.EventStream
    );
  }

  /**
   * One stream per url, shared by every source and consumer reading it, reconnecting on
   * its own: the same rules as a websocket. The delay is the server's `retry:` when it
   * sent one, the websocket backoff otherwise.
   */
  private resolveSharedEventStreamConnection$(prepared: PreparedEventStream): Observable<ILiveSocketEvent> {
    const connectionKey = `sse|${prepared.url}`;
    const existing$ = this.liveSocketConnections.get(connectionKey);
    if (existing$) {
      return existing$;
    }
    const connection$ = this.createEventStreamConnection$(prepared, connectionKey).pipe(
      retry({
        delay: (_error, retryCount) =>
          timer(this.eventStreamResume.get(connectionKey)?.retryMs ?? this.resolveWebsocketRetryDelay(retryCount)),
        resetOnSuccess: true,
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.liveSocketConnections.set(connectionKey, connection$);
    return connection$;
  }

  /**
   * The raw stream, read with `fetch` rather than `EventSource` so the host can put
   * headers on it. Parses the text/event-stream format: `event:`, `data:` (several lines
   * join with a newline), `id:` and `retry:`; a blank line ends an event. The end of the
   * response is an error, so `retry` reconnects, sending the last id back.
   */
  private createEventStreamConnection$(
    prepared: PreparedEventStream,
    connectionKey: string,
  ): Observable<ILiveSocketEvent> {
    return new Observable<ILiveSocketEvent>((subscriber) => {
      if (typeof fetch !== 'function' || typeof TextDecoder === 'undefined') {
        subscriber.error(new Error('Event streams are not supported in this environment.'));
        return undefined;
      }
      const controller = new AbortController();
      let closedByTeardown = false;
      const resume = this.eventStreamResume.get(connectionKey) ?? {};
      this.eventStreamResume.set(connectionKey, resume);

      const run = async (): Promise<void> => {
        const connection = await this.resolveEventStreamConnection(prepared);
        if (closedByTeardown) {
          return;
        }
        if (!this.isUrlAllowed(connection.url)) {
          throw this.originNotAllowed(connection.url);
        }
        const headers: Record<string, string> = { Accept: 'text/event-stream', ...connection.headers };
        if (resume.lastEventId) {
          headers['Last-Event-ID'] = resume.lastEventId;
        }
        const response = await fetch(connection.url, {
          headers,
          cache: 'no-store',
          credentials: connection.withCredentials ? 'include' : 'same-origin',
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          throw new Error(`Event stream "${connection.url}" answered ${response.status}.`);
        }
        subscriber.next({ kind: 'status', connected: true });

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let eventType = '';
        let dataLines: string[] = [];
        let dataChars = 0;
        const dispatch = (): void => {
          if (dataLines.length) {
            subscriber.next({
              kind: 'message',
              eventType: eventType || 'message',
              payload: this.parseWebsocketPayload(dataLines.join('\n')),
            });
          }
          eventType = '';
          dataLines = [];
          dataChars = 0;
        };
        const readLine = (line: string): void => {
          if (line === '') {
            dispatch();
            return;
          }
          if (line.startsWith(':')) {
            return;
          }
          const colon = line.indexOf(':');
          const field = colon < 0 ? line : line.slice(0, colon);
          let value = colon < 0 ? '' : line.slice(colon + 1);
          if (value.startsWith(' ')) {
            value = value.slice(1);
          }
          if (field === 'event') {
            eventType = value;
          } else if (field === 'data') {
            dataLines.push(value);
            dataChars += value.length;
            if (dataChars > DataSourceService.EVENT_STREAM_MAX_EVENT_CHARS) {
              throw new Error(`Event stream "${connection.url}" sent an event larger than 1 MB.`);
            }
          } else if (field === 'id' && !value.includes('\u0000')) {
            resume.lastEventId = value;
          } else if (field === 'retry' && /^\d+$/.test(value)) {
            const { min, max } = DataSourceService.EVENT_STREAM_RETRY_MS;
            resume.retryMs = Math.min(max, Math.max(min, Number(value)));
          }
        };

        for (;;) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          let match: RegExpExecArray | null;
          const lineBreak = /\r\n|\r|\n/g;
          let consumed = 0;
          while ((match = lineBreak.exec(buffer))) {
            // A lone \r at the end may be the first half of \r\n: wait for the next chunk.
            if (match[0] === '\r' && match.index === buffer.length - 1) {
              break;
            }
            readLine(buffer.slice(consumed, match.index));
            consumed = match.index + match[0].length;
          }
          buffer = buffer.slice(consumed);
          if (buffer.length > DataSourceService.EVENT_STREAM_MAX_EVENT_CHARS) {
            throw new Error(`Event stream "${connection.url}" sent a line larger than 1 MB.`);
          }
        }
        if (!closedByTeardown) {
          throw new Error(`Event stream "${connection.url}" closed.`);
        }
      };

      run().catch((error) => {
        if (closedByTeardown) {
          return;
        }
        subscriber.next({ kind: 'status', connected: false });
        subscriber.error(error instanceof Error ? error : new Error('Failed to open the event stream.'));
      });

      return () => {
        closedByTeardown = true;
        controller.abort();
      };
    });
  }

  /** An authorizer set on this instance wins; otherwise the first project layer providing one. */
  private async resolveEventStreamConnection(
    prepared: PreparedEventStream,
  ): Promise<{ url: string; headers: Record<string, string>; withCredentials: boolean }> {
    const fallback = { url: prepared.url, headers: {}, withCredentials: false };
    const authorizer =
      this.eventStreamAuthorizer ??
      this.projectLayers.find((candidate) => typeof candidate?.authorizeEventStream === 'function')
        ?.authorizeEventStream ??
      null;
    if (!authorizer) {
      return fallback;
    }
    const resolved = (await authorizer({ sourceName: prepared.name, url: prepared.url })) as
      | INgxViewBuilderEventStreamConnection
      | null
      | undefined;
    if (!resolved) {
      return fallback;
    }
    const headers = Object.fromEntries(
      Object.entries(resolved.headers ?? {})
        .map(([name, value]) => [String(name).trim(), String(value ?? '')] as const)
        .filter(([name]) => name.length > 0),
    );
    return {
      url: String(resolved.url ?? '').trim() || fallback.url,
      headers,
      withCredentials: resolved.withCredentials === true,
    };
  }

  /**
   * A path such as `/api/ws/orders` is resolved against the page: https becomes wss and
   * http becomes ws. Browsers before 2024 accept only absolute ws(s) urls, and a page on
   * https may only open wss, so this also keeps a deployed view secure without editing it.
   */
  private toWebsocketUrl(url: string): string {
    if (/^wss?:\/\//i.test(url) || typeof window === 'undefined') {
      return url;
    }
    try {
      const absolute = new URL(url, window.location.href);
      absolute.protocol = absolute.protocol === 'https:' ? 'wss:' : 'ws:';
      return absolute.toString();
    } catch {
      return url;
    }
  }

  /** An authorizer set on this instance wins; otherwise the first project layer providing one. */
  private resolveWebsocketAuthorizer(): NgxViewBuilderWebsocketAuthorizer | null {
    if (this.websocketAuthorizer) {
      return this.websocketAuthorizer;
    }
    const layer = this.projectLayers.find(
      (candidate) => typeof candidate?.authorizeWebsocket === 'function',
    );
    return layer?.authorizeWebsocket ?? null;
  }

  /**
   * Asks the host what this connection should really be. Without a registered authorizer
   * the source connects exactly as configured, which is what keeps the common case simple.
   */
  private async resolveWebsocketConnection(
    prepared: Extract<PreparedSource, { type: NgxViewBuilderDataSourceTypeEnum.Websocket }>,
  ): Promise<{ url: string; protocols: string[] }> {
    const fallback = { url: prepared.url, protocols: [...prepared.protocols] };
    const authorizer = this.resolveWebsocketAuthorizer();
    if (!authorizer) {
      return fallback;
    }
    const resolved = (await authorizer({
      sourceName: prepared.name,
      url: prepared.url,
      protocols: [...prepared.protocols],
    })) as INgxViewBuilderWebsocketConnection | null | undefined;
    if (!resolved) {
      return fallback;
    }
    const url = String(resolved.url ?? '').trim();
    return {
      url: url || fallback.url,
      protocols: Array.isArray(resolved.protocols)
        ? resolved.protocols.map((protocol) => String(protocol ?? '').trim()).filter(Boolean)
        : fallback.protocols,
    };
  }

  private parseWebsocketPayload(data: unknown): unknown {
    if (typeof data !== 'string') {
      return data;
    }
    const trimmed = data.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return data;
      }
    }
    return data;
  }

  private resolveParamsForElement(
    elementSource: IElementDataSource | null,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): Map<string, unknown> {
    const paramMap = new Map<string, unknown>();
    const params = this.normalizeParamMappings(elementSource?.params);
    params.forEach((param) => {
      if (param.isPlainValue) {
        paramMap.set(param.name, param.value);
        return;
      }
      const path = param.value || param.name;
      const resolvedPath = this.resolveContextualDataPath(path, contextElement);
      let resolvedValue = this.resolvePathValue(resolvedPath, runtimeContext);

      if (resolvedValue === undefined && resolvedPath !== path) {
        resolvedValue = this.resolvePathValue(path, runtimeContext);
      }

      paramMap.set(param.name, resolvedValue);
    });
    return paramMap;
  }

  private resolveContextualDataPath(path: string, contextElement?: ElementBaseModel): string {
    const normalizedPath = String(path ?? '')
      .trim()
      .replace(/^\{/, '')
      .replace(/\}$/, '');

    if (!normalizedPath) {
      return '';
    }

    const contextualPath =
      contextElement && (normalizedPath.includes('row.') || normalizedPath.includes('panel.'))
        ? this.expressionService.replacePlaceholder(contextElement, normalizedPath)
        : normalizedPath;

    return resolveElementRowScopedPath(contextElement, contextualPath, (dataPath) =>
      this.dataService.getValue(dataPath),
    );
  }

  private normalizeParamMappings(params: unknown): IDataSourceParamMapping[] {
    if (!Array.isArray(params)) {
      return [];
    }
    return params
      .map((raw) => {
        const value = raw as Record<string, unknown>;
        // Element bindings store { name, value }; action params are documented (and saved
        // by the action editor) as { param, path }. Both describe the same mapping.
        const name = String(value['name'] ?? value['param'] ?? value['paramName'] ?? '').trim();
        if (!name) {
          return null;
        }
        return {
          name,
          value: String(value['value'] ?? value['path'] ?? ''),
          isPlainValue: Boolean(value['isPlainValue']),
        } as IDataSourceParamMapping;
      })
      .filter((value): value is IDataSourceParamMapping => value !== null);
  }

  /**
   * Fills the `{placeholders}` of a URL template. A placeholder in the path (`/cities/{countryId}`)
   * is required: without a value the request is skipped, which is what a dependent list wants
   * before its parent has a value. A placeholder in the query string (`?q={search}`) is an
   * optional filter: when its value is empty the whole `name=value` pair is left out, so
   * `/customers?q={search}&status={status}` with nothing picked becomes `/customers`.
   */
  private resolveUrlTemplate(
    template: string,
    params: Map<string, unknown>,
    runtimeContext?: Record<string, unknown>,
  ): {
    url: string;

    hasMissingParams: boolean;
  } {
    const placeholders = this.extractParamsFromUrl(template);
    if (placeholders.length === 0) {
      return { url: template, hasMissingParams: false };
    }
    const resolve = (placeholder: string): string => {
      const mappedValue = params.has(placeholder)
        ? params.get(placeholder)
        : this.resolvePathValue(placeholder, runtimeContext);
      return this.serializeForUrl(mappedValue);
    };
    const questionMarkIndex = template.indexOf('?');
    const pathTemplate = questionMarkIndex === -1 ? template : template.slice(0, questionMarkIndex);
    const queryTemplate = questionMarkIndex === -1 ? '' : template.slice(questionMarkIndex + 1);

    let hasMissingParams = false;
    const path = this.extractParamsFromUrl(pathTemplate).reduce((currentPath, placeholder) => {
      const serializedValue = resolve(placeholder);
      if (!serializedValue.length) {
        hasMissingParams = true;
      }
      return currentPath.replaceAll(`{${placeholder}}`, encodeURIComponent(serializedValue));
    }, pathTemplate);
    if (!queryTemplate) {
      return { url: path, hasMissingParams };
    }

    const queryPairs = queryTemplate
      .split('&')
      .map((pair) => {
        const pairPlaceholders = this.extractParamsFromUrl(pair);
        if (pairPlaceholders.length === 0) {
          return pair;
        }
        let hasValue = false;
        let hasLiteralValue = false;
        const equalsIndex = pair.indexOf('=');
        const valuePart = equalsIndex === -1 ? pair : pair.slice(equalsIndex + 1);
        if (valuePart.replace(/\{[^}]+\}/g, '').length > 0) {
          hasLiteralValue = true;
        }
        const resolvedPair = pairPlaceholders.reduce((currentPair, placeholder) => {
          const serializedValue = resolve(placeholder);
          if (serializedValue.length) {
            hasValue = true;
          }
          return currentPair.replaceAll(`{${placeholder}}`, encodeURIComponent(serializedValue));
        }, pair);
        // A filter nobody filled in is left out instead of being sent as `status=`.
        return hasValue || hasLiteralValue ? resolvedPair : null;
      })
      .filter((pair): pair is string => pair !== null && pair.length > 0);

    return {
      url: queryPairs.length > 0 ? `${path}?${queryPairs.join('&')}` : path,
      hasMissingParams,
    };
  }

  private replacePlaceholders(
    value: unknown,
    params: Map<string, unknown>,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      const exactTokenMatch = value.match(/^\{([^}]+)\}$/);
      if (exactTokenMatch) {
        const token = String(exactTokenMatch[1] ?? '').trim();
        const mappedValue = params.has(token)
          ? params.get(token)
          : this.resolvePathValue(token, runtimeContext);
        return mappedValue;
      }
      return value.replace(/\{([^}]+)\}/g, (_: string, token: string) => {
        const mappedValue = params.has(token)
          ? params.get(token)
          : this.resolvePathValue(token, runtimeContext);
        return this.serializeForUrl(mappedValue);
      });
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.replacePlaceholders(item, params, runtimeContext));
    }
    if (value && typeof value === 'object') {
      const objectValue = value as Record<string, unknown>;
      const nextValue: Record<string, unknown> = {};
      Object.keys(objectValue).forEach((key) => {
        nextValue[key] = this.replacePlaceholders(objectValue[key], params, runtimeContext);
      });
      return nextValue;
    }
    return value;
  }

  private resolveTemplateExpressions(
    value: unknown,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    if (typeof value === 'string') {
      const template = String(value ?? '');
      const exactMatch = template.match(/^\{\{([^}]+)\}\}$/);
      if (exactMatch) {
        return this.evaluateTemplateExpression(
          String(exactMatch[1] ?? ''),
          contextElement,
          runtimeContext,
        );
      }
      return template.replace(/\{\{([^}]+)\}\}/g, (_: string, expression: string) => {
        const result = this.evaluateTemplateExpression(expression, contextElement, runtimeContext);
        if (result === null || result === undefined) {
          return '';
        }
        if (typeof result === 'object') {
          try {
            return JSON.stringify(result);
          } catch {
            return '';
          }
        }
        return String(result);
      });
    }
    if (Array.isArray(value)) {
      return value.map((item) =>
        this.resolveTemplateExpressions(item, contextElement, runtimeContext),
      );
    }
    if (value && typeof value === 'object') {
      const source = value as Record<string, unknown>;
      const nextValue: Record<string, unknown> = {};
      Object.keys(source).forEach((key) => {
        nextValue[key] = this.resolveTemplateExpressions(
          source[key],
          contextElement,
          runtimeContext,
        );
      });
      return nextValue;
    }
    return value;
  }

  private applyLocalDataFunction(
    source: DataSourceModel,
    preparedData: unknown,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const rawFunction = String(
      source.params?.['dataFunction'] ?? source.params?.['localFunction'] ?? '',
    ).trim();
    if (!rawFunction) {
      return preparedData;
    }
    const expression = this.normalizeExpression(rawFunction, contextElement);
    if (!expression) {
      return preparedData;
    }
    try {
      const context = {
        ...(runtimeContext ?? {}),
        data: preparedData,
      } as Record<string, unknown>;
      return this.expressionService.runPropertyConditionSync(context, expression);
    } catch (error) {
      throw new Error(
        `Data source "${source.name}" dataFunction error: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  private normalizePayloadTemplate(value: unknown, sourceName: string): unknown {
    if (typeof value !== 'string') {
      return value;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    if (/^\{[^{}]+\}$/.test(trimmed)) {
      return trimmed;
    }
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return value;
    }
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new Error(`Data source "${sourceName}" body JSON is invalid.`);
    }
  }

  private mergeTableRequestPayload(
    method: string,
    payload: unknown,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    if (!this.shouldMergeTableRequest(method, contextElement)) {
      return payload;
    }
    const tableRequest = this.resolveTableRequestPayload(contextElement, runtimeContext);
    if (!tableRequest) {
      return payload;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return tableRequest;
    }
    const payloadObject = payload as Record<string, unknown>;
    const incomingPaging = this.normalizePagingParams(payloadObject['pagingParams']);
    const incomingParams = this.normalizeUnknownArray(payloadObject['params']);
    const incomingExtendedParams = this.normalizeExtendedParams(payloadObject['extendedParams']);
    return {
      ...payloadObject,
      pagingParams: incomingPaging
        ? {
            ...incomingPaging,
            ...tableRequest.pagingParams,
          }
        : tableRequest.pagingParams,
      params: this.mergeTableParams(incomingParams, tableRequest.params),
      extendedParams: this.mergeExtendedParams(
        incomingExtendedParams ?? [],
        tableRequest.extendedParams,
      ),
    };
  }

  private mergeTableParams(incomingParams: unknown[] | null, tableParams: unknown[]): unknown[] {
    const normalizedIncoming = Array.isArray(incomingParams) ? [...incomingParams] : [];
    const normalizedTable = Array.isArray(tableParams) ? [...tableParams] : [];
    if (normalizedIncoming.length === 0) {
      return normalizedTable;
    }
    if (normalizedTable.length === 0) {
      return normalizedIncoming;
    }
    return [...normalizedIncoming, ...normalizedTable];
  }

  private shouldMergeTableRequest(method: string, contextElement?: ElementBaseModel): boolean {
    const normalizedMethod = String(method ?? '')
      .trim()
      .toUpperCase();
    if (normalizedMethod !== 'TABLE-POST') {
      return false;
    }
    if (!contextElement || typeof contextElement !== 'object') {
      return false;
    }
    const contextRecord = contextElement as Record<string, unknown>;
    const tableSourceName = String(contextRecord['tableDataSourceName'] ?? '').trim();
    if (tableSourceName.length > 0) {
      return true;
    }
    // Tables and list grids bind through the `dataSource` mapper now; the legacy
    // `tableDataSourceName` picker is only present on older pages.
    const elementType = String(contextRecord['type'] ?? '').trim();
    if (elementType !== ElementTypesEnum.LIST_GRID && elementType !== ElementTypesEnum.TABLE) {
      return false;
    }
    const dataSource = contextRecord['dataSource'] as Record<string, unknown> | undefined;
    return String(dataSource?.['name'] ?? '').trim().length > 0;
  }

  private normalizeRequestMethod(method: string): string {
    const normalized = String(method ?? '')
      .trim()
      .toUpperCase();
    if (normalized === 'TABLE-POST') {
      return 'POST';
    }
    return normalized;
  }

  private normalizeWebsocketMessageMode(value: unknown): NgxViewBuilderWebsocketMessageMode {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    return normalized === NgxViewBuilderWebsocketMessageModeEnum.PushValuesInArray.toLowerCase()
      ? NgxViewBuilderWebsocketMessageModeEnum.PushValuesInArray
      : NgxViewBuilderWebsocketMessageModeEnum.ReplaceCurrent;
  }

  private normalizeResponseType(value: unknown): DataSourceRequestResponseType {
    const normalized = String(value ?? 'json')
      .trim()
      .toLowerCase();
    if (normalized === 'text' || normalized === 'blob' || normalized === 'arraybuffer') {
      return normalized;
    }
    return 'json';
  }

  private resolvePreparedResponseType(
    source: DataSourceModel,
    runtimeContext?: Record<string, unknown>,
  ): DataSourceRequestResponseType {
    const runtimeValue =
      runtimeContext && typeof runtimeContext === 'object'
        ? runtimeContext['__pfDataSourceResponseType']
        : undefined;
    return this.normalizeResponseType(runtimeValue ?? source.params?.['responseType']);
  }

  private resolvePreparedObserveResponse(
    source: DataSourceModel,
    runtimeContext?: Record<string, unknown>,
  ): boolean {
    const runtimeValue =
      runtimeContext && typeof runtimeContext === 'object'
        ? runtimeContext['__pfObserveResponse']
        : undefined;
    if (typeof runtimeValue === 'boolean') {
      return runtimeValue;
    }
    const configuredValue = source.params?.['observeResponse'];
    if (typeof configuredValue === 'string') {
      const normalized = configuredValue.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return (
        normalized !== 'false' && normalized !== '0' && normalized !== 'off' && normalized !== 'no'
      );
    }
    return Boolean(configuredValue);
  }

  private resolveTableRequestPayload(
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): ITableRequestPayload | null {
    const namespace = this.resolveRequestContextNamespace(contextElement);
    const tableName = String((contextElement as Record<string, unknown>)?.['name'] ?? '').trim();
    const sources: unknown[] = [];
    if (runtimeContext && typeof runtimeContext === 'object') {
      if (tableName) {
        sources.push(get(runtimeContext, `${namespace}.${tableName}.request`));
      }
      sources.push(get(runtimeContext, `${namespace}.request`));
    }
    if (tableName) {
      sources.push(this.dataService.getValue(`${namespace}.${tableName}.request`));
    }
    sources.push(this.dataService.getValue(`${namespace}.request`));
    for (const source of sources) {
      const normalized = this.normalizeTableRequestPayload(source);
      if (normalized) {
        return normalized;
      }
    }
    return null;
  }

  private resolveRequestContextNamespace(
    contextElement?: ElementBaseModel,
  ): '__table' | '__listGrid' {
    return String((contextElement as Record<string, unknown>)?.['type'] ?? '').trim() ===
      ElementTypesEnum.LIST_GRID
      ? '__listGrid'
      : '__table';
  }

  private normalizeTableRequestPayload(value: unknown): ITableRequestPayload | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const source = value as Record<string, unknown>;
    const pagingParams = this.normalizePagingParams(source['pagingParams']);
    const params = this.normalizeUnknownArray(source['params']);
    const extendedParams = this.normalizeExtendedParams(source['extendedParams']);
    if (!pagingParams || !params || !extendedParams) {
      return null;
    }
    return {
      pagingParams,
      params,
      extendedParams,
    };
  }

  private normalizePagingParams(value: unknown): ITableRequestPayload['pagingParams'] | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const source = value as Record<string, unknown>;
    const rawCnt = source['cnt'];
    const parsedCnt = Number(rawCnt);
    const rawPageSize = Number(source['pageSize']);
    const rawSkipRows = Number(source['skipRows']);
    return {
      cnt:
        rawCnt === null || rawCnt === undefined || rawCnt === ''
          ? null
          : Number.isFinite(parsedCnt)
            ? parsedCnt
            : null,
      orderClause: String(source['orderClause'] ?? ''),
      pageSize: Number.isFinite(rawPageSize) && rawPageSize >= 0 ? Math.floor(rawPageSize) : 0,
      skipRows: Number.isFinite(rawSkipRows) && rawSkipRows >= 0 ? Math.floor(rawSkipRows) : 0,
      totalCountUsed: Boolean(source['totalCountUsed']),
    };
  }

  private normalizeUnknownArray(value: unknown): unknown[] | null {
    if (!Array.isArray(value)) {
      return null;
    }
    return [...value];
  }

  private normalizeExtendedParams(value: unknown): ITableExtendedParam[] | null {
    if (!Array.isArray(value)) {
      return null;
    }
    const normalized = value
      .map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          return null;
        }
        const source = item as Record<string, unknown>;
        const paramName = String(source['paramName'] ?? '').trim();
        if (!paramName) {
          return null;
        }
        return {
          paramName,
          paramValue: source['paramValue'],
        } as ITableExtendedParam;
      })
      .filter((item): item is ITableExtendedParam => item !== null);
    return normalized;
  }

  private mergeExtendedParams(
    base: ITableExtendedParam[],
    incoming: ITableExtendedParam[] | null,
  ): ITableExtendedParam[] {
    if (!incoming || incoming.length === 0) {
      return [...base];
    }
    const byName = new Map<string, ITableExtendedParam>();
    base.forEach((item) => byName.set(String(item.paramName ?? '').trim(), item));
    incoming.forEach((item) => byName.set(String(item.paramName ?? '').trim(), item));
    return Array.from(byName.values());
  }

  private resolvePathValue(path: string, runtimeContext?: Record<string, unknown>): unknown {
    const normalizedPath = String(path ?? '')
      .trim()
      .replace(/^\{/, '')
      .replace(/\}$/, '');
    if (!normalizedPath) {
      return undefined;
    }
    if (runtimeContext && typeof runtimeContext === 'object') {
      const runtimeValue = get(runtimeContext, normalizedPath);
      if (runtimeValue !== undefined) {
        return runtimeValue;
      }
    }
    const directValue = this.dataService.getValue(normalizedPath);
    if (directValue !== undefined) {
      return directValue;
    }
    if (!normalizedPath.startsWith('__')) {
      const runtimeVariableValue = this.dataService.getValue(`__variables.${normalizedPath}`);
      if (runtimeVariableValue !== undefined) {
        return runtimeVariableValue;
      }
    }
    return directValue;
  }

  private buildRuntimeContext(
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): Record<string, unknown> {
    const context = this.dataService.buildRuntimeContext(runtimeContext);
    if (contextElement?.dataPath) {
      context['__contextDataPath'] = contextElement.dataPath;
    }
    return context;
  }

  private evaluateTemplateExpression(
    expression: string,
    contextElement?: ElementBaseModel,
    runtimeContext?: Record<string, unknown>,
  ): unknown {
    const normalizedExpression = this.normalizeExpression(expression, contextElement);
    if (!normalizedExpression) {
      return undefined;
    }
    try {
      return this.expressionService.runPropertyConditionSync(
        runtimeContext ?? {},
        normalizedExpression,
      );
    } catch {
      return undefined;
    }
  }

  private normalizeExpression(expression: string, contextElement?: ElementBaseModel): string {
    const withoutBraces = String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .trim();
    if (!withoutBraces) {
      return '';
    }
    if (!contextElement) {
      return withoutBraces;
    }
    return this.expressionService.applyContextToExpression(withoutBraces, contextElement);
  }

  private extractParamsFromUrl(url: string): string[] {
    const regex = /\{([^}]+)\}/g;
    return Array.from(url.matchAll(regex), (match) => match[1]);
  }

  private serializeForUrl(value: unknown): string {
    if (Array.isArray(value)) {
      if (value.length === 0) {
        return '';
      }
      return String(value[0] ?? '');
    }
    if (value === null || value === undefined) {
      return '';
    }
    return String(value);
  }

  private findRouteData(key: string): unknown {
    const root = this.router?.routerState?.snapshot?.root;
    if (!root) {
      return null;
    }
    return this.findRouteDataRecursive(root, key);
  }

  private findRouteDataRecursive(snapshot: ActivatedRouteSnapshot, key: string): unknown {
    if (Object.prototype.hasOwnProperty.call(snapshot.data, key)) {
      return snapshot.data[key];
    }
    for (const child of snapshot.children) {
      const found = this.findRouteDataRecursive(child, key);
      if (found !== undefined) {
        return found;
      }
    }
    return undefined;
  }

  private async applyPendingReturnReloadEntry(
    entry: INgxViewBuilderPendingReturnReloadEntry,
  ): Promise<boolean> {
    const targetNames = this.normalizeElementNames(entry?.elementNames ?? []);
    if (targetNames.length === 0) {
      return true;
    }
    let matchedAnyTarget = false;
    const reloaded = new Set<string>();
    for (const elementName of targetNames) {
      const targetElement = this.resolveElementByName(elementName);
      if (!targetElement) {
        continue;
      }
      matchedAnyTarget = true;
      const sourceName = this.resolvePrimaryDataSourceName(targetElement);
      if (!sourceName) {
        continue;
      }
      const reloadKey = `${elementName}::${sourceName}`;
      if (reloaded.has(reloadKey)) {
        continue;
      }
      reloaded.add(reloadKey);
      try {
        await firstValueFrom(
          this.reloadDataSource$(sourceName, targetElement, { __pfReturnReload: true }),
        );
      } catch (error) {
        console.warn('[DataSourceService] Failed to apply reload-on-return.', {
          elementName,
          dataSourceName: sourceName,
          error: error instanceof Error ? error.message : error,
        });
      }
    }
    return matchedAnyTarget;
  }

  private notifyContextElementDataSourceChanged(
    sourceName: string,
    contextElement: ElementBaseModel,
    result: unknown,
  ): void {
    const primaryDataSourceName = this.resolvePrimaryDataSourceName(contextElement);
    if (!primaryDataSourceName || primaryDataSourceName !== sourceName) {
      return;
    }
    const source = this.getSource(sourceName);
    contextElement['onDataSourceChanged']?.fire({
      dataSource: source,
      result,
    });
  }

  private resolveElementByName(elementName: string): ElementBaseModel | null {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    return (
      this.structureService.getPreviewElement(normalizedName) ??
      this.structureService.getElement(normalizedName) ??
      null
    );
  }

  private resolvePrimaryDataSourceName(element: ElementBaseModel | null | undefined): string {
    const record =
      element && typeof element === 'object' ? (element as Record<string, unknown>) : null;
    if (!record) {
      return '';
    }
    const tableDataSourceName = String(record['tableDataSourceName'] ?? '').trim();
    if (tableDataSourceName) {
      return tableDataSourceName;
    }
    const dataSource = record['dataSource'];
    if (dataSource && typeof dataSource === 'object') {
      const nestedName = String((dataSource as Record<string, unknown>)['name'] ?? '').trim();
      if (nestedName) {
        return nestedName;
      }
    }
    return String(record['dataSourceName'] ?? '').trim();
  }

  private normalizeElementNames(value: string[] | string): string[] {
    return normalizeStringList(value);
  }

  private readPendingReturnReloadEntries(): INgxViewBuilderPendingReturnReloadEntry[] {
    if (typeof sessionStorage === 'undefined') {
      return [];
    }
    try {
      const raw = SessionStorageService.getItem(this.pendingReturnReloadsStorageKey);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }
      const cutoff = Date.now() - this.pendingReturnReloadTtlMs;
      return parsed
        .map((entry) => {
          if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            return null;
          }
          const record = entry as Record<string, unknown>;
          const createdAt = Number(record['createdAt']);
          const elementNames = this.normalizeElementNames(
            Array.isArray(record['elementNames']) ? (record['elementNames'] as string[]) : [],
          );
          if (!Number.isFinite(createdAt) || createdAt < cutoff || elementNames.length === 0) {
            return null;
          }
          return {
            id: String(record['id'] ?? '').trim() || `reload-${createdAt}`,
            elementNames,
            createdAt,
          } satisfies INgxViewBuilderPendingReturnReloadEntry;
        })
        .filter((entry): entry is INgxViewBuilderPendingReturnReloadEntry => entry !== null);
    } catch {
      return [];
    }
  }

  private writePendingReturnReloadEntries(
    entries: INgxViewBuilderPendingReturnReloadEntry[],
  ): void {
    if (typeof sessionStorage === 'undefined') {
      return;
    }
    if (!Array.isArray(entries) || entries.length === 0) {
      SessionStorageService.removeItem(this.pendingReturnReloadsStorageKey);
      return;
    }
    SessionStorageService.setItem(this.pendingReturnReloadsStorageKey, JSON.stringify(entries));
  }

  private normalizeSourceType(value: unknown): NgxViewBuilderDataSourceType {
    const normalized = String(value ?? NgxViewBuilderDataSourceTypeEnum.Rest)
      .trim()
      .toLowerCase();
    if (
      normalized === NgxViewBuilderDataSourceTypeEnum.Route ||
      normalized === NgxViewBuilderDataSourceTypeEnum.Local ||
      normalized === NgxViewBuilderDataSourceTypeEnum.Websocket ||
      normalized === NgxViewBuilderDataSourceTypeEnum.EventStream
    ) {
      return normalized;
    }
    return NgxViewBuilderDataSourceTypeEnum.Rest;
  }

  private getObservableCacheEntry(cacheKey: string): Observable<unknown> | null {
    const cached$ = this.observableCache.get(cacheKey) ?? null;
    if (!cached$) {
      return null;
    }
    this.observableCache.delete(cacheKey);
    this.observableCache.set(cacheKey, cached$);
    return cached$;
  }

  private setObservableCacheEntry(cacheKey: string, stream$: Observable<unknown>): void {
    if (this.observableCache.has(cacheKey)) {
      this.observableCache.delete(cacheKey);
    }
    this.observableCache.set(cacheKey, stream$);
    while (this.observableCache.size > this.maxObservableCacheEntries) {
      const oldestKey = this.observableCache.keys().next().value as string | undefined;
      if (!oldestKey) {
        break;
      }
      this.observableCache.delete(oldestKey);
    }
  }

  private deleteObservableCacheEntry(cacheKey: string): void {
    this.observableCache.delete(cacheKey);
  }
}
