import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const routerOutletProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  outletName: new PropertyModel({
    order: 400,
    label: 'Outlet name',
    type: 'text',
    category: 'general',
    hint: 'Leave empty for the primary outlet. Set a name to target an Angular named outlet.',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // events
  activateEvents: new PropertyModel({
    order: 100,
    label: 'On activate',
    type: 'eventActions',
    category: 'events',
  }),
  deactivateEvents: new PropertyModel({
    order: 200,
    label: 'On deactivate',
    type: 'eventActions',
    category: 'events',
  }),
  attachEvents: new PropertyModel({
    order: 300,
    label: 'On attach',
    type: 'eventActions',
    category: 'events',
  }),
  detachEvents: new PropertyModel({
    order: 400,
    label: 'On detach',
    type: 'eventActions',
    category: 'events',
  }),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
};
