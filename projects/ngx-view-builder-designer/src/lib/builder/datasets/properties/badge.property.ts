import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const badgeProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  text: new PropertyModel({
    section: 'content',
    order: 400,
    label: 'Text',
    type: 'text',
    category: 'general',
  }),
  variantMode: new PropertyModel({
    order: 500,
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

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  variantRules: new PropertyModel({
    order: 200,
    label: 'Variant rules',
    type: 'variantRules',
    category: 'logic',
    section: 'logicValue',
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
    section: 'logicValue',
    hiddenIf: "variantMode && variantMode.value == 'conditional'",
  }),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
  variant: new PropertyModel({
    order: 600,
    label: 'Variant',
    type: 'select',
    category: 'design',
    section: 'appearance',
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
  size: new PropertyModel({
    order: 700,
    label: 'Size',
    type: 'select',
    category: 'design',
    section: 'appearance',
    choices: [
      { label: 'Small', value: 'sm' },
      { label: 'Medium', value: 'md' },
      { label: 'Large', value: 'lg' },
    ],
  }),
  showIcon: new PropertyModel({
    order: 800,
    label: 'Show icon',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  pill: new PropertyModel({
    order: 900,
    label: 'Pill',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
};
