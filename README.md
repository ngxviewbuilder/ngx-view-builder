# NGX View Builder

Angular workspace for [NGX View Builder](https://ngxviewbuilder.io): a visual builder and native runtime for whole Angular screens (forms, dashboards, data tables and guided flows) defined as JSON. Every package is open source under the MIT license.

## Packages

| Project | npm package | What it is |
| --- | --- | --- |
| `projects/ngx-view-builder-runtime` | `@ngxviewbuilder/runtime` | Elements, expressions, data sources, validation, i18n, theming, the components that render a saved view and the `nvb` command line. |
| `projects/ngx-view-builder-designer` | `@ngxviewbuilder/designer` | The drag-and-drop visual editor, `<ngx-view-builder-designer>`, with AI access (MCP bridge) and Ask AI. Depends on the runtime as a peer dependency pinned to the same version. |
| `projects/ngx-view-builder-plugin-templates` | `@ngxviewbuilder/plugin-templates` | Template library tab for the designer. |
| `projects/ngx-view-builder-plugin-shared` | `@ngxviewbuilder/plugin-shared` | Pieces the plugins share: view logic analysis, plugin i18n, icons. |
| `projects/ngx-view-builder-plugin-logic-map` | `@ngxviewbuilder/plugin-logic-map` | Logic map tab: every rule, calculation and data source of a view on one canvas. |
| `projects/ngx-view-builder-plugin-docs` | `@ngxviewbuilder/plugin-docs` | Field documentation in the Properties panel and a Documentation tab. |
| `projects/ngx-view-builder-plugin-openapi` | `@ngxviewbuilder/plugin-openapi` | API tab and an endpoint picker for REST data sources, from OpenAPI descriptions. |
| `projects/ngx-view-builder-mcp` | (Docker image) | The MCP server that pairs AI clients with builder tabs, hosted at mcp.ngxviewbuilder.io. |
| `packages/*` | `ngx-view-builder`, `ngx-view-builder-runtime`, `ngx-view-builder-designer`, `ngx-view-builder-plugin-templates` | Notice packages for the unscoped names retired in 0.6.0. No code, just a `throw` and a README pointing at the scoped package. Published by hand, not by the release workflow. |

Directory names under `projects/` keep the old unscoped spelling; only the published package names are scoped. Build output goes to `dist/ngxviewbuilder/<name>`.

The dependency runs one way: the designer imports the runtime, never the reverse. An application that only renders views installs the runtime alone, so the designer never reaches a production bundle.

## Requirements

Node 22+ and Angular 22+.

```bash
npm ci
```

## Building

The libraries resolve through `tsconfig.json` paths to `dist/`, so they must be built before the dev app runs.

```bash
npm run build:ngx-view-builder            # runtime, then designer
npm run build:ngx-view-builder-plugins    # the above, then every plugin
```

Individually:

```bash
npm run build:ngx-view-builder-runtime
npm run build:ngx-view-builder-designer
```

## Dev app

`projects/dev-app` uses every package: the designer on `/builder`, the runtime on `/filler`, and test pages for expressions, logic, live sources and performance.

```bash
npm run build:ngx-view-builder-plugins   # once, and after changing library source
npm run dev-app-start
```

Then open http://localhost:4200. Pages with live sources and the API tab expect the demo CRM API on `127.0.0.1:4460` (proxied at `/api`).

While working on library source, run a watch build in a second terminal so `dist/` stays current:

```bash
npm run ngx-view-builder-watch           # runtime
npm run ngx-view-builder-designer-watch  # designer
```

## Releasing

All seven npm packages share one version. Publishing runs from `.github/workflows/publish-npm.yml` on a GitHub release, in package order: runtime, designer, plugins.

The notice packages under `packages/` are published by hand, once per retired name:

```bash
npm publish packages/ngx-view-builder
npm publish packages/ngx-view-builder-runtime
npm publish packages/ngx-view-builder-designer
npm publish packages/ngx-view-builder-plugin-templates
```

## Documentation

Guides, element reference, expression language, theming, API and the AI/MCP reference: https://ngxviewbuilder.io

Bugs and ideas: [issues](https://github.com/ngxviewbuilder/ngx-view-builder/issues) on this repository.

## License

[MIT](LICENSE), copyright (c) 2026 Heyde Labs, MB. Every package carries the same `LICENSE.md`.
