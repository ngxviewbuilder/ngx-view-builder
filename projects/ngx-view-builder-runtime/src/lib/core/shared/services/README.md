# Shared Services

This folder contains the reusable services that builder preview and runtime both depend on.

## Public integration

- `ngx-view-builder-api.service.ts`
  Main facade for host apps. Owns high-level events, extension registration, language/theme updates, structure sync and most public runtime/builder control APIs.
- `ngx-view-builder-api.types.ts`
  Public host-facing event, settings and extension contracts used by `NgxViewBuilderApiService` and other integration points.
- `ngx-view-builder-headless.service.ts`
  Exposes validation in a global/headless form when the host needs validation without the visible UI.
- `ngx-view-builder-automation.service.ts`
  Higher-level helper around automation export/validation flows.

## Core state

- `structure.service.ts`
  Stores the active structure and flat model lookup maps used during rendering and editing.
- `data.service.ts`
  Stores runtime data, emits value changes and applies mutations.
- `data-source.service.ts`
  Resolves and executes data source requests, including transport-specific behavior.
- `data-source.types.ts`
  Shared prepared request contract used internally by `DataSourceService`.
  Helper for reading/writing structure-shaped data payloads.
- `state.service.ts`
  Shared UI/runtime state that multiple components read from.
- `runtime-variables.service.ts`
  Resolves variables from route, constants, expressions, external context and data sources.
- `runtime-variables.types.ts`
  Route variable snapshot contracts used by runtime variables UI and runtime sync logic.

## Rendering and interaction

- `renderer.service.ts`
  Base rendering pipeline used by preview/runtime style flows.
- `preview-renderer.service.ts`
  Preview-specific rendering extension on top of `RendererService`.
- `dom-instrumentation.service.ts`
  Adds DOM metadata/hooks after render so host APIs can map DOM back to elements.
- `element-action.service.ts`
  Handles element-level actions triggered by interaction.
- `ngx-view-builder-action-executor.service.ts`
  Executes normalized automation/runtime actions.
- `confirm-dialog.service.ts`
  Central state/service for confirm dialog usage.
- `runtime-toast.service.ts`
  Central state/service for runtime toast messages.
- `dropdown-coordinator.service.ts`
  Prevents dropdown/open-state collisions between multiple controls.

## Rules, templates and validation

- `expression.service.ts`
  JEXL-based expression execution and custom function registration.
- `expression.types.ts`
  Public contracts for custom JEXL function descriptors and registrations.
- `template-engine.service.ts`
  Template interpolation, conditional blocks and style extraction for dynamic markup.
- `validator.service.ts`
  Runs validation rules against structure/data.
- `ngx-view-builder-trigger-engine.service.ts`
  Evaluates trigger definitions and decides when they should fire.
- `ngx-view-builder-rules-engine.service.ts`
  Evaluates rule definitions and conditional action flows.
- `ngx-view-builder-process.service.ts`
  Manages process/state-machine style definitions.
- `ngx-view-builder-fragment.service.ts`
  Reads and resolves reusable fragments.
- `markup-security.service.ts`
  Sanitizes HTML, CSS and embeddable URLs before render.

## Localization and formatting

- `ui-translation.service.ts`
  Builder/runtime UI dictionary management and active UI language state.
- `localization.service.ts`
  Content translation storage and language-aware structure helpers.
- `locale-format.service.ts`
  Locale-aware number/date formatting helpers.

## Input and utility helpers

  Normalizes raw control interaction before data mutation.
- `input-mask.service.ts`
  Input masking helpers for supported field types.
- `icon-svg.service.ts`
  Registers inline SVG icons and loads icons from configured directories.
- `event.service.ts`
  Internal event bus used heavily by builder and shared components.
- `session-storage.service.ts`
  Persistence for small session-scoped UI state.

## Related folders

- `../registries`
  Long-lived registries, not general business services.
- `../initializers`
  Angular startup hooks and preload logic.
