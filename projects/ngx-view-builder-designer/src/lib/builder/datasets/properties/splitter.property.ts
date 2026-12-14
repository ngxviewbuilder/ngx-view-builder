import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const splitterProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),

  // options
  panels: new PropertyModel({ order: 100, label: 'Panels', type: 'options', category: 'options' }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),
  stateful: new PropertyModel({
    order: 200,
    label: 'Save state (localStorage)',
    type: 'checkbox',
    category: 'logic',
    applyConditions: ['stateKey'],
  }),
  stateKey: new PropertyModel({
    order: 300,
    label: 'State key',
    type: 'text',
    category: 'logic',
    hiddenIf: '!stateful || !stateful.value',
  }),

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
      { label: 'Horizontal', value: 'horizontal' },
      { label: 'Vertical', value: 'vertical' },
    ],
  }),
  showPanelHeaders: new PropertyModel({
    order: 700,
    label: 'Show panel headers',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  allowResize: new PropertyModel({
    order: 400,
    label: 'Allow resize',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),
  gutterSize: new PropertyModel({
    order: 500,
    label: 'Gutter size (px)',
    type: 'number',
    category: 'design',
    section: 'layout',
  }),
  minPanelSize: new PropertyModel({
    order: 600,
    label: 'Min panel size (%)',
    type: 'number',
    category: 'design',
    section: 'layout',
  }),
};
