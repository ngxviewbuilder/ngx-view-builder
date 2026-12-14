import { IStructure } from '@ngxviewbuilder/runtime';

/**
 * Regression sheet for the search data source autocomplete.
 *
 * Both autocompletes query `/api/demo/cities` (demo-data.interceptor.ts), which answers
 * at most 20 records and logs every call as `[demo-api] cities ...`. A short prefix hits
 * the limit and keeps calling; once an answer comes back with fewer than 20 records,
 * typing further must not produce another log line.
 */
export const FEATURE_TEST_STRUCTURE: IStructure = {
  schemaVersion: 1,
  settings: {
    width: '1182px',
    widthUnit: 'px',
    language: 'en',
  },
  pages: [
    {
      name: 'page1',
      rows: [
        { columns: [{ elementRef: 'titleAutocomplete' }] },
        { columns: [{ elementRef: 'cityObject' }, { elementRef: 'cityId' }] },
        { columns: [{ elementRef: 'titleObject' }] },
        {
          columns: [
            {
              elementRef: 'address',
              rows: [
                { columns: [{ elementRef: 'city' }, { elementRef: 'street' }] },
                {
                  columns: [
                    {
                      elementRef: 'addressDetails',
                      rows: [{ columns: [{ elementRef: 'zip' }, { elementRef: 'addressCity' }] }],
                    },
                  ],
                },
                {
                  columns: [
                    {
                      elementRef: 'geo',
                      rows: [{ columns: [{ elementRef: 'lat' }, { elementRef: 'lng' }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
        { columns: [{ elementRef: 'cityEcho' }] },
        { columns: [{ elementRef: 'titleTable' }] },
        { columns: [{ elementRef: 'tableClient' }] },
        { columns: [{ elementRef: 'tableLazy' }] },
      ],
    },
  ],
  elements: {
    page1: { name: 'page1', label: 'Feature test', type: 'page' },

    titleAutocomplete: {
      name: 'titleAutocomplete',
      label: 'Autocomplete with a search data source',
      type: 'pageTitle',
    },
    cityObject: {
      name: 'cityObject',
      label: 'City (whole object)',
      type: 'autocomplete',
      searchDataSourceName: 'citySearch',
      searchLabelKey: 'name',
      searchResultLimit: 20,
      minSearchLength: 1,
      forceSelection: true,
    },
    cityId: {
      name: 'cityId',
      label: 'City (id, country label, 300 ms)',
      type: 'autocomplete',
      searchDataSourceName: 'citySearch',
      searchItemsPath: 'data.items',
      searchLabelKey: 'country.name',
      searchValueKey: 'id',
      searchResultLimit: 20,
      minSearchLength: 2,
      debounceMs: 300,
    },
    titleObject: {
      name: 'titleObject',
      label: 'Object panel: every value below lands in data.address',
      type: 'pageTitle',
    },
    address: { name: 'address', label: 'Address (object panel)', type: 'objectPanel' },
    city: { name: 'city', label: 'City', type: 'text', required: true },
    street: { name: 'street', label: 'Street', type: 'text' },
    addressDetails: { name: 'addressDetails', label: 'Plain panel inside', type: 'panel' },
    zip: { name: 'zip', label: 'Zip', type: 'number' },
    addressCity: {
      name: 'addressCity',
      label: 'City lookup (autocomplete inside the object)',
      type: 'autocomplete',
      searchDataSourceName: 'citySearch',
      searchLabelKey: 'name',
      searchValueKey: 'id',
      searchResultLimit: 20,
      minSearchLength: 1,
    },
    geo: { name: 'geo', label: 'Geo (nested object panel)', type: 'objectPanel' },
    lat: { name: 'lat', label: 'Lat', type: 'number' },
    lng: { name: 'lng', label: 'Lng', type: 'number' },
    cityEcho: {
      name: 'cityEcho',
      label: 'Outside the object: expression {address.city}',
      type: 'text',
      readOnly: true,
      expression: '{address.city}',
    },
    titleTable: {
      name: 'titleTable',
      label: 'Quick search runs on the search button or Enter, not while typing',
      type: 'pageTitle',
    },
    tableClient: {
      name: 'tableClient',
      label: 'Client side rows',
      type: 'table',
      dataSource: { name: 'localRows', useFor: 'value' },
      paginator: false,
      columnsConfig: [
        { key: 'id', label: 'ID', type: 'text' },
        { key: 'title', label: 'Title', type: 'text' },
      ],
    },
    tableLazy: {
      name: 'tableLazy',
      label: 'Lazy rows (each request logs [demo-api] table-post)',
      type: 'table',
      lazyLoad: true,
      dataSource: { name: 'tableRows', useFor: 'value' },
      tableItemsPath: 'items',
      tableTotalPath: 'total',
      pageSize: 5,
      columnsConfig: [
        { key: 'nr', label: 'Nr', type: 'text' },
        { key: 'requester', label: 'Requester', type: 'text' },
        { key: 'status', label: 'Status', type: 'text' },
      ],
    },
  },
  dataSources: [
    {
      name: 'localRows',
      title: 'Local rows',
      type: 'local',
      params: {
        localMode: 'json',
        dataJson: JSON.stringify([
          { id: 1, title: 'Alpha report' },
          { id: 2, title: 'Beta invoice' },
          { id: 3, title: 'Gamma report' },
          { id: 4, title: 'Delta contract' },
        ]),
      },
    },
    {
      name: 'tableRows',
      title: 'Table rows',
      type: 'rest',
      params: { method: 'POST', url: '/api/demo/table-post' },
    },
    {
      name: 'citySearch',
      title: 'City search',
      type: 'rest',
      params: {
        method: 'GET',
        url: '/api/demo/cities?q={query}&limit={limit}',
      },
    },
  ],
} as unknown as IStructure;
