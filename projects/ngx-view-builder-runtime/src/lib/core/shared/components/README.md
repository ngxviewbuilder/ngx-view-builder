# Components

## Purpose

Reusable shared standalone Angular components that do not belong to one specific element or one specific builder screen.

These are lower-level building blocks reused across builder, preview and runtime.

## Files

- No direct source files in this folder.

## Subfolders

- `confirm-dialog/`: Shared confirmation dialog UI.
- `element-action-button/`: Shared action button used inside elements.
- `element-wrapper/`: Shared wrapper around rendered element content.
- `native-code-editor/`: Shared code editor component.
- `nvb-icon/`: Platform icon component.
- `nvb-rich-text-editor/`: Rich text editor wrapper used by Ngx View Builder UI.
- `nvb-rich-text-editor-core/`: Low-level rich text editor core implementation.
- `nvb-select/`: Shared select/dropdown component.
- `nvb-style-outlet/`: Style outlet used to inject scoped dynamic CSS.

## Notes

- If a component is reused by both builder and runtime, it should usually live here instead of `core/builder/components`.
