import { PropertyModel } from '@ngxviewbuilder/runtime';
import { INPUT_TYPE_SWITCH_CHOICES } from './input-type-switch.choices';

type PropertyOverrides = Partial<PropertyModel>;

function createProperty(defaults: PropertyOverrides, overrides?: PropertyOverrides): PropertyModel {
  return new PropertyModel({
    ...defaults,
    ...overrides,
  });
}

/**
 * Every helper carries both a `category` (which sidebar tab it belongs to) and a
 * `section` (which titled group inside that tab). Because most elements are built
 * out of these helpers, setting the section here is what keeps the grouping
 * consistent across the whole element library. An element only needs to override
 * a section when its own copy of the property means something different.
 */
export const reusableProperties = {
  type: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Type',
        type: 'select',
        category: 'general',
        section: 'identity',
        choices: INPUT_TYPE_SWITCH_CHOICES,
      },
      overrides,
    ),
  name: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Name', type: 'text', category: 'general', section: 'identity' },
      overrides,
    ),
  label: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Label', type: 'text', category: 'general', section: 'identity' },
      overrides,
    ),
  description: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Description', type: 'textarea', category: 'general', section: 'identity' },
      overrides,
    ),
  placeholder: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Placeholder', type: 'text', category: 'general', section: 'content' },
      overrides,
    ),
  labelTooltip: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Label tooltip', type: 'textarea', category: 'general', section: 'content' },
      overrides,
    ),
  required: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Required', type: 'checkbox', category: 'restrictions', section: 'state' },
      overrides,
    ),
  disabled: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Disabled', type: 'checkbox', category: 'restrictions', section: 'state' },
      overrides,
    ),
  readOnly: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Read only', type: 'checkbox', category: 'restrictions', section: 'state' },
      overrides,
    ),
  hidden: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Hidden', type: 'checkbox', category: 'restrictions', section: 'state' },
      overrides,
    ),
  inheritParentState: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Inherit parent state',
        type: 'checkbox',
        category: 'restrictions',
        section: 'state',
      },
      overrides,
    ),
  requiredMessage: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Required message',
        type: 'text',
        category: 'validators',
        section: 'validation',
      },
      overrides,
    ),
  validators: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Validators',
        type: 'validators',
        category: 'validators',
        section: 'validation',
      },
      overrides,
    ),
  visibleIf: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Visible if', type: 'text', category: 'logic', section: 'logicVisibility' },
      overrides,
    ),
  disableIf: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Disable If', type: 'text', category: 'logic', section: 'logicInteraction' },
      overrides,
    ),
  requireIf: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Require If', type: 'text', category: 'logic', section: 'logicInteraction' },
      overrides,
    ),
  readonlyIf: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Read only if',
        type: 'text',
        category: 'logic',
        section: 'logicInteraction',
      },
      overrides,
    ),
  resetIf: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Reset if', type: 'text', category: 'logic', section: 'logicValue' },
      overrides,
    ),
  /** Containers only  clears descendant fields once the container is hidden or closed. */
  resetChildrenOnHide: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Reset child fields on hide',
        type: 'checkbox',
        category: 'logic',
        section: 'logicValue',
      },
      overrides,
    ),
  /**
   * Clears the field's own value once it stops being visible  its own `visibleIf`,
   * an ancestor being hidden, or a dialog closing all count.
   */
  resetOnHide: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Reset value on hide',
        type: 'checkbox',
        category: 'logic',
        section: 'logicValue',
      },
      overrides,
    ),
  expression: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Expression', type: 'text', category: 'logic', section: 'logicValue' },
      overrides,
    ),
  defaultValue: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Default value', type: 'text', category: 'logic', section: 'logicValue' },
      overrides,
    ),
  dataSource: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Data source', type: 'sourceMapper', category: 'dataSet', section: 'source' },
      overrides,
    ),
  options: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Options', type: 'options', category: 'options', section: 'options' },
      overrides,
    ),
  filterIfEqual: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Filter if equal', type: 'text', category: 'logic', section: 'logicValue' },
      overrides,
    ),
  filterIfNotEqual: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Filter if not equal',
        type: 'text',
        category: 'logic',
        section: 'logicValue',
      },
      overrides,
    ),
  strictOptions: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Strict options',
        type: 'checkbox',
        category: 'validators',
        section: 'validation',
      },
      overrides,
    ),
  lazyLoad: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Lazy load', type: 'checkbox', category: 'dataSet', section: 'request' },
      overrides,
    ),
  emptyMessage: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Empty message', type: 'text', category: 'general', section: 'content' },
      overrides,
    ),
  itemsPath: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Items path', type: 'text', category: 'dataSet', section: 'source' },
      overrides,
    ),
  variantRules: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      {
        order,
        label: 'Variant rules',
        type: 'variantRules',
        category: 'logic',
        section: 'logicValue',
      },
      overrides,
    ),
  icon: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Icon', type: 'icon', category: 'design', section: 'appearance' },
      overrides,
    ),
  color: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Color', type: 'color', category: 'design', section: 'appearance' },
      overrides,
    ),
  textColor: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Text color', type: 'color', category: 'design', section: 'appearance' },
      overrides,
    ),
  panelPadding: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Padding', type: 'padding', category: 'design', section: 'layout' },
      overrides,
    ),
  mobilePadding: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Mobile padding', type: 'padding', category: 'design', section: 'layout' },
      overrides,
    ),
  panelRadius: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Radius', type: 'size', category: 'design', section: 'surface' },
      overrides,
    ),
  panelShadow: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Shadow', type: 'text', category: 'design', section: 'surface' },
      overrides,
    ),
  panelBorderWidth: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Border width', type: 'size', category: 'design', section: 'surface' },
      overrides,
    ),
  panelBorderColor: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Border color', type: 'color', category: 'design', section: 'surface' },
      overrides,
    ),
  panelBackgroundColor: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Background color', type: 'color', category: 'design', section: 'surface' },
      overrides,
    ),
  events: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Events', type: 'eventActions', category: 'events', section: 'actions' },
      overrides,
    ),
  width: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Width', type: 'size', category: 'design', section: 'layout' },
      overrides,
    ),
  tabletWidth: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Tablet width', type: 'size', category: 'design', section: 'layout' },
      overrides,
    ),
  mobileWidth: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Mobile width', type: 'size', category: 'design', section: 'layout' },
      overrides,
    ),
  fitContent: (order?: number, overrides?: PropertyOverrides): PropertyModel =>
    createProperty(
      { order, label: 'Fit content', type: 'checkbox', category: 'design', section: 'layout' },
      overrides,
    ),
};
