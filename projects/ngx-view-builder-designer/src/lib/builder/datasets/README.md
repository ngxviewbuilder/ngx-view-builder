# Datasets

## Purpose

This folder decides how the properties sidebar is organised. It says which tab a
property lands in, which titled group it sits in inside that tab, and in what order.

Three files own that model:

| File | Owns |
| --- | --- |
| `property-categories.ts` | the sidebar tabs (General, Texts, Data, Behavior and so on) |
| `property-sections.ts` | the titled groups inside a tab, and their global order |
| `property-organization.ts` | per-element overrides applied on top of an element's own property file |

## The two levels

Every `PropertyModel` carries a `category` and a `section`.

`category` answers "what kind of question is this?" and picks the tab:

| Category | Holds |
| --- | --- |
| `general` | what the element is called and the content it shows |
| `texts` | strings the end user reads, worth splitting out only on text heavy elements |
| `dataSet` | where values come from and where they are written back |
| `behavior` | feature switches and how the element acts: search, selection, pagination, inline edit, playback |
| `options` | option lists and option modes |
| `columns` | real column collections, used by the `table` element only |
| `restrictions` | state, limits and editing blocks |
| `validators` | required, validators, strict options |
| `logic` | visibility, interaction and value conditions |
| `events` | action handlers |
| `design` | only what the element looks like |

Design is not a dumping ground. A checkbox that turns a feature on belongs in
`behavior` even though it changes what is on screen. Only size, surface, placement,
colour and templates are Design.

`section` groups related properties under one heading inside the tab. The same feature
reuses the same section name across categories, so a user always finds the same word.
Quick search lives in `behavior`/`search`, its label in `texts`/`search`, and its
request parameters in `dataSet`/`search`.

## Ordering contract

The sidebar sorts by category order, then section order, then property order. The code
is `sortPropertyKeys` in `../components/properties-sidebar`. Two things follow from
that.

Section order is global and comes from `PROPERTY_SECTIONS[...].order`, so the sequence
of groups is the same on every element. An element cannot reorder them.

A section is rendered from a consecutive run of properties. Because sorting puts the
whole section together first, a section can never split into several groups with the
same title. Property `order` only sorts fields inside one section, so the numbers no
longer have to be hand tuned to keep groups intact.

## Rules of thumb

Never create a tab for a single property. If an element has only one behavioural
property, leave it in `general` with `section: 'features'`.

Name a category for what it actually contains. A single column's properties are not
"Columns", so they go to `general`.

Keep related properties next to each other. A toggle and the fields it reveals belong
in one section, and the toggle should list them in `applyConditions`.

## Files

- `expression-help.dataset.ts`: expression editor help entries.
- `header-tabs.ts`: builder header tab definitions.
- `property-categories.ts`: sidebar tab definitions (name, label, icon, order).
- `property-organization.ts`: per-element category, section, order and `hiddenIf`
  overrides plus `applyConditions` merging, applied by `applyPropertyOrganization`.
- `property-sections.ts`: section definitions and the per-category default section.

## Subfolders

- `properties/`: one property sheet per element type.

## Notes

- Update this file when the folder responsibility changes.
- Keep business logic in TypeScript files and avoid mixing unrelated responsibilities in this directory.
