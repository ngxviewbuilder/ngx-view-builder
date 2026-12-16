/**
 * Checks a view JSON for the problems that do not stop it from loading but make it wrong:
 * a layout that points at an element that does not exist, an expression that will not
 * compile or reads a field nobody defined, an input a screen reader cannot name.
 *
 * Plain functions over plain JSON, with no Angular in sight, so the same checks run in
 * the builder (the AI API's validate), in Node (the command line validator) and in CI.
 * Whatever needs the running library, such as the expression parser, is passed in.
 */

export type NgxViewBuilderLintSeverity = 'error' | 'warning' | 'info';

export interface INgxViewBuilderLintIssue {
  severity: NgxViewBuilderLintSeverity;

  /** Stable machine code, e.g. `missingElement`, `expressionSyntax`. */
  code: string;

  message: string;

  /** The element the issue is about, when there is one. */
  element?: string;

  /** The page it was found on, when the check is about layout. */
  page?: string;

  /** The property, e.g. `visibleIf` or `validators[0].condition`. */
  property?: string;

  hint?: string;
}

export interface INgxViewBuilderLintReport {
  ok: boolean;

  errors: number;

  warnings: number;

  infos: number;

  issues: INgxViewBuilderLintIssue[];

  /** Counts of what was checked, so "no issues" can be told apart from "nothing read". */
  checked: { pages: number; elements: number; expressions: number };
}

export interface INgxViewBuilderLintOptions {
  /** The parser's message for an expression that does not compile, or null. */
  findExpressionError?: (expression: string) => string | null;

  /** Element types the running library knows. Left out, types are not checked. */
  knownTypes?: readonly string[];

  /** Validator types the running library knows. Left out, the built in ones. */
  validatorTypes?: readonly string[];

  /** Stop after this many issues; a broken view can produce thousands. */
  maxIssues?: number;
}

/** Element types that hold a value a person enters, and so need a label. */
export const NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES: readonly string[] = [
  'text',
  'textarea',
  'number',
  'numberStepper',
  'select',
  'autocomplete',
  'multiSelect',
  'listBox',
  'dropdown',
  'radio',
  'checkbox',
  'singleCheckbox',
  'toggleSwitch',
  'toggleButton',
  'selectButton',
  'slider',
  'datepicker',
  'dateRange',
  'timePicker',
  'phoneInput',
  'richText',
  'fileUpload',
  'signaturePad',
];

/** Element keys whose value is an expression. */
export const NGX_VIEW_BUILDER_EXPRESSION_KEYS: readonly string[] = [
  'visibleIf',
  'hiddenIf',
  'disableIf',
  'disabledIf',
  'requireIf',
  'requiredIf',
  'readonlyIf',
  'resetIf',
  'openIf',
  'hideRowIf',
  'disallowAddRowsIf',
  'disallowDeleteRowsIf',
  'quickSearchCondition',
  'autoSelectCondition',
  'filterOptionsBy',
  'expression',
  'variantExpression',
  'iconExpression',
  'trendDirectionExpression',
];

const BUILT_IN_VALIDATOR_TYPES = [
  'required',
  'minlength',
  'maxlength',
  'min',
  'max',
  'pattern',
  'email',
  'strictoptions',
  'custom',
];

/** Words an expression may put in braces that are not element names. */
const CONTEXT_ROOTS = new Set(['row', 'panel', 'item', 'value', 'parent', 'index', 'rowIndex', 'data', 'event', 'response', 'result', 'self', 'this']);

