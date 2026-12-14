export interface IExpressionHelpDefinition {
  id: number;
  key: string;
  title: string;
  summary: string;
  resultDescription: string;
  examples: string[];
  tokens: string[];
  functions: string[];
}

export interface IExpressionHelpSection {
  id: number;
  title: string;
  description: string;
  examples: string[];
}

const DEFAULT_EXPRESSION_HELP: IExpressionHelpDefinition = {
  id: 2100,
  key: 'expression-guide',
  title: 'Expression guide',
  summary:
    'Reference fields via {field}, and write logic using simple comparisons, functions, and ternary expressions.',
  resultDescription:
    'Depends on the property. Some require true/false; others can return text, number, array, or object.',
  examples: [
    '{country} == "US"',
    'isEmpty({companyCode})',
    'toNumber({price}) * toNumber({quantity})',
  ],
  tokens: [
    '{el1}',
    '{row.status}',
    '{panel.index}',
    '{__table.el3.selectedRow}',
    '{__variables.route.id}',
    '{__external}',
  ],
  functions: [
    'isEmpty(value)',
    'notEmpty(value)',
    'contains(collection, value)',
    'toNumber(value)',
    'len(value)',
    'dbg(value, label?)',
  ],
};

const EXPRESSION_HELP_MAP: Record<string, IExpressionHelpDefinition> = {
  visibleIf: {
    id: 2101,
    key: 'visibleIf',
    title: 'visibleIf',
    summary:
      'Shows the element when the expression returns true. When false  the element is hidden.',
    resultDescription: 'Must return true or false.',
    examples: ['{country} == "US"', '!isEmpty({companyCode})', '{status} != "draft"'],
    tokens: ['{field}', '{row.status}', '{panel.index}'],
    functions: ['isEmpty(value)', 'contains(collection, value)', 'len(value)'],
  },
  disableIf: {
    id: 2102,
    key: 'disableIf',
    title: 'disableIf',
    summary: 'Keeps the element visible but makes it inactive.',
    resultDescription: 'Must return true or false.',
    examples: [
      '{approvalStatus} == "approved"',
      '{age} < 18',
      '!containsAny({roles}, ["admin", "editor"])',
    ],
    tokens: ['{field}', '{__variables.external.canEdit}'],
    functions: ['containsAny(collection, values)', 'isEmpty(value)', 'toNumber(value)'],
  },
  requireIf: {
    id: 2103,
    key: 'requireIf',
    title: 'requireIf',
    summary: 'Makes the field required only when the condition is met.',
    resultDescription: 'Must return true or false.',
    examples: [
      '{personType} == "company"',
      '{country} == "US"',
      'toNumber({requestedAmount}) > 10000',
    ],
    tokens: ['{field}', '{row.type}'],
    functions: ['toNumber(value)', 'contains(collection, value)', 'notEmpty(value)'],
  },
  readonlyIf: {
    id: 2104,
    key: 'readonlyIf',
    title: 'readonlyIf',
    summary: 'Keeps the value visible but prevents editing it.',
    resultDescription: 'Must return true or false.',
    examples: [
      '{status} == "submitted"',
      'notEmpty({externalReference})',
      '{__variables.route.mode} == "view"',
    ],
    tokens: ['{field}', '{__variables.route.mode}'],
    functions: ['notEmpty(value)', 'contains(collection, value)'],
  },
  resetIf: {
    id: 2105,
    key: 'resetIf',
    title: 'resetIf',
    summary: 'When the condition becomes true, the field value is cleared or reset.',
    resultDescription: 'Must return true or false.',
    examples: [
      '{personType} != "company"',
      '!contains({supportTypes}, "training")',
      '{needsInvoice} == false',
    ],
    tokens: ['{field}', '{panel.index}'],
    functions: ['contains(collection, value)', 'isEmpty(value)'],
  },
  disallowAddRowsIf: {
    id: 2121,
    key: 'disallowAddRowsIf',
    title: 'disallowAddRowsIf',
    summary:
      'Dynamic panel and dynamic table: while the condition is true, the Add button is disabled.',
    resultDescription: 'Must return true or false.',
    examples: ['{rowCount} >= 5', '{status} == "closed"', '!isEmpty({approvedBy})'],
    tokens: ['{field}', '{rowCount}'],
    functions: ['isEmpty(value)', 'contains(collection, value)'],
  },
  disallowDeleteRowsIf: {
    id: 2122,
    key: 'disallowDeleteRowsIf',
    title: 'disallowDeleteRowsIf',
    summary:
      'Dynamic panel and dynamic table: checked for every row, and a row where it is true has no delete button.',
    resultDescription: 'Must return true or false.',
    examples: ['{row.status} == "approved"', '{index} == 0', '{row.locked} || {orderClosed}'],
    tokens: ['{row.field}', '{index}', '{rowCount}', '{field}'],
    functions: ['isEmpty(value)', 'contains(collection, value)'],
  },
  expression: {
    id: 2106,
    key: 'expression',
    title: 'expression',
    summary: 'Calculates and writes a value to the field or provides a final result.',
    resultDescription: 'Can return text, number, boolean, array, object, or null.',
    examples: [
      'toNumber({price}) * toNumber({quantity})',
      '{firstName} + " " + {lastName}',
      '{isCompany} ? {companyCode} : {personalCode}',
      'dbg({el2.selectedStep}, "selectedStep")',
    ],
    tokens: ['{field}', '{row.amount}', '{__variables.tenantId}'],
    functions: [
      'toNumber(value)',
      'dateDiffDays(start, end)',
      'containsAny(collection, values)',
      'dbg(value, label?)',
    ],
  },
  defaultValue: {
    id: 2107,
    key: 'defaultValue',
    title: 'defaultValue',
    summary: 'Sets the initial value, which can be static or calculated.',
    resultDescription: 'Can return text, number, boolean, array, object, or null.',
    examples: ['{__variables.route.id}', '"Draft"', 'today()'],
    tokens: ['{__variables.route.id}', '{__external.userName}'],
    functions: ['today()', 'now()', 'toNumber(value)'],
  },
  filterOptionsBy: {
    id: 2108,
    key: 'filterOptionsBy',
    title: 'filterOptionsBy',
    summary: 'Filters the options list based on item and other field values.',
    resultDescription: 'Must return true or false for each item.',
    examples: [
      'item.value == "1"',
      'item.status == "active" && {country} == "US"',
      'item.value == {selectedStatus}',
    ],
    tokens: ['item.value', 'item.label', '{field}'],
    functions: ['contains(collection, value)', 'notEmpty(value)'],
  },
  optionTemplate: {
    id: 2109,
    key: 'optionTemplate',
    title: 'optionTemplate',
    summary: 'HTML template for a single option entry in a dropdown or option list.',
    resultDescription:
      'Must return template text with {{label}}, {{value}}, and other placeholders.',
    examples: [
      '<div class="nvb-option-row">{{label}}</div>',
      '<span class="nvb-badge">{{label}}</span>',
      '<div>{{label}} - {{value}}</div>',
    ],
    tokens: ['{{label}}', '{{value}}', '{{index}}', '{{selected}}'],
    functions: ['Template placeholders, not JEXL functions'],
  },
  cardTemplate: {
    id: 2110,
    key: 'cardTemplate',
    title: 'cardTemplate',
    summary: 'Template for card display when an option is shown as a wider block.',
    resultDescription: 'Must return template text with the item object and index.',
    examples: [
      '<div class="nvb-card">{{ item.label }}</div>',
      '{{ item.name }}',
      '@if (item.status == "Active") {<span>{{ item.status }}</span>}',
    ],
    tokens: ['{{ item.label }}', '{{ item.value }}', '{{ item.name }}', '{{ index }}'],
    functions: ['Template placeholders, not JEXL functions'],
  },
};

