import Jexl from 'jexl';
import { get } from 'lodash-es';
import { allowTernaryAfterCalls } from '../jexl-grammar';

const OPERATORS = ['===', '!==', '>=', '<=', '!=', '==', '=', '>', '<'] as const;

type FilterOperator = (typeof OPERATORS)[number];

interface ParsedFilterExpression {
  path: string;

  operator?: FilterOperator;

  expectedRaw?: string;
}

export interface IOptionFilterConfig {
  valuePath?: string;

  filterIfEqual?: string;

  filterIfNotEqual?: string;
}

interface ResolvedFilterTarget {
  shouldApply: boolean;

  value: unknown;
}

export function filterOptionsByCondition<T extends Record<string, unknown>>(
  records: T[],
  filterExpression?: string,
  dataContext?: Record<string, unknown> | null,
  config?: IOptionFilterConfig,
): T[] {
  if (!Array.isArray(records) || records.length === 0) {
    return [];
  }
  let filteredRecords = [...records];
  filteredRecords = applyEqualityFilter(
    filteredRecords,
    config?.filterIfEqual,
    config?.valuePath,
    dataContext,
    true,
  );
  filteredRecords = applyEqualityFilter(
    filteredRecords,
    config?.filterIfNotEqual,
    config?.valuePath,
    dataContext,
    false,
  );
  const expression = String(filterExpression ?? '').trim();
  if (!expression) {
    return filteredRecords;
  }
  if (shouldUseScriptExpression(expression)) {
    return filteredRecords.filter((record) =>
      evaluateScriptExpression(expression, record, dataContext),
    );
  }
  const parsedExpression = parseFilterExpression(expression);
  if (!parsedExpression) {
    return filteredRecords;
  }
  return filteredRecords.filter((record) => matchesFilterExpression(record, parsedExpression));
}

function applyEqualityFilter<T extends Record<string, unknown>>(
  records: T[],
  rawTarget: string | undefined,
  valuePath: string | undefined,
  dataContext?: Record<string, unknown> | null,
  keepIfEqual = true,
): T[] {
  const target = resolveFilterTarget(rawTarget, dataContext);
  if (!target.shouldApply) {
    return records;
  }
  const path = String(valuePath ?? 'value').trim() || 'value';
  return records.filter((record) => {
    const currentValue = get(record, path);
    const isEqual = areLooselyEqual(currentValue, target.value);
    return keepIfEqual ? isEqual : !isEqual;
  });
}

function resolveFilterTarget(
  rawTarget: string | undefined,
  dataContext?: Record<string, unknown> | null,
): ResolvedFilterTarget {
  const target = String(rawTarget ?? '').trim();
  if (!target) {
    return { shouldApply: false, value: undefined };
  }
  const placeholderMatch = target.match(/^\{([^}]+)\}$/);
  if (placeholderMatch) {
    const dataPath = placeholderMatch[1].trim();
    return resolveTargetFromContext(dataPath, dataContext);
  }
  if (shouldReadAsContextPath(target, dataContext)) {
    return resolveTargetFromContext(target, dataContext);
  }
  return {
    shouldApply: true,
    value: parseExpectedValue(target),
  };
}

function shouldReadAsContextPath(
  token: string,
  dataContext?: Record<string, unknown> | null,
): boolean {
  if (!dataContext || typeof dataContext !== 'object') {
    return false;
  }
  const normalized = String(token ?? '').trim();
  if (!normalized) {
    return false;
  }
  if (
    Object.prototype.hasOwnProperty.call(dataContext, normalized) ||
    normalized.includes('.') ||
    normalized.includes('[')
  ) {
    return true;
  }
  return get(dataContext, normalized) !== undefined;
}

function resolveTargetFromContext(
  dataPath: string,
  dataContext?: Record<string, unknown> | null,
): ResolvedFilterTarget {
  if (!dataPath || !dataContext || typeof dataContext !== 'object') {
    return { shouldApply: false, value: undefined };
  }
  const value = get(dataContext, dataPath);
  if (value === null || value === undefined) {
    return { shouldApply: false, value };
  }
  if (typeof value === 'string' && value.trim().length === 0) {
    return { shouldApply: false, value };
  }
  return { shouldApply: true, value };
}

