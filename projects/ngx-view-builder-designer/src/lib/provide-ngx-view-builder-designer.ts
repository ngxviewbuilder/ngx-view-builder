import { EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import type { INgxViewBuilderMcpSettings } from './builder/services/ngx-view-builder-mcp-bridge.service';

/** Designer configuration for the whole app, given once with `provideNgxViewBuilderDesigner()`. */
export interface INgxViewBuilderDesignerConfig {
  /**
   * Where the builder reaches an MCP server, so an AI client can drive the open view.
   *
   * `false` switches AI access off entirely: nothing connects and Settings shows no AI access
   * section. Left out, nothing connects on its own, and a person can still connect to the
   * hosted server from Settings.
   */
  mcp?: false | INgxViewBuilderMcpSettings;
}

export const NGX_VIEW_BUILDER_DESIGNER_CONFIG = new InjectionToken<INgxViewBuilderDesignerConfig>(
  'NGX_VIEW_BUILDER_DESIGNER_CONFIG',
);

/**
 * Configures the designer once, next to `provideNgxViewBuilderRuntime()`:
 *
 * ```ts
 * providers: [
 *   provideNgxViewBuilderRuntime(),
 *   provideNgxViewBuilderDesigner({ mcp: { url: 'wss://mcp.example.com/bridge' } }),
 * ]
 * ```
 *
 * A builder's own `[runtimeSettings]` still win for that builder, so one screen can use
 * another MCP server or switch AI access off.
 */
export function provideNgxViewBuilderDesigner(config: INgxViewBuilderDesignerConfig = {}): EnvironmentProviders {
  return makeEnvironmentProviders([{ provide: NGX_VIEW_BUILDER_DESIGNER_CONFIG, useValue: config }]);
}
