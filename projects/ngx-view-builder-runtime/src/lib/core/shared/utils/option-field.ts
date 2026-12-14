import { get } from 'lodash-es';

/**
 * Reads an option's label or value key from a data source item. The key may be a
 * path into the item - `info.label`, `names[0]` - since an API rarely returns the
 * text at the top level; a key that literally contains a dot still wins.
 */
export function readOptionField(item: unknown, key: string | null | undefined): unknown {
  if (!item || typeof item !== 'object') {
    return undefined;
  }
  const normalizedKey = String(key ?? '').trim();
  if (!normalizedKey) {
    return undefined;
  }
  const record = item as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(record, normalizedKey)) {
    return record[normalizedKey];
  }
  return /[.[]/.test(normalizedKey) ? get(record, normalizedKey) : undefined;
}
