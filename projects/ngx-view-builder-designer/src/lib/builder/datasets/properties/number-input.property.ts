import { PropertyModel } from '@ngxviewbuilder/runtime';
import { LOCALE_CHOICES } from '@ngxviewbuilder/runtime';
import { reusableProperties } from './reusable-properties';

export const numberProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  inputMode: new PropertyModel({
    order: 700,
    label: 'Input mode',
    type: 'select',
    category: 'general',
    section: 'input',
    choices: [
      { label: 'browser default', value: '' },
      { label: 'numeric', value: 'numeric' },
      { label: 'decimal', value: 'decimal' },
    ],
  }),
  valueStorageType: new PropertyModel({
    order: 800,
    label: 'Store value as',
    type: 'select',
    category: 'general',
    section: 'formatting',
    choices: [
      { label: 'number (default)', value: 'number' },
      { label: 'string', value: 'string' },
    ],
  }),
  step: new PropertyModel({
    order: 900,
    label: 'Step',
    type: 'number',
    category: 'general',
    section: 'input',
  }),
  visualFormatEnabled: new PropertyModel({
    order: 1000,
    label: 'Use visual number format',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',
    applyConditions: [
      'visualFormatUseGrouping',
      'visualFormatLocale',
      'visualFormatMinFractionDigits',
      'visualFormatMaxFractionDigits',
    ],
  }),
  visualFormatUseGrouping: new PropertyModel({
    order: 1001,
    label: 'Use thousands separator',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',

    hiddenIf: '!visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatLocale: new PropertyModel({
    order: 1002,
    label: 'Visual format locale (optional)',
    type: 'select',
    category: 'general',
    section: 'formatting',
    choices: LOCALE_CHOICES,
    hiddenIf: '!visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatMinFractionDigits: new PropertyModel({
    order: 1003,
    label: 'Visual min fraction digits',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!visualFormatEnabled || !visualFormatEnabled.value',
  }),
  visualFormatMaxFractionDigits: new PropertyModel({
    order: 1004,
    label: 'Visual max fraction digits',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!visualFormatEnabled || !visualFormatEnabled.value',
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),
  min: new PropertyModel({
    order: 600,
    label: 'Min value',
    type: 'number',
    category: 'restrictions',
  }),
  max: new PropertyModel({
    order: 700,
    label: 'Max value',
    type: 'number',
    category: 'restrictions',
  }),
  // validators
  requiredMessage: reusableProperties.requiredMessage(100),
  validators: reusableProperties.validators(200),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  resetIf: reusableProperties.resetIf(200),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),
  requireIf: reusableProperties.requireIf(500),
  expression: reusableProperties.expression(600),
  defaultValue: reusableProperties.defaultValue(700),
  resetOnHide: reusableProperties.resetOnHide(800),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
};
