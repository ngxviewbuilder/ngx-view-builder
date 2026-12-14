# Components

## Purpose

Main builder UI folder. This is where the visual editor is assembled from standalone Angular components.

Use this folder when you need to change:

- the main workspace layout;
- the right-side property panel;
- the bottom dock;
- builder-only tools such as templates, variables, data sources or plugin tabs.

## Files

- No direct source files in this folder.

## Subfolders

- `ai-helper/`: Builder-only AI helper UI.
- `attribute-components/`: Property editor widgets used inside the properties sidebar.
- `builder-action-button/`: Small reusable action button used in builder panels.
- `code-editor-footer/`: Footer controls for docked code editors.
- `column/`: Builder column container component.
- `content-header/`: Header area above the central builder content.
- `creator/`: Main drag-and-drop canvas component.
- `data-source/`: Data source editor and transport configuration UI.
- `draggable-item/`: Sidebar drag source item UI.
- `editor-content/`: Shared builder content wrapper.
- `element-sidebar/`: Left-side element library and picker.
- `footer-block/`: Shared bottom footer container.
- `form-settings/`: Global form settings editor.
- `header-tabs/`: Top builder tab bar.
- `json-editor/`: Raw JSON editor tab.
- `json-object-creator/`: Visual JSON/object builder used by builder tools.
- `pages-footer-block/`: Bottom `Pages` panel.
- `preview/`: Builder preview tab container.
- `properties-sidebar/`: Right-side property editing panel.
- `row/`: Builder row container component.
- `translations-editor/`: Translations tab UI.
- `variables-editor/`: Variables tab UI.

## Notes

- Complex builder flows usually start in `creator/`, `properties-sidebar/`, `data-source/` or `form-settings/`.
- Each subfolder should keep logic in `.ts`, markup in `.html` and styles in `.scss`.
