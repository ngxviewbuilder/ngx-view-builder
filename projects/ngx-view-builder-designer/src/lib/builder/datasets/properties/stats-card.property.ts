import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

export const statsCardProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  title: new PropertyModel({ order: 400, label: 'Title', type: 'text', category: 'general' }),
  valueText: new PropertyModel({ order: 500, label: 'Value', type: 'text', category: 'general' }),
  trendText: new PropertyModel({
    order: 600,
    label: 'Trend text',
    type: 'text',
    category: 'general',
  }),
  progressValue: new PropertyModel({
    order: 800,
    label: 'Goal value',
    type: 'text',
    category: 'general',
    section: 'goal',
    applyConditions: ['progressMax', 'progressText'],
  }),
  progressMax: new PropertyModel({
    order: 810,
    label: 'Goal target',
    type: 'text',
    category: 'general',
    section: 'goal',
    hiddenIf: '!progressValue || !progressValue.value',
  }),
  progressText: new PropertyModel({
    order: 820,
    label: 'Goal caption',
    type: 'text',
    category: 'general',
    section: 'goal',
    hiddenIf: '!progressValue || !progressValue.value',
  }),
  trendDirection: new PropertyModel({
    order: 700,
    label: 'Trend direction',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'Neutral', value: 'neutral' },
      { label: 'Up', value: 'up' },
      { label: 'Down', value: 'down' },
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
  iconExpression: new PropertyModel({
    order: 400,
    label: 'Icon expression',
    type: 'text',
    category: 'logic',
  }),
  trendDirectionExpression: new PropertyModel({
    order: 500,
    label: 'Trend direction expression',
    type: 'text',
    category: 'logic',
  }),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  icon: reusableProperties.icon(400),
  variantMode: new PropertyModel({
    order: 500,
    label: 'Variant mode',
    type: 'select',
    category: 'design',
    applyConditions: ['variant', 'variantRules', 'variantExpression'],
    choices: [
      { label: 'Static', value: 'static' },
      { label: 'Conditional', value: 'conditional' },
    ],
  }),
  variant: new PropertyModel({
    order: 600,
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
};
