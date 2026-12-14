// Generates public/full.json: one view exercising every trigger, action type and the extension points.
import fs from 'node:fs';
const sv = (trigger, target, extra = {}) => ({ trigger, type: 'setValue', setValueTargetPath: target, setValueMode: 'template', setValueValue: 'yes', ...extra });
const el = {}; const rows = [];
const add = (...items) => { rows.push({ columns: items.map(i => { el[i.name] = i; const c = { elementRef: i.name }; if (i.__rows) { c.rows = i.__rows; delete i.__rows; } return c; }) }); };
const btn = (name, events) => ({ name, type: 'button', text: name, events });
add({ name: 'inp', type: 'text', label: 'Inp', defaultValue: 'init', logicExecutionMode: 'onChange', events: [sv('change', 'ev_change'), sv('input', 'ev_input'), sv('blur', 'ev_blur'), sv('focus', 'ev_focus')] },
    { name: 'inp2', type: 'text', label: 'Inp2', defaultValue: 'lv' },
    { name: 'alw', type: 'text', label: 'Always', events: [{ trigger: 'always', type: 'setValue', setValueTargetPath: 'ev_always', setValueMode: 'expression', setValueValue: 'toNumber({ev_always}) + 1' }] });
add({ name: 'loadEl', type: 'text', label: 'Load', events: [sv('beforeLoad', 'ev_beforeLoad'), sv('onLoad', 'ev_onLoad'), sv('afterLoad', 'ev_afterLoad')] },
    { name: 'reqField', type: 'text', label: 'Req', required: true },
    { name: 'num1', type: 'number', label: 'Num1', defaultValue: '21' });
add({ name: 'selX', type: 'select', label: 'SelX', options: [{ label: 'Old', value: 'old' }] },
    { name: 'country', type: 'select', label: 'Country', dataSource: { name: 'loadCountries', useFor: 'option', optionValue: 'code', optionLabel: 'name' } },
    { name: 'chk', type: 'singleCheckbox', label: 'Chk', events: [sv('change', 'ev_chk')] },
    { name: 'sel2', type: 'select', label: 'Sel2', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }], events: [{ trigger: 'change', type: 'setValue', setValueTargetPath: 'ev_sel2', setValueMode: 'contextPath', setValueValue: 'value' }] });
add(btn('bClick', [sv('click', 'ev_click')]), btn('bCond', [sv('click', 'ev_cond', { condition: '{inp} == "go"' })]), btn('bDeb', [sv('click', 'ev_deb', { debounceMs: 800 })]),
    btn('bVf', [sv('click', 'ev_vf', { validateForm: true })]),
    btn('bConfirm', [sv('click', 'ev_confirm', { confirmEnabled: true, confirmTitle: 'Sure?', confirmMessage: 'Really', confirmConfirmLabel: 'YesGo', confirmCancelLabel: 'NoStop' })]),
    btn('bMulti', [sv('click', 'ev_m1'), sv('click', 'ev_m2')]));
