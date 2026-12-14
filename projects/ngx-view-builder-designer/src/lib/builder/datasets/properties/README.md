# Properties

## Purpose

One property sheet per element type. Each file exports a `Record<string, PropertyModel>`
describing every field the builder shows for that element. `PropertiesService` maps an
element type to the sheet here, then runs it through `applyPropertyOrganization`.

The grouping model these files follow, meaning categories, sections and the ordering
contract, is described in [../README.md](../README.md). Read that first.

## Writing a property

```ts
showQuickSearch: new PropertyModel({
  order: 200,
  label: 'Show quick search',
  type: 'checkbox',
  category: 'behavior',
  section: 'headerControls',
  applyConditions: ['quickSearchPlaceholder', 'quickSearchParamName'],
  hiddenIf: '!showHeaderControls || !showHeaderControls.value',
}),
```

`category` picks the sidebar tab and `section` the titled group inside it. Both are
required for anything declared inline here.

`order` only sorts fields inside one section, so pick round numbers (100, 200, 300)
and do not worry about how they interleave with other sections.

`applyConditions` lists the properties this one reveals or recalculates. Keep those
properties in the same section so the toggle and its children stay together.

`hiddenIf` is an expression over the other properties. It hides the field without
removing the stored value.

## Shared helpers

`reusable-properties.ts` is the backbone. It builds `name`, `label`, `width`,
`visibleIf`, `disabled`, `dataSource` and the rest with the correct category and
section already set. Use it instead of hand writing a `PropertyModel`, and pass an
overrides object only when this element genuinely means something different:

```ts
name: reusableProperties.name(100),
emptyMessage: reusableProperties.emptyMessage(100, { category: 'texts' }),
```

Changing a default there changes every element at once, which is what keeps the
sidebar consistent.

`createTemplatesLibraryProperty`, from `../../constants/templates-feature.constants`,
wraps a property in the Templates capability requirement.

## Conventions worth repeating

Design holds appearance only. Feature switches go to `behavior`. Input behaviour like
`maskType`, `autocomplete`, `inputMode`, `rows` and `step` goes to `general`/`input`.
Value formatting like `format`, `visualFormat*` and `valueStorageType` goes to
`general`/`formatting`. Every HTML template goes to `design`/`templates`.

Do not give an element a tab that holds one property. A lone behavioural property
stays in `general` with `section: 'features'`.

Elements with more than a handful of user facing strings get a `texts` category,
sectioned by the feature that owns each string. Smaller elements keep those strings in
`general`/`content`.

`dynamic-table-column.property.ts` is merged on top of the hosted element's own sheet,
so it uses a high order band starting at 5000 to stay after the element's own fields.

## Files

- `reusable-properties.ts`: shared property factories with their default category and section.
- `input-type-switch.choices.ts`, `date-time-format.choices.ts`: shared choice lists.
- `<element>.property.ts`: the property sheet for that element type:
  `accordion`, `autocomplete`, `avatar`, `badge`, `breadcrumbs`, `button`, `chart`,
  `checkbox-input`, `custom-html`, `date-range`, `datepicker`, `dialog`, `divider`,
  `dynamic-panel`, `dynamic-table`, `dynamic-table-column`, `empty-block`,
  `file-upload`, `header`, `icon`, `iframe`, `image`, `list-box`, `list-grid`,
  `message-card`, `multi-select-input`, `number-input`, `number-stepper`, `page`,
  `page-title`, `panel`, `phone-input`, `progress-bar`, `progress-flow`,
  `radio-input`, `rich-text`, `rich-text-viewer`, `router-outlet`, `select-button`,
  `select-input`, `signature-pad`, `single-checkbox`, `slider`, `spacer`, `splitter`,
  `stats-card`, `table`, `table-column`, `table-column-element`, `tabs`,
  `text-input`, `textarea`, `time-picker`, `toast`, `toggle-switch`, `video`.

## Subfolders

- No subfolders.

## Notes

- Update this file when the folder responsibility changes.
- Keep business logic in TypeScript files and avoid mixing unrelated responsibilities in this directory.
