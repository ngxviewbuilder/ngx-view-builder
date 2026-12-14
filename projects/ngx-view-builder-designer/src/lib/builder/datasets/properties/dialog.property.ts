import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const dialogProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: new PropertyModel({
    section: 'identity',
    order: 200,
    label: 'Title',
    type: 'text',
    category: 'general',
  }),
  description: reusableProperties.description(300),
  showTriggerButton: new PropertyModel({
    order: 100,
    label: 'Show trigger button',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  dialogMode: new PropertyModel({
    order: 200,
    label: 'Dialog mode',
    type: 'select',
    category: 'behavior',
    section: 'features',
    choices: [
      { label: 'modal', value: 'modal' },
      { label: 'fullscreen', value: 'fullscreen' },
    ],
  }),

  // restrictions
  initiallyOpen: new PropertyModel({
    order: 300,
    label: 'Initially open',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  closeOnBackdrop: new PropertyModel({
    order: 400,
    label: 'Close on backdrop',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  hidden: reusableProperties.hidden(300),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),
  openDataPath: new PropertyModel({
    order: 200,
    label: 'Open state path',
    type: 'text',
    category: 'logic',
  }),
  stateDataPath: new PropertyModel({
    order: 300,
    label: 'Dialog state path',
    type: 'text',
    category: 'logic',
  }),
  openIf: new PropertyModel({ order: 400, label: 'Open If', type: 'text', category: 'logic' }),

  // events
  events: reusableProperties.events(100),

  // design
  triggerText: new PropertyModel({
    order: 100,
    label: 'Trigger text',
    type: 'text',
    category: 'design',
    section: 'trigger',
  }),
  triggerIcon: new PropertyModel({
    order: 200,
    label: 'Trigger icon',
    type: 'text',
    category: 'design',
    section: 'trigger',
  }),
  triggerIconPosition: new PropertyModel({
    order: 300,
    label: 'Trigger icon position',
    type: 'select',
    category: 'design',
    section: 'trigger',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Right', value: 'right' },
    ],
  }),
  triggerIconOnly: new PropertyModel({
    order: 400,
    label: 'Trigger icon only',
    type: 'checkbox',
    category: 'design',
    section: 'trigger',
  }),
  triggerAlign: new PropertyModel({
    order: 500,
    label: 'Trigger align',
    type: 'select',
    category: 'design',
    section: 'trigger',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Center', value: 'center' },
      { label: 'Right', value: 'right' },
    ],
  }),
  triggerVariant: new PropertyModel({
    order: 600,
    label: 'Trigger variant',
    type: 'select',
    category: 'design',
    section: 'trigger',
    choices: [
      { label: 'Solid', value: 'solid' },
      { label: 'Outline', value: 'outline' },
      { label: 'Text', value: 'text' },
    ],
  }),
  triggerColor: new PropertyModel({
    order: 700,
    label: 'Trigger color',
    type: 'color',
    category: 'design',
    section: 'trigger',
  }),
  triggerTextColor: new PropertyModel({
    order: 800,
    label: 'Trigger text color',
    type: 'color',
    category: 'design',
    section: 'trigger',
  }),
  triggerWidth: new PropertyModel({
    order: 900,
    label: 'Trigger width',
    type: 'size',
    category: 'design',
    section: 'trigger',
  }),
  triggerMobileWidth: new PropertyModel({
    order: 1000,
    label: 'Trigger mobile width',
    type: 'size',
    category: 'design',
    section: 'trigger',
  }),
  showCloseButton: new PropertyModel({
    order: 500,
    label: 'Show close button',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  allowFullscreenToggle: new PropertyModel({
    order: 600,
    label: 'Allow fullscreen toggle',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  dialogWidth: new PropertyModel({
    order: 1300,
    label: 'Dialog width',
    type: 'size',
    category: 'design',
    section: 'sizing',
  }),
  dialogMaxWidth: new PropertyModel({
    order: 1400,
    label: 'Dialog max width',
    type: 'size',
    category: 'design',
    section: 'sizing',
  }),
  dialogHeight: new PropertyModel({
    order: 1500,
    label: 'Dialog height',
    type: 'size',
    category: 'design',
    section: 'sizing',
  }),
  headerTemplateName: createTemplatesLibraryProperty({
    order: 1600,
    label: 'Header template ref',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  headerTemplate: new PropertyModel({
    order: 1700,
    label: 'Header template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
  }),
};
