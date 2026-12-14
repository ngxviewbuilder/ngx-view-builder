import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { INPUT_TYPE_SWITCH_CHOICES } from './input-type-switch.choices';

export const textProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  autocomplete: new PropertyModel({
    order: 700,
    label: 'Autocomplete',
    type: 'text',
    category: 'general',
    section: 'input',
  }),
  inputMode: new PropertyModel({
    order: 800,
    label: 'Input mode',
    type: 'select',
    category: 'general',
    section: 'input',
    choices: [
      { label: 'browser default', value: '' },
      { label: 'text', value: 'text' },
      { label: 'search', value: 'search' },
      { label: 'email', value: 'email' },
      { label: 'telephone', value: 'tel' },
      { label: 'url', value: 'url' },
      { label: 'numeric', value: 'numeric' },
      { label: 'decimal', value: 'decimal' },
    ],
  }),
  spellcheck: new PropertyModel({
    order: 900,
    label: 'Spellcheck',
    type: 'checkbox',
    category: 'general',
    section: 'input',
  }),
  maskType: new PropertyModel({
    order: 1000,
    label: 'Input mask',
    type: 'select',
    category: 'general',
    section: 'formatting',
    applyConditions: ['maskPattern'],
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
  maskPattern: new PropertyModel({
    order: 1100,
    label: 'Custom mask pattern',
    type: 'text',
    category: 'general',
    section: 'formatting',
    hiddenIf: '!maskType || maskType.value != "custom"',
  }),
  //restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),
  minlength: new PropertyModel({
    order: 600,
    label: 'Min length',
    type: 'number',
    category: 'restrictions',
  }),
  maxlength: new PropertyModel({
    order: 700,
    label: 'Max length',
    type: 'number',
    category: 'restrictions',
    applyConditions: ['showMaxLengthCounter'],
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
  events: reusableProperties.events(),

  //design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
  fitContent: reusableProperties.fitContent(500),
  showMaxLengthCounter: new PropertyModel({
    order: 600,
    label: 'Show max length counter',
    type: 'checkbox',
    category: 'design',
    hiddenIf: '!maxlength || !maxlength.value',
  }),
};
