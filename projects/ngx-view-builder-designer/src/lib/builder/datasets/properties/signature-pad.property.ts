import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { INPUT_TYPE_SWITCH_CHOICES } from './input-type-switch.choices';

export const signaturePadProperties: Record<string, PropertyModel> = {
  // general
  type: new PropertyModel({
    order: 100,
    label: 'Type',
    type: 'select',
    category: 'general',
    choices: INPUT_TYPE_SWITCH_CHOICES,
  }),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),

  // options
  canvasHeight: new PropertyModel({
    order: 350,
    label: 'Canvas height (px)',
    type: 'number',
    category: 'design',
    section: 'sizing',
  }),
  clearLabel: new PropertyModel({
    order: 500,
    label: 'Clear button label',
    type: 'text',
    category: 'general',
    section: 'content',
  }),
  dataPath: new PropertyModel({
    order: 100,
    label: 'Data path',
    type: 'text',
    category: 'dataSet',
    section: 'source',
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: new PropertyModel({
    order: 300,
    label: 'Readonly',
    type: 'checkbox',
    category: 'restrictions',
  }),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  disableIf: new PropertyModel({
    section: 'logicInteraction',
    order: 200,
    label: 'Disable if',
    type: 'text',
    category: 'logic',
  }),
  expression: reusableProperties.expression(300),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  strokeColor: new PropertyModel({
    order: 400,
    label: 'Stroke color',
    type: 'text',
    category: 'design',
  }),
  strokeWidth: new PropertyModel({
    order: 500,
    label: 'Stroke width',
    type: 'number',
    category: 'design',
  }),
  backgroundColor: new PropertyModel({
    order: 600,
    label: 'Background color',
    type: 'text',
    category: 'design',
  }),
  exportFormat: new PropertyModel({
    order: 700,
    label: 'Export format',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'PNG', value: 'png' },
      { label: 'JPEG', value: 'jpeg' },
    ],
  }),
};
