import { PropertyModel } from '@ngxviewbuilder/runtime';

/**
 * Keys the hosted cell element must never contribute to a table column's property
 * sheet. Either the column already owns the concept (`label` is the header text,
 * `width`/`align` position the cell) or the value is derived at runtime per row
 * (`name`, `dataPath`) and editing it would break the row binding.
 */
export const TABLE_COLUMN_ELEMENT_STRUCTURAL_KEYS: ReadonlySet<string> = new Set<string>([
  'name',
  'type',
  'label',
  'columns',
  'dataPath',
  'schemaPath',
  'index',
  'inheritParentState',
  'ignoreParentState',
]);

/**
 * The property key that stores the hosted element's own label. Exposed on the
 * column under a dedicated key so it does not collide with the column header
 * label - see `elementLabel` in `tableColumnProperties`.
 */
export const TABLE_COLUMN_ELEMENT_LABEL_KEY = 'elementLabel';

/**
 * Picks the properties of `elementProperties` that a table column can safely
 * expose for its hosted cell element. Column-owned keys win, so a column keeps a
 * single "Label", "Width" and "Visible if" no matter which element it hosts.
 *
 * Keys are kept flat (not namespaced) on purpose: the sidebar evaluates every
 * `hiddenIf` expression against the flat property record, so a select's
 * `"!useDataSource || !useDataSource.value"` keeps working unchanged.
 */
export function resolveTableColumnElementProperties(
  columnProperties: Record<string, PropertyModel>,
  elementProperties: Record<string, PropertyModel>,
): Record<string, PropertyModel> {
  const resolved: Record<string, PropertyModel> = {};
  Object.entries(elementProperties ?? {}).forEach(([key, property]) => {
    if (!property || TABLE_COLUMN_ELEMENT_STRUCTURAL_KEYS.has(key)) {
      return;
    }
    if (columnProperties?.[key]) {
      return;
    }
    resolved[key] = property;
  });
  return resolved;
}
