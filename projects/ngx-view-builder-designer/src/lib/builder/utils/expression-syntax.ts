import { ExpressionService } from '@ngxviewbuilder/runtime';

/** Properties edited in the expression editor that hold markup, not an expression. */
const TEMPLATE_PROPERTY_KEYS = new Set(['optionTemplate', 'cardTemplate']);

/**
 * The parser's message for an expression property that does not compile, or `null`.
 * A default value is only an expression when it starts with `=`; plain text there is
 * a literal and is not checked.
 */
export function findPropertyExpressionError(
  expressionService: ExpressionService,
  propertyKey: string | null | undefined,
  value: unknown,
): string | null {
  const key = String(propertyKey ?? '').trim();
  if (TEMPLATE_PROPERTY_KEYS.has(key) || typeof value !== 'string') {
    return null;
  }
  let expression = value.trim();
  if (key === 'defaultValue') {
    if (!expression.startsWith('=')) {
      return null;
    }
    expression = expression.slice(1).trim();
  }
  return expressionService.findExpressionSyntaxError(expression);
}
