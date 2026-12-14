import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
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

/** The section settings only matter once the panel is a page section. */
const SECTION_OFF = '!sectionMode || !sectionMode.value';

export const panelProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  labelTooltip: reusableProperties.labelTooltip(500),

  // restrictions
  disabled: reusableProperties.disabled(100),
  readOnly: reusableProperties.readOnly(200),
  hidden: reusableProperties.hidden(300),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  visibleIf: reusableProperties.visibleIf(200),
  disableIf: reusableProperties.disableIf(300),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),

  maxHeight: new PropertyModel({
    order: 500,
    label: 'Max height',
    type: 'size',
    category: 'design',
    section: 'sizing',
  }),
  panelPadding: reusableProperties.panelPadding(600),
  mobilePadding: reusableProperties.mobilePadding(700),
  panelRadius: reusableProperties.panelRadius(800),
  panelShadow: reusableProperties.panelShadow(900),
  showBorder: new PropertyModel({
    order: 1000,
    label: 'Show border',
    type: 'checkbox',
    category: 'design',
    section: 'surface',
  }),
  panelBorderWidth: new PropertyModel({
    order: 1100,
    label: 'Border width',
    type: 'size',
    category: 'design',
    section: 'surface',
    hiddenIf: '!showBorder || !showBorder.value',
  }),
  panelBorderColor: new PropertyModel({
    order: 1200,
    label: 'Border color',
    type: 'color',
    category: 'design',
    section: 'surface',
    hiddenIf: '!showBorder || !showBorder.value',
  }),
  panelBackgroundColor: reusableProperties.panelBackgroundColor(1300),

  // page section: a full width band for web pages (works best with the canvas render mode)
  sectionMode: new PropertyModel({
    order: 100,
    label: 'Use as page section',
    hint: 'Full width band with its own background, content centred at a readable width. Build web pages from sections, best with the Canvas render mode.',
    type: 'checkbox',
    category: 'design',
    section: 'pageSection',
  }),
  sectionTheme: new PropertyModel({
    order: 200,
    label: 'Section colours',
    type: 'select',
    category: 'design',
    section: 'pageSection',
    hiddenIf: SECTION_OFF,
    choices: [
      { label: 'Light', value: 'light' },
      { label: 'Dark (light text)', value: 'dark' },
    ],
  }),
  sectionContentWidth: new PropertyModel({
    order: 300,
    label: 'Content width',
    hint: 'Maximum width of the content inside the band. Default 1120px.',
    type: 'size',
    category: 'design',
    section: 'pageSection',
    hiddenIf: SECTION_OFF,
  }),
  sectionPaddingY: new PropertyModel({
    order: 400,
    label: 'Space above and below',
    hint: 'Default grows with the screen: 48px on phones up to 96px on wide screens.',
    type: 'size',
    category: 'design',
    section: 'pageSection',
    hiddenIf: SECTION_OFF,
  }),
  sectionMinHeight: new PropertyModel({
    order: 500,
    label: 'Minimum height',
    hint: 'For a hero band, e.g. 480px or 80vh.',
    type: 'size',
    category: 'design',
    section: 'pageSection',
    hiddenIf: SECTION_OFF,
  }),
  sectionVerticalAlign: new PropertyModel({
    order: 600,
    label: 'Vertical position',
    type: 'select',
    category: 'design',
    section: 'pageSection',
    hiddenIf: `${SECTION_OFF} || !sectionMinHeight || !sectionMinHeight.value`,
    choices: [
      { label: 'Top', value: 'start' },
      { label: 'Middle', value: 'center' },
      { label: 'Bottom', value: 'end' },
    ],
  }),
  backgroundImage: new PropertyModel({
    order: 700,
    label: 'Background image',
    type: 'file',
    category: 'design',
    section: 'pageSection',
    hiddenIf: SECTION_OFF,
  }),
  backgroundOverlayColor: new PropertyModel({
    order: 800,
    label: 'Image overlay',
    hint: 'A colour over the image keeps text readable, e.g. rgba(0, 0, 0, 0.45).',
    type: 'color',
    category: 'design',
    section: 'pageSection',
    hiddenIf: `${SECTION_OFF} || !backgroundImage || !backgroundImage.value`,
  }),
  titleUnderline: new PropertyModel({
    order: 1400,
    label: 'Title underline',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
  }),
  titleUnderlineColor: new PropertyModel({
    order: 1500,
    label: 'Title underline color',
    type: 'color',
    category: 'design',
    section: 'appearance',
    hiddenIf: '!titleUnderline || !titleUnderline.value',
  }),
  titleUnderlineWidth: new PropertyModel({
    order: 1600,
    label: 'Title underline width',
    type: 'select',
    category: 'design',
    section: 'appearance',
    hiddenIf: '!titleUnderline || !titleUnderline.value',
    choices: [
      { label: '1 px', value: 1 },
      { label: '2 px', value: 2 },
      { label: '3 px', value: 3 },
    ],
  }),
  contentJustify: new PropertyModel({
    order: 1700,
    label: 'Content justify',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: justifyChoices,
  }),
  contentAlign: new PropertyModel({
    order: 1800,
    label: 'Content align',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: alignChoices,
  }),
  contentGap: new PropertyModel({
    order: 1900,
    label: 'Content gap',
    type: 'size',
    category: 'design',
    section: 'contentLayout',
  }),

  headerTemplateName: createTemplatesLibraryProperty({
    order: 2000,
    label: 'Header template ref',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  headerTemplate: new PropertyModel({
    order: 2100,
    label: 'Header template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
  }),
};
