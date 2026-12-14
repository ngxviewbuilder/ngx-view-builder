import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const videoProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  title: new PropertyModel({ order: 400, label: 'Title', type: 'text', category: 'general' }),
  provider: new PropertyModel({
    order: 500,
    label: 'Provider',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'YouTube', value: 'youtube' },
      { label: 'Embed URL', value: 'embed' },
      { label: 'Video file', value: 'file' },
    ],
  }),
  srcFile: new PropertyModel({
    order: 600,
    label: 'Video file',
    type: 'file',
    category: 'general',
  }),
  src: new PropertyModel({
    order: 700,
    label: 'Video URL / YouTube URL',
    type: 'text',
    category: 'general',
  }),
  caption: new PropertyModel({
    order: 800,
    label: 'Caption',
    type: 'textarea',
    category: 'general',
  }),
  poster: new PropertyModel({
    order: 900,
    label: 'Poster image URL',
    type: 'text',
    category: 'general',
  }),
  loading: new PropertyModel({
    order: 100,
    label: 'Loading mode',
    type: 'select',
    category: 'behavior',
    section: 'playback',
    choices: [
      { label: 'lazy', value: 'lazy' },
      { label: 'eager', value: 'eager' },
    ],
  }),
  privacyMode: new PropertyModel({
    order: 1000,
    label: 'YouTube no-cookie mode',
    type: 'checkbox',
    category: 'behavior',
    section: 'security',
  }),
  showRelated: new PropertyModel({
    order: 900,
    label: 'Show related videos',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  startAt: new PropertyModel({
    order: 700,
    label: 'Start at (seconds)',
    type: 'text',
    category: 'behavior',
    section: 'playback',
  }),
  endAt: new PropertyModel({
    order: 800,
    label: 'End at (seconds)',
    type: 'text',
    category: 'behavior',
    section: 'playback',
  }),
  allow: new PropertyModel({
    order: 1100,
    label: 'Iframe allow',
    type: 'text',
    category: 'behavior',
    section: 'security',
  }),
  referrerPolicy: new PropertyModel({
    order: 1200,
    label: 'Referrer policy',
    type: 'text',
    category: 'behavior',
    section: 'security',
  }),
  allowFullscreen: new PropertyModel({
    order: 1300,
    label: 'Allow fullscreen',
    type: 'checkbox',
    category: 'behavior',
    section: 'security',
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
      { label: '16:9', value: '16 / 9' },
      { label: '4:3', value: '4 / 3' },
      { label: '1:1', value: '1 / 1' },
      { label: '21:9', value: '21 / 9' },
      { label: '9:16', value: '9 / 16' },
    ],
  }),
  frameHeight: new PropertyModel({ order: 500, label: 'Height', type: 'size', category: 'design' }),
  radius: new PropertyModel({ order: 600, label: 'Radius', type: 'size', category: 'design' }),
  autoplay: new PropertyModel({
    order: 200,
    label: 'Autoplay',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  muted: new PropertyModel({
    order: 300,
    label: 'Muted',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  loop: new PropertyModel({
    order: 400,
    label: 'Loop',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  controls: new PropertyModel({
    order: 500,
    label: 'Show controls',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  playsInline: new PropertyModel({
    order: 600,
    label: 'Play inline on mobile',
    type: 'checkbox',
    category: 'behavior',
    section: 'playback',
  }),
  borderless: new PropertyModel({
    order: 1200,
    label: 'Borderless',
    type: 'checkbox',
    category: 'design',
  }),
  shadow: new PropertyModel({
    order: 1300,
    label: 'Shadow',
    type: 'checkbox',
    category: 'design',
  }),
  backgroundColor: new PropertyModel({
    order: 1400,
    label: 'Background color',
    type: 'color',
    category: 'design',
  }),
};