/** `{label: 'A'}`: braces read a field, so this is a field called "label: 'A'". */
const OBJECT_LITERAL = /\{\s*['"]?[A-Za-z_$][\w$]*['"]?\s*:/;

/** Types that render their own text and need no label. */
const LABEL_FREE_TYPES = new Set(['singleCheckbox', 'toggleSwitch']);

type Json = Record<string, unknown>;

interface ILintContext {
  structure: Json;
  elements: Record<string, Json>;
  options: INgxViewBuilderLintOptions;
  issues: INgxViewBuilderLintIssue[];
  placed: Map<string, number>;
  knownNames: Set<string>;
  expressions: number;
}

/** Runs every check. Never throws, whatever the input: a garbage file is one error. */
export function lintViewStructure(input: unknown, options: INgxViewBuilderLintOptions = {}): INgxViewBuilderLintReport {
  const issues: INgxViewBuilderLintIssue[] = [];
  const structure = asRecord(input);

  if (!structure) {
    issues.push({ severity: 'error', code: 'notAView', message: 'This is not a view: expected a JSON object with pages and elements.' });

    return report(issues, { pages: 0, elements: 0, expressions: 0 });
  }

  const pages = Array.isArray(structure['pages']) ? (structure['pages'] as unknown[]) : null;
  const elements = asRecord(structure['elements']);

  if (!pages) {
    issues.push({ severity: 'error', code: 'noPages', message: '`pages` is missing or not an array.' });
  }

  if (!elements) {
    issues.push({ severity: 'error', code: 'noElements', message: '`elements` is missing or not an object.' });
  }

  if (!pages || !elements) {
    return report(issues, { pages: pages?.length ?? 0, elements: 0, expressions: 0 });
  }

  const typedElements = elements as Record<string, Json>;
  const context: ILintContext = {
    structure,
    elements: typedElements,
    options,
    issues,
    placed: new Map(),
    knownNames: collectKnownNames(structure, typedElements),
    expressions: 0,
  };

  try {
    checkElementsMap(context);
    checkPages(context, pages);
    checkOrphans(context, pages);
    checkElementDetails(context);
    checkDataSources(context);
    checkSettingsExpressions(context);
  } catch (error) {
    // A shape no check expected; say so instead of failing the whole run.
    issues.push({
      severity: 'error',
      code: 'unreadable',
      message: `Part of the view could not be read: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  const max = options.maxIssues ?? 500;

  return report(issues.slice(0, max), {
    pages: pages.length,
    elements: Object.keys(typedElements).length,
    expressions: context.expressions,
  });
}

function report(
  issues: INgxViewBuilderLintIssue[],
  checked: INgxViewBuilderLintReport['checked'],
): INgxViewBuilderLintReport {
  const order: Record<NgxViewBuilderLintSeverity, number> = { error: 0, warning: 1, info: 2 };
  const sorted = [...issues].sort((a, b) => order[a.severity] - order[b.severity]);
  const errors = sorted.filter((issue) => issue.severity === 'error').length;
  const warnings = sorted.filter((issue) => issue.severity === 'warning').length;

  return { ok: errors === 0, errors, warnings, infos: sorted.length - errors - warnings, issues: sorted, checked };
}

/** Element names, panel child names and paths, and variable names: what braces may read. */
function collectKnownNames(structure: Json, elements: Record<string, Json>): Set<string> {
  const names = new Set<string>();
  const visit = (map: Record<string, Json>, prefix: string): void => {
    for (const [key, element] of Object.entries(map)) {
      names.add(key);

      if (prefix) {
        names.add(`${prefix}.${key}`);
      }

      const template = asRecord(element?.['template']);

      if (template) {
        visit(template as Record<string, Json>, prefix ? `${prefix}.${key}` : key);
      }

      // Table columns are addressed like fields of the row.
      if (Array.isArray(element?.['columns'])) {
        (element['columns'] as unknown[]).forEach((column) => {
          const name = String(asRecord(column)?.['name'] ?? '').trim();

          if (name) {
            names.add(name);
          }
        });
      }
    }
  };

  visit(elements, '');

  // Fields the view writes without an element of their own: a navigation menu's
  // `selectionPath`, the target of a setValue action. Expressions read them like fields.
  collectWrittenPaths(structure, names);

  const settings = asRecord(structure['settings']);
  const variables = Array.isArray(settings?.['variables']) ? (settings!['variables'] as unknown[]) : [];

  variables.forEach((variable) => {
    const name = String(asRecord(variable)?.['name'] ?? '').trim();

    if (name) {
      names.add(name);
    }
  });

  return names;
}

/** Keys whose string value names a data path the view writes to. */
const WRITTEN_PATH_KEYS = new Set(['selectionPath', 'setValueTargetPath', 'targetPath']);

function collectWrittenPaths(node: unknown, names: Set<string>, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 40) {
    return;
  }

  if (Array.isArray(node)) {
    node.forEach((item) => collectWrittenPaths(item, names, depth + 1));

    return;
  }

  for (const [key, value] of Object.entries(node as Json)) {
    if (WRITTEN_PATH_KEYS.has(key) && typeof value === 'string' && value.trim() && !value.includes('{')) {
      const path = value.trim();

      names.add(path);
      names.add(path.split('.')[0]);
    } else {
      collectWrittenPaths(value, names, depth + 1);
    }
  }
}

function checkElementsMap(context: ILintContext): void {
  const knownTypes = context.options.knownTypes ? new Set(context.options.knownTypes) : null;

  for (const [key, raw] of Object.entries(context.elements)) {
    const element = asRecord(raw);

    if (!element) {
      add(context, { severity: 'error', code: 'badElement', element: key, message: `Element "${key}" is not an object.` });
      continue;
    }

    const name = String(element['name'] ?? '');

    if (name !== key) {
      add(context, {
        severity: 'error',
        code: 'nameMismatch',
        element: key,
        message: `Element stored under "${key}" says its name is "${name}". The key and the name must match.`,
        hint: `Set "name": "${key}".`,
      });
    }

    const type = String(element['type'] ?? '').trim();

    if (!type) {
      add(context, { severity: 'error', code: 'noType', element: key, message: `Element "${key}" has no type.` });
    } else if (knownTypes && !knownTypes.has(type)) {
      add(context, {
        severity: 'error',
        code: 'unknownType',
        element: key,
        message: `Element "${key}" has type "${type}", which this library does not know.`,
      });
    }
  }
}

/** Walks every page's layout: refs must exist, and an element is placed once. */
function checkPages(context: ILintContext, pages: unknown[]): void {
  const pageNames = new Set<string>();

  pages.forEach((rawPage, index) => {
    const page = asRecord(rawPage);
    const pageName = String(page?.['name'] ?? '').trim() || `#${index + 1}`;

    if (!page) {
      add(context, { severity: 'error', code: 'badPage', page: pageName, message: `Page ${pageName} is not an object.` });

      return;
    }

    if (pageNames.has(pageName)) {
      add(context, { severity: 'error', code: 'duplicatePage', page: pageName, message: `Two pages are called "${pageName}".` });
    }

    pageNames.add(pageName);

    const rows = Array.isArray(page['rows']) ? (page['rows'] as unknown[]) : [];

    if (rows.length === 0) {
      add(context, { severity: 'warning', code: 'emptyPage', page: pageName, message: `Page "${pageName}" has no rows, so it renders empty.` });
    }

    walkRows(context, rows, pageName, null);
  });
}

function walkRows(context: ILintContext, rows: unknown[], pageName: string, owner: Json | null): void {
  rows.forEach((rawRow) => {
    const columns = Array.isArray(asRecord(rawRow)?.['columns']) ? (asRecord(rawRow)!['columns'] as unknown[]) : [];

    columns.forEach((rawColumn) => {
      const column = asRecord(rawColumn);
      const ref = String(column?.['elementRef'] ?? '').trim();

      if (!column || !ref) {
        add(context, { severity: 'error', code: 'emptyColumn', page: pageName, message: `A column on page "${pageName}" has no elementRef.` });

        return;
      }

      // Children of a dynamic or object panel live in its template, not at the root.
      const ownerTemplate = asRecord(owner?.['template']) as Record<string, Json> | null;
      const element = (ownerTemplate?.[ref] as Json | undefined) ?? context.elements[ref];

      if (!element) {
        add(context, {
          severity: 'error',
          code: 'missingElement',
          page: pageName,
          element: ref,
          message: `Page "${pageName}" places "${ref}", but no element has that name.`,
          hint: 'Add the element to `elements`, or remove the column.',
        });

        return;
      }

      const scopedRef = ownerTemplate?.[ref] ? `${String(owner?.['name'] ?? '')}.${ref}` : ref;
      const times = (context.placed.get(scopedRef) ?? 0) + 1;

      context.placed.set(scopedRef, times);

      if (times === 2) {
        add(context, {
          severity: 'warning',
          code: 'placedTwice',
          page: pageName,
          element: ref,
          message: `"${ref}" is placed more than once. Both copies share one value and one set of rules.`,
        });
      }

      if (Array.isArray(column['rows'])) {
        walkRows(context, column['rows'] as unknown[], pageName, element);
      }

      const tabRows = asRecord(column['tabRows']);

      if (tabRows) {
        Object.values(tabRows).forEach((tab) => {
          if (Array.isArray(tab)) {
            walkRows(context, tab, pageName, element);
          }
        });
      }
    });
  });
}

/** Elements nobody places never render. Pages and a few self-placing types are exempt. */
function checkOrphans(context: ILintContext, pages: unknown[]): void {
  const pageNames = new Set(pages.map((page) => String(asRecord(page)?.['name'] ?? '')));

  for (const [key, element] of Object.entries(context.elements)) {
    const type = String(element?.['type'] ?? '');

    if (context.placed.has(key) || pageNames.has(key) || type === 'page' || type === 'toast') {
      continue;
    }

    add(context, {
      severity: 'warning',
      code: 'notPlaced',
      element: key,
      message: `"${key}" is defined but not placed on any page, so it never renders.`,
      hint: 'Place it in a row, or delete it.',
    });
  }
}

function checkElementDetails(context: ILintContext): void {
  const visit = (map: Record<string, Json>, prefix: string): void => {
    const labelsSeen = new Map<string, string>();

    for (const [key, element] of Object.entries(map)) {
      if (!asRecord(element)) {
        continue;
      }

      const name = prefix ? `${prefix}.${key}` : key;
      const type = String(element['type'] ?? '');

      for (const property of NGX_VIEW_BUILDER_EXPRESSION_KEYS) {
        checkExpression(context, element[property], name, property);
      }

      // A default value is an expression only when it starts with "=".
      const defaultValue = element['defaultValue'];

      if (typeof defaultValue === 'string' && defaultValue.trim().startsWith('=')) {
        checkExpression(context, defaultValue.trim().slice(1), name, 'defaultValue');
      }

      checkValidators(context, element, name);
      checkAccessibility(context, element, name, type, labelsSeen);

      const template = asRecord(element['template']);

      if (template) {
        visit(template as Record<string, Json>, name);
      }
    }
  };

  visit(context.elements, '');
}

function checkValidators(context: ILintContext, element: Json, name: string): void {
  const validators = element['validators'];

  if (validators === undefined) {
    return;
  }

  if (!Array.isArray(validators)) {
    add(context, { severity: 'error', code: 'badValidators', element: name, property: 'validators', message: `"${name}": validators must be an array.` });

    return;
  }

  const types = new Set(context.options.validatorTypes ?? BUILT_IN_VALIDATOR_TYPES);

  validators.forEach((raw, index) => {
    const validator = asRecord(raw);
    const type = String(validator?.['type'] ?? '').trim();
    const property = `validators[${index}]`;

    if (!validator || !type) {
      add(context, { severity: 'error', code: 'badValidator', element: name, property, message: `"${name}": ${property} has no type.` });

      return;
    }

    if (!types.has(type)) {
      add(context, {
        severity: 'warning',
        code: 'unknownValidator',
        element: name,
        property,
        message: `"${name}": validator type "${type}" is not registered, so it never runs.`,
      });
    }

    if (type === 'pattern' && typeof validator['value'] === 'string') {
      try {
        new RegExp(validator['value']);
      } catch (error) {
        add(context, {
          severity: 'error',
          code: 'badPattern',
          element: name,
          property: `${property}.value`,
          message: `"${name}": the pattern does not compile: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }

    if (type === 'custom' && !String(validator['condition'] ?? '').trim()) {
      add(context, { severity: 'error', code: 'emptyCondition', element: name, property, message: `"${name}": a custom validator needs a condition.` });
    }

    checkExpression(context, validator['condition'], name, `${property}.condition`);
    checkExpression(context, validator['applyIf'], name, `${property}.applyIf`);
  });
}

/** What a screen reader needs: a name for every input and button. */
function checkAccessibility(
  context: ILintContext,
  element: Json,
  name: string,
  type: string,
  labelsSeen: Map<string, string>,
): void {
  const label = String(element['label'] ?? '').trim();
  const ariaLabel = String(element['ariaLabel'] ?? '').trim();

  if (NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES.includes(type)) {
    if (!label && !ariaLabel && !LABEL_FREE_TYPES.has(type)) {
      add(context, {
        severity: 'warning',
        code: 'a11yNoLabel',
        element: name,
        property: 'label',
        message: `"${name}" (${type}) has no label, so a screen reader announces an unnamed field.`,
        hint: 'Set a label, or ariaLabel when the design has no visible one.',
      });
    }

    if (label) {
      const other = labelsSeen.get(label.toLowerCase());

      if (other) {
        add(context, {
          severity: 'info',
          code: 'a11yDuplicateLabel',
          element: name,
          property: 'label',
          message: `"${name}" and "${other}" are both labelled "${label}". People using a screen reader cannot tell them apart.`,
        });
      } else {
        labelsSeen.set(label.toLowerCase(), name);
      }
    }
  }

  // The caption in `text` names the button, icon-only ones included (it becomes the aria-label).
  const buttonText = String(element['text'] ?? '').trim();

  if (type === 'button' && !label && !ariaLabel && !buttonText) {
    add(context, {
      severity: 'warning',
      code: 'a11yButtonName',
      element: name,
      property: 'label',
      message: `Button "${name}" has no text and no ariaLabel; an icon alone has no name for a screen reader.`,
    });
  }

  if (type === 'image' && !String(element['alt'] ?? element['altText'] ?? '').trim() && element['decorative'] !== true) {
    add(context, {
      severity: 'info',
      code: 'a11yImageAlt',
      element: name,
      property: 'alt',
      message: `Image "${name}" has no alternative text.`,
    });
  }
}

function checkDataSources(context: ILintContext): void {
  const sources = Array.isArray(context.structure['dataSources']) ? (context.structure['dataSources'] as unknown[]) : [];
  const defined = new Set<string>();

  sources.forEach((raw, index) => {
    const source = asRecord(raw);
    const name = String(source?.['name'] ?? '').trim();

    if (!name) {
      add(context, { severity: 'error', code: 'dataSourceName', property: `dataSources[${index}]`, message: `Data source ${index + 1} has no name.` });

      return;
    }

    if (defined.has(name)) {
      add(context, { severity: 'error', code: 'duplicateDataSource', property: `dataSources[${index}]`, message: `Two data sources are called "${name}".` });
    }

    defined.add(name);

    const params = asRecord(source?.['params']);
    const url = String(params?.['url'] ?? '').trim();

    // Credentials in the view JSON travel to every browser that loads it.
    if (/[?&](api[_-]?key|token|access[_-]?token|secret|password)=/i.test(url) || /\/\/[^/@\s]+:[^/@\s]+@/.test(url)) {
      add(context, {
        severity: 'error',
        code: 'secretInUrl',
        property: `dataSources[${index}].params.url`,
        message: `Data source "${name}" carries a credential in its URL. The view JSON is sent to every browser that opens it.`,
        hint: 'Authenticate in the host app (an HTTP interceptor or the data source authorizer), never in the view.',
      });
    }
  });

  const used = new Set<string>();
  const visit = (map: Record<string, Json>): void => {
    for (const [key, element] of Object.entries(map)) {
      const ref = asRecord(element?.['dataSource']);
      const name = String(ref?.['name'] ?? '').trim();

      if (name) {
        used.add(name);

        if (!defined.has(name)) {
          add(context, {
            severity: 'error',
            code: 'missingDataSource',
            element: key,
            property: 'dataSource',
            message: `"${key}" loads from data source "${name}", which is not defined.`,
          });
        }
      }

      const template = asRecord(element?.['template']);

      if (template) {
        visit(template as Record<string, Json>);
      }
    }
  };

  visit(context.elements);

  // Actions, triggers and template storage name sources too; a plain text search over
  // them is enough to not call a source unused when it is.
  const elsewhere = JSON.stringify({ elements: context.elements, settings: context.structure['settings'] });

  defined.forEach((name) => {
    if (!used.has(name) && !elsewhere.includes(`"${name}"`)) {
      add(context, { severity: 'info', code: 'unusedDataSource', message: `Data source "${name}" is not used by anything.` });
    }
  });
}

function checkSettingsExpressions(context: ILintContext): void {
  const settings = asRecord(context.structure['settings']);
  const rules = Array.isArray(settings?.['rules']) ? (settings!['rules'] as unknown[]) : [];

  rules.forEach((raw, index) => {
    const rule = asRecord(raw);

    checkExpression(context, rule?.['condition'], '', `settings.rules[${index}].condition`);
  });
}

function checkExpression(context: ILintContext, value: unknown, element: string, property: string): void {
  if (typeof value !== 'string' || !value.trim()) {
    return;
  }

  context.expressions += 1;

  const expression = value.trim();
  const where = element ? `"${element}" ${property}` : property;
  const literal = expression.match(OBJECT_LITERAL);

  if (literal) {
    add(context, {
      severity: 'error',
      code: 'expressionObjectLiteral',
      element: element || undefined,
      property,
      message: `${where}: an object literal at character ${(literal.index ?? 0) + 1}. Braces read a field, so this evaluates to null.`,
      hint: "Build objects with obj('label', 'A', 'value', 1).",
    });

    return;
  }

  const syntax = context.options.findExpressionError?.(expression) ?? null;

  if (syntax) {
    add(context, {
      severity: 'error',
      code: 'expressionSyntax',
      element: element || undefined,
      property,
      message: `${where} does not compile: ${syntax}`,
    });

    return;
  }

  for (const match of expression.matchAll(/\{([^{}]+)\}/g)) {
    const reference = match[1].trim();
    const root = reference.split('.')[0].replace(/\[.*$/, '').trim();

    // `__table`, `__socket`, `__route`, `__variables`: paths the runtime fills itself.
    if (!root || root.startsWith('$') || root.startsWith('@') || root.startsWith('__') || CONTEXT_ROOTS.has(root)) {
      continue;
    }

    if (context.knownNames.has(reference) || context.knownNames.has(root)) {
      continue;
    }

    add(context, {
      severity: 'warning',
      code: 'unknownReference',
      element: element || undefined,
      property,
      message: `${where} reads {${reference}}, but no field or variable in this view has that name. Unless the host app passes it in as data, it evaluates to null.`,
      hint: suggest(root, context.knownNames),
    });
  }
}

function suggest(name: string, known: Set<string>): string | undefined {
  let best: string | null = null;
  let bestDistance = Infinity;
  const lower = name.toLowerCase();

  for (const candidate of known) {
    const distance = editDistance(lower, candidate.toLowerCase());

    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }

  return best && bestDistance <= Math.max(2, Math.floor(name.length / 3)) ? `Did you mean {${best}}?` : undefined;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];

    row[0] = i;

    for (let j = 1; j <= b.length; j++) {
      const current = row[j];

      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }

  return row[b.length];
}

function add(context: ILintContext, issue: INgxViewBuilderLintIssue): void {
  context.issues.push(issue);
}

function asRecord(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}