add(btn('bCtx', [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_ctx', setValueMode: 'contextPath', setValueValue: 'inp' }]),
    btn('bJson', [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_json', setValueMode: 'json', setValueValue: '{ "v": "inp", "n": "num1" }' }]),
    btn('bJsonArr', [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_jsonArr', setValueMode: 'json', setValueValue: '[1, 2]' }]),
    btn('bExpr', [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_expr', setValueMode: 'expression', setValueValue: '{num1} * 2' }]),
    btn('bTpl', [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_tpl', setValueMode: 'template', setValueValue: 'Hi {inp}!' }]),
    btn('bVar', [{ trigger: 'click', type: 'setValue', setValueTargetPath: '__variables.picked', setValueMode: 'template', setValueValue: 'V{num1}' }]),
    { name: 'varOut', type: 'text', label: 'VarOut', readOnly: true, expression: '{__variables.picked}' });
add(btn('bDs', [{ trigger: 'click', type: 'dataSource', dataSourceName: 'loadCountries', responseMode: 'setValue', responseDataPath: '0.name', responseTargetElement: 'dsOut', showToastAfter: true, toastTitle: 'DS ok', toastVariant: 'success' }]),
    btn('bDsP', [{ trigger: 'click', type: 'dataSource', dataSourceName: 'byFile', params: [{ param: 'file', path: 'inp2' }], responseMode: 'setValue', responseDataPath: 'name', responseTargetPath: 'dsOut2' }]),
    btn('bDsFail', [{ trigger: 'click', type: 'dataSource', dataSourceName: 'broken' }, sv('click', 'ev_afterFail')]),
    btn('bReload', [{ trigger: 'click', type: 'reloadElements', reloadElementNames: 'country' }]),
    btn('bReloadDs', [{ trigger: 'click', type: 'dataSource', dataSourceName: 'loadCountries', reloadElementNames: 'country', reloadDataSourceNames: 'loadCountries' }]),
    { name: 'dsOut', type: 'text', label: 'dsOut' }, { name: 'dsOut2', type: 'text', label: 'dsOut2' });
add(btn('bOpts', [{ trigger: 'click', type: 'setOptions', setOptionsTargetElement: 'selX', setOptionsMode: 'json', setOptionsValue: '[{"label":"N1","value":"n1"},{"label":"N2","value":"n2"}]' }]),
    btn('bOptsTpl', [{ trigger: 'click', type: 'setOptions', setOptionsTargetElement: 'selX', setOptionsMode: 'template', setOptionsValue: '[{"label":"{inp}","value":"t1"}]' }]),
    btn('bOptsCtx', [{ trigger: 'click', type: 'setOptions', setOptionsTargetElement: 'selX', setOptionsMode: 'contextPath', setOptionsValue: '__variables.opts' }]),
    btn('bDlgOpen', [{ trigger: 'click', type: 'dialog', dialogName: 'dlg', dialogOperation: 'open' }]),
    btn('bDlgToggle', [{ trigger: 'click', type: 'dialog', dialogName: 'dlg', dialogOperation: 'toggle' }]),
    btn('bValidate', [{ trigger: 'click', type: 'validate' }]),
    btn('bSubmit', [{ trigger: 'click', type: 'submit' }]),
    btn('bToast', [{ trigger: 'click', type: 'toast', toastTitle: 'TT', toastMessage: 'TM', toastVariant: 'warning', toastPosition: 'bottom-left', toastAutoHide: true, toastAutoHideMs: 1000 }]),
    btn('bNav', [{ trigger: 'click', type: 'navigate', navigateTo: '/runtime?x={inp}' }]),
    btn('bNavDs', [{ trigger: 'click', type: 'navigate', navigateTo: '/runtime?y=1', beforeNavigateDataSourceName: 'byFile', params: [{ param: 'file', path: 'inp2' }], responseDataPath: 'name', responseTargetPath: '__variables.navDraft' }]));
add({ name: 'dlg', type: 'dialog', label: 'My dialog', __rows: [{ columns: [{ elementRef: 'dlgText' }, { elementRef: 'bDlgClose' }] }] });
el.dlgText = { name: 'dlgText', type: 'text', label: 'Inside dialog' };
el.bDlgClose = btn('bDlgClose', [{ trigger: 'click', type: 'dialog', dialogName: 'dlg', dialogOperation: 'close' }]);
add({ name: 'tbl', type: 'table', label: 'Tbl', tableDataSourceName: 'people', columnsConfig: [{ key: 'name', label: 'Name', type: 'text', showInTable: true }, { key: 'age', label: 'Age', type: 'text', showInTable: true }],
  rowActionsDisplayMode: 'buttons', rowActions: [{ label: 'Pick', type: 'setValue', setValueTargetPath: 'ev_row', setValueMode: 'contextPath', setValueValue: 'row.name' }],
  rowClickActions: [{ trigger: 'click', type: 'setValue', setValueTargetPath: 'ev_rowClick', setValueMode: 'template', setValueValue: 'R{row.age}' }] });
add({ name: 'formSubmit', type: 'text', label: 'Sub', events: [sv('submit', 'ev_submitTrigger')] });
add({ name: 'dt', type: 'dynamicTable', label: 'DT', columns: [{ name: 'c1', type: 'text', label: 'C1', defaultValue: 'd1' }, { name: 'c2', type: 'number', label: 'C2' }] });
add({ name: 'dp', type: 'dynamicPanel', label: 'DP', template: { dpA: { name: 'dpA', type: 'text', label: 'DPA' } }, __rows: [{ columns: [{ elementRef: 'dpA' }] }] });
// extension points
add({ name: 'price', type: 'number', label: 'Price', logicExecutionMode: 'onChange' }, { name: 'gross', type: 'number', label: 'Gross', readOnly: true, expression: 'vatAmount({price})' },
    { name: 'ext', type: 'text', label: 'External', readOnly: true, expression: '{__external.brand}' });
add({ name: 'notes', type: 'textarea', label: 'Notes', validators: [{ type: 'minWords', value: '3', message: 'At least 3 words' }] }, { name: 'note1', type: 'noteCard', text: 'Hello {{inp}}' });
// a panel hidden by visibleIf with a required field inside; the builder's undo/redo has to
// survive the logic pass that hides it, and validation has to skip the hidden field
add({ name: 'hideFlag', type: 'text', label: 'HideFlag' }, { name: 'hidBox', type: 'panel', label: 'HidBox', visibleIf: '{hideFlag} == "show"', __rows: [{ columns: [{ elementRef: 'hidReq' }] }] });
el.hidReq = { name: 'hidReq', type: 'text', label: 'HidReq', required: true, defaultValue: 'x' };
const ev = {
  settings: { language: 'en', showSubmitButton: true, showValidateButton: true,
    variables: [{ name: 'picked', sourceType: 'manual' }, { name: 'navDraft', sourceType: 'manual' }, { name: 'opts', sourceType: 'constant', constantValue: [{ label: 'C1', value: 'c1' }] }] },
  dataSources: [
    { name: 'loadCountries', type: 'rest', params: { url: '/api/countries.json', method: 'GET' } },
    { name: 'byFile', type: 'rest', params: { url: '/api/{file}.json', method: 'GET' } },
    { name: 'broken', type: 'rest', params: { url: '/api/nope.json', method: 'GET' } },
    { name: 'people', type: 'local', params: { localMode: 'json', dataJson: '[{"name":"Ona","age":30},{"name":"Jonas","age":41}]' } }],
  localization: { defaultLanguage: 'en', languages: ['en', 'lt'], texts: { lt: { 'elements.inp.label': 'Įvestis' } } },
  pages: [{ name: 'page1', rows }, { name: 'page2', rows: [{ columns: [{ elementRef: 'p2text' }] }] }],
  elements: { page1: { name: 'page1', type: 'page', label: 'Page 1', events: [sv('onLoad', 'ev_pageOnLoad'), sv('afterLoad', 'ev_pageAfterLoad')] },
    page2: { name: 'page2', type: 'page', label: 'Page 2', events: [sv('onLoad', 'ev_page2Load')] }, p2text: { name: 'p2text', type: 'text', label: 'P2' }, ...el } };
fs.writeFileSync(new URL('./public/full.json', import.meta.url), JSON.stringify(ev));
console.log('elements', Object.keys(ev.elements).length);