function parseFilterExpression(rawExpression?: string): ParsedFilterExpression | null {
  const expression = String(rawExpression ?? '').trim();
  if (!expression) {
    return null;
  }
  for (const operator of OPERATORS) {
    const operatorIndex = expression.indexOf(operator);
    if (operatorIndex <= 0) {
      continue;
    }
    const path = expression.slice(0, operatorIndex).trim();
    if (!path) {
      return null;
    }
    const expectedRaw = expression.slice(operatorIndex + operator.length).trim();
    return {
      path,
      operator,
      expectedRaw,
    };
  }
  return { path: expression };
}

function shouldUseScriptExpression(expression: string): boolean {
  return (
    expression.includes('{') ||
    expression.includes('}') ||
    expression.includes('&&') ||
    expression.includes('||') ||
    expression.includes('item.') ||
    expression.includes('(') ||
    expression.includes(')')
  );
}

function evaluateScriptExpression(
  expression: string,
  record: Record<string, unknown>,
  dataContext?: Record<string, unknown> | null,
): boolean {
  const script = expression.replaceAll('{', '').replaceAll('}', '').trim();
  if (!script) {
    return true;
  }
  const context =
    dataContext && typeof dataContext === 'object'
      ? { ...dataContext, item: record, $item: record }
      : { item: record, $item: record };
  try {
    allowTernaryAfterCalls();
    return Boolean(Jexl.evalSync(script, context));
  } catch {
    return true;
  }
}

function matchesFilterExpression(
  record: Record<string, unknown>,
  expression: ParsedFilterExpression,
): boolean {
  const actualValue = get(record, expression.path);
  if (!expression.operator) {
    return hasMeaningfulValue(actualValue);
  }
  const expectedValue = parseExpectedValue(expression.expectedRaw ?? '');
  switch (expression.operator) {
    case '===':
    case '=':
      return actualValue === expectedValue;
    case '!==':
      return actualValue !== expectedValue;
    case '==':
      return areLooselyEqual(actualValue, expectedValue);
    case '!=':
      return !areLooselyEqual(actualValue, expectedValue);
    case '>':
      return compare(actualValue, expectedValue, (left, right) => left > right);
    case '<':
      return compare(actualValue, expectedValue, (left, right) => left < right);
    case '>=':
      return compare(actualValue, expectedValue, (left, right) => left >= right);
    case '<=':
      return compare(actualValue, expectedValue, (left, right) => left <= right);
    default:
      return false;
  }
}

function hasMeaningfulValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === 'string') {
    return value.trim().length > 0;
  }
  return Boolean(value);
}

function parseExpectedValue(rawValue: string): unknown {
  const value = String(rawValue ?? '').trim();
  if (!value) {
    return '';
  }
  const firstChar = value[0];
  const lastChar = value[value.length - 1];
  const isQuoted =
    value.length >= 2 &&
    ((firstChar === '"' && lastChar === '"') || (firstChar === "'" && lastChar === "'"));
  if (isQuoted) {
    return value.slice(1, -1);
  }
  const lower = value.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  if (lower === 'undefined') return undefined;
  const asNumber = Number(value);
  if (!Number.isNaN(asNumber)) {
    return asNumber;
  }
  return value;
}

function areLooselyEqual(actual: unknown, expected: unknown): boolean {
  if (actual === expected) {
    return true;
  }
  const actualIsNil = actual === null || actual === undefined;
  const expectedIsNil = expected === null || expected === undefined;
  if (actualIsNil || expectedIsNil) {
    return actualIsNil && expectedIsNil;
  }
  const actualNumber = toNumber(actual);
  const expectedNumber = toNumber(expected);
  if (actualNumber !== null && expectedNumber !== null) {
    return actualNumber === expectedNumber;
  }
  return String(actual).trim() === String(expected).trim();
}

function compare(
  actual: unknown,
  expected: unknown,
  comparator: (left: number | string, right: number | string) => boolean,
): boolean {
  const actualNumber = toNumber(actual);
  const expectedNumber = toNumber(expected);
  if (actualNumber !== null && expectedNumber !== null) {
    return comparator(actualNumber, expectedNumber);
  }
  if (actual === null || actual === undefined) {
    return false;
  }
  if (expected === null || expected === undefined) {
    return false;
  }
  return comparator(String(actual), String(expected));
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}
