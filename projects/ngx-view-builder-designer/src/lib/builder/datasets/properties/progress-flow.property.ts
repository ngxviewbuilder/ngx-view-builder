import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const progressFlowProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  activeIndex: new PropertyModel({
    order: 400,
    label: 'Active index',
    type: 'number',
    category: 'general',
  }),

  // options
  itemSourceMode: new PropertyModel({
    order: 100,
    label: 'Steps source',
    type: 'select',
    category: 'options',
    value: 'manual',
    applyConditions: ['items', 'dataSource', 'stepsDataPath'],
    choices: [
      { label: 'Manual', value: 'manual' },
      { label: 'Data source', value: 'dataSource' },
    ],
  }),
  items: new PropertyModel({
    order: 200,
    label: 'Items',
    type: 'progressFlowItems',
    category: 'options',
    hiddenIf: "itemSourceMode && itemSourceMode.value == 'dataSource'",
  }),

  // dataSet
  dataSource: new PropertyModel({
    order: 100,
    label: 'Steps data source',
    type: 'sourceMapper',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),
  stepsDataPath: new PropertyModel({
    order: 200,
    label: 'Steps path',
    type: 'text',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),
  stepLabelKey: new PropertyModel({
    order: 300,
    label: 'Step label key',
    type: 'text',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),
  stepValueKey: new PropertyModel({
    order: 400,
    label: 'Step value key',
    type: 'text',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),
  stepDescriptionKey: new PropertyModel({
    order: 500,
    label: 'Step description key',
    type: 'text',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),

  // restrictions
  allowManualNavigation: new PropertyModel({
    order: 500,
    label: 'Allow manual navigation',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),
  hidden: reusableProperties.hidden(200),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  activeStepExpression: new PropertyModel({
    order: 200,
    label: 'Active step expression',
    type: 'text',
    category: 'logic',
  }),
  activeStepDataPath: new PropertyModel({
    order: 300,
    label: 'Active step data path',
    type: 'text',
    category: 'logic',
  }),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  mode: new PropertyModel({
    order: 400,
    label: 'Mode',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Stepper', value: 'stepper' },
      { label: 'Timeline', value: 'timeline' },
    ],
  }),
  variant: new PropertyModel({
    order: 500,
    label: 'Variant',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Default', value: 'default' },
      { label: 'Soft cards', value: 'soft' },
      { label: 'Underline', value: 'underline' },
      { label: 'Plain', value: 'plain' },
      { label: 'Accordion', value: 'accordion' },
      { label: 'Side panel', value: 'side' },
    ],
  }),
  showContent: new PropertyModel({
    order: 600,
    label: 'Show content',
    type: 'checkbox',
    category: 'design',
  }),
  showNumbers: new PropertyModel({
    order: 700,
    label: 'Show numbers',
    type: 'checkbox',
    category: 'design',
  }),
  showConnector: new PropertyModel({
    order: 800,
    label: 'Show connector',
    type: 'checkbox',
    category: 'design',
  }),
  stepTemplateName: createTemplatesLibraryProperty({
    order: 900,
    label: 'Step template',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  stepTemplate: new PropertyModel({
    order: 1000,
    label: 'Step template (inline HTML)',
    type: 'htmlCode',
    category: 'design',
    section: 'templates',
  }),
};
