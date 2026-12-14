# Shared Core

`core/shared` is the cross-cutting layer used by both builder and runtime.

## What belongs here

- structure and data state
- validation and expression execution
- translations and locale helpers
- rendering helpers reused by builder preview and runtime
- host-facing APIs and integration helpers

## What should not be added here

- builder-only editing logic
- runtime-only lazy loading logic
- feature-pack specific UI

Those belong in `core/builder`, `core/runtime` or `plugins`.

## Important folders

- `services/`
  Core business logic used by both sides. See `services/README.md`.
- `registries/`
  Long-lived registries such as builder tab registration, component registration and feature-pack registration.
- `initializers/`
  Bootstrapping helpers used from Angular providers.
- `interfaces/`
  Stable contracts shared across layers.
- `models/`
  Structure and element model classes.
- `elements/`
  Reusable element components rendered in preview/runtime.
- `providers/`
  Angular provider factories such as `provideNgxViewBuilderRuntime(...)` and extension registration.

## First files to inspect

- `services/ngx-view-builder-api.service.ts`
  Main facade exposed to host applications and plugins.
- `services/structure.service.ts`
  Active structure storage and flat model maps.
- `services/data.service.ts`
  Runtime data storage and value change events.
- `services/renderer.service.ts`
  Shared rendering pipeline base.
