/**
 * Pure logic behind the visual expression builder: the condition model, the operators an
 * analyst can pick, and the two directions between the model and expression text.
 *
 * Parsing is strict on purpose. If any part of an expression cannot be shown as builder rows,
 * `parseExpression` returns null instead of the rows it did understand, so the builder never
 * rewrites an expression it only half read.
 */

export type ExpressionFieldType = 'number' | 'boolean' | 'array' | 'date' | 'string' | 'unknown';

export type ExpressionJoin = '&&' | '||';

/** A condition answers yes or no; a value expression returns one of two results. */
export type ExpressionResultKind = 'condition' | 'value';

export type ExpressionOperatorId =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'empty'
  | 'notEmpty';

export type ExpressionValueSource = 'value' | 'field';

/** How a literal on the right side is written. `auto` follows the field type. */
export type ExpressionLiteralType = 'auto' | 'string' | 'number' | 'boolean';

export type ExpressionResultMode = 'text' | 'number' | 'boolean' | 'field' | 'null' | 'expression';

export interface IExpressionFieldOption {
  value: string;
  label: string;
}

export interface IExpressionField {
  path: string;
  label: string;
  type: ExpressionFieldType;
  elementType: string;
  /** Choices of a dropdown, radio or checkbox list, offered as values to compare against. */
  options: IExpressionFieldOption[];
  /** Form fields come first in the picker, technical paths after them. */
  isFormField: boolean;
}

export interface IExpressionCondition {
  id: string;
  field: string;
  operator: ExpressionOperatorId;
  valueSource: ExpressionValueSource;
  value: string;
  valueField: string;
  literalType: ExpressionLiteralType;
}

export interface IExpressionResult {
  mode: ExpressionResultMode;
  value: string;
}

export interface IExpressionBuilderState {
  join: ExpressionJoin;
  conditions: IExpressionCondition[];
  usesResult: boolean;
  whenTrue: IExpressionResult;
  whenFalse: IExpressionResult;
}

export interface IExpressionOperatorDefinition {
  id: ExpressionOperatorId;
  needsValue: boolean;
  symbol?: string;
  functionName?: string;
  negate?: boolean;
}

export const EXPRESSION_OPERATORS: Record<ExpressionOperatorId, IExpressionOperatorDefinition> = {
  eq: { id: 'eq', needsValue: true, symbol: '==' },
  neq: { id: 'neq', needsValue: true, symbol: '!=' },
  gt: { id: 'gt', needsValue: true, symbol: '>' },
  gte: { id: 'gte', needsValue: true, symbol: '>=' },
  lt: { id: 'lt', needsValue: true, symbol: '<' },
  lte: { id: 'lte', needsValue: true, symbol: '<=' },
  contains: { id: 'contains', needsValue: true, functionName: 'contains' },
  notContains: { id: 'notContains', needsValue: true, functionName: 'contains', negate: true },
  startsWith: { id: 'startsWith', needsValue: true, functionName: 'startsWithAny' },
  endsWith: { id: 'endsWith', needsValue: true, functionName: 'endsWithAny' },
  empty: { id: 'empty', needsValue: false, functionName: 'isEmpty' },
  notEmpty: { id: 'notEmpty', needsValue: false, functionName: 'isEmpty', negate: true },
};

const OPERATORS_BY_TYPE: Record<ExpressionFieldType, ExpressionOperatorId[]> = {
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'notEmpty'],
  date: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'notEmpty'],
  boolean: ['eq', 'neq'],
  array: ['contains', 'notContains', 'empty', 'notEmpty'],
  string: ['eq', 'neq', 'contains', 'notContains', 'startsWith', 'endsWith', 'empty', 'notEmpty'],
  unknown: [
    'eq',
    'neq',
    'gt',
    'gte',
    'lt',
    'lte',
    'contains',
    'notContains',
    'startsWith',
    'endsWith',
    'empty',
    'notEmpty',
  ],
};

const COMPARE_SYMBOLS: Array<[string, ExpressionOperatorId]> = [
  ['>=', 'gte'],
  ['<=', 'lte'],
  ['==', 'eq'],
  ['!=', 'neq'],
  ['>', 'gt'],
  ['<', 'lt'],
];

