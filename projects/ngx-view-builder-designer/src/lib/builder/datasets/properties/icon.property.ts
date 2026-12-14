import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const iconProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  iconName: new PropertyModel({
    order: 400,
    label: 'Icon name',
    type: 'icon',
    category: 'general',
    section: 'content',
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
  iconSize: new PropertyModel({
    order: 400,
    label: 'Icon size',
    type: 'number',
    category: 'design',
    section: 'appearance',
  }),
  iconColor: new PropertyModel({
    order: 500,
    label: 'Icon color',
    type: 'color',
    category: 'design',
    section: 'appearance',
  }),
  filled: new PropertyModel({
    section: 'appearance',
    order: 600,
    label: 'Filled',
    type: 'checkbox',
    category: 'design',
  }),
  showPreview: new PropertyModel({
    order: 700,
    label: 'Show preview',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  previewSize: new PropertyModel({
    order: 800,
    label: 'Preview size',
    type: 'number',
    category: 'design',
    section: 'appearance',
  }),
};
