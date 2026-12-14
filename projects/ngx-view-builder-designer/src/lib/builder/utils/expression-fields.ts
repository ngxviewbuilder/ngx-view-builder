import type { IStructure } from '@ngxviewbuilder/runtime';
import { isValuelessElementType } from '../components/expression-builder/expression-builder.model';

/** At most this many fields go to the AI; a huge view still fits in one request. */
const MAX_FIELDS = 300;

/** Element types that hold nothing an expression could read. */
const NO_VALUE_TYPES = new Set(['page', 'pageTitle', 'divider', 'spacer', 'emptyBlock', 'customHtml', 'htmlSnippet', 'image', 'video', 'icon']);

/**
 * The live structure as text, for scanning. Table columns and other hosted models
 * carry `parentElement` back to their owner, so a plain JSON.stringify threw
 * "Converting circular structure to JSON" and Ask AI could not check any answer.
 */
function stringifyAcyclic(value: unknown): string {
  const seen = new WeakSet<object>();

  return JSON.stringify(value, (key, item: unknown) => {
    if (key === 'parentElement') {
      return undefined;
    }

    if (item && typeof item === 'object') {
      if (seen.has(item)) {
        return undefined;
      }

      seen.add(item);
    }

    return item;
  });
}

/**
 * What an expression in this view can refer to, one line per field: `{qty}: number,
 * "Quantity"`, plus the variables. Names, types and labels only, never values: this is
 * what goes to an AI when the person asks for an expression.
 */
export function describeExpressionFields(structure: IStructure | null | undefined): string[] {
  const output: string[] = [];
  const visit = (elements: Record<string, unknown> | undefined, prefix: string): void => {
    for (const [key, raw] of Object.entries(elements ?? {})) {
      const element = (raw ?? {}) as Record<string, unknown>;
      const type = String(element['type'] ?? '');
      const path = prefix ? `${prefix}.${key}` : key;

      if (!NO_VALUE_TYPES.has(type)) {
        const label = String(element['label'] ?? '').trim();
        const options = Array.isArray(element['options'])
          ? (element['options'] as unknown[])
              .slice(0, 12)
              .map((option) => String((option as Record<string, unknown>)?.['value'] ?? option))
              .join(', ')
          : '';

        output.push(
          `{${path}}: ${type}${label && label !== key ? `, "${label.slice(0, 60)}"` : ''}${options ? `, options ${options}` : ''}`.slice(0, 120),
        );
      }

      const template = element['template'];

      if (template && typeof template === 'object') {
        visit(template as Record<string, unknown>, path);
      }
    }
  };

  visit(structure?.elements as Record<string, unknown> | undefined, '');

  const variables = Array.isArray(structure?.settings?.variables) ? structure!.settings.variables! : [];

  variables.forEach((variable) => {
    const name = String((variable as unknown as Record<string, unknown>)?.['name'] ?? '').trim();

    if (name) {
      output.push(`{${name}}: variable`);
    }
  });

  return output.slice(0, MAX_FIELDS);
}

/**
 * Names in braces the expression reads that this view does not have. Row and panel
 * scope, built-in tokens (`__route`, `__variables`) and `$`/`@` names are left alone.
 */
export function findUnknownExpressionReferences(
  expression: string,
  structure: IStructure | null | undefined,
  completions: readonly string[],
): string[] {
  const known = new Set<string>();

  completions.forEach((token) => {
    const name = token.replace(/^\{|\}$/g, '').trim();

    if (name) {
      known.add(name);
      known.add(name.split('.')[0]);
    }
  });

  const visit = (elements: Record<string, unknown> | undefined, prefix: string): void => {
    for (const [key, raw] of Object.entries(elements ?? {})) {
      known.add(key);
      known.add(prefix ? `${prefix}.${key}` : key);

      const template = (raw as Record<string, unknown> | null)?.['template'];

      if (template && typeof template === 'object') {
        visit(template as Record<string, unknown>, prefix ? `${prefix}.${key}` : key);
      }
    }
  };

  visit(structure?.elements as Record<string, unknown> | undefined, '');

  // Data the host passes in (`{tasks}`) is no field, but the view's own expressions
  // already read it; an answer that reads it too is not inventing anything.
  for (const match of stringifyAcyclic(structure ?? {}).matchAll(/\{([A-Za-z_$][\w$]*)[.}\[]/g)) {
    known.add(match[1]);
  }

  const unknown = new Set<string>();

  for (const match of expression.matchAll(/\{([^{}]+)\}/g)) {
    const reference = match[1].trim();
    const root = reference.split('.')[0].replace(/\[.*$/, '');

    if (
      !root ||
      known.has(reference) ||
      known.has(root) ||
      /^(row|panel|item|value|parent|parentIndex|index|rowIndex)$/.test(root) ||
      root.startsWith('__') ||
      root.startsWith('$') ||
      root.startsWith('@')
    ) {
      continue;
    }

    unknown.add(reference);
  }

  return [...unknown];
}

/** One entry of the @ list in the Ask AI box. */
export interface IMentionField {
  /** What goes in braces: `qty`, `billing.city`. */
  path: string;

  label: string;

  /** Element type, or `variable`. */
  type: string;
}

/**
 * The fields the person can @-mention while describing a rule: every element with a
 * value, the children of object and dynamic panels by path, and the view's variables.
 * The same set the visual expression builder offers, so both pickers agree.
 */
export function listMentionFields(structure: IStructure | null | undefined): IMentionField[] {
  const output: IMentionField[] = [];
  const visit = (elements: Record<string, unknown> | undefined, prefix: string): void => {
    for (const [key, raw] of Object.entries(elements ?? {})) {
      const element = (raw ?? {}) as Record<string, unknown>;
      const type = String(element['type'] ?? '').trim();
      const path = prefix ? `${prefix}.${key}` : key;

      if (!isValuelessElementType(type) && !NO_VALUE_TYPES.has(type)) {
        output.push({ path, label: String(element['label'] ?? element['title'] ?? '').trim(), type });
      }

      const template = element['template'];

      if (template && typeof template === 'object') {
        visit(template as Record<string, unknown>, path);
      }
    }
  };

  visit(structure?.elements as Record<string, unknown> | undefined, '');

  const variables = Array.isArray(structure?.settings?.variables) ? structure!.settings.variables! : [];

  variables.forEach((variable) => {
    const record = (variable ?? {}) as unknown as Record<string, unknown>;
    const name = String(record['name'] ?? '').trim();

    if (name && !output.some((field) => field.path === name)) {
      output.push({ path: name, label: String(record['label'] ?? record['title'] ?? '').trim(), type: 'variable' });
    }
  });

  return output;
}

/**
 * `@qty` in the person's words becomes `{qty}`, the way an expression names a field, so
 * the AI gets the exact reference instead of guessing which field "qty" meant. Only names
 * that exist are turned; an e-mail address or a stray @ stays as written.
 */
export function mentionsToReferences(text: string, fields: readonly IMentionField[]): string {
  const known = new Set(fields.map((field) => field.path));

  return text.replace(/(^|[\s(])@([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)/g, (match, lead: string, path: string) =>
    known.has(path) ? `${lead}{${path}}` : match,
  );
}
