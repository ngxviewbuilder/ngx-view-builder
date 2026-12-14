/**
 * Row context carried by element models that live inside a data row - today the
 * cells of a `table` column whose type is `element`.
 *
 * Element components build their own runtime context when they run actions (a
 * select passes `{ value, item: null, row: null }`), so without this the action
 * of a cell control could not tell which row it belongs to. ElementActionService
 * merges the context stored here into every action run, which makes `{row.id}`,
 * `{index}` and friends resolve in conditions, params, templates and navigation.
 */
export const ELEMENT_ROW_CONTEXT_KEY = '__nvbRowContext';

export interface IElementRowContext {
  row: Record<string, unknown>;

  index: number;

  rowKey?: string;

  parentRow?: Record<string, unknown> | null;

  column?: Record<string, unknown> | null;

  [key: string]: unknown;
}

export function setElementRowContext(
  element: unknown,
  rowContext: IElementRowContext | null,
): void {
  if (!element || typeof element !== 'object') {
    return;
  }
  (element as Record<string, unknown>)[ELEMENT_ROW_CONTEXT_KEY] = rowContext;
}

export function resolveElementRowContext(element: unknown): IElementRowContext | null {
  if (!element || typeof element !== 'object') {
    return null;
  }
  const rowContext = (element as Record<string, unknown>)[ELEMENT_ROW_CONTEXT_KEY];
  if (!rowContext || typeof rowContext !== 'object' || Array.isArray(rowContext)) {
    return null;
  }
  return rowContext as IElementRowContext;
}

/**
 * Fills the row-related slots of a runtime context from the element's row
 * context. An explicitly provided, non-empty value always wins - callers that
 * already know the row (table row actions, for instance) keep their own.
 */
export function applyElementRowContext(
  element: unknown,
  runtimeContext?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const rowContext = resolveElementRowContext(element);
  if (!rowContext) {
    return runtimeContext;
  }
  const merged: Record<string, unknown> = { ...(runtimeContext ?? {}) };
  const row = rowContext.row ?? null;
  assignWhenUnset(merged, 'row', row);
  assignWhenUnset(merged, 'item', row);
  assignWhenUnset(merged, 'index', rowContext.index);
  assignWhenUnset(merged, 'rowIndex', rowContext.index);
  assignWhenUnset(merged, 'rowKey', rowContext.rowKey);
  assignWhenUnset(merged, 'parentRow', rowContext.parentRow);
  assignWhenUnset(merged, 'column', rowContext.column);
  // The row's own fields are also addressable by bare name, so `{column2}` works
  // in an action template exactly as it does in a label or an HTML template.
  if (row && typeof row === 'object') {
    Object.entries(row).forEach(([key, value]) => {
      const normalizedKey = String(key ?? '').trim();
      if (!normalizedKey || normalizedKey.startsWith('__') || RESERVED_KEYS.has(normalizedKey)) {
        return;
      }
      assignWhenUnset(merged, normalizedKey, value);
    });
  }
  return merged;
}

const RESERVED_KEYS = new Set([
  'row',
  'item',
  'panel',
  'value',
  'index',
  'rowIndex',
  'rowKey',
  'parentRow',
  'column',
  'data',
]);

function assignWhenUnset(target: Record<string, unknown>, key: string, value: unknown): void {
  if (value === undefined || value === null) {
    return;
  }
  const currentValue = target[key];
  if (currentValue !== undefined && currentValue !== null) {
    return;
  }
  target[key] = value;
}
