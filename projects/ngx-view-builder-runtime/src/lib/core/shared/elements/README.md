# Elements

## Purpose

Built-in Ngx View Builder element implementations. This folder is the main catalog of what the platform can render out of the box.

Each subfolder usually represents one element type and keeps its logic, template and styles together.

## Files

- No direct source files in this folder.

## Subfolders

- `accordion-element/`: Accordion container element.
- `autocomplete-element/`: Autocomplete input element.
- `avatar-element/`: Avatar/profile image element.
- `badge-element/`: Badge/status chip element.
- `breadcrumbs-element/`: Breadcrumb navigation element.
- `button-element/`: Button/action element.
- `chart-element/`: Chart/visualization element.
- `checkbox-element/`: Checkbox group element.
- `custom-html-element/`: Trusted custom HTML element.
- `datepicker-element/`: Date input element.
- `date-range-element/`: Date range input element.
- `dialog-element/`: Dialog container element.
- `dynamic-panel/`: Repeatable row/group container element.
- `dynamic-table-column/`: Dynamic table column model/component helpers.
- `dynamic-table-element/`: Dynamic table element.
- `divider-element/`: Visual separator element.
- `empty-block-element/`: Empty drop-target/container helper element.
- `file-upload-element/`: File upload element.
- `icon-element/`: Icon-only element.
- `iframe-element/`: Embedded iframe element.
- `image-element/`: Image element.
- `list-grid-element/`: Grid/list card renderer element.
- `message-card-element/`: Message/card content element.
- `multi-select-element/`: Multi-select input element.
- `number-element/`: Number input element.
- `page-element/`: Page shell element.
- `page-title-element/`: Page title/header element.
- `panel-element/`: Panel container element.
- `phone-input-element/`: Phone number input element.
- `progress-flow-element/`: Progress flow/step element.
- `radio-element/`: Radio group element.
- `rich-text-element/`: Rich text display/editor element.
- `select-button-element/`: Button-style select element.
- `select-element/`: Standard select/dropdown element.
- `single-checkbox-element/`: Single checkbox element.
- `slider-element/`: Slider/range element.
- `spacer-element/`: Empty spacing element.
- `splitter-element/`: Resizable splitter/container element.
- `stats-card-element/`: Stats card/dashboard element.
- `table-element/`: Static/advanced table element.
- `tabs-element/`: Tabs container element.
- `textarea-element/`: Textarea input element.
- `text-element/`: Text input element.
- `toast-element/`: Toast/notification display element.
- `toggle-button-element/`: Toggle button element.
- `toggle-switch-element/`: Toggle switch element.
- `video-element/`: Video/media element.

## Notes

- When adding a new built-in element, start here and then update builder registrations in `core/builder/services`.
- Keep one element per folder so new developers can scan the catalog quickly.
