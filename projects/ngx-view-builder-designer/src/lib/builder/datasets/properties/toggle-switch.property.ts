import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const toggleSwitchProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  labelTooltip: reusableProperties.labelTooltip(500),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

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

  //options
  toggleMode: new PropertyModel({
    order: 100,
    label: 'Mode',
    type: 'select',
    category: 'options',
    choices: [
      { label: 'Checkbox (true/false)', value: 'checkbox' },
      { label: 'Toggle (custom values)', value: 'toggle' },
    ],
    applyConditions: ['trueValue', 'falseValue'],
  }),
  trueValue: new PropertyModel({
    order: 200,
    label: 'True value',
    type: 'text',
    category: 'options',
    hiddenIf: "toggleMode.value == 'checkbox'",
  }),
  falseValue: new PropertyModel({
    order: 300,
    label: 'False value',
    type: 'text',
    category: 'options',
    hiddenIf: "toggleMode.value == 'checkbox'",
  }),
  trueLabel: new PropertyModel({
    order: 400,
    label: 'True label',
    type: 'text',
    category: 'options',
  }),
  falseLabel: new PropertyModel({
    order: 500,
    label: 'False label',
    type: 'text',
    category: 'options',
  }),
  hideLabel: new PropertyModel({
    order: 600,
    label: 'Hide label',
    type: 'checkbox',
    category: 'options',
  }),

  // events
  events: reusableProperties.events(100),

  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),

  shape: new PropertyModel({
    order: 500,
    label: 'Shape',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Round', value: 'round' },
      { label: 'Square', value: 'square' },
    ],
  }),
};
