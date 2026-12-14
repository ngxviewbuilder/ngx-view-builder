# Properties Sidebar

## Purpose

This folder contains the `properties-sidebar` standalone Angular component. It renders
the property sheet of the selected element: a column of category tabs, and inside the
active tab the properties grouped into titled sections.

Keep logic in TypeScript, markup in HTML and styles in SCSS/CSS.

## How properties reach the screen

1. `PropertiesService.getProperties(type)` returns the element's sheet from
   `../../datasets/properties/`, already passed through `applyPropertyOrganization`.
2. `resolveFocusedElementProperties` merges extra sheets when the selection is a
   special case: a dynamicTable column, or a table column of type `element` that hosts
   a real control.
3. `sortPropertyKeys` orders the keys, and `buildPropertySections` turns consecutive
   runs of the same section into the rendered groups.

### Ordering contract

`sortPropertyKeys` compares, in this order:

1. category order, from `propertyCategories[name].order`, which decides the tab;
2. section order, from `PROPERTY_SECTIONS[name].order`, resolved through the property's
   own `section` or the per-category default;
3. the property's `order`;
4. the property key, as a stable tiebreaker.

Section before property order is deliberate. `buildPropertySections` starts a new group
whenever the section name changes, so if two sections interleaved by `order` the same
title would be rendered several times. Sorting the whole section together first makes
that impossible, and it also means the sequence of groups is identical on every
element. Property `order` therefore only sorts fields inside one section.

Categories and sections with no visible property are skipped, which is what
`getVisibleSectionsForCategory` and `categoryHasVisibleProperties` are for.
`syncSelectedCategoryWithVisibleProperties` moves off a tab that has just become empty,
so a property hidden by `hiddenIf` never leaves the user staring at a blank tab.

Labels are translated through `propertyCategory.<name>` and `propertySection.<name>`,
falling back to the `label` declared in the dataset when no key exists.

The grouping model itself, meaning which category and section a property should get, is
described in [../../datasets/README.md](../../datasets/README.md).

## Files

- `properties-sidebar.html`: Angular template for `properties-sidebar`.
- `properties-sidebar.scss`: Styles for `properties-sidebar`.
- `properties-sidebar.ts`: TypeScript source for `properties sidebar`.

## Subfolders

- No subfolders.

## Notes

- Update this file when the folder responsibility changes.
- Keep business logic in TypeScript files and avoid mixing unrelated responsibilities in this directory.
