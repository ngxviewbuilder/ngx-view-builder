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

export const dynamicPanelProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  labelTooltip: reusableProperties.labelTooltip(500),

  hideHeader: new PropertyModel({
    order: 600,
    label: 'Hide header',
    type: 'checkbox',
    category: 'general',
    section: 'features',
  }),

  showQuickSearch: new PropertyModel({
    order: 700,
    label: 'Show quick search',
    type: 'checkbox',
    category: 'general',
    section: 'features',
    applyConditions: ['quickSearchPlaceholder'],
  }),

  addRowButtonText: new PropertyModel({
    order: 200,
    label: 'Add row button text',
    type: 'text',
    category: 'texts',
    section: 'content',
    hiddenIf: 'disallowAddRows && disallowAddRows.value',
  }),
  removeRowButtonText: new PropertyModel({
    order: 300,
    label: 'Remove row button text',
    type: 'text',
    category: 'texts',
    section: 'content',
    hiddenIf: 'disallowDeleteRows && disallowDeleteRows.value',
  }),
  emptyMessage: reusableProperties.emptyMessage(100, { category: 'texts', section: 'content' }),
  quickSearchPlaceholder: new PropertyModel({
    order: 400,
    label: 'Quick search placeholder',
    type: 'text',
    category: 'texts',
    section: 'content',
    hiddenIf: '!showQuickSearch || !showQuickSearch.value',
  }),
  noMatchesMessage: new PropertyModel({
    order: 500,
    label: 'No matches text',
    type: 'text',
    category: 'texts',
    section: 'content',
  }),

  // restrictions
  disabled: reusableProperties.disabled(100),
  readOnly: reusableProperties.readOnly(200),
  hidden: reusableProperties.hidden(300),
  disallowAddRows: new PropertyModel({
    order: 400,
    label: 'Disallow adding rows',
    type: 'checkbox',
    category: 'restrictions',
    section: 'limits',
    applyConditions: ['maxRows', 'addRowButtonText'],
  }),
  disallowDeleteRows: new PropertyModel({
    order: 600,
    label: 'Disallow deleting rows',
    type: 'checkbox',
    category: 'restrictions',
    section: 'deletion',
    applyConditions: [
      'removeRowButtonText',
      'confirmRowDeletion',
      'confirmDeleteTitle',
      'confirmDeleteMessage',
      'confirmDeleteConfirmLabel',
      'confirmDeleteCancelLabel',
    ],
  }),
  maxRows: new PropertyModel({
    order: 500,
    label: 'Max rows',
    type: 'number',
    category: 'restrictions',
    section: 'limits',
    hiddenIf: 'disallowAddRows && disallowAddRows.value',
  }),

  confirmRowDeletion: new PropertyModel({
    order: 700,
    label: 'Confirm row deletion',
    type: 'checkbox',
    category: 'restrictions',
    section: 'deletion',
    hiddenIf: 'disallowDeleteRows && disallowDeleteRows.value',
    applyConditions: [
      'confirmDeleteTitle',
      'confirmDeleteMessage',
      'confirmDeleteConfirmLabel',
      'confirmDeleteCancelLabel',
    ],
  }),
  confirmDeleteTitle: new PropertyModel({
    order: 400,
    label: 'Delete confirm title',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteMessage: new PropertyModel({
    order: 500,
    label: 'Delete confirm message',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteConfirmLabel: new PropertyModel({
    order: 600,
    label: 'Delete confirm button text',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteCancelLabel: new PropertyModel({
    order: 700,
    label: 'Delete cancel button text',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),

  //dataSource
  dataSource: reusableProperties.dataSource(),
  //itemsPath: reusableProperties.itemsPath(),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  visibleIf: reusableProperties.visibleIf(200),
  disableIf: reusableProperties.disableIf(300),
  resetChildrenOnHide: reusableProperties.resetChildrenOnHide(400),
  itemsFilter: new PropertyModel({
    order: 440,
    label: 'Show rows if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
  }),
  disallowAddRowsIf: new PropertyModel({
    order: 450,
    label: 'Disallow adding rows if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
  }),
  disallowDeleteRowsIf: new PropertyModel({
    order: 460,
    label: 'Disallow deleting rows if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
  }),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
  panelPadding: reusableProperties.panelPadding(500),
  mobilePadding: reusableProperties.mobilePadding(600),
  panelRadius: reusableProperties.panelRadius(700),
  panelShadow: reusableProperties.panelShadow(800),
  panelBorderWidth: reusableProperties.panelBorderWidth(900),
  panelBorderColor: reusableProperties.panelBorderColor(1000),
  panelBackgroundColor: reusableProperties.panelBackgroundColor(1100),
  contentJustify: new PropertyModel({
    order: 1200,
    label: 'Content justify',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: justifyChoices,
  }),
  contentAlign: new PropertyModel({
    order: 1300,
    label: 'Content align',
    type: 'select',
    category: 'design',
    section: 'contentLayout',
    choices: alignChoices,
  }),
  contentGap: new PropertyModel({
    order: 1400,
    label: 'Content gap',
    type: 'size',
    category: 'design',
    section: 'contentLayout',
  }),
  headerTemplateName: createTemplatesLibraryProperty({
    order: 1500,
    label: 'Header template ref',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
  headerTemplate: new PropertyModel({
    order: 1600,
    label: 'Header template (HTML)',
    type: 'textarea',
    category: 'design',
    section: 'templates',
  }),
};
