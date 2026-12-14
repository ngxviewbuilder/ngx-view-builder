# Pf Select

## Purpose

This folder contains the `nvb-select` standalone Angular component or element. Keep logic in TypeScript, markup in HTML and styles in SCSS/CSS.

## Files

- `nvb-select.html`: Angular template for `nvb-select`.
- `nvb-select.scss`: Styles for `nvb-select`.
- `nvb-select.ts`: TypeScript source for `pf select`.

## Subfolders

- No subfolders.

## Modes

- Plain dropdown: project `<option>` elements, the value is one of them.
- `filterable` (`'auto'` by default): a search box appears at the top of the menu once the
  list reaches `filterThreshold` options (8). Short menus stay plain on purpose - reading
  three options beats typing into a filter.
- `allowCustomValue`: a combo box. The options become suggestions, the search box doubles as
  the value editor, and Enter stores whatever was typed. This is what replaced the native
  `<datalist>` inputs in the designer.

Use the combo box only where the value may legitimately be something the list does not hold
(an element path, a condition field). A field that is written rather than chosen - a label,
a caption - belongs in a plain `<input>` with no suggestions at all.

## Notes

- Update this file when the folder responsibility changes.
- Keep business logic in TypeScript files and avoid mixing unrelated responsibilities in this directory.
