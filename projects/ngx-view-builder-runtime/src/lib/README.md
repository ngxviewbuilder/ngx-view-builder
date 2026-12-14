# Ngx View Builder Runtime Library Map

This folder contains the runtime library source published from `projects/ngx-view-builder-runtime` as the `ngx-view-builder-runtime` package.

## Entry points inside this source tree

- `ngx-view-builder/`
  Unified host component.
- `ngx-view-builder-runtime/`
  Runtime shell focused on rendering a structure with runtime services.
- `ngx-view-builder-renderer/`
  Runtime-oriented renderer used by the unified wrapper.
- `ngx-view-builder-validator/`
  Headless validation component for validation-only scenarios.

## Important boundary

The visual editor is **not** in this package. It lives in `projects/ngx-view-builder-designer` and is published as `ngx-view-builder-designer`, which takes this package as a peer dependency. The dependency runs one way only: nothing here may import from the designer.

That boundary keeps the runtime small: an application that only renders saved views ships this package alone, and the designer never reaches a production bundle.

The designer does reach into this source tree beyond the supported API. Everything it needs is listed in the `Internal API` section at the bottom of `src/public-api.ts`. Moving or renaming one of those modules breaks the designer build, so change them together.

Official optional plugins are not defined inside this folder either. They live in sibling library projects — see `projects/ngx-view-builder-plugin-templates` for the pattern. Those packages are installed separately and must be registered by the host application.

## Recommended reading order

1. Start with `ngx-view-builder-runtime/ngx-view-builder-runtime.ts`.
2. Read `core/shared/services/ngx-view-builder-api.service.ts`.
3. Read the service maps in `core/shared/services/README.md` and the element map in `core/shared/elements/README.md`.
