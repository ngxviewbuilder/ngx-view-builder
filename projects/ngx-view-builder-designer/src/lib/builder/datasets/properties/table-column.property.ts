import { reusableProperties } from './reusable-properties';
import { createTemplatesLibraryProperty } from '../../constants/templates-feature.constants';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/**
 * These are the properties of a single column, so there is no "Columns" tab here:
 * the column's own identity and value type belong in General, what it lets the user
 * do (sort, filter, edit, show in details) belongs in Behavior, and only the visual
 * settings stay in Design.
 */
export const tableColumnProperties: Record<string, PropertyModel> = {
  // ---------------------------------------------------------------------------
  // general
  // ---------------------------------------------------------------------------
  key: new PropertyModel({
    order: 100,
    label: 'Key',
    type: 'text',
    category: 'general',
    section: 'identity',
  }),
  label: new PropertyModel({
    order: 200,
    label: 'Label',
    type: 'text',
    category: 'general',
    section: 'identity',
  }),
  showHeaderLabel: new PropertyModel({
    order: 300,
    label: 'Show header label',
    type: 'checkbox',
    category: 'general',
    section: 'identity',
  }),
  mobileLabel: new PropertyModel({
    order: 400,
    label: 'Mobile label',
    type: 'text',
    category: 'general',
    section: 'identity',
  }),
  type: new PropertyModel({
    order: 500,
    label: 'Type',
    type: 'select',
    category: 'general',
    section: 'content',
    applyConditions: [
      'elementType',
      'elementLabel',
      'formatLocale',
      'dateFormatPattern',
      'dateIncludeSeconds',
      'numberMinFractionDigits',
      'numberMaxFractionDigits',
      'numberUseGrouping',
    ],
    // Beyond plain text and a hosted element, a column can format the raw value it
    // is bound to. Everything else the old per-type renderers did (boolean, html,
    // status badge, toggle, checkbox) is covered by picking the matching element,
    // with its own options, events and dataSource. The runtime still renders the
    // legacy types so older pages keep working.
    choices: [
      { label: 'text', value: 'text' },
      { label: 'Date', value: 'date' },
      { label: 'Date & time', value: 'dateTime' },
      { label: 'Number', value: 'number' },
      { label: 'Element (control)', value: 'element' },
    ],
  }),
  // Choices are filled in at render time from TableCellElementRegistryService,
  // so custom element types registered by the host show up here too.
  elementType: new PropertyModel({
    order: 600,
    label: 'Cell element',
    type: 'select',
    category: 'general',
    section: 'content',
    hiddenIf: "!type || type.value != 'element'",
    choices: [],
  }),
  elementLabel: new PropertyModel({
    order: 700,
    label: 'Cell element text',
    type: 'text',
    category: 'general',
    section: 'content',
    hiddenIf: "!type || type.value != 'element' || !elementType || !elementType.value",
  }),
  formatLocale: new PropertyModel({
    order: 800,
    label: 'Format locale',
    type: 'text',
    category: 'general',
    section: 'formatting',
    hiddenIf:
      "!type || (type.value != 'date' && type.value != 'dateTime' && type.value != 'number')",
    hint: 'e.g. lt-LT or en-US. Empty uses the view locale.',
  }),
  dateFormatPattern: new PropertyModel({
    order: 900,
    label: 'Date pattern',
    type: 'text',
    category: 'general',
    section: 'formatting',
    hiddenIf: "!type || (type.value != 'date' && type.value != 'dateTime')",
    hint: 'e.g. yyyy-MM-dd HH:mm:ss or yyyy/MM/dd hh:mm a. Empty uses the locale format.',
  }),
  dateIncludeSeconds: new PropertyModel({
    order: 1000,
    label: 'Show seconds',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',
    hiddenIf: "!type || type.value != 'dateTime'",
  }),
  numberMinFractionDigits: new PropertyModel({
    order: 1100,
    label: 'Min decimals',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf: "!type || type.value != 'number'",
  }),
  numberMaxFractionDigits: new PropertyModel({
    order: 1200,
    label: 'Max decimals',
    type: 'number',
    category: 'general',
    section: 'formatting',
    hiddenIf: "!type || type.value != 'number'",
  }),
  numberUseGrouping: new PropertyModel({
    order: 1300,
    label: 'Thousands separator',
    type: 'checkbox',
    category: 'general',
    section: 'formatting',
    hiddenIf: "!type || type.value != 'number'",
  }),

  // ---------------------------------------------------------------------------
  // behavior: what the column lets the user do
  // ---------------------------------------------------------------------------
  showInTable: new PropertyModel({
    order: 100,
    label: 'Show in table',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  sortable: new PropertyModel({
    order: 200,
    label: 'Sortable',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  showInDetails: new PropertyModel({
    order: 300,
    label: 'Show in details row',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
    applyConditions: ['detailLabel'],
  }),
  detailLabel: new PropertyModel({
    order: 400,
    label: 'Details label',
    type: 'text',
    category: 'behavior',
    section: 'features',
    hiddenIf: '!showInDetails || !showInDetails.value',
  }),
  filterControlType: new PropertyModel({
    order: 500,
    label: 'Detailed filter control',
    type: 'select',
    category: 'behavior',
    section: 'search',
    applyConditions: [
      'filterOptionsSourceType',
      'filterOptions',
      'filterOptionsPath',
      'filterOptionsJson',
      'filterOptionsDataSourceName',
      'filterOptionsDataSourceItemsPath',
      'filterOptionLabelKey',
      'filterOptionValueKey',
      'filterMultiValueDelimiter',
      'filterToggleTrueValue',
      'filterToggleFalseValue',
    ],
    choices: [
      { label: 'auto (by type)', value: 'auto' },
      { label: 'text', value: 'text' },
      { label: 'number', value: 'number' },
      { label: 'date', value: 'date' },
      { label: 'date time', value: 'dateTime' },
      { label: 'boolean', value: 'boolean' },
      { label: 'select', value: 'select' },
      { label: 'multi select', value: 'multiSelect' },
      { label: 'toggle button', value: 'toggle' },
    ],
  }),
  editable: new PropertyModel({
    order: 600,
    label: 'Editable',
    type: 'checkbox',
    category: 'behavior',
    section: 'inlineEdit',
    applyConditions: [
      'editorType',
      'editorPlaceholder',
      'editorOptions',
      'editorOptionLabelKey',
      'editorOptionValueKey',
    ],
  }),
  editorType: new PropertyModel({
    order: 700,
    label: 'Inline editor type',
    type: 'select',
    category: 'behavior',
    section: 'inlineEdit',
    hiddenIf: '!editable || !editable.value',
    choices: [
      { label: 'auto', value: 'auto' },
      { label: 'text', value: 'text' },
      { label: 'number', value: 'number' },
      { label: 'date', value: 'date' },
      { label: 'textarea', value: 'textarea' },
      { label: 'checkbox', value: 'checkbox' },
      { label: 'toggle', value: 'toggle' },
      { label: 'select', value: 'select' },
    ],
  }),
  editorPlaceholder: new PropertyModel({
    order: 800,
    label: 'Inline editor placeholder',
    type: 'text',
    category: 'behavior',
    section: 'inlineEdit',
    hiddenIf:
      "!editable || !editable.value || (editorType && (editorType.value == 'checkbox' || editorType.value == 'toggle' || editorType.value == 'select'))",
  }),

  // ---------------------------------------------------------------------------
  // dataSet: option lists behind the filter and the inline editor
  // ---------------------------------------------------------------------------
  filterOptionsSourceType: new PropertyModel({
    order: 100,
    label: 'Filter options source',
    type: 'select',
    category: 'dataSet',
    section: 'search',
    choices: [
      { label: 'Filter static options JSON', value: 'static' },
      { label: 'Filter options datasource', value: 'datasource' },
    ],
    applyConditions: [
      'filterOptions',
      'filterOptionsDataSourceName',
      'filterOptionsDataSourceItemsPath',
      'filterOptionLabelKey',
      'filterOptionValueKey',
    ],
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect')",
  }),
  filterOptions: new PropertyModel({
    order: 200,
    label: 'Filter static options JSON',
    type: 'options',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect') || (filterOptionsSourceType && filterOptionsSourceType.value == 'datasource')",
  }),
  filterOptionsDataSourceName: new PropertyModel({
    order: 300,
    label: 'Filter options datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect') || (!filterOptionsSourceType || filterOptionsSourceType.value != 'datasource')",
  }),
  filterOptionsDataSourceItemsPath: new PropertyModel({
    order: 400,
    label: 'Filter datasource items path',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect') || (!filterOptionsSourceType || filterOptionsSourceType.value != 'datasource')",
  }),
  filterOptionLabelKey: new PropertyModel({
    order: 500,
    label: 'Filter option label key',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect') || (!filterOptionsSourceType || filterOptionsSourceType.value != 'datasource')",
  }),
  filterOptionValueKey: new PropertyModel({
    order: 600,
    label: 'Filter option value key',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf:
      "!filterControlType || (filterControlType.value != 'select' && filterControlType.value != 'multiSelect') || (!filterOptionsSourceType || filterOptionsSourceType.value != 'datasource')",
  }),
  filterMultiValueDelimiter: new PropertyModel({
    order: 700,
    label: 'Filter multi delimiter',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf: "!filterControlType || filterControlType.value != 'multiSelect'",
  }),
  filterToggleTrueValue: new PropertyModel({
    order: 800,
    label: 'Toggle ON value',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf: "!filterControlType || filterControlType.value != 'toggle'",
  }),
  filterToggleFalseValue: new PropertyModel({
    order: 900,
    label: 'Toggle OFF value',
    type: 'text',
    category: 'dataSet',
    section: 'search',
    hiddenIf: "!filterControlType || filterControlType.value != 'toggle'",
  }),
  editorOptions: new PropertyModel({
    order: 1000,
    label: 'Inline select options',
    type: 'options',
    category: 'dataSet',
    section: 'inlineEdit',
    hiddenIf: "!editable || !editable.value || !editorType || editorType.value != 'select'",
  }),
  editorOptionLabelKey: new PropertyModel({
    order: 1100,
    label: 'Inline option label key',
    type: 'text',
    category: 'dataSet',
    section: 'inlineEdit',
    hiddenIf: "!editable || !editable.value || !editorType || editorType.value != 'select'",
  }),
  editorOptionValueKey: new PropertyModel({
    order: 1200,
    label: 'Inline option value key',
    type: 'text',
    category: 'dataSet',
    section: 'inlineEdit',
    hiddenIf: "!editable || !editable.value || !editorType || editorType.value != 'select'",
  }),
  filterOptionsPath: new PropertyModel({
    order: 1300,
    label: 'Filter options path/expression',
    type: 'text',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),
  filterOptionsJson: new PropertyModel({
    order: 1400,
    label: 'Filter static options JSON',
    type: 'textarea',
    category: 'dataSet',
    section: 'advanced',
    hiddenIf: 'true',
  }),

  // ---------------------------------------------------------------------------
  // logic
  // ---------------------------------------------------------------------------
  visibleIf: reusableProperties.visibleIf(100),
  controlEnabledIf: new PropertyModel({
    order: 200,
    label: 'Enabled if',
    type: 'text',
    category: 'logic',
    section: 'logicInteraction',
    hiddenIf: "type.value != 'toggleSwitch' && type.value != 'singleCheckbox'",
  }),
  controlActiveIf: new PropertyModel({
    order: 300,
    label: 'Checked if',
    type: 'text',
    category: 'logic',
    section: 'logicValue',
    hiddenIf: "type.value != 'toggleSwitch' && type.value != 'singleCheckbox'",
  }),

  // ---------------------------------------------------------------------------
  // events
  //
  // A column no longer declares its own action set: a column of type `element`
  // hosts a real control that brings its own events, and the other column types
  // are read-only values. Row-level actions stay on the table itself.
  // `cellActions*` remains supported by the runtime so pages saved before this
  // still render, it is simply not configurable anymore.
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // design
  // ---------------------------------------------------------------------------
  width: reusableProperties.width(100),
  align: new PropertyModel({
    order: 200,
    label: 'Align',
    type: 'select',
    category: 'design',
    section: 'layout',
    choices: [
      { label: 'left', value: 'left' },
      { label: 'center', value: 'center' },
      { label: 'right', value: 'right' },
    ],
  }),
  statusRules: new PropertyModel({
    order: 300,
    label: 'Status rules',
    type: 'tableStatusRules',
    category: 'design',
    section: 'appearance',
    applyConditions: ['statusShowIcon'],
    hiddenIf: "type.value != 'status'",
  }),
  statusShowIcon: new PropertyModel({
    order: 400,
    label: 'Show status icon',
    type: 'checkbox',
    category: 'design',
    section: 'appearance',
    hiddenIf: "type.value != 'status'",
  }),
  template: new PropertyModel({
    order: 500,
    label: 'Custom HTML template',
    type: 'text',
    category: 'design',
    section: 'templates',
  }),
  templateName: createTemplatesLibraryProperty({
    order: 600,
    label: 'Template ref (Templates tab)',
    type: 'templateName',
    category: 'design',
    section: 'templates',
  }),
};
