/**
 * Turns a view into the description of an AI tool: one argument per field a person
 * fills in, with its type, choices and limits. A host's own assistant gets it as a
 * function definition and can then fill the form from an email someone pasted, a call
 * transcript or a question in chat.
 *
 * Only fields a person types or picks are offered. Computed, read only, file and
 * signature fields are left out: the first two are not the AI's to set, and the last
 * two are personal artefacts a model has no business producing.
 */

import { NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES } from './view-lint';

export interface INgxViewBuilderToolSchemaOptions {
  /** Tool name, `[a-zA-Z0-9_-]{1,64}`. Defaults to `fill_` plus the view's first page name. */
  name?: string;

  /** What the tool is for, in a sentence the model reads. */
  description?: string;

  /** Leave out these fields by name (e.g. internal notes). */
  exclude?: readonly string[];
}

export interface INgxViewBuilderToolSchema {
  name: string;

  description: string;

  /** JSON Schema of the arguments, as MCP and most model APIs expect it. */
  inputSchema: Record<string, unknown>;

  /** The same schema under the name some function calling APIs use. */
  parameters: Record<string, unknown>;

  /** Field name for each argument key, nested keys as `panel.field`. */
  fields: string[];
}

type Json = Record<string, unknown>;

/** Types a model must not fill: binary uploads and handwritten signatures. */
const NEVER_FILLED = new Set(['fileUpload', 'signaturePad']);

export function buildViewToolSchema(
  structure: unknown,
  options: INgxViewBuilderToolSchemaOptions = {},
): INgxViewBuilderToolSchema {
  const view = asRecord(structure) ?? {};
  const elements = (asRecord(view['elements']) ?? {}) as Record<string, Json>;
  const exclude = new Set(options.exclude ?? []);
  const fields: string[] = [];
  const placed = collectPlaced(view, elements);
  const object = objectSchema(elements, placed, exclude, '', fields);
  const pages = Array.isArray(view['pages']) ? (view['pages'] as unknown[]) : [];
  const firstPage = String(asRecord(pages[0])?.['name'] ?? 'form');
  const title = String(asRecord(view['header'])?.['label'] ?? '').trim() || String(asRecord(elements[firstPage])?.['label'] ?? '').trim();

  const name = sanitizeName(options.name ?? `fill_${firstPage}`);
  const description =
    options.description ??
    `Fills in the form${title ? ` "${title}"` : ''}. Pass only the fields you know; leave the rest out. ` +
      'The person reviews the result and submits it themselves.';

  return { name, description, inputSchema: object, parameters: object, fields };
}

function objectSchema(
  map: Record<string, Json>,
  placed: Set<string> | null,
  exclude: Set<string>,
  prefix: string,
  fields: string[],
): Json {
  const properties: Json = {};
  const required: string[] = [];

  for (const [key, element] of Object.entries(map)) {
    if (!asRecord(element) || exclude.has(key) || (prefix && exclude.has(`${prefix}.${key}`))) {
      continue;
    }

    // At the top level only placed elements count; an unplaced one never renders.
    if (placed && !prefix && !placed.has(key)) {
      continue;
    }

    const path = prefix ? `${prefix}.${key}` : key;
    const schema = fieldSchema(element, exclude, path, fields);

    if (!schema) {
      continue;
    }

    properties[key] = schema;

    if (isRequired(element)) {
      required.push(key);
    }
  }

  return {
    type: 'object',
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  };
}

function fieldSchema(element: Json, exclude: Set<string>, path: string, fields: string[]): Json | null {
  const type = String(element['type'] ?? '');
  const template = asRecord(element['template']) as Record<string, Json> | null;

  if (type === 'objectPanel' && template) {
    const nested = objectSchema(template, null, exclude, path, fields);

    return Object.keys(asRecord(nested['properties']) ?? {}).length ? withDescription(nested, element) : null;
  }

  if ((type === 'dynamicPanel' || type === 'dynamicTable') && (template || Array.isArray(element['columns']))) {
    const itemMap: Record<string, Json> = template ?? {};

    if (!template) {
      (element['columns'] as unknown[]).forEach((column) => {
        const record = asRecord(column);
        const name = String(record?.['name'] ?? '').trim();

        if (record && name) {
          itemMap[name] = record;
        }
      });
    }

    const item = objectSchema(itemMap, null, exclude, path, []);

    if (!Object.keys(asRecord(item['properties']) ?? {}).length) {
      return null;
    }

    fields.push(path);

    return withDescription({ type: 'array', items: item }, element);
  }

  if (!NGX_VIEW_BUILDER_VALUE_ELEMENT_TYPES.includes(type) || NEVER_FILLED.has(type) || isComputed(element)) {
    return null;
  }

  fields.push(path);

  return withDescription(valueSchema(type, element), element);
}

