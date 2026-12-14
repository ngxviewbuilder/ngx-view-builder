import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const progressBarProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  defaultValue: new PropertyModel({
    order: 400,
    label: 'Initial value',
    type: 'number',
    category: 'general',
  }),

  // dataSet
  dataSource: new PropertyModel({
    order: 100,
    label: 'Progress data source',
    type: 'sourceMapper',
    category: 'dataSet',
  }),
  progressDataPath: new PropertyModel({
    order: 200,
    label: 'Progress data path',
    type: 'text',
    category: 'dataSet',
  }),
  progressValuePath: new PropertyModel({
    order: 300,
    label: 'Value path',
    type: 'text',
    category: 'dataSet',
  }),
  progressMaxPath: new PropertyModel({
    order: 400,
    label: 'Max path',
    type: 'text',
    category: 'dataSet',
  }),

  // restrictions
  min: new PropertyModel({
    order: 100,
    label: 'Min value',
    type: 'number',
    category: 'restrictions',
  }),
  max: new PropertyModel({
    order: 200,
    label: 'Max value',
    type: 'number',
    category: 'restrictions',
  }),
  hidden: reusableProperties.hidden(300),

  // logic
  expression: new PropertyModel({
    order: 100,
    label: 'Value expression',
    type: 'text',
    category: 'logic',
  }),
  visibleIf: reusableProperties.visibleIf(200),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  displayType: new PropertyModel({
    order: 400,
    label: 'Display type',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Linear', value: 'linear' },
      { label: 'Circular', value: 'circular' },
    ],
  }),
  variant: new PropertyModel({
    order: 500,
    label: 'Variant',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Primary', value: 'primary' },
      { label: 'Success', value: 'success' },
      { label: 'Warning', value: 'warning' },
      { label: 'Risk', value: 'risk' },
    ],
  }),
  styleType: new PropertyModel({
    order: 600,
    label: 'Style type',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Solid', value: 'solid' },
      { label: 'Soft', value: 'soft' },
      { label: 'Striped', value: 'striped' },
      { label: 'Segmented', value: 'segmented' },
    ],
  }),
  valueLabelMode: new PropertyModel({
    order: 700,
    label: 'Value label mode',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Percent', value: 'percent' },
      { label: 'Value', value: 'value' },
      { label: 'Value / max', value: 'fraction' },
    ],
  }),
  showValueLabel: new PropertyModel({
    order: 800,
    label: 'Show value label',
    type: 'checkbox',
    category: 'design',
  }),
};
