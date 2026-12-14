import { IStructure } from '@ngxviewbuilder/runtime';

/**
 * Live regression sheet for the conditional-logic keys.
 *
 * The expression sheet next door covers what an expression *computes*; this one
 * covers what an expression *applies to the element*: visibleIf, requireIf,
 * disableIf, readonlyIf, resetIf and value `expression` - on their own and, more
 * importantly, several of them on the same element, which is where a single
 * evaluation pass has to survive the structure being refreshed between keys.
 *
 * Everything is driven by `n1`. Type a number in it and every row below states in
 * its own label what it must look like for that number.
 */
export const LOGIC_TEST_STRUCTURE: IStructure = {
  schemaVersion: 1,
  settings: {
    width: '1100',
    language: 'en',
    renderMode: 'page',
  } as IStructure['settings'],
  pages: [
    {
      name: 'pageLogic',
      rows: [
        { columns: [{ elementRef: 'n1' }, { elementRef: 'n2' }] },
        { columns: [{ elementRef: 'sectionSingle' }] },
        { columns: [{ elementRef: 'onlyVisible' }, { elementRef: 'onlyRequire' }] },
        { columns: [{ elementRef: 'onlyDisable' }, { elementRef: 'onlyReadonly' }] },
        { columns: [{ elementRef: 'onlyExpression' }, { elementRef: 'onlyReset' }] },
        { columns: [{ elementRef: 'sectionCombo' }] },
        { columns: [{ elementRef: 'comboVisibleRequire' }, { elementRef: 'comboDisableRequire' }] },
        { columns: [{ elementRef: 'comboReadonlyVisible' }, { elementRef: 'comboAll' }] },
        { columns: [{ elementRef: 'comboResetRequire' }] },
        { columns: [{ elementRef: 'sectionChain' }] },
        { columns: [{ elementRef: 'chainA' }, { elementRef: 'chainB' }] },
        { columns: [{ elementRef: 'sectionRepeaters' }] },
        {
          columns: [
            {
              elementRef: 'dp',
              rows: [
                {
                  columns: [
                    { elementRef: 'dpDriver' },
                    { elementRef: 'dpDep' },
                    { elementRef: 'dpCalc' },
                  ],
                },
              ],
            },
          ],
        },
        { columns: [{ elementRef: 'dt' }] },
        { columns: [{ elementRef: 'sectionNested' }] },
        {
          columns: [
            {
              elementRef: 'np',
              rows: [
                { columns: [{ elementRef: 'npDriver' }] },
                {
                  columns: [
                    {
                      elementRef: 'npInner',
                      rows: [
                        { columns: [{ elementRef: 'inDriver' }, { elementRef: 'inDep' }] },
                      ],
                    },
                  ],
                },
                { columns: [{ elementRef: 'npTable' }] },
              ],
            },
          ],
        },
      ],
    },
  ],
  elements: {
    pageLogic: {
      name: 'pageLogic',
      label: 'Conditional logic test sheet',
      type: 'page',
    },
    n1: {
      name: 'n1',
      label: 'n1 - driver, type 11 then 0 and watch every row below',
      type: 'number',
    },

    // The exact reported case: visibleIf + requireIf + expression on one element.
    n2: {
      name: 'n2',
      label: 'n2 - visible+required+15 while n1 > 10',
      type: 'number',
      hidden: false,
      visibleIf: '{n1} > 10',
      requireIf: '{n1} > 10',
      expression: '{n1} > 10 ? 15 : 5',
    },

    // -----------------------------------------------------------------------
    // One key at a time
    // -----------------------------------------------------------------------
    sectionSingle: {
      name: 'sectionSingle',
      label: '1. One logic key per element',
      type: 'pageTitle',
    },
    onlyVisible: {
      name: 'onlyVisible',
      label: 'onlyVisible - rendered only while n1 > 10',
      type: 'text',
      visibleIf: '{n1} > 10',
    },
    onlyRequire: {
      name: 'onlyRequire',
      label: 'onlyRequire - required only while n1 > 10',
      type: 'text',
      requireIf: '{n1} > 10',
    },
    onlyDisable: {
      name: 'onlyDisable',
      label: 'onlyDisable - disabled only while n1 > 10',
      type: 'text',
      disableIf: '{n1} > 10',
    },
    onlyReadonly: {
      name: 'onlyReadonly',
      label: 'onlyReadonly - readonly only while n1 > 10',
      type: 'text',
      readonlyIf: '{n1} > 10',
    },
    onlyExpression: {
      name: 'onlyExpression',
      label: 'onlyExpression - 15 while n1 > 10, otherwise 5',
      type: 'number',
      expression: '{n1} > 10 ? 15 : 5',
    },
    onlyReset: {
      name: 'onlyReset',
      label: 'onlyReset - type something, it clears once n1 > 10',
      type: 'text',
      resetIf: '{n1} > 10',
    },

    // -----------------------------------------------------------------------
    // Several keys on the same element
    // -----------------------------------------------------------------------
    sectionCombo: {
      name: 'sectionCombo',
      label: '2. Several logic keys on the same element',
      type: 'pageTitle',
    },
    comboVisibleRequire: {
      name: 'comboVisibleRequire',
      label: 'comboVisibleRequire - visible and required together while n1 > 10',
      type: 'text',
      visibleIf: '{n1} > 10',
      requireIf: '{n1} > 10',
    },
    comboDisableRequire: {
      name: 'comboDisableRequire',
      label: 'comboDisableRequire - disabled and required together while n1 > 10',
      type: 'text',
      disableIf: '{n1} > 10',
      requireIf: '{n1} > 10',
    },
    comboReadonlyVisible: {
      name: 'comboReadonlyVisible',
      label: 'comboReadonlyVisible - visible and readonly together while n1 > 10',
      type: 'text',
      visibleIf: '{n1} > 10',
      readonlyIf: '{n1} > 10',
    },
    comboAll: {
      name: 'comboAll',
      label: 'comboAll - visible+required+readonly+disabled+42 while n1 > 10',
      type: 'number',
      visibleIf: '{n1} > 10',
      requireIf: '{n1} > 10',
      readonlyIf: '{n1} > 10',
      disableIf: '{n1} > 10',
      expression: '{n1} > 10 ? 42 : 7',
    },
    comboResetRequire: {
      name: 'comboResetRequire',
      label: 'comboResetRequire - clears and becomes required once n1 > 10',
      type: 'text',
      resetIf: '{n1} > 10',
      requireIf: '{n1} > 10',
    },

    // -----------------------------------------------------------------------
    // A chain: an expression result driving another element's logic keys
    // -----------------------------------------------------------------------
    sectionChain: {
      name: 'sectionChain',
      label: '3. Expression chain (n1 -> chainA -> chainB)',
      type: 'pageTitle',
    },
    chainA: {
      name: 'chainA',
      label: 'chainA - n1 * 2',
      type: 'number',
      expression: '{n1} * 2',
    },
    chainB: {
      name: 'chainB',
      label: 'chainB - visible and required together while chainA > 20',
      type: 'text',
      visibleIf: '{chainA} > 20',
      requireIf: '{chainA} > 20',
    },

    // -----------------------------------------------------------------------
    // Repeaters: the very same keys, but evaluated once per row
    // -----------------------------------------------------------------------
    sectionRepeaters: {
      name: 'sectionRepeaters',
      label: '4. Per-row logic (dynamicPanel / dynamicTable)',
      type: 'pageTitle',
    },
    dp: {
      name: 'dp',
      label: 'dynamicPanel - row 1 drives 11, row 2 drives 1',
      type: 'dynamicPanel',
      value: [{ dpDriver: 11 }, { dpDriver: 1 }],
      template: {
        dpDriver: {
          name: 'dpDriver',
          label: 'dpDriver',
          type: 'number',
        },
        dpDep: {
          name: 'dpDep',
          label: 'dpDep - visible+required only in rows where dpDriver > 10',
          type: 'text',
          visibleIf: 'panel.dpDriver > 10',
          requireIf: 'panel.dpDriver > 10',
        },
        dpCalc: {
          name: 'dpCalc',
          label: 'dpCalc - panel.dpDriver * 2',
          type: 'number',
          expression: 'panel.dpDriver * 2',
        },
      },
    },
    dt: {
      name: 'dt',
      label: 'dynamicTable - row 1 drives 11, row 2 drives 1',
      type: 'dynamicTable',
      value: [{ dtDriver: 11 }, { dtDriver: 1 }],
      columns: [
        {
          name: 'dtDriver',
          label: 'dtDriver',
          type: 'number',
        },
        {
          name: 'dtDep',
          label: 'dtDep - required only in rows where dtDriver > 10',
          type: 'text',
          requireIf: 'row.dtDriver > 10',
          disableIf: 'row.dtDriver > 10',
        },
        {
          name: 'dtCalc',
          label: 'dtCalc - row.dtDriver * 2',
          type: 'number',
          expression: 'row.dtDriver * 2',
        },
      ],
    },

    // -----------------------------------------------------------------------
    // The same per-row logic one level deeper: a dynamicPanel and a dynamicTable
    // living inside a dynamicPanel row.
    // -----------------------------------------------------------------------
    sectionNested: {
      name: 'sectionNested',
      label: '5. Nested repeaters (panel in panel, table in panel)',
      type: 'pageTitle',
    },
    np: {
      name: 'np',
      label: 'np - outer panel',
      type: 'dynamicPanel',
      value: [{}],
      template: {
        npDriver: {
          name: 'npDriver',
          label: 'npDriver - outer row driver',
          type: 'number',
        },
        npInner: {
          name: 'npInner',
          label: 'npInner - panel inside a panel row',
          type: 'dynamicPanel',
          template: {
            inDriver: {
              name: 'inDriver',
              label: 'inDriver',
              type: 'number',
            },
            inDep: {
              name: 'inDep',
              label: 'inDep - visible+required only in inner rows where inDriver > 10',
              type: 'text',
              visibleIf: 'panel.inDriver > 10',
              requireIf: 'panel.inDriver > 10',
            },
          },
        },
        npTable: {
          name: 'npTable',
          label: 'npTable - table inside a panel row',
          type: 'dynamicTable',
          columns: [
            {
              name: 'ntDriver',
              label: 'ntDriver',
              type: 'number',
            },
            {
              name: 'ntDep',
              label: 'ntDep - required only in rows where ntDriver > 10',
              type: 'text',
              requireIf: 'row.ntDriver > 10',
              expression: 'row.ntDriver * 3',
            },
          ],
        },
      },
    },
  },
};