/** Elements that never hold a value, so a condition on them is always a mistake. */
const VALUELESS_ELEMENT_TYPES = new Set([
  'page',
  'panel',
  'row',
  'column',
  'button',
  'splitter',
  'emptyBlock',
  'customHtml',
  'htmlSnippet',
  'richTextViewer',
  'header',
  'divider',
  'spacer',
  'image',
  'video',
  'iframe',
  'icon',
  'avatar',
  'dialog',
  'toast',
  'tabs',
  'tabsPro',
  'accordion',
  'breadcrumbs',
  'navMenu',
  'pageTitle',
  'routerOutlet',
  'chart',
]);

export function isValuelessElementType(elementType: string): boolean {
  return VALUELESS_ELEMENT_TYPES.has(String(elementType ?? '').trim());
}

export function mapElementTypeToFieldType(elementType: string): ExpressionFieldType {
  switch (String(elementType ?? '').trim()) {
    case 'number':
    case 'slider':
    case 'numberStepper':
    case 'progressBar':
      return 'number';
    case 'singleCheckbox':
    case 'toggleSwitch':
    case 'toggleButton':
      return 'boolean';
    case 'checkbox':
    case 'multiSelect':
    case 'dynamicPanel':
    case 'dynamicTable':
    case 'listBox':
    case 'fileUpload':
    case 'dateRange':
      return 'array';
    case 'datepicker':
    case 'datetime':
      return 'date';
    case '':
      return 'unknown';
    default:
      return 'string';
  }
}

export function getOperatorsForType(type: ExpressionFieldType): ExpressionOperatorId[] {
  return OPERATORS_BY_TYPE[type] ?? OPERATORS_BY_TYPE.unknown;
}

