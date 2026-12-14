import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const textareaProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  rows: new PropertyModel({
    section: 'input',
    label: 'Rows',
    type: 'number',
    category: 'general',
  }),
  spellcheck: new PropertyModel({
    section: 'input',
    label: 'Spellcheck',
    type: 'checkbox',
    category: 'general',
  }),

  // restrictions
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
  showMaxLengthCounter: new PropertyModel({
    order: 500,
    label: 'Show max length counter',
    type: 'checkbox',
    category: 'design',
    hiddenIf: '!maxlength || !maxlength.value',
  }),
};
