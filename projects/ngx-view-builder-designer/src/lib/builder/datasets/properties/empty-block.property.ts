import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

const justifyChoices = [
  { label: 'Start', value: 'flex-start' },
  { label: 'Center', value: 'center' },
  { label: 'End', value: 'flex-end' },
  { label: 'Space between', value: 'space-between' },
  { label: 'Space around', value: 'space-around' },
  { label: 'Space evenly', value: 'space-evenly' },
];

const alignChoices = [
  { label: 'Start', value: 'flex-start' },
  { label: 'Center', value: 'center' },
  { label: 'End', value: 'flex-end' },
  { label: 'Stretch', value: 'stretch' },
];

const wrapChoices = [
  { label: 'No wrap', value: 'nowrap' },
  { label: 'Wrap', value: 'wrap' },
  { label: 'Wrap reverse', value: 'wrap-reverse' },
];

const overflowChoices = [
  { label: 'Visible', value: 'visible' },
  { label: 'Auto', value: 'auto' },
  { label: 'Hidden', value: 'hidden' },
  { label: 'Scroll', value: 'scroll' },
  { label: 'Clip', value: 'clip' },
];

const borderStyleChoices = [
  { label: 'Solid', value: 'solid' },
  { label: 'Dashed', value: 'dashed' },
  { label: 'Dotted', value: 'dotted' },
  { label: 'Double', value: 'double' },
];

const backgroundSizeChoices = [
  { label: 'Cover', value: 'cover' },
  { label: 'Contain', value: 'contain' },
  { label: 'Auto', value: 'auto' },
  { label: 'Fill', value: '100% 100%' },
];

const backgroundRepeatChoices = [
  { label: 'No repeat', value: 'no-repeat' },
  { label: 'Repeat', value: 'repeat' },
  { label: 'Repeat X', value: 'repeat-x' },
  { label: 'Repeat Y', value: 'repeat-y' },
];

