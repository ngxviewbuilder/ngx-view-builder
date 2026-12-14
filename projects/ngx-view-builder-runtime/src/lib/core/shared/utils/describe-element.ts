import { getIgnoredKeys } from './ignore-in-json.decorator';

/**
 * Runtime-only keys that carry no information for a human reading a log: event
 * emitters and the service handles the models keep for their own wiring.
 */
const RUNTIME_ONLY_KEYS = new Set<string>([
  'dataService',
  'dataSourceModel',
  'onValueChanging',
  'onValueChanged',
  'onDataMutated',
  'onClearValue',
  'onDataSourceChanged',
  'onRowColumnValueChange',
  'afterDataSourceLoad',
  'source',
  'listeners',
]);

const IDENTITY_KEYS = ['name', 'type', 'label', 'dataPath'] as const;

export interface IDescribeElementOptions {
  /** How deep to walk nested `template` / `columns` children. Default 1. */
  depth?: number;

  /** Keep `@IgnoreInJson()` runtime fields such as `errors`, `index`, `uuid`. Default true. */
  includeRuntimeFields?: boolean;

  /**
   * Keep the library's own bookkeeping keys (`__pfInteractionLocked`,
   * `__nvbTextContext`, ...). Default false - they are noise in a log.
   */
  includeInternalFields?: boolean;
}

/**
 * A log-friendly view of an element model.
 *
 * Model classes declare their fields without initialisers, and with
 * `useDefineForClassFields` every one of them becomes a real own property set to
 * `undefined`. A plain `console.log(model)` therefore buries the handful of keys
 * that carry data under ~30 empty ones. This returns only the keys that actually
 * hold something, identity keys first.
 */
export function describeElementModel(
  element: unknown,
  options?: IDescribeElementOptions,
): Record<string, unknown> | null {
  if (!element || typeof element !== 'object') {
    return null;
  }

  const depth = Number.isFinite(options?.depth) ? Number(options?.depth) : 1;

  return describeInternal(element as Record<string, unknown>, depth, {
    includeRuntimeFields: options?.includeRuntimeFields !== false,
    includeInternalFields: options?.includeInternalFields === true,
    seen: new WeakSet(),
  });
}

interface IDescribeContext {
  includeRuntimeFields: boolean;

  includeInternalFields: boolean;

  seen: WeakSet<object>;
}

function describeInternal(
  element: Record<string, unknown>,
  depth: number,
  context: IDescribeContext,
): Record<string, unknown> | null {
  if (context.seen.has(element)) {
    return null;
  }

  context.seen.add(element);

  const ignored = context.includeRuntimeFields
    ? new Set<string>()
    : new Set(getIgnoredKeys(element));
  const result: Record<string, unknown> = {};

  const appendKey = (key: string): void => {
    if (key in result) {
      return;
    }

    const value = element[key];

    if (
      value === undefined ||
      typeof value === 'function' ||
      ignored.has(key) ||
      RUNTIME_ONLY_KEYS.has(key) ||
      key === 'parentElement' ||
      (!context.includeInternalFields && key.startsWith('__'))
    ) {
      return;
    }

    if (typeof value === 'string' && value.length === 0) {
      return;
    }

    if (Array.isArray(value) && value.length === 0) {
      return;
    }

    result[key] = describeValue(value, key, depth, context);
  };

  IDENTITY_KEYS.forEach(appendKey);
  Object.keys(element).forEach(appendKey);

  return result;
}

function describeValue(
  value: unknown,
  key: string,
  depth: number,
  context: IDescribeContext,
): unknown {
  const isChildContainer = key === 'template' || key === 'columns' || key === 'rowColumn';

  if (!isChildContainer || depth <= 0) {
    if (isChildContainer) {
      return summarizeChildren(value);
    }

    return value;
  }

  if (Array.isArray(value)) {
    return value.map((child) =>
      child && typeof child === 'object'
        ? describeInternal(child as Record<string, unknown>, depth - 1, context)
        : child,
    );
  }

  if (value && typeof value === 'object') {
    const children: Record<string, unknown> = {};

    Object.entries(value as Record<string, unknown>).forEach(([childKey, child]) => {
      children[childKey] =
        child && typeof child === 'object'
          ? describeInternal(child as Record<string, unknown>, depth - 1, context)
          : child;
    });

    return children;
  }

  return value;
}

function summarizeChildren(value: unknown): unknown {
  const children = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? Object.values(value as Record<string, unknown>)
      : [];

  return children.map((child) => {
    const record = (child ?? {}) as Record<string, unknown>;

    return `${String(record['name'] ?? '?')}:${String(record['type'] ?? '?')}`;
  });
}
