# Attribute Components

## Purpose

This folder contains the property editor widgets rendered inside the builder properties sidebar.

Every subfolder is one editor type or one specialized editor for a complex property.

## Files

- No direct source files in this folder.

## Subfolders

- `attribute-input-wrapper/`: Shared wrapper for labels, hints, actions and validation around property inputs.
- `checkbox-attribute/`: Boolean editor.
- `checklist-attribute/`: Multi-checkbox editor.
- `color-attribute/`: Color picker/text input editor.
- `columns-attribute/`: Layout column configuration editor.
- `event-actions-attribute/`: Action list editor for click/change and similar events.
- `file-attribute/`: File-related property editor.
- `html-code-attribute/`: HTML/code editor property with rich code input.
- `number-attribute/`: Numeric property editor.
- `option-attribute/`: Option list editor.
- `padding-attribute/`: Spacing editor.
- `progress-flow-items-attribute/`: Progress flow items editor.
- `select-attribute/`: Select/dropdown property editor.
- `select-button-options-attribute/`: Select-button options editor.
- `size-attribute/`: Size/dimension editor.
- `source-mapper-attribute/`: Mapping editor for source field bindings.
- `source-name-attribute/`: Data source name editor.
- `table-columns-attribute/`: Table column schema editor.
- `table-request-params-attribute/`: Table request parameter editor.
- `table-status-rules-attribute/`: Table status rules editor.
- `template-name-attribute/`: Template binding selector.
- `text-area-attribute/`: Multiline text editor.
- `text-attribute/`: Generic text/code/expression editor.
- `validators-attribute/`: Validator list editor.

## Notes

- If a new property type needs custom UI, create a dedicated subfolder here instead of expanding a generic editor into a giant switch block.
- Shared label/help/action behavior should stay in `attribute-input-wrapper/`.