export function createConditionId(): string {
  return `cond-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyCondition(field = '', type: ExpressionFieldType = 'unknown'): IExpressionCondition {
  return {
    id: createConditionId(),
    field,
    operator: getOperatorsForType(type)[0],
    valueSource: 'value',
    value: type === 'boolean' ? 'true' : '',
    valueField: '',
    literalType: 'auto',
  };
}

export function createDefaultState(resultKind: ExpressionResultKind): IExpressionBuilderState {
  return {
    join: '&&',
    conditions: [createEmptyCondition()],
    usesResult: resultKind === 'value',
    whenTrue: { mode: 'text', value: '' },
    whenFalse: { mode: 'text', value: '' },
  };
}

/* ------------------------------------------------------------------ */
/* Compose: model -> expression text                                   */
/* ------------------------------------------------------------------ */

export type ConditionIssue = 'field' | 'value' | 'number' | null;

/** Why a condition cannot be written yet, or null when it is complete. */
export function getConditionIssue(
  condition: IExpressionCondition,
  fieldType: ExpressionFieldType,
): ConditionIssue {
  if (!normalizePath(condition.field)) {
    return 'field';
  }
  const operator = EXPRESSION_OPERATORS[condition.operator];
  if (!operator?.needsValue) {
    return null;
  }
  if (condition.valueSource === 'field') {
    return normalizePath(condition.valueField) ? null : 'value';
  }
  const raw = String(condition.value ?? '').trim();
  if (!raw) {
    return 'value';
  }
  if (resolveLiteralType(condition, fieldType) === 'number' && !isNumericLiteral(raw)) {
    return 'number';
  }
  return null;
}

export function composeCondition(
  condition: IExpressionCondition,
  fieldType: ExpressionFieldType,
): string | null {
  if (getConditionIssue(condition, fieldType)) {
    return null;
  }
  const operator = EXPRESSION_OPERATORS[condition.operator];
  const left = wrapPath(condition.field);
  if (!operator.needsValue) {
    const call = `${operator.functionName}(${left})`;
    return operator.negate ? `!${call}` : call;
  }
  const right =
    condition.valueSource === 'field'
      ? wrapPath(condition.valueField)
      : composeLiteral(condition, fieldType);
  if (operator.symbol) {
    return `${left} ${operator.symbol} ${right}`;
  }
  const call = `${operator.functionName}(${left}, ${right})`;
  return operator.negate ? `!${call}` : call;
}

export function composeConditions(
  state: IExpressionBuilderState,
  getFieldType: (path: string) => ExpressionFieldType,
): string {
  const parts = state.conditions
    .map((condition) => composeCondition(condition, getFieldType(condition.field)))
    .filter((part): part is string => Boolean(part));
  return parts.join(` ${state.join} `);
}

export function composeResult(result: IExpressionResult): string | null {
  const raw = String(result.value ?? '');
  switch (result.mode) {
    case 'text':
      return JSON.stringify(raw);
    case 'number':
      return isNumericLiteral(raw.trim()) ? String(Number(raw.trim())) : null;
    case 'boolean':
      return raw === 'false' ? 'false' : 'true';
    case 'null':
      return 'null';
    case 'field':
      return normalizePath(raw) ? wrapPath(raw) : null;
    case 'expression':
      return raw.trim() || null;
    default:
      return null;
  }
}

export function composeExpression(
  state: IExpressionBuilderState,
  getFieldType: (path: string) => ExpressionFieldType,
): string {
  const condition = composeConditions(state, getFieldType);
  if (!condition || !state.usesResult) {
    return condition;
  }
  const whenTrue = composeResult(state.whenTrue);
  const whenFalse = composeResult(state.whenFalse);
  if (whenTrue === null || whenFalse === null) {
    return condition;
  }
  const completeCount = state.conditions.filter(
    (item) => composeCondition(item, getFieldType(item.field)) !== null,
  ).length;
  const head = completeCount > 1 ? `(${condition})` : condition;
  return `${head} ? ${whenTrue} : ${whenFalse}`;
}

function resolveLiteralType(
  condition: IExpressionCondition,
  fieldType: ExpressionFieldType,
): Exclude<ExpressionLiteralType, 'auto'> {
  if (condition.literalType !== 'auto') {
    return condition.literalType;
  }
  if (fieldType === 'boolean') {
    return 'boolean';
  }
  const isOrdering = ['gt', 'gte', 'lt', 'lte'].includes(condition.operator);
  if (fieldType === 'number' && EXPRESSION_OPERATORS[condition.operator].symbol) {
    return 'number';
  }
  if (fieldType === 'unknown' && isOrdering && isNumericLiteral(String(condition.value).trim())) {
    return 'number';
  }
  return 'string';
}

function composeLiteral(condition: IExpressionCondition, fieldType: ExpressionFieldType): string {
  const raw = String(condition.value ?? '').trim();
  switch (resolveLiteralType(condition, fieldType)) {
    case 'number':
      return String(Number(raw));
    case 'boolean':
      return raw === 'false' ? 'false' : 'true';
    default:
      return JSON.stringify(String(condition.value ?? ''));
  }
}

/* ------------------------------------------------------------------ */
/* Parse: expression text -> model                                     */
/* ------------------------------------------------------------------ */

/**
 * Reads an expression back into builder rows. Returns null when the expression uses anything
 * the builder cannot represent exactly: mixed and/or, nested groups, other functions, maths.
 */
export function parseExpression(
  expression: string,
  resultKind: ExpressionResultKind,
): IExpressionBuilderState | null {
  const text = String(expression ?? '').trim();
  if (!text) {
    return createDefaultState(resultKind);
  }

  const ternary = splitTopLevelTernary(text);
  const conditionText = unwrapOuterParentheses(ternary?.condition ?? text);
  const split = splitByJoin(conditionText);
  if (!split) {
    return null;
  }

  const conditions: IExpressionCondition[] = [];
  for (const part of split.parts) {
    const condition = parseCondition(part);
    if (!condition) {
      return null;
    }
    conditions.push(condition);
  }

  const state: IExpressionBuilderState = {
    join: split.join,
    conditions,
    usesResult: Boolean(ternary) || resultKind === 'value',
    whenTrue: { mode: 'text', value: '' },
    whenFalse: { mode: 'text', value: '' },
  };
  if (ternary) {
    state.whenTrue = parseResult(ternary.whenTrue);
    state.whenFalse = parseResult(ternary.whenFalse);
  }
  return state;
}

export function parseResult(expression: string): IExpressionResult {
  const text = String(expression ?? '').trim();
  if (text === 'true' || text === 'false') {
    return { mode: 'boolean', value: text };
  }
  if (text === 'null') {
    return { mode: 'null', value: '' };
  }
  if (isNumericLiteral(text)) {
    return { mode: 'number', value: text };
  }
  const quoted = parseQuotedString(text);
  if (quoted !== null) {
    return { mode: 'text', value: quoted };
  }
  const field = parseFieldReference(text);
  if (field) {
    return { mode: 'field', value: field };
  }
  return { mode: 'expression', value: text };
}

function parseCondition(expression: string): IExpressionCondition | null {
  const text = unwrapOuterParentheses(expression.trim());
  return parseFunctionCondition(text) ?? parseCompareCondition(text);
}

function parseFunctionCondition(text: string): IExpressionCondition | null {
  const negated = text.startsWith('!') && !text.startsWith('!=');
  const body = negated ? text.slice(1).trim() : text;
  const match = /^([A-Za-z_$][\w$]*)\s*\(([\s\S]*)\)$/.exec(body);
  if (!match || !wrapsWholeCall(body)) {
    return null;
  }
  const functionName = match[1];
  const args = splitTopLevelArguments(match[2]);

  if (functionName === 'isEmpty') {
    const field = args.length === 1 ? parseFieldReference(args[0]) : '';
    if (!field) {
      return null;
    }
    return {
      ...createEmptyCondition(field),
      operator: negated ? 'notEmpty' : 'empty',
      value: '',
    };
  }

  const operator: ExpressionOperatorId | null =
    functionName === 'contains'
      ? negated
        ? 'notContains'
        : 'contains'
      : functionName === 'startsWithAny' && !negated
        ? 'startsWith'
        : functionName === 'endsWithAny' && !negated
          ? 'endsWith'
          : null;
  if (!operator || args.length !== 2) {
    return null;
  }
  const field = parseFieldReference(args[0]);
  const right = parseRightSide(args[1]);
  if (!field || !right) {
    return null;
  }
  return { ...createEmptyCondition(field), operator, ...right };
}

function parseCompareCondition(text: string): IExpressionCondition | null {
  const found = findTopLevelOperator(text);
  if (!found) {
    return null;
  }
  const field = parseFieldReference(text.slice(0, found.index));
  const right = parseRightSide(text.slice(found.index + found.symbol.length));
  if (!field || !right) {
    return null;
  }
  return { ...createEmptyCondition(field), operator: found.operator, ...right };
}

function parseRightSide(
  expression: string,
): Pick<IExpressionCondition, 'valueSource' | 'value' | 'valueField' | 'literalType'> | null {
  const text = String(expression ?? '').trim();
  if (text === 'true' || text === 'false') {
    return { valueSource: 'value', value: text, valueField: '', literalType: 'boolean' };
  }
  if (isNumericLiteral(text)) {
    return { valueSource: 'value', value: text, valueField: '', literalType: 'number' };
  }
  const quoted = parseQuotedString(text);
  if (quoted !== null) {
    return { valueSource: 'value', value: quoted, valueField: '', literalType: 'string' };
  }
  const field = parseFieldReference(text);
  if (field) {
    return { valueSource: 'field', value: '', valueField: field, literalType: 'auto' };
  }
  return null;
}

/** `{path}` or a bare dotted path. Keywords like `null` are not fields. */
export function parseFieldReference(expression: string): string {
  const text = String(expression ?? '').trim();
  if (!text) {
    return '';
  }
  if (/^\{[^{}]+\}$/.test(text)) {
    return text.slice(1, -1).trim();
  }
  if (['null', 'undefined', 'true', 'false', 'in'].includes(text)) {
    return '';
  }
  return /^[A-Za-z_$][\w$]*(\.[\w$]+|\[\d+\])*$/.test(text) ? text : '';
}

function parseQuotedString(text: string): string | null {
  if (text.length < 2) {
    return null;
  }
  const quote = text[0];
  if ((quote !== '"' && quote !== "'") || text[text.length - 1] !== quote) {
    return null;
  }
  // A quote of the same kind inside means this is more than one string literal.
  const inner = text.slice(1, -1);
  for (let index = 0; index < inner.length; index += 1) {
    if (inner[index] === '\\') {
      index += 1;
      continue;
    }
    if (inner[index] === quote) {
      return null;
    }
  }
  if (quote === '"') {
    try {
      return String(JSON.parse(text));
    } catch {
      return inner;
    }
  }
  return inner.replace(/\\'/g, "'").replace(/\\\\/g, '\\');
}

function isNumericLiteral(text: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(String(text ?? '').trim());
}

/* ------------------------------------------------------------------ */
/* Tokenising helpers that respect quotes and parentheses               */
/* ------------------------------------------------------------------ */

/**
 * Walks the text and calls `visit` for each character that sits outside quotes and at
 * parenthesis depth zero. Returning true from `visit` stops the walk.
 */
function walkTopLevel(
  text: string,
  visit: (index: number) => boolean | void,
  startAt = 0,
): void {
  let quote: string | null = null;
  let depth = 0;
  for (let index = startAt; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '(' || char === '[' || char === '{') {
      depth += 1;
      continue;
    }
    if (char === ')' || char === ']' || char === '}') {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0 && visit(index)) {
      return;
    }
  }
}

function splitTopLevelTernary(
  text: string,
): { condition: string; whenTrue: string; whenFalse: string } | null {
  let questionIndex = -1;
  walkTopLevel(text, (index) => {
    if (text[index] === '?') {
      questionIndex = index;
      return true;
    }
    return false;
  });
  if (questionIndex < 0) {
    return null;
  }
  // Find the colon that pairs with this question mark, skipping nested ternaries.
  let nested = 0;
  let colonIndex = -1;
  walkTopLevel(
    text,
    (index) => {
      if (text[index] === '?') {
        nested += 1;
      } else if (text[index] === ':') {
        if (nested === 0) {
          colonIndex = index;
          return true;
        }
        nested -= 1;
      }
      return false;
    },
    questionIndex + 1,
  );
  if (colonIndex < 0) {
    return null;
  }
  return {
    condition: text.slice(0, questionIndex).trim(),
    whenTrue: text.slice(questionIndex + 1, colonIndex).trim(),
    whenFalse: text.slice(colonIndex + 1).trim(),
  };
}

function splitByJoin(text: string): { join: ExpressionJoin; parts: string[] } | null {
  const parts: string[] = [];
  let join: ExpressionJoin | null = null;
  let mixed = false;
  let start = 0;
  walkTopLevel(text, (index) => {
    const pair = text.slice(index, index + 2);
    if (pair !== '&&' && pair !== '||') {
      return false;
    }
    if (join && join !== pair) {
      mixed = true;
      return true;
    }
    join = pair;
    parts.push(text.slice(start, index).trim());
    start = index + 2;
    return false;
  });
  if (mixed) {
    return null;
  }
  parts.push(text.slice(start).trim());
  if (parts.some((part) => !part)) {
    return null;
  }
  return { join: join ?? '&&', parts };
}

function splitTopLevelArguments(text: string): string[] {
  const args: string[] = [];
  let start = 0;
  walkTopLevel(text, (index) => {
    if (text[index] === ',') {
      args.push(text.slice(start, index).trim());
      start = index + 1;
    }
    return false;
  });
  args.push(text.slice(start).trim());
  return args.filter((arg) => arg.length > 0);
}

function findTopLevelOperator(
  text: string,
): { index: number; symbol: string; operator: ExpressionOperatorId } | null {
  let found: { index: number; symbol: string; operator: ExpressionOperatorId } | null = null;
  walkTopLevel(text, (index) => {
    const match = COMPARE_SYMBOLS.find(([symbol]) => text.startsWith(symbol, index));
    if (match) {
      found = { index, symbol: match[0], operator: match[1] };
      return true;
    }
    return false;
  });
  return found;
}

function unwrapOuterParentheses(text: string): string {
  let current = text.trim();
  while (current.startsWith('(') && current.endsWith(')') && closesAtEnd(current)) {
    current = current.slice(1, -1).trim();
  }
  return current;
}

/** True when the parenthesis opened at index 0 is the one closed at the last character. */
function closesAtEnd(text: string): boolean {
  let quote: string | null = null;
  let depth = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') {
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      depth -= 1;
      if (depth === 0 && index < text.length - 1) {
        return false;
      }
    }
  }
  return depth === 0;
}

/** `fn(a)(b)` or `fn(a) && x` must not be read as one call. */
function wrapsWholeCall(text: string): boolean {
  const open = text.indexOf('(');
  return open > 0 && closesAtEnd(text.slice(open));
}

export function normalizePath(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/^\{+/, '')
    .replace(/\}+$/, '')
    .trim();
}

export function wrapPath(value: unknown): string {
  return `{${normalizePath(value)}}`;
}
