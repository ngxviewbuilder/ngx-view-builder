import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const customHtmlProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  // The markup is this element's content, so it sits under General, not Design.
  htmlTemplate: new PropertyModel({
    order: 400,
    label: 'HTML template (inline)',
    type: 'htmlCode',
    category: 'general',
    section: 'content',
  }),
  htmlTemplateName: createTemplatesLibraryProperty({
    order: 500,
    label: 'HTML template ref',
    type: 'templateName',
    category: 'general',
    section: 'content',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  disableIf: reusableProperties.disableIf(200),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
};
