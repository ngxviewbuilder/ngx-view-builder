import { InjectionToken } from '@angular/core';
import type {
  INgxViewBuilderDataSourceLoadFailedEvent,
  INgxViewBuilderDataSourceLoadedEvent,
  INgxViewBuilderDataSourceLoadingEvent,
  INgxViewBuilderDataSourceReloadedEvent,
  IElementValidateEvent,
  IElementValueChangedEvent,
  IElementValueChangingEvent,
  INgxViewBuilderCompleteEvent,
  INgxViewBuilderCurrentPageEvent,
  INgxViewBuilderDialogClosedEvent,
  INgxViewBuilderExtensionsConfig,
  INgxViewBuilderLanguageEvent,
  INgxViewBuilderRenderEvent,
  INgxViewBuilderRuleEvaluatedEvent,
  INgxViewBuilderRuleEvaluatingEvent,
  INgxViewBuilderSaveRequestedEvent,
  INgxViewBuilderStructureEvent,
  INgxViewBuilderTabEvent,
  INgxViewBuilderTriggerHandledEvent,
  INgxViewBuilderTriggerHandlingEvent,
  INgxViewBuilderValidationEvent,
  INgxViewBuilderElementPropertyChangedEvent,
  INgxViewBuilderElementPropertyChangingEvent,
  NgxViewBuilderWebsocketAuthorizer,
  NgxViewBuilderEventStreamAuthorizer,
} from './ngx-view-builder-api.types';
import type { IValueChangedEvent, IValueChangingEvent } from '../interfaces/event.interface';
import type { NgxViewBuilderApiService } from './ngx-view-builder-api.service';

export interface INgxViewBuilderProjectLayerContext {
  api: NgxViewBuilderApiService;

  layer: INgxViewBuilderProjectLayer;
}

export type NgxViewBuilderProjectLayerExtensionsFactory =
  | INgxViewBuilderExtensionsConfig
  | null
  | undefined
  | (() => INgxViewBuilderExtensionsConfig | null | undefined);

export interface INgxViewBuilderProjectLayer {
  id: string;

  title?: string;

  description?: string;

  order?: number;

  extensions?: NgxViewBuilderProjectLayerExtensionsFactory;

  setup?: (context: INgxViewBuilderProjectLayerContext) => void | Promise<void>;

  onValueChanging?: (
    event: IValueChangingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onValueChanged?: (event: IValueChangedEvent, context: INgxViewBuilderProjectLayerContext) => void;

  onElementValueChanging?: (
    event: IElementValueChangingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onElementValueChanged?: (
    event: IElementValueChangedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onElementPropertyChanging?: (
    event: INgxViewBuilderElementPropertyChangingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onElementPropertyChanged?: (
    event: INgxViewBuilderElementPropertyChangedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onDataSourceLoading?: (
    event: INgxViewBuilderDataSourceLoadingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onDataSourceLoaded?: (
    event: INgxViewBuilderDataSourceLoadedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onDataSourceLoadFailed?: (
    event: INgxViewBuilderDataSourceLoadFailedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onDataSourceReloaded?: (
    event: INgxViewBuilderDataSourceReloadedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onStructureChanged?: (
    event: INgxViewBuilderStructureEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onLanguageChanged?: (
    event: INgxViewBuilderLanguageEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onTabChanged?: (event: INgxViewBuilderTabEvent, context: INgxViewBuilderProjectLayerContext) => void;

  onTabChangeRequested?: (
    event: INgxViewBuilderTabEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onValidated?: (
    event: INgxViewBuilderValidationEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onValidating?: (
    event: IElementValidateEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onComplete?: (
    event: INgxViewBuilderCompleteEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onSaveRequested?: (
    event: INgxViewBuilderSaveRequestedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onBeforeRender?: (
    event: INgxViewBuilderRenderEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onRender?: (event: INgxViewBuilderRenderEvent, context: INgxViewBuilderProjectLayerContext) => void;

  onAfterRender?: (
    event: INgxViewBuilderRenderEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onElementRender?: (
    event: INgxViewBuilderRenderEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onElementAfterRender?: (
    event: INgxViewBuilderRenderEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onTriggerHandling?: (
    event: INgxViewBuilderTriggerHandlingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onTriggerHandled?: (
    event: INgxViewBuilderTriggerHandledEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onRuleEvaluating?: (
    event: INgxViewBuilderRuleEvaluatingEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onRuleEvaluated?: (
    event: INgxViewBuilderRuleEvaluatedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onCurrentPageChanged?: (
    event: INgxViewBuilderCurrentPageEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  onDialogClosed?: (
    event: INgxViewBuilderDialogClosedEvent,
    context: INgxViewBuilderProjectLayerContext,
  ) => void;

  /**
   * Authorizes every websocket connection and reconnection of every runtime instance.
   *
   * REST sources inherit the host's HttpClient interceptors; a browser `WebSocket` carries
   * no headers, so nothing the host installed applies to it. This hook is the place to put
   * a token on the url or into the subprotocols. It may return a promise, which is what
   * makes refreshing an expired token before reconnecting possible.
   *
   * ```ts
   * provideNgxViewBuilderProjectLayer({
   *   authorizeWebsocket: async ({ url }) => ({
   *     url: `${url}${url.includes('?') ? '&' : '?'}token=${await auth.getFreshToken()}`,
   *   }),
   * })
   * ```
   */
  authorizeWebsocket?: NgxViewBuilderWebsocketAuthorizer;

  /**
   * Event stream (server-sent events) sources are read with `fetch`, which the host's
   * HttpClient interceptors do not see either. This hook adds the headers or rewrites the
   * url before every connection and reconnection; it may return a promise.
   *
   * ```ts
   * provideNgxViewBuilderProjectLayer({
   *   authorizeEventStream: async () => ({
   *     headers: { Authorization: `Bearer ${await auth.getFreshToken()}` },
   *   }),
   * })
   * ```
   */
  authorizeEventStream?: NgxViewBuilderEventStreamAuthorizer;
}

export const NGX_VIEW_BUILDER_PROJECT_LAYER = new InjectionToken<ReadonlyArray<INgxViewBuilderProjectLayer>>(
  'NGX_VIEW_BUILDER_PROJECT_LAYER',
);
