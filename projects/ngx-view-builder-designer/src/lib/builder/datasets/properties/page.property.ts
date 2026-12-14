import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const pageProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  disableIf: reusableProperties.disableIf(200),
  readonlyIf: reusableProperties.readonlyIf(300),
  // design
  hideHeader: new PropertyModel({
    order: 100,
    label: 'Hide header',
    type: 'checkbox',
    category: 'design',
  }),
  removeBackgraund: new PropertyModel({
    order: 200,
    label: 'Remove background',
    type: 'checkbox',
    category: 'design',
  }),
  pageBackgroundColor: new PropertyModel({
    order: 300,
    label: 'Background color',
    type: 'color',
    category: 'design',
  }),
  pagePadding: new PropertyModel({
    order: 400,
    label: 'Padding',
    type: 'padding',
    category: 'design',
    section: 'layout',
  }),
  mobilePadding: reusableProperties.mobilePadding(500, { section: 'layout' }),
};
