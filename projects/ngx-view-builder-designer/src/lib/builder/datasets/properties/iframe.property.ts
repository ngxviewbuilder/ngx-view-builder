import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const iframeProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  src: new PropertyModel({
    section: 'content',
    order: 400,
    label: 'Source URL',
    type: 'text',
    category: 'general',
  }),
  title: new PropertyModel({
    section: 'content',
    order: 500,
    label: 'Title',
    type: 'text',
    category: 'general',
  }),
  loading: new PropertyModel({
    order: 100,
    label: 'Loading mode',
    type: 'select',
    category: 'behavior',
    section: 'features',
    choices: [
      { label: 'lazy', value: 'lazy' },
      { label: 'eager', value: 'eager' },
    ],
  }),
  referrerPolicy: new PropertyModel({
    order: 300,
    label: 'Referrer policy',
    type: 'text',
    category: 'behavior',
    section: 'security',
  }),
  sandbox: new PropertyModel({
    order: 400,
    label: 'Sandbox',
    type: 'text',
    category: 'behavior',
    section: 'security',
  }),
  allow: new PropertyModel({
    order: 500,
    label: 'Allow',
    type: 'text',
    category: 'behavior',
    section: 'security',
  }),
  allowFullscreen: new PropertyModel({
    order: 200,
    label: 'Allow fullscreen',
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
  frameHeight: new PropertyModel({
    order: 400,
    label: 'Frame height',
    type: 'size',
    category: 'design',
  }),
  borderless: new PropertyModel({
    order: 500,
    label: 'Borderless',
    type: 'checkbox',
    category: 'design',
  }),
};
