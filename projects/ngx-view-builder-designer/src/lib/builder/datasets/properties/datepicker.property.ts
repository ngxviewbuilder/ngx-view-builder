import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { resolveDatePickerOutputFormatChoices } from './date-time-format.choices';

export const datepickerProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  pickerMode: new PropertyModel({
    order: 700,
    label: 'Picker mode',
    type: 'select',
    category: 'general',
    section: 'input',
    applyConditions: ['includeSeconds', 'format', 'customFormat'],
    choices: [
      { label: 'date', value: 'date' },
      { label: 'datetime', value: 'datetime' },
    ],
  }),

  format: new PropertyModel({
    order: 702,
    label: 'Output format',
    type: 'select',
    category: 'general',
    section: 'formatting',
    applyConditions: ['customFormat'],
    choices: resolveDatePickerOutputFormatChoices({}),
    loadChoices: (properties) => Promise.resolve(resolveDatePickerOutputFormatChoices(properties)),
  }),
  customFormat: new PropertyModel({
    order: 703,
    label: 'Custom output format',
    type: 'text',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!format || format.value != "custom"',
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),
  minValue: new PropertyModel({
    order: 600,
    label: 'Min value (optional)',
    type: 'text',
    category: 'restrictions',
  }),
  maxValue: new PropertyModel({
    order: 700,
    label: 'Max value (optional)',
    type: 'text',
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