export const EXPRESSION_CHEAT_SHEET_SECTIONS: IExpressionHelpSection[] = [
  {
    id: 2111,
    title: 'Common tokens',
    description: 'How to access field, runtime, and context values.',
    examples: [
      '{country}',
      '{row.status}',
      '{panel.index}',
      '{parentIndex}',
      '{__variables.route.id}',
      '{__external.userRole}',
    ],
  },
  {
    id: 2112,
    title: 'Common functions',
    description: 'A short list of functions used most commonly.',
    examples: [
      'isEmpty({email})',
      'notEmpty({companyCode})',
      'contains({roles}, "admin")',
      'containsAny({roles}, ["admin", "manager"])',
      'toNumber({price}) * toNumber({quantity})',
      'len({selectedItems}) > 0',
      'dbg({el2.selectedStep}, "selectedStep")',
    ],
  },
  {
    id: 2113,
    title: 'Template placeholders',
    description: 'Used in optionTemplate and cardTemplate fields.',
    examples: [
      '{{label}}',
      '{{value}}',
      '{{index}}',
      '{{selected}}',
      '{{ item.label }}',
      '{{ item.status }}',
    ],
  },
  {
    id: 2114,
    title: 'Quick patterns',
    description: 'Three most common expression patterns.',
    examples: [
      '{country} == "US"',
      'isEmpty({companyCode})',
      '{isVip} ? toNumber({amount}) * 0.9 : toNumber({amount})',
    ],
  },
  {
    id: 2115,
    title: 'Ternary examples',
    description: 'When you need an if/else in a single line.',
    examples: [
      '{isCompany} ? {companyCode} : {personalCode}',
      'toNumber({quantity}) > 0 ? toNumber({sum}) / toNumber({quantity}) : 0',
      '{country} == "US" ? "Domestic" : "International"',
    ],
  },
  {
    id: 2116,
    title: 'Nested logic',
    description: 'When one ternary or function is nested inside another.',
    examples: [
      '{status} == "approved" ? ({isVip} ? "Priority" : "Standard") : "Draft"',
      'notEmpty({discount}) ? (toNumber({price}) - toNumber({discount})) * toNumber({quantity}) : toNumber({price}) * toNumber({quantity})',
      'contains({roles}, "admin") ? "Full access" : (contains({roles}, "editor") ? "Editing" : "Read only")',
    ],
  },
  {
    id: 2117,
    title: 'Array functions',
    description:
      'Every array function takes the source first and one shared condition/selector second: ' +
      'a predicate over the item fields, a plain field name, a [] wildcard path, or a direct value.',
    examples: [
      'filterArray({orderLines}, status == "CLOSED")',
      'existsInArray({statuses}, "CLOSED")',
      'countArray({tasks}, isActive)',
      'sumArray({orderLines}, amount)',
      'sumArray({orderLines}, price * quantity)',
      'sumInArray({el1}, el5[].el7[].el8)',
      'mapArray({employees}, role)',
      'getFirst({tasks}, status == "OPEN")',
      'getLast({tasks}, priority > 3)',
      'joinArray({employees}, name, ", ")',
    ],
  },
  {
    id: 2118,
    title: 'Row and panel context',
    description: 'When an expression runs inside a table, dynamic panel, or other repeating block.',
    examples: [
      'row.status == "active"',
      'toNumber(panel.amount) > 1000',
      '{el1[parentIndex].country} == "US"',
    ],
  },
  {
    id: 2119,
    title: 'Runtime state objects',
    description:
      'Live state written by the components themselves. Reading it makes the expression ' +
      're-run automatically whenever that state changes.',
    examples: [
      '{__table.el3.selectedRow}',
      '{__table.el3.selectedRow}.status == "CLOSED"',
      'len({__table.el3.selectedRows}) > 1',
      '{__progressFlow.el2.selectedStep}',
      '{__tabs.el4.selectedTab}',
      '{__form.step1.isValid}',
      '{__dataSource.loadUsers}',
    ],
  },
  {
    id: 2120,
    title: 'Element access functions',
    description:
      'Reading and writing element state. The element is referenced with braces, exactly like ' +
      'a value token.',
    examples: [
      'getValue({select1})',
      'getLabel({select1})',
      'getProp({el1}, "placeholder")',
      'getElementProperty({el1}, "label")',
      'setElementProperty({step2}, "disabled", isEmpty({el1}))',
      'runDataSource("loadUsers")',
    ],
  },
];

export function normalizeExpressionHelpKey(propertyKey: string | null | undefined): string {
  const normalized = String(propertyKey ?? '').trim();
  if (!normalized) {
    return DEFAULT_EXPRESSION_HELP.key;
  }
  return normalized;
}

export function getExpressionHelpDefinition(
  propertyKey: string | null | undefined,
): IExpressionHelpDefinition {
  const normalizedKey = normalizeExpressionHelpKey(propertyKey);
  return EXPRESSION_HELP_MAP[normalizedKey] ?? DEFAULT_EXPRESSION_HELP;
}
