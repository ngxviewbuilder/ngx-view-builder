# Core

## Purpose

Main internal engine of the runtime package, split into runtime and shared layers.
The builder layer moved to `projects/ngx-view-builder-designer`.

## Files

- No direct source files in this folder.

## Subfolders

- `runtime/`: This folder is mainly a grouping layer for related subfolders.
- `shared/`: This folder is mainly a grouping layer for related subfolders.
- `standalone/`: The `nvb-*` standalone element API used without the runtime shell.

## Notes

- Update this file when the folder responsibility changes.
- Keep business logic in TypeScript files and avoid mixing unrelated responsibilities in this directory.
