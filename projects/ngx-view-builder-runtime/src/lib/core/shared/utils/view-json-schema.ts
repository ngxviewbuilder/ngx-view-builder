/**
 * A JSON Schema for the view format, built from the element catalog of the running
 * library, so it always lists exactly the types and properties that version knows.
 *
 * Editors use it for completion and red squiggles in `*.view.json` files, and AI coding
 * assistants read it instead of guessing property names. Elements stay open
 * (`additionalProperties: true`): the runtime also reads keys no sidebar control writes,
 * and a schema that rejected them would teach people to switch it off.
 */

export interface INgxViewBuilderSchemaPropertyInput {
  key: string;
  type: string;
  label?: string;
  hint?: string;
  default?: unknown;
  choices?: { label: string; value: unknown }[];
}

export interface INgxViewBuilderSchemaElementInput {
  type: string;
  label: string;
  container: 'rows' | 'tabRows' | null;
  properties: INgxViewBuilderSchemaPropertyInput[];
}

export interface INgxViewBuilderViewSchemaOptions {
  /** Library version the schema was built from, written into the title. */
  version?: string;

  /** Where the schema will be served, for `$id`. */
  id?: string;
}

type Schema = Record<string, unknown>;

/** Sidebar control types and the JSON they write. */
function propertySchema(property: INgxViewBuilderSchemaPropertyInput): Schema {
  const description = [property.label, property.hint].filter(Boolean).join('. ');
  const base: Schema = description ? { description } : {};
  const choices = (property.choices ?? []).filter((choice) => choice.value !== undefined && choice.value !== null);

  if (choices.length > 0 && choices.every((choice) => typeof choice.value !== 'object')) {
    return { ...base, enum: choices.map((choice) => choice.value) };
  }

  switch (property.type) {
    case 'checkbox':
    case 'toggle':
    case 'toggleSwitch':
    case 'boolean':
      return { ...base, type: 'boolean' };
    case 'number':
      // Sizes are often written as strings ("12"); the runtime reads both.
      return { ...base, type: ['number', 'string'] };
    case 'text':
    case 'textarea':
    case 'code':
    case 'color':
    case 'icon':
      return { ...base, type: 'string' };
    case 'validators':
      return { ...base, type: 'array', items: { $ref: '#/definitions/validator' } };
    case 'choices':
    case 'options':
      return { ...base, type: 'array', items: { $ref: '#/definitions/option' } };
    default:
      return base;
  }
}

/** Builds the schema. Pure: the descriptors come from `describeElementTypes()`. */
export function buildViewJsonSchema(
  elementTypes: readonly INgxViewBuilderSchemaElementInput[],
  options: INgxViewBuilderViewSchemaOptions = {},
): Schema {
  const definitions: Schema = {
    row: {
      type: 'object',
      required: ['columns'],
      properties: { columns: { type: 'array', items: { $ref: '#/definitions/column' } } },
    },
    column: {
      type: 'object',
      required: ['elementRef'],
      description: 'One cell of a row. elementRef names an element in `elements` (or in the template of the panel the row belongs to).',
      properties: {
        elementRef: { type: 'string' },
        rows: { type: 'array', items: { $ref: '#/definitions/row' }, description: 'Children of a container element.' },
        tabRows: {
          type: 'object',
          additionalProperties: { type: 'array', items: { $ref: '#/definitions/row' } },
          description: 'Children of tabs, accordions and steps, per tab.',
        },
        fragmentRef: { type: 'string' },
        fragmentBindings: { type: 'object', additionalProperties: { type: 'string' } },
        fragmentMode: { enum: ['append', 'replace'] },
      },
    },
    page: {
      type: 'object',
      required: ['name', 'rows'],
      properties: {
        name: { type: 'string' },
        rows: { type: 'array', items: { $ref: '#/definitions/row' } },
        status: { enum: ['default', 'readonly'] },
        disabled: { type: 'boolean' },
        readOnly: { type: 'boolean' },
      },
    },
    validator: {
      type: 'object',
      required: ['type'],
      properties: {
        type: { type: 'string', description: 'required, minlength, maxlength, min, max, pattern, email, strictoptions, custom, or a registered type.' },
        value: { type: ['string', 'number'] },
        message: { type: 'string' },
        condition: { type: 'string', description: 'Expression for a custom validator: the error message shows while it is true.' },
        applyIf: { type: 'string', description: 'Expression: the validator runs only while it is true.' },
      },
    },
    option: {
      type: 'object',
      required: ['value'],
      properties: { value: {}, label: { type: 'string' } },
    },
    dataSource: {
      type: 'object',
      required: ['name', 'type'],
      properties: {
        name: { type: 'string' },
        title: { type: 'string' },
        type: { enum: ['rest', 'route', 'local', 'websocket', 'sse'] },
        params: { type: 'object' },
      },
    },
  };

  const typeNames: string[] = [];
  const conditionals: Schema[] = [];

  for (const elementType of elementTypes) {
    const type = String(elementType.type ?? '').trim();

    if (!type) {
      continue;
    }

    typeNames.push(type);

    const properties: Schema = {
      name: { type: 'string', description: 'Must equal the key the element is stored under.' },
      type: { const: type },
      label: { type: 'string' },
    };

    for (const property of elementType.properties ?? []) {
      if (!property?.key || property.key === 'name' || property.key === 'type') {
        continue;
      }

      properties[property.key] = propertySchema(property);
    }

    if (elementType.container === 'rows' || type === 'dynamicPanel' || type === 'objectPanel') {
      properties['template'] = {
        type: 'object',
        description: 'Child elements of a dynamic or object panel, by name.',
        additionalProperties: { $ref: '#/definitions/element' },
      };
    }

    const key = `element_${type}`;

    definitions[key] = {
      type: 'object',
      description: elementType.label,
      properties,
    };
    conditionals.push({ if: { properties: { type: { const: type } } }, then: { $ref: `#/definitions/${key}` } });
  }

  // Pages are elements too (their title lives here), and hosts register types of their
  // own: the list completes in an editor without rejecting a custom type. Typos in a
  // type are what `nvb validate` reports, with the library's real type list.
  const knownTypes = [...new Set(['page', ...typeNames])];

  definitions['element'] = {
    type: 'object',
    required: ['name', 'type'],
    properties: {
      name: { type: 'string' },
      type: {
        description: 'Element type. Custom types the host registers are allowed too.',
        anyOf: [{ enum: knownTypes }, { type: 'string', pattern: '^[A-Za-z][\\w-]*$' }],
      },
      label: { type: 'string' },
    },
    allOf: conditionals,
  };

  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    ...(options.id ? { $id: options.id } : {}),
    title: `NGX View Builder view${options.version ? ` (${options.version})` : ''}`,
    description: 'A view for @ngxviewbuilder/runtime: pages lay out rows of columns, each column places one element by name.',
    type: 'object',
    required: ['settings', 'pages', 'elements'],
    properties: {
      $schema: { type: 'string' },
      schemaVersion: { type: 'integer', minimum: 1 },
      settings: { type: 'object', description: 'View settings: width, language, render mode, variables, rules, process.' },
      header: { type: 'object' },
      pages: { type: 'array', minItems: 1, items: { $ref: '#/definitions/page' } },
      elements: { type: 'object', additionalProperties: { $ref: '#/definitions/element' } },
      dataSources: { type: 'array', items: { $ref: '#/definitions/dataSource' } },
      localization: {
        type: 'object',
        properties: {
          defaultLanguage: { type: 'string' },
          languages: { type: 'array', items: { type: 'string' } },
          texts: { type: 'object' },
        },
      },
    },
    definitions,
  };
}
