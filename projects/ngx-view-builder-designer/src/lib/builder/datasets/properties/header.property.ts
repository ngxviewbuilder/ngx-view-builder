import { PropertyModel } from '@ngxviewbuilder/runtime';

export const headerProperties: Record<string, PropertyModel> = {
  // general
  label: {
    order: 100,
    label: 'Title',
    type: 'text',
    category: 'general',
    section: 'identity',
  },
  description: {
    order: 200,
    label: 'Description',
    type: 'textarea',
    category: 'general',
    section: 'identity',
  },
};
