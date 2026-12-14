import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const spacerProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  axis: new PropertyModel({
    order: 400,
    label: 'Axis',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Vertical', value: 'vertical' },
      { label: 'Horizontal', value: 'horizontal' },
    ],
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
  size: new PropertyModel({
    order: 500,
    label: 'Size',
    type: 'size',
    category: 'design',
    section: 'layout',
  }),
};
