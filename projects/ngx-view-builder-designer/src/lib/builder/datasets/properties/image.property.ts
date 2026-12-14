import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const imageProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  title: new PropertyModel({ order: 400, label: 'Title', type: 'text', category: 'general' }),
  srcFile: new PropertyModel({
    order: 500,
    label: 'Image file',
    type: 'file',
    category: 'general',
  }),
  src: new PropertyModel({
    order: 600,
    label: 'Image src URL',
    type: 'text',
    category: 'general',
  }),
  alt: new PropertyModel({ order: 700, label: 'Alt text', type: 'text', category: 'general' }),
  caption: new PropertyModel({
    order: 800,
    label: 'Caption',
    type: 'textarea',
    category: 'general',
  }),
  linkUrl: new PropertyModel({ order: 900, label: 'Link URL', type: 'text', category: 'general' }),
  openInNewTab: new PropertyModel({
    order: 100,
    label: 'Open link in new tab',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  loading: new PropertyModel({
    order: 200,
    label: 'Loading mode',
    type: 'select',
    category: 'behavior',
    section: 'features',
    choices: [
      { label: 'lazy', value: 'lazy' },
      { label: 'eager', value: 'eager' },
    ],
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
  aspectRatio: new PropertyModel({
    order: 400,
    label: 'Aspect ratio',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Auto', value: 'auto' },
      { label: '1:1', value: '1 / 1' },
      { label: '4:3', value: '4 / 3' },
      { label: '16:9', value: '16 / 9' },
      { label: '21:9', value: '21 / 9' },
      { label: '3:4', value: '3 / 4' },
    ],
  }),
  fit: new PropertyModel({
    order: 500,
    label: 'Object fit',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Cover', value: 'cover' },
      { label: 'Contain', value: 'contain' },
      { label: 'Fill', value: 'fill' },
      { label: 'None', value: 'none' },
    ],
  }),
  objectPosition: new PropertyModel({
    order: 600,
    label: 'Object position',
    type: 'text',
    category: 'design',
  }),
  imageHeight: new PropertyModel({
    order: 700,
    label: 'Image height',
    type: 'size',
    category: 'design',
  }),
  radius: new PropertyModel({ order: 800, label: 'Radius', type: 'size', category: 'design' }),
  borderless: new PropertyModel({
    order: 900,
    label: 'Borderless',
    type: 'checkbox',
    category: 'design',
  }),
  shadow: new PropertyModel({
    order: 1000,
    label: 'Shadow',
    type: 'checkbox',
    category: 'design',
  }),
  backgroundColor: new PropertyModel({
    order: 1100,
    label: 'Background color',
    type: 'color',
    category: 'design',
  }),
  captionAlign: new PropertyModel({
    order: 1200,
    label: 'Caption align',
    type: 'select',
    category: 'design',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Center', value: 'center' },
      { label: 'Right', value: 'right' },
    ],
  }),
  showPreview: new PropertyModel({
    order: 1300,
    label: 'Show preview',
    type: 'checkbox',
    category: 'design',
  }),
};
