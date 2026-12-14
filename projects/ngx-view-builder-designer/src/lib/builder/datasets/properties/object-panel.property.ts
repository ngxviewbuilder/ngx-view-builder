import { PropertyModel } from '@ngxviewbuilder/runtime';
import { dynamicPanelProperties } from './dynamic-panel.property';

/** Row controls of the repeater, which an object panel (always one object) does not have. */
const REPEATER_ONLY_PROPERTIES = new Set<string>([
  'addRowButtonText',
  'removeRowButtonText',
  'emptyMessage',
  'disallowAddRows',
  'disallowDeleteRows',
  'disallowAddRowsIf',
  'disallowDeleteRowsIf',
  'maxRows',
  'confirmRowDeletion',
  'confirmDeleteTitle',
  'confirmDeleteMessage',
  'confirmDeleteConfirmLabel',
  'confirmDeleteCancelLabel',
]);

/** An object panel is a dynamic panel with exactly one row, so it shares everything else. */
export const objectPanelProperties: Record<string, PropertyModel> = Object.fromEntries(
  Object.entries(dynamicPanelProperties).filter(([key]) => !REPEATER_ONLY_PROPERTIES.has(key)),
);
