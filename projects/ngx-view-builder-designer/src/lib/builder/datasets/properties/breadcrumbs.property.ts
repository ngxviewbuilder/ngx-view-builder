import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const breadcrumbsProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  itemsSource: new PropertyModel({
    order: 400,
    label: 'Items source',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'Static items', value: 'static' },
      { label: 'Angular route', value: 'route' },
    ],
  }),
  items: new PropertyModel({ order: 500, label: 'Items', type: 'options', category: 'general' }),
  separator: new PropertyModel({
    order: 400,
    label: 'Separator icon',
    type: 'text',
    category: 'design',
    section: 'appearance',
  }),
  showHome: new PropertyModel({
    order: 100,
    label: 'Show home',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  homeLabel: new PropertyModel({
    order: 600,
    label: 'Home label',
    type: 'text',
    category: 'general',
    section: 'content',
  }),
  homeUrl: new PropertyModel({
    order: 700,
    label: 'Home url',
    type: 'text',
    category: 'general',
    section: 'content',
  }),
  maxItems: new PropertyModel({
    order: 200,
    label: 'Max items',
    type: 'number',
    category: 'behavior',
    section: 'features',
  }),
  routeLabelDataKey: new PropertyModel({
    order: 300,
    label: 'Route data key',
    type: 'text',
    category: 'behavior',
    section: 'features',
  }),
  routeUsePathFallback: new PropertyModel({
    order: 400,
    label: 'Fallback to URL segment',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  routeIncludeCurrent: new PropertyModel({
    order: 500,
    label: 'Include current route',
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
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
};
