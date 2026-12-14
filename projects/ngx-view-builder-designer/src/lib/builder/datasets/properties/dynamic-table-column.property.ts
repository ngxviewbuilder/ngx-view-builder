import { PropertyModel } from '@ngxviewbuilder/runtime';
import { LOCALE_CHOICES } from '@ngxviewbuilder/runtime';

/**
 * These properties are merged on top of the hosted element's own property sheet
 * (see `resolveFocusedElementProperties`), so they use a high order band: whatever
 * the element already offers stays first, and the column-specific extras follow.
 */
export const dynamicTableColumnProperties: Record<string, PropertyModel> = {
  // general
  headerGroup: new PropertyModel({
    order: 5000,
    label: 'Header group',
    type: 'text',
    category: 'general',
    section: 'content',
  }),
  valueStorageType: new PropertyModel({
    order: 5100,
    label: 'Store value as',
    type: 'select',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!type || type.value != "number"',
    choices: [
      { label: 'number (default)', value: 'number' },
      { label: 'string', value: 'string' },
    ],
  }),
  visualFormatEnabled: new PropertyModel({
    order: 5200,
    label: 'Use visual number format',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!type || type.value != "number"',
    applyConditions: [
      'visualFormatLocale',
      'visualFormatUseGrouping',
      'visualFormatMinFractionDigits',
      'visualFormatMaxFractionDigits',
    ],
  }),
  visualFormatLocale: new PropertyModel({
    order: 5300,
    label: 'Visual format locale (optional)',
    type: 'select',
    category: 'general',
    section: 'formatting',
    choices: LOCALE_CHOICES,
    hiddenIf:
      '!type || type.value != "number" || !visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatUseGrouping: new PropertyModel({
    order: 5400,
    label: 'Use thousands separator',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',
    hiddenIf:
      '!type || type.value != "number" || !visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatMinFractionDigits: new PropertyModel({
    order: 5500,
    label: 'Visual min fraction digits',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf:
      '!type || type.value != "number" || !visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatMaxFractionDigits: new PropertyModel({
    order: 5600,
    label: 'Visual max fraction digits',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf:
      '!type || type.value != "number" || !visualFormatEnabled || !visualFormatEnabled.value',
  }),

  // behavior
  useTotals: new PropertyModel({
    order: 5000,
    label: 'Use totals',
    type: 'checkbox',
    category: 'behavior',
    section: 'totals',
    applyConditions: [
      'totalTemplate',
      'totalMaskType',
      'totalMaskPattern',
      'totalFractionDigits',
      'totalUseGrouping',
      'totalLocale',
    ],
  }),
  totalToData: new PropertyModel({
    order: 5050,
    label: 'Total to data',
    hint: 'Publishes the column sum as "<table>.<column>-total" so expressions and the data JSON can read it.',
    type: 'checkbox',
    category: 'behavior',
    section: 'totals',
  }),
  totalTemplate: new PropertyModel({
    order: 5100,
    label: 'Total template',
    type: 'text',
    category: 'behavior',
    section: 'totals',
    hiddenIf: '!useTotals || !useTotals.value',
  }),
  totalMaskType: new PropertyModel({
    order: 5200,
    label: 'Total mask',
    type: 'select',
    category: 'behavior',
    section: 'totals',
    applyConditions: ['totalMaskPattern'],
    hiddenIf: '!useTotals || !useTotals.value',
    choices: [
      { label: 'none', value: 'none' },
      { label: 'international phone', value: 'phoneIntl' },
      { label: 'date', value: 'date' },
      { label: 'time', value: 'time' },
      { label: 'date time', value: 'dateTime' },
      { label: 'digits', value: 'digits' },
      { label: 'custom', value: 'custom' },
    ],
  }),
  totalMaskPattern: new PropertyModel({
    order: 5300,
    label: 'Total custom mask pattern',
    type: 'text',
    category: 'behavior',
    section: 'totals',
    hiddenIf: '!useTotals || !useTotals.value || !totalMaskType || totalMaskType.value != "custom"',
  }),
  totalFractionDigits: new PropertyModel({
    order: 5400,
    label: 'Total fraction digits',
    type: 'number',
    category: 'behavior',
    section: 'totals',
    hiddenIf: '!useTotals || !useTotals.value',
  }),
  totalUseGrouping: new PropertyModel({
    order: 5500,
    label: 'Total use grouping',
    type: 'checkbox',
    category: 'behavior',
    section: 'totals',
    hiddenIf: '!useTotals || !useTotals.value',
  }),
  totalLocale: new PropertyModel({
    order: 5600,
    label: 'Total locale (optional)',
    type: 'select',
    category: 'behavior',
    section: 'totals',
    choices: LOCALE_CHOICES,
    hiddenIf: '!useTotals || !useTotals.value',
  }),

  // design
  numberInputAlign: new PropertyModel({
    order: 5000,
    label: 'Number input align',
    type: 'select',
    category: 'design',
    section: 'layout',
    hiddenIf: '!type || type.value != "number"',
    choices: [
      { label: 'left (default)', value: 'left' },
      { label: 'right', value: 'right' },
    ],
  }),
  statusRules: new PropertyModel({
    order: 5100,
    label: 'Status rules',
    type: 'tableStatusRules',
    category: 'design',
    section: 'appearance',
  }),
};
