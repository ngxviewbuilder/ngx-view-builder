# Json Diff Dialog

## Purpose

This folder contains the `nvb-json-diff-dialog` standalone Angular component, opened by the Compare button in the JSON editor. The user pastes another version of the structure and sees it as a unified diff against the editor JSON (CodeMirror `unifiedMergeView` through `native-code-editor`'s `mergeOriginal` input).

## Files

- `json-diff-dialog.html`: Angular template, paste step and diff step.
- `json-diff-dialog.scss`: Styles for the dialog.
- `json-diff-dialog.ts`: Parsing, formatting, change summary and navigation.

## Subfolders

- No subfolders.

## Notes

- Both sides are re-indented before comparing, so formatting is never reported as a change.
- Update this file when the folder responsibility changes.
