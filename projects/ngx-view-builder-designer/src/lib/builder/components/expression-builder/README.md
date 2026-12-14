# Expression Builder

## Purpose

`nvb-expression-builder` is the visual editor for condition and value expressions (visibleIf, requireIf, option and validator conditions, computed values). It is shared by the code editor dock, the logic, option, select button option and validator dialogs.

## Files

- `expression-builder.model.ts`: pure parse and compose logic, operators per field type. Parsing is strict: anything the rows cannot represent exactly returns null.
- `expression-builder.ts`: the component. Emits `expressionChange` only after an edit, never while showing an expression it could not read.
- `expression-builder.html`: sentence summary, condition rows, result section, generated expression.
- `expression-builder.scss`: styles; rows stack below 620px container width.

## Notes

- Mixed and/or, nested groups and other functions are not supported as rows; such expressions stay on the Code tab.
