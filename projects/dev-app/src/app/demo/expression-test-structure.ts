import { IStructure } from '@ngxviewbuilder/runtime';

/** Source array every array function under test runs against. */
export const EXPRESSION_TEST_DATA: Record<string, unknown> = {
  tasks: [
    { id: 1, title: 'Fix bug', status: 'OPEN', points: 5, hours: 3, isActive: true },
    { id: 2, title: 'Write docs', status: 'CLOSED', points: 8, hours: 6, isActive: false },
    { id: 3, title: 'Review PR', status: 'OPEN', points: 3, hours: 2, isActive: true },
    { id: 4, title: 'Ship release', status: 'CLOSED', points: 10, hours: 5, isActive: false },
  ],
  statuses: ['OPEN', 'CLOSED', 'OPEN', 'CLOSED'],
  taskTable: [
    { id: 1, title: 'Fix bug', status: 'OPEN' },
    { id: 2, title: 'Write docs', status: 'CLOSED' },
    { id: 3, title: 'Review PR', status: 'OPEN' },
    { id: 4, title: 'Ship release', status: 'CLOSED' },
  ],
};

/**
 * Live regression sheet for the expression engine.
 *
 * Every row says what it expects in its own label, so a wrong result is visible
 * without reading any code. `verdict` at the top sums it up - it only says
 * "ALL EXPRESSIONS OK" while every check below holds.
 *
 * The same functions are exercised from four different places on purpose, since
 * each used to run through its own evaluation path: element expressions,
 * runtime variables, conditions (visibleIf / requireIf / validators) and actions.
 */
