import { ElementBaseModel } from '../models/structure/element-base.model';
import { isSingleObjectContainerType, templateRowPath } from './template-container';

export interface ElementRowScope {
  parentElement: ElementBaseModel;
  parentPath: string;
  rowPath: string;
  rowIndex: number;
  rowValue: Record<string, unknown>;
  siblingNames: Set<string>;
}

/**
 * Set on an element that lives in a data row whose array path is not simply its
 * `parentElement.dataPath` - a `table` cell element, whose parent table binds to
 * a data source rather than to the row array. Holds the array path the element's
 * own `dataPath` indexes into.
 */
export const ELEMENT_ROW_SCOPE_PATH_KEY = '__nvbRowScopePath';

const RESERVED_CONTEXT_PATHS = new Set([
  'data',
  'row',
  'item',
  'panel',
  'value',
  'index',
  'rowIndex',
]);

export function resolveElementRowScope(
  element: ElementBaseModel | null | undefined,
  getValue?: (path: string) => unknown,
): ElementRowScope | null {
  const parentElement = element?.parentElement as ElementBaseModel | undefined;
  const explicitRowScopePath = normalizePath(
    (element as Record<string, unknown> | null | undefined)?.[ELEMENT_ROW_SCOPE_PATH_KEY],
  );
  const parentPath = explicitRowScopePath || normalizePath(parentElement?.dataPath);

  if (!element || !parentElement || !parentPath) {
    return null;
  }

  if (!explicitRowScopePath && !isDynamicRowContainer(parentElement, element)) {
    return null;
  }

  const rowIndex = resolveRowIndex(element, parentElement, parentPath);

  if (rowIndex === null || rowIndex < 0) {
    return null;
  }

  const rowPath = explicitRowScopePath ? `${parentPath}[${rowIndex}]` : templateRowPath(parentPath, rowIndex, parentElement.type);
  const rowValue = resolveRowValue(parentElement, rowPath, rowIndex, getValue);
  const siblingNames = resolveSiblingNames(parentElement, rowValue);

  return {
    parentElement,
    parentPath,
    rowPath,
    rowIndex,
    rowValue,
    siblingNames,
  };
}

export function resolveElementRowScopedPath(
  element: ElementBaseModel | null | undefined,
  path: unknown,
  getValue?: (path: string) => unknown,
): string {
  const normalized = normalizePath(path);

  if (!normalized) {
    return '';
  }

  const scope = resolveElementRowScope(element, getValue);

  if (!scope) {
    return normalized;
  }

  return resolveRowScopedPath(normalized, scope);
}

export function buildElementRowRuntimeContext(
  element: ElementBaseModel | null | undefined,
  getValue?: (path: string) => unknown,
  additionalContext?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  const scope = resolveElementRowScope(element, getValue);

  if (!scope) {
    return additionalContext ? { ...additionalContext } : null;
  }

  const elementName = normalizePath(element?.name);
  const elementValue =
    element?.dataPath && getValue ? getValue(element.dataPath) : element?.value ?? undefined;
  const parentName = normalizePath(scope.parentElement.name);
  const parentValue = getValue ? getValue(scope.parentPath) : scope.parentElement.value;
  const context: Record<string, unknown> = {
    row: scope.rowValue,
    item: scope.rowValue,
    panel: scope.rowValue,
    index: scope.rowIndex,
    rowIndex: scope.rowIndex,
    value: elementValue,
    __rowDataPath: scope.rowPath,
    __rowIndex: scope.rowIndex,
    __parentDataPath: scope.parentPath,
  };

  Object.entries(scope.rowValue).forEach(([key, value]) => {
    const normalizedKey = normalizePath(key);

    if (!normalizedKey || isReservedContextKey(normalizedKey)) {
      return;
    }

    context[normalizedKey] = value;
  });

  if (elementName) {
    context[elementName] = elementValue;
  }

  if (parentName) {
    context[parentName] = parentValue;
  }

  return {
    ...(additionalContext ?? {}),
    ...context,
  };
}

function resolveRowScopedPath(path: string, scope: ElementRowScope): string {
  if (isExplicitPath(path, scope)) {
    return path;
  }

  const contextToken = path.match(/^(row|item|panel)(?:\.|$)/);

  if (contextToken) {
    const suffix = path.slice(contextToken[1].length);

    return suffix.startsWith('.') ? `${scope.rowPath}${suffix}` : scope.rowPath;
  }

  const firstSegment = path.split(/[.[\]]/)[0] ?? '';

  if (firstSegment && scope.siblingNames.has(firstSegment)) {
    return `${scope.rowPath}.${path}`;
  }

  return path;
}

