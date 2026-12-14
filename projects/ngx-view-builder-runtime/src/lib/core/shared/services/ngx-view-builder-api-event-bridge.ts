import { EventEmitter } from '../events/event-emitter';
import type { NgxViewBuilderApiService } from './ngx-view-builder-api.service';

/**
 * Events the API instance already fires on its parent itself. Bridging them again made a
 * host subscribed on the root API get each of them twice.
 */
export const NGX_VIEW_BUILDER_PARENT_FORWARDED_EVENTS: ReadonlySet<string> = new Set([
  'onValueChanging',
  'onValueChanged',
  'onElementValueChanging',
  'onElementValueChanged',
  'onTableSettingsChanged',
  'onTableSettingsApplied',
  'onTableSettingsRequested',
  'onTableSettingsSaveRequested',
  'onTableFiltersChanged',
  'onTableFiltersApplied',
  'onTableSavedFiltersChanged',
  'onTableSavedFiltersRequested',
  'onTableSavedFilterSaveRequested',
  'onElementDefaultsChanged',
]);

/**
 * Forwards every event fired on an isolated (component-provided) API instance to
 * another instance  typically the root singleton the host application injects.
 *
 * The runtime, renderer and `<nvb-scope>` components provide their own `NgxViewBuilderApiService`
 * so that multiple embedded views stay isolated; without this bridge the host's
 * root-injected subscriptions would never receive their events.
 *
 * Returns a disposer that removes every forwarding listener.
 */
export function bridgeNgxViewBuilderApiEvents(
  source: NgxViewBuilderApiService | null | undefined,
  target: NgxViewBuilderApiService | null | undefined,
): () => void {
  if (!source || !target || source === target) {
    return () => undefined;
  }

  const disposers: (() => void)[] = [];

  for (const key of Object.keys(source)) {
    const sourceEmitter = (source as unknown as Record<string, unknown>)[key];

    const targetEmitter = (target as unknown as Record<string, unknown>)[key];

    if (
      NGX_VIEW_BUILDER_PARENT_FORWARDED_EVENTS.has(key) ||
      !(sourceEmitter instanceof EventEmitter) ||
      !(targetEmitter instanceof EventEmitter) ||
      sourceEmitter === targetEmitter
    ) {
      continue;
    }

    disposers.push(
      (sourceEmitter as EventEmitter<unknown>).add((payload) => {
        (targetEmitter as EventEmitter<unknown>).fire(payload);
      }),
    );
  }

  return () => {
    for (const dispose of disposers) {
      dispose();
    }

    disposers.length = 0;
  };
}
