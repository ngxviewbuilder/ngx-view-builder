import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const radioInputProperties: Record<string, PropertyModel> = {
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
  strictOptions: reusableProperties.strictOptions(300),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  resetIf: reusableProperties.resetIf(200),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),
  requireIf: reusableProperties.requireIf(500),
  expression: reusableProperties.expression(600),
  defaultValue: reusableProperties.defaultValue(700),
  resetOnHide: reusableProperties.resetOnHide(1000),
  filterIfEqual: new PropertyModel({
    order: 800,
    label: 'Filter if equal',
    type: 'text',
    category: 'logic',
    hiddenIf:
      "!dataSource || !dataSource.value || !dataSource.value.name || dataSource.value.useFor != 'option'",
    applyConditions: ['dataSource'],
  }),
  filterIfNotEqual: new PropertyModel({
    order: 900,
    label: 'Filter if not equal',
    type: 'text',
    category: 'logic',
    hiddenIf:
      "!dataSource || !dataSource.value || !dataSource.value.name || dataSource.value.useFor != 'option'",
    applyConditions: ['dataSource'],
  }),

  //dataSource
  dataSource: reusableProperties.dataSource(),

  // events
  events: reusableProperties.events(100),

  options: reusableProperties.options(),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
  showInline: new PropertyModel({
    order: 500,
    label: 'Show inline',
    type: 'checkbox',
    category: 'design',
  }),
};
