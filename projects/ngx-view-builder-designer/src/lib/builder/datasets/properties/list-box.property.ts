import { PropertyModel } from '@ngxviewbuilder/runtime';
import { INPUT_TYPE_SWITCH_CHOICES } from './input-type-switch.choices';
import { reusableProperties } from './reusable-properties';

export const listBoxProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  selectionMode: new PropertyModel({
    order: 700,
    label: 'Selection mode',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'Single', value: 'single' },
      { label: 'Multiple', value: 'multiple' },
    ],
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  resetIf: reusableProperties.resetIf(200),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),
  requireIf: reusableProperties.requireIf(500),
  expression: reusableProperties.expression(600),
  defaultValue: reusableProperties.defaultValue(700),
  resetOnHide: reusableProperties.resetOnHide(800),

  //dataSource
  dataSource: reusableProperties.dataSource(100),

  //options
  options: reusableProperties.options(100),
  //events
  events: reusableProperties.events(100),

  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
  maxHeight: new PropertyModel({
    order: 500,
    label: 'Max height (px)',
    type: 'number',
    category: 'design',
  }),
};
