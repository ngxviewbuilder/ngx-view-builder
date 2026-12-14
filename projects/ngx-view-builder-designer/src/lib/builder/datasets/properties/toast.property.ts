import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const toastProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  variant: new PropertyModel({
    order: 500,
    label: 'Variant',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Info', value: 'info' },
      { label: 'Success', value: 'success' },
      { label: 'Warning', value: 'warning' },
      { label: 'Error', value: 'error' },
    ],
  }),
  position: new PropertyModel({
    order: 400,
    label: 'Position',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Top right', value: 'top-right' },
      { label: 'Top center', value: 'top-center' },
      { label: 'Top left', value: 'top-left' },
      { label: 'Bottom right', value: 'bottom-right' },
      { label: 'Bottom center', value: 'bottom-center' },
      { label: 'Bottom left', value: 'bottom-left' },
    ],
  }),
  title: new PropertyModel({ order: 600, label: 'Title', type: 'text', category: 'general' }),
  descriptionText: new PropertyModel({
    order: 700,
    label: 'Description text',
    type: 'textarea',
    category: 'general',
  }),
  icon: new PropertyModel({
    order: 600,
    label: 'Icon',
    type: 'icon',
    category: 'design',
    section: 'appearance',
  }),
  showIcon: new PropertyModel({
    order: 700,
    label: 'Show icon',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  actionText: new PropertyModel({
    order: 1000,
    label: 'Action text',
    type: 'text',
    category: 'general',
  }),
  autoHide: new PropertyModel({
    order: 100,
    label: 'Auto hide',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  autoHideMs: new PropertyModel({
    order: 200,
    label: 'Auto hide ms',
    type: 'number',
    category: 'behavior',
    section: 'features',
  }),
  dismissible: new PropertyModel({
    order: 300,
    label: 'Dismissible',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  initiallyVisible: new PropertyModel({
    order: 400,
    label: 'Initially visible',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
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
};