const blendModeChoices = [
  { label: 'Normal', value: 'normal' },
  { label: 'Multiply', value: 'multiply' },
  { label: 'Screen', value: 'screen' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Darken', value: 'darken' },
  { label: 'Lighten', value: 'lighten' },
];

export const emptyBlockProperties: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  description: reusableProperties.description(200),
  blockType: new PropertyModel({
    order: 300,
    label: 'Block type',
    type: 'select',
    category: 'general',
    choices: [
      { label: 'Layout', value: 'layout' },
      { label: 'Form', value: 'form' },
    ],
  }),

  // restrictions
  hidden: reusableProperties.hidden(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  minHeight: new PropertyModel({
    section: 'sizing',
    order: 400,
    label: 'Min height',
    type: 'size',
    category: 'design',
  }),
  height: new PropertyModel({
    section: 'sizing',
    order: 500,
    label: 'Height',
    type: 'size',
    category: 'design',
  }),
  maxHeight: new PropertyModel({
    section: 'sizing',
    order: 600,
    label: 'Max height',
    type: 'size',
    category: 'design',
  }),
  overflow: new PropertyModel({
    order: 700,
    label: 'Overflow',
    type: 'select',
    category: 'design',
    section: 'sizing',
    choices: overflowChoices,
  }),
  panelPadding: reusableProperties.panelPadding(800),
  mobilePadding: reusableProperties.mobilePadding(900),
  panelRadius: reusableProperties.panelRadius(1000),
  panelShadow: reusableProperties.panelShadow(1100),
  panelBorderWidth: new PropertyModel({
    order: 1200,
    label: 'Border width',
    type: 'size',
    category: 'design',
    section: 'surface',
    applyConditions: ['panelBorderStyle', 'panelBorderColor'],
  }),
  panelBorderStyle: new PropertyModel({
    order: 1300,
    label: 'Border style',
    type: 'select',
    category: 'design',
    section: 'surface',
    choices: borderStyleChoices,
  }),
  panelBorderColor: reusableProperties.panelBorderColor(1400),
  panelBackgroundColor: reusableProperties.panelBackgroundColor(1500),
  backgroundImage: new PropertyModel({
    order: 1600,
    label: 'Background image',
    type: 'file',
    category: 'design',
    section: 'background',
    applyConditions: [
      'backgroundPosition',
      'backgroundSize',
      'backgroundRepeat',
      'backgroundOverlayColor',
      'backgroundBlendMode',
    ],
  }),
  backgroundPosition: new PropertyModel({
    order: 1700,
    label: 'Background position',
    type: 'text',
    category: 'design',
    section: 'background',
    hiddenIf: '!backgroundImage || !backgroundImage.value',
  }),
  backgroundSize: new PropertyModel({
    order: 1800,
    label: 'Background size',
    type: 'select',
    category: 'design',
    section: 'background',
    hiddenIf: '!backgroundImage || !backgroundImage.value',
    choices: backgroundSizeChoices,
  }),
  backgroundRepeat: new PropertyModel({
    order: 1900,
    label: 'Background repeat',
    type: 'select',
    category: 'design',
    section: 'background',
    hiddenIf: '!backgroundImage || !backgroundImage.value',
    choices: backgroundRepeatChoices,
  }),
  backgroundOverlayColor: new PropertyModel({
    order: 2000,
    label: 'Background overlay color',
    type: 'color',
    category: 'design',
    section: 'background',
    hiddenIf: '!backgroundImage || !backgroundImage.value',
  }),
  backgroundBlendMode: new PropertyModel({
    order: 2100,
    label: 'Background blend mode',
    type: 'select',
    category: 'design',
    section: 'background',
    hiddenIf: '!backgroundImage || !backgroundImage.value',
    choices: blendModeChoices,
  }),
  opacity: new PropertyModel({
    section: 'background',
    order: 2200,
    label: 'Opacity',
    type: 'number',
    category: 'design',
  }),
  backdropFilter: new PropertyModel({
    order: 2300,
    label: 'Backdrop filter',
    type: 'text',
    category: 'design',
    section: 'background',
  }),
  contentDisplay: new PropertyModel({
    order: 2400,
    label: 'Display',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    applyConditions: [
      'flexDirection',
      'contentWrap',
      'contentJustify',
      'contentAlign',
      'contentAlignContent',
      'contentGap',
      'contentRowGap',
      'contentColumnGap',
      'gridTemplateColumns',
      'gridTemplateRows',
      'gridAutoRows',
    ],
    choices: [
      { label: 'Flex', value: 'flex' },
      { label: 'Grid', value: 'grid' },
    ],
  }),
  flexDirection: new PropertyModel({
    order: 2500,
    label: 'Flex direction',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    hiddenIf: "contentDisplay.value == 'grid'",
    choices: [
      { label: 'Row', value: 'row' },
      { label: 'Column', value: 'column' },
    ],
  }),
  contentWrap: new PropertyModel({
    order: 2600,
    label: 'Content wrap',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    hiddenIf: "contentDisplay.value == 'grid'",
    choices: wrapChoices,
  }),
  contentJustify: new PropertyModel({
    order: 2700,
    label: 'Content justify',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: justifyChoices,
  }),
  contentAlign: new PropertyModel({
    order: 2800,
    label: 'Content align',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: alignChoices,
  }),
  contentAlignContent: new PropertyModel({
    order: 2900,
    label: 'Content align content',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: alignChoices,
  }),
  contentGap: new PropertyModel({
    section: 'contentLayout',
    order: 3000,
    label: 'Content gap',
    type: 'size',
    category: 'design',
  }),
  contentRowGap: new PropertyModel({
    order: 3100,
    label: 'Content row gap',
    type: 'size',
    category: 'design',
    section: 'contentLayout',
  }),
  contentColumnGap: new PropertyModel({
    order: 3200,
    label: 'Content column gap',
    type: 'size',
    category: 'design',
    section: 'contentLayout',
  }),
  gridTemplateColumns: new PropertyModel({
    order: 3300,
    label: 'Grid columns',
    type: 'text',
    category: 'design',
    section: 'contentLayout',
    hiddenIf: "contentDisplay.value != 'grid'",
  }),
  gridTemplateRows: new PropertyModel({
    order: 3400,
    label: 'Grid rows',
    type: 'text',
    category: 'design',
    section: 'contentLayout',
    hiddenIf: "contentDisplay.value != 'grid'",
  }),
  gridAutoRows: new PropertyModel({
    order: 3500,
    label: 'Grid auto rows',
    type: 'text',
    category: 'design',
    section: 'contentLayout',
    hiddenIf: "contentDisplay.value != 'grid'",
  }),
};
