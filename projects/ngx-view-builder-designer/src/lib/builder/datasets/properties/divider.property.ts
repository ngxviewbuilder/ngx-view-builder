import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const dividerProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // design
  width: reusableProperties.width(100),
  mobileWidth: reusableProperties.mobileWidth(200),
  tabletWidth: reusableProperties.tabletWidth(300),
  orientation: new PropertyModel({
    order: 400,
    label: 'Orientation',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'Horizontal', value: 'horizontal' },
      { label: 'Vertical', value: 'vertical' },
    ],
  }),
  thickness: new PropertyModel({
    order: 600,
    label: 'Thickness',
    type: 'size',
    category: 'design',
    section: 'appearance',
  }),
  styleType: new PropertyModel({
    order: 700,
    label: 'Style',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Solid', value: 'solid' },
      { label: 'Dashed', value: 'dashed' },
      { label: 'Dotted', value: 'dotted' },
    ],
  }),
  color: reusableProperties.color(700),
  spacing: new PropertyModel({
    order: 500,
    label: 'Spacing',
    type: 'size',
    category: 'design',
    section: 'layout',
  }),
};
