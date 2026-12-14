import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const navMenuProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  items: new PropertyModel({
    order: 300,
    label: 'Menu items',
    type: 'navMenuItems',
    category: 'general',
    section: 'content',
  }),

  selectionPath: new PropertyModel({
    order: 400,
    label: 'Switch screens with field',
    type: 'text',
    category: 'general',
    section: 'features',
  }),

  // data source: menu items from a server (per role, per tenant), next to the static ones
  dataSource: reusableProperties.dataSource(100),
  itemsPath: reusableProperties.itemsPath(200),
  sourceItemsPosition: new PropertyModel({
    order: 300,
    label: 'Server items position',
    type: 'select',
    category: 'dataSet',
    section: 'source',
    choices: [
      { label: 'After the static items', value: 'after' },
      { label: 'Before the static items', value: 'before' },
    ],
    hiddenIf: '!dataSource || !dataSource.value || !dataSource.value.name',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  orientation: new PropertyModel({
    order: 400,
    label: 'Orientation',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Vertical (sidebar)', value: 'vertical' },
      { label: 'Horizontal (top bar)', value: 'horizontal' },
    ],
  }),
  showIcons: new PropertyModel({
    order: 500,
    label: 'Show icons',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
};
