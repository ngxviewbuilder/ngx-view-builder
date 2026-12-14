# Components

## Purpose

Runtime host components and outlets used only while rendering forms for end users.

This folder is the runtime equivalent of builder components, but focused on display and execution instead of editing.

## Files

- No direct source files in this folder.

## Subfolders

- `runtime-container-outlet/`: Chooses and renders runtime container components.
- `runtime-content-header/`: Runtime header/content shell.
- `runtime-dynamic-panel/`: Runtime renderer for dynamic panel instances.
- `runtime-lazy-element-outlet/`: Lazy component outlet for runtime elements.
- `runtime-page-element/`: Runtime page shell component.
- `runtime-panel-element/`: Runtime panel shell component.
- `runtime-preview/`: Full runtime preview container with validation and navigation helpers.

## Notes

- If a bug only happens in end-user rendering and not inside builder editing, start in this folder or `core/runtime/services`.
