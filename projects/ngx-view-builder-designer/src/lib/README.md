# Ngx View Builder Designer Library Map

This folder contains the visual editor source published from `projects/ngx-view-builder-designer` as the `ngx-view-builder-designer` package.

## Entry points inside this source tree

- `ngx-view-builder-designer/`
  Full builder shell: header tabs, element sidebar, canvas, property sidebar, JSON editor, preview and history.

## Folders

- `builder/`
  Everything the editing experience is made of: components, property datasets, builder-only services, models and utilities.

## Important boundary

This package does not contain elements, expressions, data sources, validation or the rendering engine. All of that lives in `ngx-view-builder-runtime`, which is a peer dependency pinned to the same version.

Every import that crosses the boundary is written as `from 'ngx-view-builder-runtime'`. There are no relative imports out of this tree, and there must not be: a relative path would compile in the workspace and then fail for anyone installing from npm.

Some of what this package imports is listed under `Internal API` in the runtime's `src/public-api.ts` rather than its supported surface. Those two files are a contract between the halves — when one moves, the other has to move with it, in the same commit.

## Recommended reading order

1. `ngx-view-builder-designer/ngx-view-builder-designer.ts` — the shell and its inputs/outputs.
2. `builder/components/creator/creator.ts` — the editing canvas.
3. `builder/datasets/properties/` — how each element type exposes its properties.
