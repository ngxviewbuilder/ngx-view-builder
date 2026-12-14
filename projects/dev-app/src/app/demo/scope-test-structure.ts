import { IStructure } from '@ngxviewbuilder/runtime';

const MOCK_API = 'http://localhost:4500';

/**
 * Regression sheet for row-scoped option data sources.
 *
 * Every `*Codes` select pulls its options from the mock ref-code API, keyed by the
 * classifier picked next to it. Inside `dp` / `dt` that classifier is per row, so
 * changing row 1 must leave row 2's options alone; `gCodes` sits outside any
 * repeater and is the global-scope control case.
 */
export const SCOPE_TEST_STRUCTURE: IStructure = {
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
        { columns: [{ elementRef: 'titleGlobal' }] },
        { columns: [{ elementRef: 'gClf' }, { elementRef: 'gCodes' }] },
        { columns: [{ elementRef: 'titlePanel' }] },
        {
          columns: [
            {
              elementRef: 'dp',
              rows: [{ columns: [{ elementRef: 'el2' }, { elementRef: 'el3' }] }],
            },
          ],
        },
        { columns: [{ elementRef: 'titleLang' }] },
        { columns: [{ elementRef: 'langCodes' }] },
        { columns: [{ elementRef: 'titleTable' }] },
        { columns: [{ elementRef: 'dt' }] },
      ],
    },
  ],
  elements: {
    page1: { name: 'page1', label: 'Scope test', type: 'page' },

    titleGlobal: {
      name: 'titleGlobal',
      label: '1. Global scope (outside any repeater)',
      type: 'pageTitle',
    },
    gClf: {
      name: 'gClf',
      label: 'gClf - classifier',
      type: 'select',
      options: [
        { label: 'SPR_CLSF_CODE_TYPE', value: 'SPR_CLSF_CODE_TYPE' },
        { label: 'SPR_FORM_STATUS', value: 'SPR_FORM_STATUS' },
        { label: 'SPR_COUNTRY', value: 'SPR_COUNTRY' },
      ],
    },
    gCodes: {
      name: 'gCodes',
      label: 'gCodes - options driven by gClf',
      type: 'select',
      dataSource: {
        name: 'globalRefCodes',
        useFor: 'option',
        optionValue: 'key',
        optionLabel: 'display',
        refreshOnChange: true,
      },
    },

    titlePanel: {
      name: 'titlePanel',
      label: '2. dynamicPanel scope - each row owns its classifier',
      type: 'pageTitle',
    },
    dp: {
      name: 'dp',
      label: 'dp',
      type: 'dynamicPanel',
      value: [{ el2: 'SPR_CLSF_CODE_TYPE' }, { el2: 'SPR_FORM_STATUS' }],
      template: {
        el2: {
          name: 'el2',
          label: 'el2 - classifier (per row)',
          type: 'select',
          options: [
            { label: 'SPR_CLSF_CODE_TYPE', value: 'SPR_CLSF_CODE_TYPE' },
            { label: 'SPR_FORM_STATUS', value: 'SPR_FORM_STATUS' },
            { label: 'SPR_COUNTRY', value: 'SPR_COUNTRY' },
          ],
        },
        el3: {
          name: 'el3',
          label: 'el3 - options driven by panel.el2',
          type: 'select',
          dataSource: {
            name: 'panelRefCodes',
            useFor: 'option',
            optionValue: 'key',
            optionLabel: 'display',
            params: [{ name: 'panel.el2', isPlainValue: false }],
            refreshOnChange: true,
          },
        },
      },
    },

    titleLang: {
      name: 'titleLang',
      label: '4. Active language in the form context',
      type: 'pageTitle',
    },
    langCodes: {
      name: 'langCodes',
      label: 'langCodes - /ref-codes/{__language}/SPR_FORM_STATUS',
      type: 'select',
      dataSource: {
        name: 'languageRefCodes',
        useFor: 'option',
        optionValue: 'key',
        optionLabel: 'display',
        refreshOnChange: true,
      },
    },
    titleTable: {
      name: 'titleTable',
      label: '3. dynamicTable scope - each row owns its classifier',
      type: 'pageTitle',
    },
    dt: {
      name: 'dt',
      label: 'dt',
      type: 'dynamicTable',
      value: [{ tClf: 'SPR_CLSF_CODE_TYPE' }, { tClf: 'SPR_FORM_STATUS' }],
      columns: [
        {
          name: 'tClf',
          label: 'tClf - classifier (per row)',
          type: 'select',
          options: [
            { label: 'SPR_CLSF_CODE_TYPE', value: 'SPR_CLSF_CODE_TYPE' },
            { label: 'SPR_FORM_STATUS', value: 'SPR_FORM_STATUS' },
            { label: 'SPR_COUNTRY', value: 'SPR_COUNTRY' },
          ],
          required: true,
        },
        {
          name: 'tCodes',
          label: 'tCodes - options driven by row.tClf',
          type: 'select',
          required: true,
          dataSource: {
            name: 'tableRefCodes',
            useFor: 'option',
            optionValue: 'key',
            optionLabel: 'display',
            params: [{ name: 'row.tClf', isPlainValue: false }],
            refreshOnChange: true,
          },
        },
      ],
    },
  },
  dataSources: [
    {
      name: 'globalRefCodes',
      title: 'Global ref codes',
      type: 'rest',
      params: {
        method: 'GET',
        url: `${MOCK_API}/api/common/ref-codes/en/{gClf}`,
      },
    },
    {
      name: 'panelRefCodes',
      title: 'Panel ref codes',
      type: 'rest',
      params: {
        method: 'GET',
        url: `${MOCK_API}/api/common/ref-codes/en/{panel.el2}`,
      },
    },
    {
      name: 'languageRefCodes',
      title: 'Language ref codes',
      type: 'rest',
      params: {
        method: 'GET',
        url: `${MOCK_API}/api/common/ref-codes/{__language}/SPR_FORM_STATUS`,
      },
    },
    {
      name: 'tableRefCodes',
      title: 'Table ref codes',
      type: 'rest',
      params: {
        method: 'GET',
        url: `${MOCK_API}/api/common/ref-codes/en/{row.tClf}`,
      },
    },
  ],
  localization: {
    defaultLanguage: 'en',
    languages: ['en'],
  },
} as unknown as IStructure;
