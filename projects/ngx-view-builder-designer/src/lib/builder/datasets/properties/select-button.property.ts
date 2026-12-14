import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const selectButtonProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  multiple: new PropertyModel({
    order: 100,
    label: 'Multiple',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
    applyConditions: ['allowEmpty'],
  }),
  allowEmpty: new PropertyModel({
    order: 200,
    label: 'Allow empty',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
    hiddenIf: 'multiple && multiple.value',
  }),
  // validators
  requiredMessage: reusableProperties.requiredMessage(100),
  validators: reusableProperties.validators(200),
  strictOptions: reusableProperties.strictOptions(300),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // logic
  resetIf: reusableProperties.resetIf(100),
  visibleIf: reusableProperties.visibleIf(200),
  disableIf: reusableProperties.disableIf(300),
  requireIf: reusableProperties.requireIf(400),
  expression: reusableProperties.expression(500),
  defaultValue: reusableProperties.defaultValue(600),
  filterIfEqual: reusableProperties.filterIfEqual(700),
  filterIfNotEqual: reusableProperties.filterIfNotEqual(800),
  resetOnHide: reusableProperties.resetOnHide(900),

  //dataSource
  dataSource: reusableProperties.dataSource(100),

  //options
  options: reusableProperties.options(100),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),

  variant: new PropertyModel({
    order: 400,
    label: 'Variant',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Buttons', value: 'buttons' },
      { label: 'Segmented', value: 'segmented' },
    ],
  }),
  orientation: new PropertyModel({
    order: 350,
    label: 'Orientation',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Horizontal', value: 'horizontal' },
      { label: 'Vertical', value: 'vertical' },
    ],
  }),
  size: new PropertyModel({
    order: 600,
    label: 'Size',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Small', value: 'small' },
      { label: 'Normal', value: 'normal' },
      { label: 'Large', value: 'large' },
    ],
  }),
  tone: new PropertyModel({
    order: 700,
    label: 'Tone',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Primary', value: 'primary' },
      { label: 'Neutral', value: 'neutral' },
      { label: 'Success', value: 'success' },
      { label: 'Info', value: 'info' },
      { label: 'Warning', value: 'warning' },
      { label: 'Risk', value: 'risk' },
    ],
  }),
  color: reusableProperties.color(800),
  textColor: reusableProperties.textColor(900),
  showSelectedIcon: new PropertyModel({
    order: 1000,
    label: 'Show selected icon',
    type: 'checkbox',
    category: 'design',
  }),
};
