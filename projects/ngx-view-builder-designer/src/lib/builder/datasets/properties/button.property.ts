import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const buttonProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  labelTooltip: reusableProperties.labelTooltip(600),
  text: new PropertyModel({
    order: 700,
    label: 'Button text',
    type: 'text',
    category: 'general',
    section: 'content',
  }),
  badge: new PropertyModel({
    order: 800,
    label: 'Badge',
    type: 'text',
    category: 'general',
    section: 'content',
  }),

  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  loading: new PropertyModel({
    order: 300,
    label: 'Loading',
    type: 'checkbox',
    category: 'restrictions',
    section: 'state',
  }),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),

  // events
  events: reusableProperties.events(100),
  menuActions: new PropertyModel({
    order: 200,
    label: 'Dropdown actions',
    type: 'eventActions',
    category: 'events',
    actionsRenderAsControls: true,
  }),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),

  variant: new PropertyModel({
    order: 500,
    label: 'Variant',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Solid', value: 'solid' },
      { label: 'Outline', value: 'outline' },
      { label: 'Text', value: 'text' },
    ],
  }),
  // Next to the variant: an icon button is a look of its own, in any variant.
  iconOnly: new PropertyModel({
    order: 550,
    label: 'Icon only',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  size: new PropertyModel({
    order: 600,
    label: 'Size',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Small', value: 'small' },
      { label: 'Normal', value: 'normal' },
      { label: 'Large', value: 'large' },
    ],
  }),
  tone: new PropertyModel({
    order: 700,
    label: 'Tone',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Primary', value: 'primary' },
      { label: 'Neutral', value: 'neutral' },
      { label: 'Success', value: 'success' },
      { label: 'Info', value: 'info' },
      { label: 'Warning', value: 'warning' },
      { label: 'Risk', value: 'risk' },
    ],
  }),
  color: reusableProperties.color(800),
  textColor: reusableProperties.textColor(900),
  icon: reusableProperties.icon(1000),
  iconPosition: new PropertyModel({
    order: 1100,
    label: 'Icon position',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Left', value: 'left' },
      { label: 'Right', value: 'right' },
      { label: 'Top', value: 'top' },
      { label: 'Bottom', value: 'bottom' },
    ],
  }),
  iconSize: new PropertyModel({
    order: 1200,
    label: 'Icon size',
    type: 'number',
    category: 'design',
    section: 'appearance',
  }),
  iconColor: new PropertyModel({
    order: 1300,
    label: 'Icon color',
    type: 'color',
    category: 'design',
    section: 'appearance',
  }),
};
