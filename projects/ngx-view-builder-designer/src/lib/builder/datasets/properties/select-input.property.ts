import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const selectProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  labelTooltip: reusableProperties.labelTooltip(500),
  showSearch: new PropertyModel({
    order: 600,
    label: 'Show search',
    type: 'checkbox',
    category: 'general',
    section: 'input',
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),
  strictOptions: reusableProperties.strictOptions(600),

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
  filterIfEqual: new PropertyModel({
    label: 'Filter if equal',
    type: 'text',
    category: 'logic',
    hiddenIf:
      "!dataSource || !dataSource.value || !dataSource.value.name || dataSource.value.useFor != 'option'",
    applyConditions: ['dataSource'],
  }),
  filterIfNotEqual: new PropertyModel({
    label: 'Filter if not equal',
    type: 'text',
    category: 'logic',
    hiddenIf:
      "!dataSource || !dataSource.value || !dataSource.value.name || dataSource.value.useFor != 'option'",
    applyConditions: ['dataSource'],
  }),

  //dataSource
  dataSource: reusableProperties.dataSource(),

  //options
  options: reusableProperties.options(100),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),

  optionTemplateName: createTemplatesLibraryProperty({
    order: 500,
    label: 'Option template',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  optionTemplate: new PropertyModel({
    order: 600,
    label: 'Option template (inline HTML)',
    type: 'text',
    category: 'design',
    section: 'templates',
  }),
};
