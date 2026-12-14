import { reusableProperties } from './reusable-properties';
import { PropertyModel } from '@ngxviewbuilder/runtime';

/** The typing settings apply to both ways of searching: the search data source and the
 * older lazy mode, which reuses the option data source. */
const SEARCH_SETTINGS_HIDDEN_IF =
  '!((searchDataSourceName && searchDataSourceName.value) || (lazyLoad && lazyLoad.value))';

export const autocompleteProperties: Record<string, PropertyModel> = {
  // general
  type: reusableProperties.type(100),
  name: reusableProperties.name(200),
  label: reusableProperties.label(300),
  description: reusableProperties.description(400),
  placeholder: reusableProperties.placeholder(500),
  labelTooltip: reusableProperties.labelTooltip(600),
  forceSelection: new PropertyModel({
    order: 100,
    label: 'Force selection',
    type: 'checkbox',
    category: 'behavior',
    section: 'features',
  }),
  maxSuggestions: new PropertyModel({
    order: 200,
    label: 'Max suggestions',
    type: 'number',
    category: 'behavior',
    section: 'features',
  }),
  // restrictions
  required: reusableProperties.required(100),
  disabled: reusableProperties.disabled(200),
  readOnly: reusableProperties.readOnly(300),
  hidden: reusableProperties.hidden(400),
  inheritParentState: reusableProperties.inheritParentState(500),

  // validators
  requiredMessage: reusableProperties.requiredMessage(100),
  validators: reusableProperties.validators(200),

  // logic
  readonlyIf: reusableProperties.readonlyIf(100),
  visibleIf: reusableProperties.visibleIf(300),
  disableIf: reusableProperties.disableIf(400),

  //dataSource
  dataSource: reusableProperties.dataSource(100),

  //dataSet / search data source
  searchDataSourceName: new PropertyModel({
    order: 100,
    label: 'Search datasource',
    type: 'sourceName',
    category: 'dataSet',
    section: 'remoteSearch',
    applyConditions: [
      'searchItemsPath',
      'searchLabelKey',
      'searchValueKey',
      'searchResultLimit',
      'minSearchLength',
      'debounceMs',
      'queryContextKey',
      'lazyLoad',
    ],
  }),
  searchItemsPath: new PropertyModel({
    order: 200,
    label: 'Items path',
    type: 'text',
    category: 'dataSet',
    section: 'remoteSearch',
    hiddenIf: '!searchDataSourceName || !searchDataSourceName.value',
  }),
  searchLabelKey: new PropertyModel({
    order: 300,
    label: 'Label key',
    type: 'text',
    category: 'dataSet',
    section: 'remoteSearch',
    hiddenIf: '!searchDataSourceName || !searchDataSourceName.value',
  }),
  searchValueKey: new PropertyModel({
    order: 400,
    label: 'Value key',
    type: 'text',
    category: 'dataSet',
    section: 'remoteSearch',
    hiddenIf: '!searchDataSourceName || !searchDataSourceName.value',
  }),
  searchResultLimit: new PropertyModel({
    order: 500,
    label: 'Server result limit',
    type: 'number',
    category: 'dataSet',
    section: 'remoteSearch',
    hiddenIf: '!searchDataSourceName || !searchDataSourceName.value',
  }),
  minSearchLength: new PropertyModel({
    label: 'Min search length',
    type: 'number',
    category: 'dataSet',
    section: 'remoteSearch',
    order: 600,
    hiddenIf: SEARCH_SETTINGS_HIDDEN_IF,
  }),
  debounceMs: new PropertyModel({
    label: 'Debounce (ms)',
    type: 'number',
    category: 'dataSet',
    section: 'remoteSearch',
    order: 700,
    hiddenIf: SEARCH_SETTINGS_HIDDEN_IF,
  }),
  queryContextKey: new PropertyModel({
    label: 'Query context key',
    type: 'text',
    category: 'dataSet',
    section: 'remoteSearch',
    order: 800,
    hiddenIf: SEARCH_SETTINGS_HIDDEN_IF,
  }),

  //dataSet / legacy: lazy loading through the option data source
  lazyLoad: new PropertyModel({
    label: 'Lazy load',
    type: 'checkbox',
    category: 'dataSet',
    hiddenIf: 'searchDataSourceName && searchDataSourceName.value',
    applyConditions: ['minSearchLength', 'debounceMs', 'queryContextKey'],
  }),

  // events
  events: reusableProperties.events(100),

  // design
  width: reusableProperties.width(100),
  tabletWidth: reusableProperties.tabletWidth(200),
  mobileWidth: reusableProperties.mobileWidth(300),
  fitContent: reusableProperties.fitContent(400),
};
