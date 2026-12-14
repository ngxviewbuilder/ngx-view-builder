import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/**
 * The column list is the core of this element, so it sits in General next to the
 * naming instead of owning a tab of its own. A single field never justifies a
 * separate category.
 */
export const dynamicTable: Record<string, PropertyModel> = {
  // general
  name: reusableProperties.name(100),
  label: reusableProperties.label(200),
  description: reusableProperties.description(300),
  columns: new PropertyModel({
    order: 400,
    label: 'Columns',
    type: 'columnList',
    category: 'general',
    section: 'columns',
  }),

  // texts
  emptyMessage: reusableProperties.emptyMessage(100, { category: 'texts' }),
  addRowButtonText: new PropertyModel({
    order: 200,
    label: 'Add row button text',
    type: 'text',
    category: 'texts',
    section: 'content',
    hiddenIf: 'disallowAddRows && disallowAddRows.value',
  }),
  confirmDeleteTitle: new PropertyModel({
    order: 300,
    label: 'Delete confirm title',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteMessage: new PropertyModel({
    order: 400,
    label: 'Delete confirm message',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteConfirmLabel: new PropertyModel({
    order: 500,
    label: 'Delete confirm button text',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),
  confirmDeleteCancelLabel: new PropertyModel({
    order: 600,
    label: 'Delete cancel button text',
    type: 'text',
    category: 'texts',
    section: 'deletion',
    hiddenIf:
      '!confirmRowDeletion || !confirmRowDeletion.value || (disallowDeleteRows && disallowDeleteRows.value)',
  }),

  // dataSet
  dataSource: reusableProperties.dataSource(100),
  itemsPath: reusableProperties.itemsPath(200),

  // restrictions
  required: reusableProperties.required(100),
  hidden: reusableProperties.hidden(200),
  inheritParentState: reusableProperties.inheritParentState(300),
  disallowAddRows: new PropertyModel({
    order: 400,
    label: 'Disallow adding rows',
    type: 'checkbox',
    category: 'restrictions',
    section: 'limits',
    applyConditions: ['maxRows', 'addRowButtonText'],
  }),
  maxRows: new PropertyModel({
    order: 500,
    label: 'Max rows',
    type: 'number',
    category: 'restrictions',
    section: 'limits',
    hiddenIf: 'disallowAddRows && disallowAddRows.value',
  }),
  disallowDeleteRows: new PropertyModel({
    order: 600,
    label: 'Disallow deleting rows',
    type: 'checkbox',
    category: 'restrictions',
    section: 'deletion',
    applyConditions: [
      'confirmRowDeletion',
      'confirmDeleteTitle',
      'confirmDeleteMessage',
      'confirmDeleteConfirmLabel',
      'confirmDeleteCancelLabel',
    ],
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

  // validators
  requiredMessage: reusableProperties.requiredMessage(100),

  // logic
  visibleIf: reusableProperties.visibleIf(100),
  hideRowIf: new PropertyModel({
    order: 200,
    label: 'Hide row if',
    type: 'text',
    category: 'logic',
    section: 'logicVisibility',
  }),
  expression: reusableProperties.expression(300),
  disallowAddRowsIf: new PropertyModel({
    order: 400,
    label: 'Disallow adding rows if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
  }),
  disallowDeleteRowsIf: new PropertyModel({
    order: 410,
    label: 'Disallow deleting rows if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
  }),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
};