export const EXPRESSION_TEST_STRUCTURE: IStructure = {
  settings: {
    width: '1100',
    language: 'en',
    renderMode: 'page',
    variables: [
      {
        name: 'openTaskCount',
        sourceType: 'expression',
        expression: 'countArray({tasks}, status == "OPEN")',
        includeInDataJson: true,
      },
      {
        name: 'closedTitles',
        sourceType: 'expression',
        expression: 'joinArray(filterArray({tasks}, status == "CLOSED"), title, " | ")',
        includeInDataJson: true,
      },
      // A data-source-backed variable that is not projected into the data JSON:
      // elements have to reach it through `__variables`, and it only resolves once
      // the source has answered - long after dependencies are first collected.
      {
        name: 'restPayload',
        sourceType: 'dataSource',
        source: 'restLikeSource',
      },
    ],
  } as IStructure['settings'],
  dataSources: [
    {
      name: 'restLikeSource',
      title: 'Rest-like payload',
      type: 'local',
      params: {
        localMode: 'json',
        dataJson: '{ "items": [{ "id": 1 }, { "id": 2 }, { "id": 3 }], "total": 3 }',
      },
    },
  ],
  pages: [
    {
      name: 'pageExpressions',
      rows: [
        { columns: [{ elementRef: 'verdict' }] },
        { columns: [{ elementRef: 'sectionArrays' }] },
        { columns: [{ elementRef: 'tFilterArray' }, { elementRef: 'tFindInArray' }] },
        { columns: [{ elementRef: 'tExistsInArray' }, { elementRef: 'tExistsLiteral' }] },
        { columns: [{ elementRef: 'tCountInArray' }, { elementRef: 'tCountField' }] },
        { columns: [{ elementRef: 'tGetFirst' }, { elementRef: 'tGetLast' }] },
        { columns: [{ elementRef: 'tSumArray' }, { elementRef: 'tSumExpression' }] },
        { columns: [{ elementRef: 'tAvgArray' }, { elementRef: 'tMapArray' }] },
        { columns: [{ elementRef: 'tSumInArray' }, { elementRef: 'tJoinArray' }] },
        { columns: [{ elementRef: 'sectionElements' }] },
        { columns: [{ elementRef: 'pickedRole' }, { elementRef: 'tSetPropTarget' }] },
        { columns: [{ elementRef: 'tGetValue' }, { elementRef: 'tGetLabel' }] },
        { columns: [{ elementRef: 'tGetProp' }, { elementRef: 'tGetElementProperty' }] },
        { columns: [{ elementRef: 'tSetElementProperty' }] },
        { columns: [{ elementRef: 'sectionVariables' }] },
        { columns: [{ elementRef: 'tVariableCount' }, { elementRef: 'tVariableJoin' }] },
        { columns: [{ elementRef: 'tVariableItems' }, { elementRef: 'tVariableTotal' }] },
        { columns: [{ elementRef: 'tDbgBraces' }, { elementRef: 'tDbgVariable' }] },
        { columns: [{ elementRef: 'sectionConditions' }] },
        { columns: [{ elementRef: 'tVisibleIf' }, { elementRef: 'tRequiredMarker' }] },
        { columns: [{ elementRef: 'tValidated' }] },
        { columns: [{ elementRef: 'sectionActions' }] },
        { columns: [{ elementRef: 'runActionsButton' }, { elementRef: 'tActionResult' }] },
        { columns: [{ elementRef: 'sectionTable' }] },
        { columns: [{ elementRef: 'taskTable' }] },
        { columns: [{ elementRef: 'tTableRows' }, { elementRef: 'tTableSelectedRow' }] },
        { columns: [{ elementRef: 'sectionChart' }] },
        { columns: [{ elementRef: 'carChart' }] },
      ],
    },
  ],
  elements: {
    pageExpressions: {
      name: 'pageExpressions',
      label: 'Expression engine test sheet',
      type: 'page',
    },
    verdict: {
      name: 'verdict',
      label: 'Verdict',
      type: 'text',
      readOnly: true,
      expression:
        '({tFilterArray} == 2 && {tFindInArray} == "Write docs" && {tExistsInArray} == true ' +
        '&& {tExistsLiteral} == true && {tCountInArray} == 2 && {tCountField} == 2 ' +
        '&& {tGetFirst} == "Fix bug" && {tGetLast} == "Ship release" && {tSumArray} == 26 ' +
        '&& {tSumExpression} == 119 && {tAvgArray} == 6.5 ' +
        '&& {tMapArray} == "OPEN,CLOSED,OPEN,CLOSED" && {tSumInArray} == 26 ' +
        '&& {tJoinArray} == "Fix bug, Write docs, Review PR, Ship release" ' +
        '&& {tGetValue} == "designer" && {tGetLabel} == "Designer" ' +
        '&& {tGetProp} == "Pick a role" && {tGetElementProperty} == "Picked role" ' +
        '&& {tSetElementProperty} == true && {tVariableCount} == 2 ' +
        '&& {tVariableJoin} == "Write docs | Ship release" ' +
        '&& {tVariableItems} == 3 && {tVariableTotal} == 3 ' +
        '&& {tDbgBraces} == 2 && {tDbgVariable} == 3) ' +
        '? "ALL EXPRESSIONS OK" : "SOME CHECKS FAILED"',
    },

    // -----------------------------------------------------------------------
    // Array functions
    // -----------------------------------------------------------------------
    sectionArrays: {
      name: 'sectionArrays',
      label: '1. Array functions',
      type: 'pageTitle',
    },
    tFilterArray: {
      name: 'tFilterArray',
      label: 'filterArray - expected 2',
      type: 'number',
      readOnly: true,
      expression: 'len(filterArray({tasks}, status == "OPEN"))',
    },
    tFindInArray: {
      name: 'tFindInArray',
      label: 'findInArray - expected "Write docs"',
      type: 'text',
      readOnly: true,
      expression: 'findInArray({tasks}, id == 2).title',
    },
    tExistsInArray: {
      name: 'tExistsInArray',
      label: 'existsInArray (predicate) - expected true',
      type: 'text',
      readOnly: true,
      expression: 'existsInArray({tasks}, points > 9)',
    },
    tExistsLiteral: {
      name: 'tExistsLiteral',
      label: 'existsInArray (direct value) - expected true',
      type: 'text',
      readOnly: true,
      expression: 'existsInArray({statuses}, "CLOSED")',
    },
    tCountInArray: {
      name: 'tCountInArray',
      label: 'countInArray (predicate) - expected 2',
      type: 'number',
      readOnly: true,
      expression: 'countInArray({tasks}, status == "CLOSED")',
    },
    tCountField: {
      name: 'tCountField',
      label: 'countArray (field name) - expected 2',
      type: 'number',
      readOnly: true,
      expression: 'countArray({tasks}, isActive)',
    },
    tGetFirst: {
      name: 'tGetFirst',
      label: 'getFirst - expected "Fix bug"',
      type: 'text',
      readOnly: true,
      expression: 'getFirst({tasks}, status == "OPEN").title',
    },
    tGetLast: {
      name: 'tGetLast',
      label: 'getLast - expected "Ship release"',
      type: 'text',
      readOnly: true,
      expression: 'getLast({tasks}, status == "CLOSED").title',
    },
    tSumArray: {
      name: 'tSumArray',
      label: 'sumArray (field) - expected 26',
      type: 'number',
      readOnly: true,
      expression: 'sumArray({tasks}, points)',
    },
    tSumExpression: {
      name: 'tSumExpression',
      label: 'sumArray (expression) - expected 119',
      type: 'number',
      readOnly: true,
      expression: 'sumArray({tasks}, points * hours)',
    },
    tAvgArray: {
      name: 'tAvgArray',
      label: 'avgArray - expected 6.5',
      type: 'number',
      readOnly: true,
      expression: 'avgArray({tasks}, points)',
    },
    tMapArray: {
      name: 'tMapArray',
      label: 'mapArray - expected OPEN,CLOSED,OPEN,CLOSED',
      type: 'text',
      readOnly: true,
      expression: 'joinArray(mapArray({tasks}, status), "", ",")',
    },
    tSumInArray: {
      name: 'tSumInArray',
      label: 'sumInArray (legacy alias) - expected 26',
      type: 'number',
      readOnly: true,
      expression: 'sumInArray({tasks}, points)',
    },
    tJoinArray: {
      name: 'tJoinArray',
      label: 'joinArray - expected all four titles',
      type: 'text',
      readOnly: true,
      expression: 'joinArray({tasks}, title, ", ")',
    },

    // -----------------------------------------------------------------------
    // Element access functions
    // -----------------------------------------------------------------------
    sectionElements: {
      name: 'sectionElements',
      label: '2. Element access functions',
      type: 'pageTitle',
    },
    pickedRole: {
      name: 'pickedRole',
      label: 'Picked role',
      type: 'select',
      placeholder: 'Pick a role',
      defaultValue: 'designer',
      options: [
        { value: 'engineer', label: 'Engineer' },
        { value: 'designer', label: 'Designer' },
        { value: 'analyst', label: 'Analyst' },
      ],
    },
    tSetPropTarget: {
      name: 'tSetPropTarget',
      label: 'Label set by setElementProperty',
      type: 'text',
      readOnly: true,
    },
    tGetValue: {
      name: 'tGetValue',
      label: 'getValue - expected "designer"',
      type: 'text',
      readOnly: true,
      expression: 'getValue({pickedRole})',
    },
    tGetLabel: {
      name: 'tGetLabel',
      label: 'getLabel - expected "Designer"',
      type: 'text',
      readOnly: true,
      expression: 'getLabel({pickedRole})',
    },
    tGetProp: {
      name: 'tGetProp',
      label: 'getProp - expected "Pick a role"',
      type: 'text',
      readOnly: true,
      expression: 'getProp({pickedRole}, "placeholder")',
    },
    tGetElementProperty: {
      name: 'tGetElementProperty',
      label: 'getElementProperty - expected "Picked role"',
      type: 'text',
      readOnly: true,
      expression: 'getElementProperty({pickedRole}, "label")',
    },
    tSetElementProperty: {
      name: 'tSetElementProperty',
      label: 'setElementProperty - expected true, and the field above renames itself',
      type: 'text',
      readOnly: true,
      expression:
        'setElementProperty({tSetPropTarget}, "label", "Label set by expression: " + getLabel({pickedRole}))',
    },

    // -----------------------------------------------------------------------
    // Runtime variables
    // -----------------------------------------------------------------------
    sectionVariables: {
      name: 'sectionVariables',
      label: '3. Runtime variables (same functions, variable scope)',
      type: 'pageTitle',
    },
    tVariableCount: {
      name: 'tVariableCount',
      label: 'variable openTaskCount - expected 2',
      type: 'number',
      readOnly: true,
      expression: '{openTaskCount}',
    },
    tVariableJoin: {
      name: 'tVariableJoin',
      label: 'variable closedTitles - expected "Write docs | Ship release"',
      type: 'text',
      readOnly: true,
      expression: '{closedTitles}',
    },
    tVariableItems: {
      name: 'tVariableItems',
      label: 'data-source variable restPayload.items - expected 3',
      type: 'number',
      readOnly: true,
      expression: 'len({restPayload.items})',
    },
    tVariableTotal: {
      name: 'tVariableTotal',
      label: 'data-source variable restPayload.total - expected 3',
      type: 'number',
      readOnly: true,
      expression: '{restPayload.total}',
    },
    tDbgBraces: {
      name: 'tDbgBraces',
      label: 'dbg with a wrapped token - expected 2',
      type: 'number',
      readOnly: true,
      expression: 'dbg({openTaskCount}, "dbg-braces")',
    },
    tDbgVariable: {
      name: 'tDbgVariable',
      label: 'clog with an unprojected variable - expected 3',
      type: 'number',
      readOnly: true,
      expression: 'clog({restPayload.total}, "clog-variable")',
    },

    // -----------------------------------------------------------------------
    // Conditions: visibility, required, validation
    // -----------------------------------------------------------------------
    sectionConditions: {
      name: 'sectionConditions',
      label: '4. Conditions (visibleIf / requireIf / validators)',
      type: 'pageTitle',
    },
    tVisibleIf: {
      name: 'tVisibleIf',
      label: 'visibleIf - visible only while an OPEN task exists',
      type: 'text',
      readOnly: true,
      defaultValue: 'visibleIf works',
      visibleIf: 'existsInArray({tasks}, status == "OPEN")',
    },
    tRequiredMarker: {
      name: 'tRequiredMarker',
      label: 'requireIf on countArray(...) - expect a required marker',
      type: 'text',
      requireIf: 'countArray({tasks}, isActive) > 1',
    },
    tValidated: {
      name: 'tValidated',
      label: 'validator - type "Fix bug" to trigger the error',
      type: 'text',
      validators: [
        {
          type: 'custom',
          condition: 'existsInArray(mapArray({tasks}, title), {value})',
          message: 'This title already exists in the task list',
        },
      ],
    },

    // -----------------------------------------------------------------------
    // Actions
    // -----------------------------------------------------------------------
    sectionActions: {
      name: 'sectionActions',
      label: '5. Actions',
      type: 'pageTitle',
    },
    runActionsButton: {
      name: 'runActionsButton',
      label: 'Run action expression',
      type: 'button',
      events: [
        {
          id: 'run-expression-action',
          trigger: 'click',
          type: 'setValue',
          setValueTargetPath: 'tActionResult',
          setValueMode: 'expression',
          setValueValue: 'joinArray(filterArray({tasks}, status == "OPEN"), title, " + ")',
        },
      ],
    },
    sectionTable: {
      name: 'sectionTable',
      label: '6. Table runtime state (__table.taskTable.*)',
      type: 'pageTitle',
    },
    taskTable: {
      name: 'taskTable',
      label: 'Tick a row to drive selectedRow',
      type: 'table',
      enableSelection: true,
      selectionKeyPath: 'id',
      paginator: false,
      columnsConfig: [
        { key: 'id', label: 'ID', type: 'text' },
        { key: 'title', label: 'Title', type: 'text' },
        { key: 'status', label: 'Status', type: 'text' },
      ],
    },
    tTableRows: {
      name: 'tTableRows',
      label: '__table.taskTable.rows - expected 4',
      type: 'number',
      readOnly: true,
      expression: 'len({__table.taskTable.rows})',
    },
    tTableSelectedRow: {
      name: 'tTableSelectedRow',
      label: '__table.taskTable.selectedRow.title - updates when you tick a row',
      type: 'text',
      readOnly: true,
      expression: '{__table.taskTable.selectedRow.title}',
    },
    sectionChart: {
      name: 'sectionChart',
      label: '7. Chart - horizontal legend and merged labels',
      type: 'pageTitle',
    },
    carChart: {
      name: 'carChart',
      label: 'Audi 500 + Audi 100 must render as one Audi 600 bar',
      type: 'chart',
      chartType: 'bar',
      title: 'Sales by brand',
      showLegend: true,
      legendLayout: 'horizontal',
      mergeDuplicateLabels: true,
      points: [
        { label: 'Audi', value: 500 },
        { label: 'BMW', value: 200 },
        { label: 'Audi', value: 100 },
      ],
    },
    tActionResult: {
      name: 'tActionResult',
      label: 'action result - expected "Fix bug + Review PR"',
      type: 'text',
      readOnly: true,
    },
  },
};