function valueSchema(type: string, element: Json): Json {
  const validators = Array.isArray(element['validators']) ? (element['validators'] as unknown[]).map(asRecord) : [];
  const limit = (name: string): number | undefined => {
    const value = validators.find((validator) => validator?.['type'] === name)?.['value'];
    const number = Number(value);

    return value === undefined || value === '' || Number.isNaN(number) ? undefined : number;
  };
  const choices = staticChoices(element);

  switch (type) {
    case 'number':
    case 'numberStepper':
    case 'slider': {
      const min = limit('min') ?? numberOrUndefined(element['min']);
      const max = limit('max') ?? numberOrUndefined(element['max']);

      return { type: 'number', ...(min !== undefined ? { minimum: min } : {}), ...(max !== undefined ? { maximum: max } : {}) };
    }
    case 'singleCheckbox':
    case 'toggleSwitch':
      return { type: 'boolean' };
    case 'multiSelect':
    case 'listBox':
    case 'checkbox':
      return { type: 'array', items: choices ? { enum: choices } : {} };
    case 'select':
    case 'autocomplete':
    case 'dropdown':
    case 'radio':
    case 'selectButton':
    case 'toggleButton':
      return choices ? { enum: choices } : {};
    case 'datepicker':
      return { type: 'string', format: 'date', description: 'ISO date, YYYY-MM-DD.' };
    case 'dateRange':
      return { type: 'array', items: { type: 'string', format: 'date' }, minItems: 2, maxItems: 2 };
    case 'timePicker':
      return { type: 'string', pattern: '^\\d{2}:\\d{2}$' };
    default: {
      const minLength = limit('minlength');
      const maxLength = limit('maxlength');
      const pattern = validators.find((validator) => validator?.['type'] === 'pattern')?.['value'];
      const email = validators.some((validator) => validator?.['type'] === 'email');

      return {
        type: 'string',
        ...(minLength !== undefined ? { minLength } : {}),
        ...(maxLength !== undefined ? { maxLength } : {}),
        ...(typeof pattern === 'string' && pattern ? { pattern } : {}),
        ...(email ? { format: 'email' } : {}),
      };
    }
  }
}

/** Option values written in the view. Options loaded from a data source are unknown here. */
function staticChoices(element: Json): unknown[] | null {
  const options = Array.isArray(element['options']) ? (element['options'] as unknown[]) : null;

  if (!options?.length || asRecord(element['dataSource'])) {
    return null;
  }

  const values = options
    .map((option) => (asRecord(option) ? asRecord(option)!['value'] : option))
    .filter((value) => value !== undefined && value !== null && typeof value !== 'object');

  return values.length ? values : null;
}

function withDescription(schema: Json, element: Json): Json {
  const parts = [element['label'], element['placeholder'], element['description'], element['helpText']]
    .map((part) => String(part ?? '').trim())
    .filter(Boolean);
  const requireIf = String(element['requireIf'] ?? '').trim();

  if (requireIf) {
    parts.push(`Required when ${requireIf}`);
  }

  return parts.length ? { ...schema, description: [...new Set(parts)].join('. ') } : schema;
}

function isRequired(element: Json): boolean {
  return (
    element['required'] === true ||
    (Array.isArray(element['validators']) &&
      (element['validators'] as unknown[]).some((validator) => asRecord(validator)?.['type'] === 'required' && !asRecord(validator)?.['applyIf']))
  );
}

function isComputed(element: Json): boolean {
  return (
    Boolean(String(element['expression'] ?? '').trim()) ||
    element['readOnly'] === true ||
    element['disabled'] === true ||
    element['status'] === 'readonly' ||
    element['hidden'] === true
  );
}

function collectPlaced(view: Json, elements: Record<string, Json>): Set<string> | null {
  const pages = Array.isArray(view['pages']) ? (view['pages'] as unknown[]) : null;

  if (!pages) {
    return null;
  }

  const placed = new Set<string>();
  const walk = (rows: unknown): void => {
    if (!Array.isArray(rows)) {
      return;
    }

    rows.forEach((row) => {
      const columns = asRecord(row)?.['columns'];

      if (!Array.isArray(columns)) {
        return;
      }

      columns.forEach((column) => {
        const record = asRecord(column);
        const ref = String(record?.['elementRef'] ?? '');

        if (ref && elements[ref]) {
          placed.add(ref);
        }

        walk(record?.['rows']);
        Object.values(asRecord(record?.['tabRows']) ?? {}).forEach(walk);
      });
    });
  };

  pages.forEach((page) => walk(asRecord(page)?.['rows']));

  return placed;
}

function sanitizeName(name: string): string {
  const clean = String(name).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);

  return clean || 'fill_form';
}

function numberOrUndefined(value: unknown): number | undefined {
  const number = Number(value);

  return value === undefined || value === null || value === '' || Number.isNaN(number) ? undefined : number;
}

function asRecord(value: unknown): Json | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : null;
}
