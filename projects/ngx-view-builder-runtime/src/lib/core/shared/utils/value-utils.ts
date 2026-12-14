export function cloneValue<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  try {
    if (typeof structuredClone === 'function') {
      return structuredClone(value);
    }
  } catch {}
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

export function cloneRecord<T extends Record<string, unknown> = Record<string, unknown>>(
  value: unknown,
): T {
  if (!isPlainRecord(value)) {
    return {} as T;
  }
  const cloned = cloneValue(value);
  return isPlainRecord(cloned) ? (cloned as T) : ({} as T);
}

/**
 * A shallow copy of a record, the same as `{ ...value }`. Angular builds turn object
 * spread into a helper that copies key by key, which on a data tree of a few thousand
 * keys copied on every write was a large share of loading a big form; `Object.assign`
 * stays native. A record with an own `__proto__` key keeps the spread: assigning that
 * key would set the copy's prototype instead of copying it.
 */
export function copyRecord<T extends Record<string, unknown>>(value: T): T {
  return Object.prototype.hasOwnProperty.call(value, '__proto__')
    ? { ...value }
    : Object.assign({}, value);
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeStringList(value: unknown): string[] {
  const rawList = Array.isArray(value) ? value : String(value ?? '').split(',');
  const normalized = rawList
    .map((entry) => String(entry ?? '').trim())
    .filter((entry) => entry.length > 0);
  return Array.from(new Set(normalized));
}
