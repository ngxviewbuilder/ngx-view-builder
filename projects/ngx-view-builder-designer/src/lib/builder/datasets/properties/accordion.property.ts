import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const accordionProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  items: new PropertyModel({ order: 400, label: 'Items', type: 'options', category: 'general' }),
  allowMultiple: new PropertyModel({
    order: 500,
    label: 'Allow multiple',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),
  openFirst: new PropertyModel({
    order: 600,
    label: 'Open first',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  itemTemplateName: createTemplatesLibraryProperty({
    order: 400,
    label: 'Item template',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  itemTemplate: new PropertyModel({
    order: 500,
    label: 'Item template (inline HTML)',
    type: 'htmlCode',
    category: 'design',
    section: 'templates',
  }),
};
