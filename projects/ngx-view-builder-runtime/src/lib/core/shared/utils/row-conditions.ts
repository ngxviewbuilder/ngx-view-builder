import type { ExpressionService } from '../services/expression.service';

/**
 * Conditions written for a repeater (dynamic table, dynamic panel): `hideRowIf`,
 * `disallowAddRowsIf` and `disallowDeleteRowsIf`.
 *
 * They are evaluated synchronously by the element itself, against the whole form data plus
 * a few local names: the row being judged (`row`, with `item` and `panel` as aliases, and
 * `value`), its `index`, and the repeater's `rowCount`. `{row.status}` reads
 * the row, while any other `{field}` reads the form through getVal, so the same expression
 * can mix both: `{row.status} == "approved" || {locked}`.
 */

const LOCAL_NAMES = new Set(['row', 'item', 'panel', 'index', 'value', 'rowCount']);

export function readRowCondition(model: unknown, key: string): string {
  return String((model as Record<string, unknown> | null)?.[key] ?? '').trim();
}

export function normalizeRowCondition(expression: string): string {
  if (!expression.includes('{')) {
    return expression;
  }

  return expression.replace(/\{([^}]+)\}/g, (_match, token: string) => {
    const resolved = String(token ?? '').trim();

    if (!resolved) {
      return '""';
    }

    const head = resolved.split('.')[0];

    if (LOCAL_NAMES.has(head)) {
      return resolved;
    }

    return `getVal("${resolved.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}")`;
  });
}

export function rowConditionContext(
  data: Record<string, unknown>,
  rows: unknown[],
  row?: Record<string, unknown> | null,
  index?: number,
): Record<string, unknown> {
  const context: Record<string, unknown> = { ...data, rowCount: rows.length };

  if (row !== undefined) {
    Object.assign(context, { row, item: row, panel: row, value: row, index });
  }

  return context;
}

/** True when the condition holds. An expression that fails to evaluate reads as false. */
export function evaluateRowCondition(
  expressionService: ExpressionService,
  expression: string,
  context: Record<string, unknown>,
): boolean {
  if (!expression) {
    return false;
  }

  try {
    return Boolean(expressionService.runPropertyConditionSync(context, normalizeRowCondition(expression)));
  } catch {
    return false;
  }
}
