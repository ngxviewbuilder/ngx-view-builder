// Public API of the designer package.
//
// The designer is the visual editing half of NGX View Builder and always runs on
// top of `ngx-view-builder-runtime`. A host that embeds the designer needs the
// runtime types as well (structures, models, the API service), so the runtime
// surface is re-exported here: one import site keeps host code readable, and
// nothing is duplicated because the runtime stays a separate package.
export * from '@ngxviewbuilder/runtime';

export * from './lib/ngx-view-builder-designer/ngx-view-builder-designer';
export * from './lib/provide-ngx-view-builder-designer';
export * from './lib/builder/constants/templates-feature.constants';
export * from './lib/builder/components/builder-action-button/builder-action-button';
export * from './lib/builder/components/builder-icon-button/builder-icon-button';
export * from './lib/builder/components/builder-search-input/builder-search-input';
export * from './lib/builder/components/native-code-editor/native-code-editor';

// AI and MCP: the command API an AI client drives the builder with, the MCP
// bridge, Ask AI and the registry plugins add their AI commands to.
export * from './lib/builder/services/ngx-view-builder-ai-api.service';
export * from './lib/builder/services/ngx-view-builder-ai-api.types';
export * from './lib/builder/services/ngx-view-builder-mcp-bridge.service';
export * from './lib/builder/services/ngx-view-builder-ai-assist.service';
export * from './lib/builder/registries/ai-plugin-registry.service';
