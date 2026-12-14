import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const richTextViewerProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  htmlSourcePath: new PropertyModel({
    order: 400,
    label: 'HTML source path',
    type: 'text',
    category: 'general',
  }),
  htmlContent: new PropertyModel({
    order: 500,
    label: 'Fallback HTML content',
    type: 'htmlCode',
    category: 'general',
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  disableIf: reusableProperties.disableIf(200),

  // design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
};
