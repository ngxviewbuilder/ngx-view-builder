import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const pageTitleProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  title: new PropertyModel({
    section: 'content',
    order: 400,
    label: 'Title',
    type: 'text',
    category: 'general',
  }),
  subtitle: new PropertyModel({
    order: 500,
    label: 'Subtitle',
    type: 'textarea',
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
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
  icon: reusableProperties.icon(600),
  align: new PropertyModel({
    order: 400,
    label: 'Align',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Center', value: 'center' },
      { label: 'Right', value: 'right' },
    ],
  }),
  level: new PropertyModel({
    order: 500,
    label: 'Heading level',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'H1', value: 'h1' },
      { label: 'H2', value: 'h2' },
      { label: 'H3', value: 'h3' },
      { label: 'H4', value: 'h4' },
    ],
  }),
  showDivider: new PropertyModel({
    order: 700,
    label: 'Show divider',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
};
