import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const messageCardProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  variantMode: new PropertyModel({
    order: 350,
    label: 'Variant mode',
    type: 'select',
    category: 'design',
    section: 'appearance',
    applyConditions: ['variant', 'variantRules', 'variantExpression'],
    choices: [
      { label: 'Static', value: 'static' },
      { label: 'Conditional', value: 'conditional' },
    ],
  }),
  title: new PropertyModel({ order: 500, label: 'Title', type: 'text', category: 'general' }),
  descriptionText: new PropertyModel({
    order: 600,
    label: 'Description text',
    type: 'textarea',
    category: 'general',
  }),

  // restrictions
  dismissible: new PropertyModel({
    order: 100,
    label: 'Dismissible',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  initiallyVisible: new PropertyModel({
    order: 200,
    label: 'Initially visible',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  hidden: reusableProperties.hidden(300),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  variantRules: new PropertyModel({
    order: 200,
    label: 'Variant rules',
    type: 'variantRules',
    category: 'logic',
    hiddenIf: "!variantMode || variantMode.value != 'conditional'",
    choices: [
      { label: 'Neutral', value: 'neutral' },
      { label: 'Info', value: 'info' },
      { label: 'Success', value: 'success' },
      { label: 'Warn', value: 'warn' },
      { label: 'Risk', value: 'risk' },
      { label: 'Primary', value: 'primary' },
    ],
  }),
  variantExpression: new PropertyModel({
    order: 300,
    label: 'Variant expression',
    type: 'text',
    category: 'logic',
    hiddenIf: "variantMode && variantMode.value == 'conditional'",
  }),

  // A message card turns every click event that has a label into a small button on the
  // card, so the events live next to the title and text, where people look for buttons.
  events: reusableProperties.events(700, {
    label: 'Buttons',
    hint: 'Each click action with a label becomes a small button under the text. One or two work best: the first is drawn as the main action in the message colour, the rest as quiet outlined buttons, unless you set a style.',
    category: 'general',
    section: 'content',
    actionsRenderAsControls: true,
  }),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  variant: new PropertyModel({
    order: 400,
    label: 'Variant',
    type: 'select',
    category: 'design',
    hiddenIf: "variantMode && variantMode.value == 'conditional'",
    choices: [
      { label: 'Neutral', value: 'neutral' },
      { label: 'Info', value: 'info' },
      { label: 'Success', value: 'success' },
      { label: 'Warn', value: 'warn' },
      { label: 'Risk', value: 'risk' },
      { label: 'Primary', value: 'primary' },
    ],
  }),
  appearance: new PropertyModel({
    order: 450,
    label: 'Appearance',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Soft banner', value: 'soft' },
      { label: 'Card (icon above)', value: 'card' },
      { label: 'Accent line', value: 'accent' },
    ],
  }),
  actionsLayout: new PropertyModel({
    order: 460,
    label: 'Buttons position',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Under the text', value: 'stacked' },
      { label: 'Beside the text (when wide)', value: 'inline' },
    ],
  }),
  icon: reusableProperties.icon(500),
  showIcon: new PropertyModel({
    order: 600,
    label: 'Show icon',
    type: 'checkbox',
    category: 'design',
  }),
};
