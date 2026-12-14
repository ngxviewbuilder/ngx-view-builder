import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const tabsProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  showContent: new PropertyModel({
    order: 400,
    label: 'Show content',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),

  // options
  itemSourceMode: new PropertyModel({
    order: 100,
    label: 'Tabs source',
    type: 'select',
    category: 'options',
    value: 'manual',
    applyConditions: ['tabs', 'dataSource', 'tabsDataPath'],
    choices: [
      { label: 'Manual', value: 'manual' },
      { label: 'Data source', value: 'dataSource' },
    ],
  }),
  tabs: new PropertyModel({
    order: 200,
    label: 'Tabs',
    type: 'options',
    category: 'options',
    hiddenIf: "itemSourceMode && itemSourceMode.value == 'dataSource'",
  }),

  // dataSet
  dataSource: new PropertyModel({
    order: 100,
    label: 'Tabs data source',
    type: 'sourceMapper',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),
  tabsDataPath: new PropertyModel({
    order: 200,
    label: 'Tabs path',
    type: 'text',
    category: 'dataSet',
    hiddenIf: "!itemSourceMode || itemSourceMode.value != 'dataSource'",
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),
  activeTabDataPath: new PropertyModel({
    order: 200,
    label: 'Active tab data path',
    type: 'text',
    category: 'logic',
  }),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fullWidthTabs: new PropertyModel({
    order: 400,
    label: 'Full width tabs',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  tabsPosition: new PropertyModel({
    order: 500,
    label: 'Tabs position',
    type: 'select',
    category: 'design',
    section: 'appearance',
    value: 'top',
    choices: [
      { label: 'Top', value: 'top' },
      { label: 'Left side', value: 'left' },
      { label: 'Right side', value: 'right' },
    ],
  }),
  tabsVariant: new PropertyModel({
    order: 600,
    label: 'Tabs variant',
    type: 'select',
    category: 'design',
    section: 'appearance',
    value: 'buttons',
    choices: [
      { label: 'Buttons', value: 'buttons' },
      { label: 'Header (Builder style)', value: 'header' },
      { label: 'Underline', value: 'underline' },
    ],
  }),
  tabTemplateName: createTemplatesLibraryProperty({
    order: 700,
    label: 'Tab template',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  tabTemplate: new PropertyModel({
    order: 800,
    label: 'Tab template (inline HTML)',
    type: 'htmlCode',
    category: 'design',
    section: 'templates',
  }),
};