function isDynamicRowContainer(parentElement: ElementBaseModel, element: ElementBaseModel): boolean {
  const parentType = normalizePath(parentElement.type).toLowerCase();

  if (parentType === 'dynamictable' || parentType === 'dynamicpanel' || parentType === 'objectpanel') {
    return true;
  }

  const parentPath = normalizePath(parentElement.dataPath);
  const elementPath = normalizePath(element.dataPath);

  return Boolean(parentPath && elementPath.startsWith(`${parentPath}[`));
}

function resolveRowIndex(
  element: ElementBaseModel,
  parentElement: ElementBaseModel,
  parentPath: string,
): number | null {
  // An object panel has one row, the object itself.
  if (isSingleObjectContainerType(parentElement.type)) {
    return 0;
  }

  const fromPath = resolveRowIndexFromPath(element.dataPath, parentPath);

  if (fromPath !== null) {
    return fromPath;
  }

  if (typeof element.index === 'number' && Number.isFinite(element.index)) {
    return element.index;
  }

  if (typeof parentElement.index === 'number' && Number.isFinite(parentElement.index)) {
    return parentElement.index;
  }

  return null;
}

function resolveRowIndexFromPath(
  elementPath: string | undefined,
  parentPath: string,
): number | null {
  const normalizedElementPath = normalizePath(elementPath);

  if (!normalizedElementPath || !normalizedElementPath.startsWith(`${parentPath}[`)) {
    return null;
  }

  const relativePath = normalizedElementPath.slice(parentPath.length);
  const indexMatch = relativePath.match(/^\[(\d+)\]/);

  if (!indexMatch) {
    return null;
  }

  const parsed = Number(indexMatch[1]);

  return Number.isFinite(parsed) ? parsed : null;
}

function resolveRowValue(
  parentElement: ElementBaseModel,
  rowPath: string,
  rowIndex: number,
  getValue?: (path: string) => unknown,
): Record<string, unknown> {
  const fromData = getValue ? getValue(rowPath) : undefined;

  if (isRecord(fromData)) {
    return fromData;
  }

  const parentValue = parentElement.value;

  if (isSingleObjectContainerType(parentElement.type) && isRecord(parentValue)) {
    return parentValue as Record<string, unknown>;
  }

  if (Array.isArray(parentValue) && isRecord(parentValue[rowIndex])) {
    return parentValue[rowIndex] as Record<string, unknown>;
  }

  return {};
}

function resolveSiblingNames(
  parentElement: ElementBaseModel,
  rowValue: Record<string, unknown>,
): Set<string> {
  const names = new Set<string>();
  const parentType = normalizePath(parentElement.type).toLowerCase();

  if (parentType === 'dynamictable' && Array.isArray(parentElement.columns)) {
    parentElement.columns.forEach((column) => {
      const name = normalizePath(column?.name);

      if (name) {
        names.add(name);
      }
    });
  }

  if ((parentType === 'dynamicpanel' || parentType === 'objectpanel') && isRecord(parentElement.template)) {
    Object.entries(parentElement.template).forEach(([key, templateElement]) => {
      const name = normalizePath((templateElement as ElementBaseModel | undefined)?.name) || key;

      if (name) {
        names.add(name);
      }
    });
  }

  Object.keys(rowValue).forEach((key) => {
    const name = normalizePath(key);

    if (name) {
      names.add(name);
    }
  });

  return names;
}

function isExplicitPath(path: string, scope: ElementRowScope): boolean {
  if (!path) {
    return true;
  }

  if (
    path.startsWith('__') ||
    path === 'data' ||
    path.startsWith('data.') ||
    path === scope.rowPath ||
    path.startsWith(`${scope.rowPath}.`) ||
    path.startsWith(`${scope.parentPath}[`)
  ) {
    return true;
  }

  return false;
}

function isReservedContextKey(key: string): boolean {
  return key.startsWith('__') || RESERVED_CONTEXT_PATHS.has(key);
}

function normalizePath(path: unknown): string {
  const normalized = String(path ?? '').trim();

  if (!normalized) {
    return '';
  }

  const exactTokenMatch = normalized.match(/^\{([^}]+)\}$/);

  if (exactTokenMatch) {
    return String(exactTokenMatch[1] ?? '').trim();
  }

  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}
