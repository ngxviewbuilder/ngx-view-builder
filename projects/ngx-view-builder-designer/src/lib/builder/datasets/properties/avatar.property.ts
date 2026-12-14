import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const avatarProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  src: new PropertyModel({
    section: 'content',
    order: 400,
    label: 'Image src',
    type: 'text',
    category: 'general',
  }),
  nameText: new PropertyModel({
    order: 500,
    label: 'Name text',
    type: 'text',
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
  size: new PropertyModel({
    section: 'appearance',
    order: 400,
    label: 'Size',
    type: 'number',
    category: 'design',
  }),
  shape: new PropertyModel({
    order: 500,
    label: 'Shape',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Circle', value: 'circle' },
      { label: 'Square', value: 'square' },
    ],
  }),
  backgroundColor: new PropertyModel({
    order: 600,
    label: 'Background color',
    type: 'color',
    category: 'design',
    section: 'appearance',
  }),
  textColor: reusableProperties.textColor(700),
  showBorder: new PropertyModel({
    order: 800,
    label: 'Show border',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  showPreview: new PropertyModel({
    order: 900,
    label: 'Show preview',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
};
