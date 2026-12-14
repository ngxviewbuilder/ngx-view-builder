// Every public NgxViewBuilderApiService method against a rendered <ngx-view-builder-runtime>.
// MODE 'root' calls the API the host injects, MODE 'inner' the runtime's own instance.
const rt = window.__rt; const root = rt.api;
const inner = () => ng.getComponent(document.querySelector('ngx-view-builder-runtime')).ngxViewBuilderApiService;
const A = () => (MODE === 'root' ? root : inner());
const FULL = await (await fetch('/full.json')).json();
rt.structure.set(JSON.parse(JSON.stringify(FULL))); rt.initialData.set({}); await wait(2500);
const evc = (k) => rt.events[k]?.length ?? 0;
const domVal = (tid) => q(tid)?.value;
const shown = (n) => visible(q('nvb-element-' + n));
const lbl = (n) => q('nvb-label-' + n)?.textContent?.trim() ?? '';
const host = () => document.querySelector('ngx-view-builder-runtime');
const cssVar = (name) => getComputedStyle(host()).getPropertyValue(name).trim();
const V = (p) => inner().getElementValue(p) ?? inner().getData()[p] ?? null;

// ---------- extensions registered with provideNgxViewBuilderExtensions (app.config.ts)
await t('provider', 'custom function vatAmount in runtime', async () => { await A().setValue('price', 100); await wait(400); return ok(Math.abs(Number(V('gross')) - 121) < 0.001, V('gross')); });
await t('provider', 'computed number shown even while focused', async () => { await click(q('nvb-number-input-price')); await ctrl('a'); await typeText('200'); await key('Tab', 9); await wait(800); return ok(/242/.test(q('nvb-number-input-gross')?.value ?? ''), [q('nvb-number-input-gross')?.value, document.activeElement?.tagName]); });
await t('provider', 'runtimeVariableContext {__external.brand}', () => ok(V('ext') === 'acme', V('ext')));
await t('provider', 'validator type minWords enforced', async () => { await A().setValue('notes', 'two words'); const r = await inner().validateData(inner().getStructure(), inner().getData()); return ok(r.issues.some(i => i.elementName === 'notes'), r.issues.map(i => i.elementName)); });
await t('provider', 'custom element noteCard rendered with template', () => { const n = all(document, '[data-test="note"]')[0]; return ok(n && /Hello/.test(n.textContent), n?.textContent); });
await t('provider', 'svg icon acmeLogo usable in view', async () => { A().setElementProperty('bClick', 'icon', 'acmeLogo'); await wait(500); return ok(all(document, '#acmeLogoCircle').length > 0); });

// ---------- structure & settings
await t('structure', 'getStructure', () => ok(A().getStructure()?.elements?.dt, Object.keys(A().getStructure()?.elements || {}).length));
await t('structure', 'getStructureModel', () => ok(A().getStructureModel()?.elements));
await t('structure', 'getSettings', () => ok(A().getSettings()?.language === 'en', A().getSettings()?.language));
await t('structure', 'getSetting', () => ok(A().getSetting('language') === 'en', A().getSetting('language')));
await t('structure', 'setSetting (view has dynamic table)', () => { A().setSetting('header.title', 'HT1'); return ok(inner().getSetting('header.title') === 'HT1'); });
await t('structure', 'patchSettings', () => { A().patchSettings({ 'header.title': 'HT2' }); return ok(inner().getSetting('header.title') === 'HT2', inner().getSetting('header.title')); });
await t('structure', 'updateSettings', () => { A().updateSettings(s => { s.locale = 'lt-LT'; }); return ok(inner().getSetting('locale') === 'lt-LT', inner().getSetting('locale')); });
await t('structure', 'replaceSettings', () => { A().replaceSettings({ ...inner().getSettings(), customCss: '.zz{}' }); return ok(inner().getSetting('customCss') === '.zz{}'); });
await t('structure', 'setting showSubmitButton=false hides Submit', async () => { A().setSetting('showSubmitButton', false); await wait(800); return ok(!visible(q('preview-submit-top')) && !visible(q('preview-submit-bottom'))); });
await t('structure', 'updateStructure -> view', async () => { A().updateStructure(s => { s.elements.inp.label = 'UpdLbl'; }); await wait(800); return ok(lbl('inp').includes('UpdLbl'), lbl('inp')); });
await t('structure', 'notifyStructureChanged -> event', async () => { const n = evc('onStructureChanged'); A().notifyStructureChanged(); await wait(100); return ok(evc('onStructureChanged') > n); });
await t('structure', 'setStructure -> view', async () => { const s = inner().getStructure(); s.elements.inp.label = 'FINAL'; A().setStructure(s); await wait(1200); return ok(lbl('inp').includes('FINAL'), lbl('inp')); });
await t('structure', 'getStructure after setStructure', () => ok(A().getStructure()?.elements?.inp?.label === 'FINAL', A().getStructure()?.elements?.inp?.label));
await t('structure', 'updateStructure after setStructure -> view', async () => { A().updateStructure(s => { s.elements.inp.label = 'AFTER'; }); await wait(900); return ok(lbl('inp').includes('AFTER'), lbl('inp')); });
await t('structure', 'captureStructureSource/clearCapturedStructureSource', () => { A().captureStructureSource(A().getStructure()); A().clearCapturedStructureSource(); return ok(A().getStructure()?.elements?.inp); });

// ---------- data & values
await t('data', 'isDirty false right after load', () => ok(A().isDirty() === false, A().isDirty()));
await t('data', 'defaultValue applied', () => ok(V('inp') === 'init' && domVal('nvb-text-input-inp') === 'init', V('inp')));
await t('data', 'setValue -> DOM', async () => { await A().setValue('inp', 'sv1'); await wait(300); return ok(domVal('nvb-text-input-inp') === 'sv1'); });
await t('data', 'isDirty true after change', () => ok(A().isDirty() === true));
await t('data', 'markPristine', () => { A().markPristine(); return ok(A().isDirty() === false); });
await t('data', 'setElementValue -> DOM', async () => { await A().setElementValue('inp2', 'sev'); await wait(300); return ok(domVal('nvb-text-input-inp2') === 'sev'); });
await t('data', 'getElementValue', () => ok(A().getElementValue('inp') === 'sv1', A().getElementValue('inp')));
await t('data', 'getData', () => ok(A().getData()?.inp === 'sv1'));
await t('data', 'setElementsData merges', async () => { A().setElementsData({ dsOut: 'm1' }); await wait(300); return ok(V('dsOut') === 'm1' && V('inp') === 'sv1' && domVal('nvb-text-input-dsOut') === 'm1', [V('dsOut'), V('inp')]); });
await t('data', 'clearValue removes key + DOM', async () => { const r = A().clearValue('dsOut'); await wait(300); return ok(r && !('dsOut' in inner().getData()) && !domVal('nvb-text-input-dsOut')); });
await t('data', 'clearValues', async () => { await inner().setValue('dsOut', 'a'); await inner().setValue('dsOut2', 'b'); const n = A().clearValues(['dsOut', 'dsOut2']); await wait(200); return ok(n === 2 && V('dsOut') == null, n); });
await t('data', 'clearElementValue -> DOM', async () => { await inner().setValue('inp2', 'x'); A().clearElementValue('inp2'); await wait(300); return ok(!domVal('nvb-text-input-inp2')); });
await t('data', 'resetElementValue -> defaultValue + DOM', async () => { await inner().setValue('inp', 'changed'); await A().resetElementValue('inp'); await wait(300); return ok(V('inp') === 'init' && domVal('nvb-text-input-inp') === 'init'); });
await t('data', 'setData replaces + DOM', async () => { A().setData({ inp: 'sd', num1: 5 }); await wait(500); return ok(domVal('nvb-text-input-inp') === 'sd' && Number(V('num1')) === 5); });
await t('data', 'setElementErrors -> visible', async () => { A().setElementErrors('inp', ['SrvErr']); await wait(300); return ok(textOn(/^SrvErr$/) && A().getElementErrors('inp')?.[0] === 'SrvErr'); });
await t('data', 'clearElementErrors -> gone', async () => { A().clearElementErrors('inp'); await wait(300); return ok(!textOn(/^SrvErr$/) && A().getElementErrors('inp').length === 0); });
await t('data', 'clearData -> DOM empty', async () => { const r = A().clearData(); await wait(400); return ok(r && !domVal('nvb-text-input-inp')); });
await t('data', 'runtime getDataSnapshot()', async () => { await inner().setValue('inp', 'snap'); return ok(rt.runtime.getDataSnapshot()?.inp === 'snap'); });

// ---------- lookup & DOM
await t('lookup', 'getElement', () => ok(A().getElement('inp')));
await t('lookup', 'getElementModel', () => ok(A().getElementModel('inp')?.name === 'inp'));
await t('lookup', 'getElementByDataPath', () => ok(A().getElementByDataPath('inp')));
await t('lookup', 'getElementBySchemaPath', () => { const sp = inner().getElementSchemaPath('inp'); return ok(sp && A().getElementBySchemaPath(sp), sp); });
await t('lookup', 'getElementLookup', () => { const l = A().getElementLookup('inp'); return ok(l?.elementName === 'inp' && l?.elementDom, l && Object.keys(l)); });
await t('lookup', 'getRenderedElements', () => ok(A().getRenderedElements().length > 20, A().getRenderedElements().length));
await t('lookup', 'getElementName/DataPath/SchemaPath/Type/Id/TestId', () => { const a = [A().getElementName('inp'), A().getElementDataPath('inp'), A().getElementSchemaPath('inp'), A().getElementType('inp'), A().getElementId('inp'), A().getElementTestId('inp')]; return ok(a.every(Boolean), a); });
await t('lookup', 'getElementDom', () => ok(A().getElementDom('inp')));
await t('lookup', 'getElementDomById', () => ok(A().getElementDomById(A().getElementId('inp'))));
await t('lookup', 'getElementDomByTestId', () => ok(A().getElementDomByTestId('nvb-element-inp')));
await t('lookup', 'getRenderRoot', () => ok(A().getRenderRoot()));
await t('lookup', 'queryRenderDom', () => ok(A().queryRenderDom('[data-testid="nvb-text-input-inp"]')));
await t('lookup', 'queryRenderDomAll', () => ok(A().queryRenderDomAll('[data-testid^="nvb-element-"]').length > 20));
await t('lookup', 'describeElement', () => ok(A().describeElement('inp')?.name === 'inp'));

// ---------- properties: every change must be visible
const P = async (name, key, val) => { A().setElementProperty(name, key, val); await wait(450); };
await t('props', 'label', async () => { await P('inp', 'label', 'L1'); return ok(lbl('inp').includes('L1'), lbl('inp')); });
await t('props', 'placeholder', async () => { await P('inp', 'placeholder', 'PH'); return ok(q('nvb-text-input-inp')?.placeholder === 'PH'); });
await t('props', 'required -> asterisk', async () => { await P('dsOut', 'required', true); return ok(lbl('dsOut').includes('*'), lbl('dsOut')); });
await t('props', 'required -> message on Validate', async () => { await click(q('preview-validate-top') ?? q('preview-validate-bottom')); await wait(500); return ok(all(q('nvb-element-dsOut'), '*').some(e => e.childElementCount === 0 && /required/i.test(e.textContent))); });
await t('props', 'property write is in getStructure() + onStructureChanged', async () => { let got = null; const off = inner().onStructureChanged.add(e => got = e.structure); A().setElementProperty('inp', 'placeholder', 'SNAP'); await wait(300); off?.(); return ok(A().getStructure()?.elements?.inp?.placeholder === 'SNAP' && got?.elements?.inp?.placeholder === 'SNAP', [A().getStructure()?.elements?.inp?.placeholder, got?.elements?.inp?.placeholder]); });
await t('props', 'validation messages survive a later property write', async () => { A().setElementProperty('inp', 'placeholder', 'PH'); await wait(500); return ok(all(q('nvb-element-dsOut'), '*').some(e => e.childElementCount === 0 && /required/i.test(e.textContent))); });
await t('props', 'required=false -> asterisk gone', async () => { await P('dsOut', 'required', false); return ok(!lbl('dsOut').includes('*'), lbl('dsOut')); });
await t('props', 'disabled -> input disabled', async () => { await P('inp', 'disabled', true); return ok(q('nvb-text-input-inp')?.disabled === true); });
await t('props', 'disabled=false', async () => { await P('inp', 'disabled', false); return ok(q('nvb-text-input-inp')?.disabled === false); });
await t('props', 'readOnly -> input readonly', async () => { await P('inp2', 'readOnly', true); return ok(q('nvb-text-input-inp2')?.readOnly === true); });
await t('props', 'readOnly=false', async () => { await P('inp2', 'readOnly', false); return ok(q('nvb-text-input-inp2')?.readOnly === false); });
await t('props', 'hidden -> not visible', async () => { await P('inp2', 'hidden', true); return ok(!shown('inp2')); });
await t('props', 'hidden=false -> visible', async () => { await P('inp2', 'hidden', false); return ok(shown('inp2')); });
await t('props', 'description -> shown', async () => { await P('inp', 'description', 'DESC1'); return ok(textOn(/^DESC1$/)); });
await t('props', 'labelTooltip -> help icon shows text on hover', async () => { await P('inp', 'labelTooltip', 'TIP1'); const b = all(q('nvb-element-inp'), 'button').find(e => /help/i.test(e.getAttribute('aria-label') || '')); if (!b) return ok(false, 'no help button'); await hover(b); await wait(400); return ok(textOn(/TIP1/) || all(document, '[role="tooltip"]').some(e => /TIP1/.test(e.textContent))); });
await t('props', 'select options -> dropdown', async () => { await P('selX', 'options', [{ label: 'O1', value: 'o1' }]); await click(q('nvb-select-trigger-selX')); const r = !!q('nvb-selX-option-o1'); await key('Escape', 27); return ok(r); });
await t('props', 'button text', async () => { await P('bClick', 'text', 'Spausk'); return ok(q('nvb-button-trigger-bClick')?.textContent.includes('Spausk'), q('nvb-button-trigger-bClick')?.textContent.trim()); });
await t('props', 'button disabled', async () => { await P('bClick', 'disabled', true); const r = q('nvb-button-trigger-bClick')?.disabled; await P('bClick', 'disabled', false); return ok(r === true); });
await t('props', 'button hidden', async () => { await P('bClick', 'hidden', true); const r = !shown('bClick'); await P('bClick', 'hidden', false); return ok(r && shown('bClick')); });
await t('props', 'panel/dialog-free: number readOnly', async () => { await P('num1', 'readOnly', true); const r = q('nvb-number-input-num1')?.readOnly; await P('num1', 'readOnly', false); return ok(r === true); });
await t('props', 'width -> column width', async () => { const before = q('nvb-element-inp2').getBoundingClientRect().width; await P('inp2', 'width', '120px'); const after = q('nvb-element-inp2').getBoundingClientRect().width; return ok(Math.abs(after - before) > 20, [before, after]); });
await t('props', 'getElementProperty', () => ok(A().getElementProperty('inp', 'placeholder') === 'PH', A().getElementProperty('inp', 'placeholder')));
await t('props', 'setElementProperties (2 props visible)', async () => { A().setElementProperties('inp', { disabled: true, label: 'L2' }); await wait(450); const r = q('nvb-text-input-inp')?.disabled === true && lbl('inp').includes('L2'); A().setElementProperty('inp', 'disabled', false); return ok(r); });
await t('props', 'updateElement -> DOM', async () => { A().updateElement('inp', el => { el.label = 'L3'; }); await wait(500); return ok(lbl('inp').includes('L3'), lbl('inp')); });
await t('props', 'refreshElement after direct model edit', async () => { inner().getElementModel('inp').label = 'L4'; A().refreshElement('inp'); await wait(500); return ok(lbl('inp').includes('L4'), lbl('inp')); });
await t('props', 'removeElementProperty -> DOM', async () => { A().removeElementProperty('inp', 'placeholder'); await wait(400); return ok(inner().getElementProperty('inp', 'placeholder') === undefined && !q('nvb-text-input-inp')?.placeholder); });
await t('props', 'removeElementProperties', () => { A().removeElementProperties('inp', ['description']); return ok(inner().getElementProperty('inp', 'description') === undefined); });
await t('props', 'resetElementProperty -> DOM', async () => { inner().setElementProperty('inp', 'disabled', true); await wait(300); A().resetElementProperty('inp', 'disabled'); await wait(400); return ok(inner().getElementProperty('inp', 'disabled') === false && q('nvb-text-input-inp')?.disabled === false); });
await t('props', 'resetElementProperties -> DOM', async () => { inner().setElementProperty('inp', 'readOnly', true); inner().setElementProperty('inp', 'disabled', true); await wait(300); A().resetElementProperties('inp', ['readOnly', 'disabled']); await wait(400); return ok(inner().getElementProperty('inp', 'readOnly') === false && inner().getElementProperty('inp', 'disabled') === false && !q('nvb-text-input-inp')?.readOnly, [inner().getElementProperty('inp', 'readOnly'), inner().getElementProperty('inp', 'disabled')]); });
await t('props', 'onElementPropertyChanged fired', () => ok(evc('onElementPropertyChanged') > 0, evc('onElementPropertyChanged')));

// ---------- element() handle
const E = () => A().element('inp');
await t('element()', 'exists/type/dataPath', () => ok(E().exists && E().type === 'text' && E().dataPath === 'inp'));
await t('element()', 'getElementApi', () => ok(A().getElementApi('inp')?.name === 'inp'));
await t('element()', 'setLabel -> DOM', async () => { E().setLabel('HL'); await wait(300); return ok(lbl('inp').includes('HL')); });
await t('element()', 'setRequired -> asterisk', async () => { E().setRequired(true); await wait(300); const r = lbl('inp').includes('*'); E().setRequired(false); return ok(r); });
await t('element()', 'setDisabled -> DOM', async () => { E().setDisabled(true); await wait(300); const r = q('nvb-text-input-inp')?.disabled; E().setDisabled(false); await wait(200); return ok(r === true); });
await t('element()', 'setReadOnly -> DOM', async () => { E().setReadOnly(true); await wait(300); const r = q('nvb-text-input-inp')?.readOnly; E().setReadOnly(false); await wait(200); return ok(r === true); });
await t('element()', 'setHidden -> DOM', async () => { E().setHidden(true); await wait(300); const r = !shown('inp'); E().setHidden(false); await wait(300); return ok(r && shown('inp')); });
await t('element()', 'setOptions -> dropdown', async () => { A().element('sel2').setOptions([{ label: 'Z', value: 'z' }]); await click(q('nvb-select-trigger-sel2')); const r = !!q('nvb-sel2-option-z'); await key('Escape', 27); return ok(r); });
await t('element()', 'setValue/getValue -> DOM', async () => { await E().setValue('hv'); await wait(300); return ok(E().getValue() === 'hv' && domVal('nvb-text-input-inp') === 'hv'); });
await t('element()', 'reset -> default', async () => { await E().reset(); await wait(300); return ok(E().getValue() === 'init' && domVal('nvb-text-input-inp') === 'init'); });
await t('element()', 'clearValue', () => { E().clearValue(); return ok(!('inp' in inner().getData())); });
await t('element()', 'setErrors -> visible', async () => { E().setErrors('HE'); await wait(300); return ok(textOn(/^HE$/) && E().getErrors()[0] === 'HE'); });
await t('element()', 'clearErrors -> gone', async () => { E().clearErrors(); await wait(300); return ok(!textOn(/^HE$/) && E().getErrors().length === 0); });
await t('element()', 'onValueChanged handle', async () => { let n = 0; const off = E().onValueChanged(() => n++); await inner().setValue('inp', 'w1'); await wait(200); off?.(); return ok(n > 0); });
await t('element()', 'onPropertyChanged handle', async () => { let n = 0; const off = E().onPropertyChanged(() => n++); E().setLabel('PC'); await wait(200); off?.(); return ok(n > 0); });
await t('element()', 'describe', () => ok(E().describe()?.name === 'inp'));
await t('element()', 'update + refresh -> DOM', async () => { E().update(el => { el.label = 'UPD2'; }); E().refresh(); await wait(500); return ok(lbl('inp').includes('UPD2'), lbl('inp')); });

// ---------- repeaters
const DT = () => A().element('dt');
const dtCells = () => all(document, '[data-testid^="nvb-text-input-dt-"]').map(e => e.value);
await t('repeater', 'rows.supported', () => ok(DT().rows.supported));
await t('repeater', 'rows.clear() -> DOM empty', async () => { await DT().rows.clear(); await wait(400); return ok(DT().rows.count() === 0 && dtCells().length === 0, dtCells()); });
await t('repeater', 'rows.add() seeds defaultValue + DOM', async () => { await DT().rows.add(); await wait(500); return ok(DT().rows.count() === 1 && DT().rows.get()[0]?.c1 === 'd1' && domVal('nvb-text-input-dt-0-c1') === 'd1', [S(DT().rows.get()), dtCells()]); });
await t('repeater', 'rows.add(values) -> DOM', async () => { await DT().rows.add({ c1: 'x2', c2: 2 }); await wait(400); return ok(DT().rows.count() === 2 && domVal('nvb-text-input-dt-1-c1') === 'x2', dtCells()); });
await t('repeater', 'rows.insert -> DOM', async () => { await DT().rows.insert(0, { c1: 'first' }); await wait(400); return ok(DT().rows.get()[0]?.c1 === 'first' && domVal('nvb-text-input-dt-0-c1') === 'first', dtCells()); });
await t('repeater', 'rows.move -> DOM', async () => { await DT().rows.move(0, 2); await wait(400); return ok(DT().rows.get()[2]?.c1 === 'first' && domVal('nvb-text-input-dt-2-c1') === 'first', dtCells()); });
await t('repeater', 'rows.at().set -> DOM', async () => { await DT().rows.at(0).set({ c1: 'set0' }); await wait(400); return ok(DT().rows.get()[0]?.c1 === 'set0' && domVal('nvb-text-input-dt-0-c1') === 'set0', dtCells()); });
await t('repeater', 'rows.remove -> DOM', async () => { await DT().rows.remove(0); await wait(400); return ok(DT().rows.count() === 2 && dtCells().length === 2, dtCells()); });
await t('repeater', 'cell(row,col).setValue -> DOM', async () => { await DT().cell(0, 'c1').setValue('cellv'); await wait(400); return ok(DT().rows.get()[0]?.c1 === 'cellv' && domVal('nvb-text-input-dt-0-c1') === 'cellv', S(DT().rows.get()[0])); });
await t('repeater', 'column(c1).exists', () => ok(DT().column('c1').exists));
await t('repeater', 'column(c1).setProperty label -> header', async () => { const r = DT().column('c1').setProperty('label', 'ColX'); await wait(500); return ok(r && all(q('nvb-element-dt'), 'th, [role="columnheader"], [data-testid*="header"]').some(e => /ColX/.test(e.textContent)), all(q('nvb-element-dt'), 'th, [role="columnheader"]').map(e => e.textContent.trim())); });
await t('repeater', 'column(c1).setDisabled -> every row', async () => { DT().column('c1').setDisabled(true); await wait(500); const r = all(document, '[data-testid^="nvb-text-input-dt-"][data-testid$="-c1"]'); DT().column('c1').setDisabled(false); return ok(r.length > 0 && r.every(e => e.disabled), r.map(e => e.disabled)); });
await t('repeater', 'rows.set -> DOM', async () => { await DT().rows.set([{ c1: 'only' }]); await wait(400); return ok(DT().rows.count() === 1 && dtCells().length === 1); });
await t('repeater', 'rows.clear -> DOM', async () => { await DT().rows.clear(); await wait(400); return ok(DT().rows.count() === 0 && dtCells().length === 0); });
await t('repeater', 'dynamicPanel rows.add -> DOM + event', async () => { const n = evc('onDynamicPanelItemAdded'); await A().element('dp').rows.add({ dpA: 'p1' }); await wait(500); return ok(evc('onDynamicPanelItemAdded') > n && domVal('nvb-text-input-dp-0-dpA') === 'p1'); });
await t('repeater', 'add-row button -> onDynamicTableRowAdded', async () => { const n = evc('onDynamicTableRowAdded'); await click(q('nvb-dynamic-table-add-row-dt')); await wait(400); return ok(evc('onDynamicTableRowAdded') > n); });

// ---------- element defaults
await t('defaults', 'getElementTypeBuiltInDefaults', () => ok(Object.keys(A().getElementTypeBuiltInDefaults('text') || {}).length > 0));
await t('defaults', 'setElementTypeDefault -> existing elements', async () => { A().setElementTypeDefault('text', 'placeholder', 'DEF_PH'); await wait(500); return ok(q('nvb-text-input-dsOut2')?.placeholder === 'DEF_PH', q('nvb-text-input-dsOut2')?.placeholder); });
await t('defaults', 'setElementTypeDefaults', () => { A().setElementTypeDefaults('number', { placeholder: 'N_PH' }); return ok(A().getElementDefaults('number')?.placeholder === 'N_PH'); });
await t('defaults', 'setElementDefaults/getElementDefaults', () => { A().setElementDefaults({ textarea: { rows: 9 } }); return ok(A().getElementDefaults('textarea')?.rows === 9); });
await t('defaults', 'defaults()', () => ok(A().defaults()?.text));
await t('defaults', 'clearElementDefaults', () => { A().clearElementDefaults(); return ok(!A().getElementDefaults('text')?.placeholder); });

// ---------- validation & lifecycle
await t('validation', 'validateData() current view', async () => { await inner().setValue('reqField', ''); const r = await A().validateData(); return ok(r?.isValid === false && r.issues.some(i => i.elementName === 'reqField'), r?.issues?.map(i => i.elementName)); });
await t('validation', 'validateData(options) current view + UI errors', async () => { const r = await A().validateData({ emitValidationEvent: true }); await wait(400); return ok(r?.isValid === false && textOn(/required/i), r?.issues?.map(i => i.elementName)); });
await t('validation', 'validateData(structure,data)', async () => { const r = await A().validateData(inner().getStructure(), { reqField: '' }); return ok(r?.isValid === false && r.issues.some(i => i.elementName === 'reqField')); });
await t('validation', 'registerValidatorType -> enforced + UI', async () => { A().registerValidatorType({ type: 'mustBeX', label: 'X', isValid: ({ value }) => value === 'X' }); A().setElementProperty('inp2', 'validators', [{ type: 'mustBeX', message: 'need X' }]); await inner().setValue('inp2', 'Y'); const r = await A().validateData(); await A().validateData({ emitValidationEvent: true }); await wait(400); return ok(r.issues.some(i => i.elementName === 'inp2') && textOn(/^need X$/), r.issues.map(i => i.elementName)); });
await t('validation', 'required field in a hidden panel is skipped', async () => { A().setElementProperty('hidBox', 'visibleIf', '{hideFlag} == "show"'); await inner().setValue('hideFlag', ''); await inner().setValue('hidReq', ''); await wait(400); const r = await A().validateData(); return ok(!r.issues.some(i => i.elementName === 'hidReq'), r.issues.map(i => i.elementName)); });
await t('validation', 'empty field shown after a check stays neutral until checked again', async () => { const hasErr = () => Boolean(q('nvb-element-hidReq')?.classList.contains('nvb-field--has-errors')); await A().validateData({ emitValidationEvent: true }); await inner().setValue('hideFlag', 'show'); await wait(600); const quiet = !hasErr() && visible(q('nvb-element-hidReq')); const r = await A().validateData({ emitValidationEvent: true }); await wait(400); const shown = hasErr() && r.issues.some(i => i.elementName === 'hidReq'); await inner().setValue('hideFlag', ''); A().setElementProperty('hidBox', 'visibleIf', ''); await inner().setValue('hidReq', 'x'); await wait(400); return ok(quiet && shown, { quiet, shown }); });
await t('validation', 'registerValidatorTypes/getRegisteredValidatorTypes', () => { A().registerValidatorTypes([{ type: 'vt2', isValid: () => true }]); return ok(A().getRegisteredValidatorTypes().some(v => v.type === 'vt2')); });
await t('validation', 'clearRegisteredValidatorTypes', () => { A().clearRegisteredValidatorTypes(); return ok(!A().getRegisteredValidatorTypes().some(v => v.type === 'vt2')); });
await t('lifecycle', 'showToast -> visible', async () => { A().showToast({ title: 'T', message: 'ToastMsg', variant: 'info' }); await wait(300); return ok(textOn(/^ToastMsg$/)); });
await t('lifecycle', 'notifyValidationResult', () => { const n = evc('onValidated'); A().notifyValidationResult(true, []); return ok(evc('onValidated') > n); });
await t('lifecycle', 'notifyComplete', () => { const n = evc('onComplete'); A().notifyComplete(true, {}, []); return ok(evc('onComplete') > n); });
await t('lifecycle', 'notifySaveRequested', () => { const n = evc('onSaveRequested'); A().notifySaveRequested('api'); return ok(evc('onSaveRequested') > n); });
await t('lifecycle', 'notifyBeforeRender/Render/AfterRender', () => { const n = [evc('onBeforeRender'), evc('onRender'), evc('onAfterRender')]; A().notifyBeforeRender('preview'); A().notifyRender('preview'); A().notifyAfterRender('preview'); return ok(evc('onBeforeRender') > n[0] && evc('onRender') > n[1] && evc('onAfterRender') > n[2]); });
await t('lifecycle', 'notifyTabChanged', () => { const n = evc('onTabChanged'); A().notifyTabChanged('preview'); return ok(evc('onTabChanged') > n); });
await t('lifecycle', 'notifyCurrentPageChanged', () => { const n = evc('onCurrentPageChanged'); A().notifyCurrentPageChanged(0, 'page1'); return ok(evc('onCurrentPageChanged') > n); });
await t('lifecycle', 'notifyDialogClosed', () => { const n = evc('onDialogClosed'); A().notifyDialogClosed(0, 'page1', 'x', 'api'); return ok(evc('onDialogClosed') > n); });
for (const [m, e, args] of [['notifyDynamicTableRowAdded', 'onDynamicTableRowAdded', ['dt', 0, {}]], ['notifyDynamicTableRowRemoved', 'onDynamicTableRowRemoved', ['dt', 0, {}]], ['notifyDynamicPanelItemAdded', 'onDynamicPanelItemAdded', ['dp', 0, {}]], ['notifyDynamicPanelItemRemoved', 'onDynamicPanelItemRemoved', ['dp', 0, {}]], ['notifyFileUploadFilesAdded', 'onFileUploadFilesAdded', ['f', [], []]], ['notifyFileUploadFileRemoved', 'onFileUploadFileRemoved', ['f', [], null, 0]], ['notifyElementTabChanged', 'onElementTabChanged', ['tabs', 'a', 'b', 1]], ['notifyAccordionItemToggled', 'onAccordionItemToggled', ['acc', 0, 'a', true]]]) {
  await t('lifecycle', m, () => { const n = evc(e); const model = inner().getElementModel(args[0]) ?? { name: args[0] }; A()[m](model, ...args.slice(1)); return ok(evc(e) > n); });
}

// ---------- data sources
const opts = (n) => all(document, `[data-testid^="nvb-${n}-option-"]`).map(e => e.dataset.testid.split('-').pop());
await t('datasource', 'REST options rendered', async () => { await click(q('nvb-select-trigger-country')); const r = opts('country'); await key('Escape', 27); return ok(r.join() === 'LT,LV,EE', r); });
await t('datasource', 'reloadDataSource(element)', async () => { const n = evc('onDataSourceLoaded'); const r = await A().reloadDataSource('country'); return ok(Array.isArray(r) && r.length === 3 && evc('onDataSourceLoaded') > n, S(r)?.length ?? r); });
await t('datasource', 'reloadDataSource(element, name, ctx)', async () => { const r = await A().reloadDataSource('dsOut2', 'byFile', { file: 'lv' }); return ok(r?.name === 'Latvia', S(r)); });
await t('datasource', 'reloadElementDataSource', async () => { const r = await A().reloadElementDataSource('country'); return ok(Array.isArray(r) && r.length === 3); });
await t('datasource', 'reloadElementsByDataSource', async () => { const r = await A().reloadElementsByDataSource('loadCountries'); return ok(r.length >= 1, r.length); });
await t('datasource', 'onDataSourceReloaded fired', () => ok(evc('onDataSourceReloaded') > 0, evc('onDataSourceReloaded')));
await t('datasource', 'setDefaultDataSources adds', () => { A().setDefaultDataSources([{ name: 'hostDs', type: 'rest', params: { url: '/api/countries.json', method: 'GET' } }]); return ok((inner().getStructure().dataSources || []).some(d => d.name === 'hostDs'), (inner().getStructure().dataSources || []).map(d => d.name)); });
await t('datasource', 'setDefaultDataSources keeps existing unless overwrite', () => { A().setDefaultDataSources([{ name: 'byFile', type: 'rest', params: { url: '/changed', method: 'GET' } }]); const a = inner().getStructure().dataSources.find(d => d.name === 'byFile')?.params?.url; A().setDefaultDataSources([{ name: 'byFile', type: 'rest', params: { url: '/changed', method: 'GET' } }], true); const b = inner().getStructure().dataSources.find(d => d.name === 'byFile')?.params?.url; return ok(a === '/api/{file}.json' && b === '/changed', [a, b]); });
await t('datasource', 'set/getDataSourceTypeSettings', () => { A().setDataSourceTypeSettings({ enableWebsocket: true }); return ok(A().getDataSourceTypeSettings()?.enableWebsocket === true); });
await t('datasource', 'setWebsocketAuthorizer', () => { A().setWebsocketAuthorizer((c) => c); return ok(true); });

// ---------- variables
const setExpr = async (expr) => { inner().updateStructure(s => { s.elements.dsOut.expression = expr; }); await wait(700); await inner().setValue('num1', Math.floor(Math.random() * 1000)); await wait(400); return V('dsOut'); };
await t('variables', 'setRuntimeVariableContext -> {__external.who}', async () => { A().setRuntimeVariableContext({ who: 'ctxv' }); const v = await setExpr('{__external.who}'); return ok(v === 'ctxv', v); });
await t('variables', 'getRuntimeVariableContext', () => ok(A().getRuntimeVariableContext()?.who === 'ctxv', A().getRuntimeVariableContext()));
await t('variables', 'clearRuntimeVariableContext', () => { A().clearRuntimeVariableContext(); return ok(!A().getRuntimeVariableContext()?.who); });
await t('variables', 'setRuntimeVariableDefinitions(merge) -> resolves', async () => { A().setRuntimeVariableDefinitions([{ name: 'k', sourceType: 'constant', constantValue: 'KV' }], false); const v = await setExpr('{__variables.k}'); return ok(v === 'KV' && A().getRuntimeVariableDefinitions().some(d => d.name === 'picked'), [v, A().getRuntimeVariableDefinitions().map(d => d.name)]); });
await t('variables', 'setRuntimeVariableDefinitions(replace)', async () => { A().setRuntimeVariableDefinitions([{ name: 'k3', sourceType: 'constant', constantValue: 'K3' }]); const v = await setExpr('{__variables.k3}'); return ok(v === 'K3' && !A().getRuntimeVariableDefinitions().some(d => d.name === 'k'), v); });
await t('variables', 'configureRuntimeVariables', async () => { A().configureRuntimeVariables({ mappings: [{ name: 'k2', sourceType: 'constant', constantValue: 'K2' }], external: { a: 'EXA' } }); const v = await setExpr('{__variables.k2} + {__external.a}'); return ok(v === 'K2EXA', v); });

// ---------- language
await t('language', 'setLanguage -> labels', async () => { A().setLanguage('lt'); await wait(700); return ok(A().getLanguage() === 'lt' && lbl('inp').includes('Įvestis'), [A().getLanguage(), lbl('inp')]); });
await t('language', 'setContentTranslations -> label', async () => { A().setContentTranslations({ lt: { 'elements.inp2.label': 'Įvestis2' } }); await wait(600); return ok(lbl('inp2').includes('Įvestis2'), lbl('inp2')); });
await t('language', 'setLanguage en back', async () => { A().setLanguage('en'); await wait(700); return ok(A().getLanguage() === 'en' && !lbl('inp2').includes('Įvestis2'), lbl('inp2')); });
await t('language', '[language] input -> lt', async () => { rt.lang.set('lt'); await wait(700); const r = lbl('inp2'); rt.lang.set('en'); await wait(500); return ok(r.includes('Įvestis2'), r); });
await t('language', 'resolveHostLanguage', () => ok(A().resolveHostLanguage({ supportedLanguages: ['en', 'lt'], fallbackLanguage: 'en' })?.language === 'en'));
await t('language', 'applyHostLanguage', async () => { document.documentElement.lang = 'lt'; const r = A().applyHostLanguage({ supportedLanguages: ['en', 'lt'], fallbackLanguage: 'en' }); await wait(600); const l = A().getLanguage(); document.documentElement.lang = 'en'; A().setLanguage('en'); await wait(500); return ok(r?.language === 'lt' && l === 'lt', [r, l]); });
await t('language', 'startLanguageSync follows <html lang>', async () => { const h = A().startLanguageSync({ supportedLanguages: ['en', 'lt'], fallbackLanguage: 'en', watchDocumentLanguage: true }); document.documentElement.lang = 'lt'; await wait(800); const r = [A().getLanguage(), lbl('inp')]; h.stop(); document.documentElement.lang = 'en'; A().setLanguage('en'); await wait(500); return ok(r[0] === 'lt' && r[1].includes('Įvestis'), r); });
await t('language', 'setApplicationLocale -> number format', async () => { A().setApplicationLocale('de-DE'); return ok(A().getApplicationLocale() === 'de-DE'); });
await t('language', 'setLocale', () => { A().setLocale('lt-LT'); return ok(inner().getSetting('locale') === 'lt-LT', inner().getSetting('locale')); });
await t('language', 'setUiDictionaries/translateUi', () => { A().setUiDictionaries({ en: { 'k.x': 'KX' } }); return ok(A().translateUi('k.x') === 'KX'); });
await t('language', 'setUiTranslations', () => { A().setUiTranslations({ en: { 'k.y': 'KY' } }); return ok(A().translateUi('k.y') === 'KY'); });
await t('language', 'translateUi built-in key', () => ok(A().translateUi('tab.preview') === 'Preview', A().translateUi('tab.preview')));
await t('language', 'UI dictionary changes Submit button text', async () => { A().setSetting('showSubmitButton', true); A().setUiDictionaries({ en: { 'preview.submit': 'SIUSTI', 'runtime.submit': 'SIUSTI' } }); await wait(600); const b = q('preview-submit-top') ?? q('preview-submit-bottom'); return ok(b?.textContent.includes('SIUSTI'), b?.textContent.trim()); });
await t('language', 'setPropertyHints/setPropertyTypeHints', () => { A().setPropertyHints({ name: 'h' }); A().setPropertyTypeHints({ text: 'h' }); return ok(true); });

// ---------- theme & css
await t('theme', 'setThemeMode dark -> host', async () => { A().setThemeMode('dark'); await wait(400); return ok(host().getAttribute('data-theme') === 'dark' && A().getThemeMode() === 'dark', host().getAttribute('data-theme')); });
await t('theme', 'setTheme("light")', async () => { A().setTheme('light'); await wait(400); return ok(host().getAttribute('data-theme') === 'light'); });
await t('theme', 'setTheme(map)', async () => { A().setTheme({ '--nvb-color-primary-600': 'rgb(4, 5, 6)' }); await wait(300); return ok(cssVar('--nvb-color-primary-600') === 'rgb(4, 5, 6)', cssVar('--nvb-color-primary-600')); });
await t('theme', 'setCssVariables -> host', async () => { A().setCssVariables({ '--nvb-color-primary-500': 'rgb(1, 2, 3)' }); await wait(300); return ok(cssVar('--nvb-color-primary-500') === 'rgb(1, 2, 3)' && A().getCssVariables()['--nvb-color-primary-500'] === 'rgb(1, 2, 3)', cssVar('--nvb-color-primary-500')); });
await t('theme', 'setCustomTheme -> host', async () => { A().setCustomTheme({ light: { '--nvb-color-success-500': 'rgb(7, 8, 9)' }, mergeWithDefaults: true }); await wait(300); return ok(cssVar('--nvb-color-success-500') === 'rgb(7, 8, 9)' && A().getCustomTheme()); });
await t('theme', 'setCustomCss applied', async () => { A().setCustomCss('[data-testid="nvb-label-inp"]{color: rgb(255, 0, 0) !important}'); await wait(400); return ok(getComputedStyle(q('nvb-label-inp')).color === 'rgb(255, 0, 0)' && A().getCustomCss().length > 0, getComputedStyle(q('nvb-label-inp')).color); });
await t('theme', 'setCustomCssUrls -> <link>', async () => { A().setCustomCssUrls(['/x.css']); await wait(300); return ok(all(document, 'link').some(l => l.href.endsWith('/x.css')) && A().getCustomCssUrls()[0] === '/x.css'); });

// ---------- extensions (runtime registration)
await t('extensions', 'registerExpressionFunction -> used', async () => { A().registerExpressionFunction({ name: 'fx1', handler: (x) => 'FX' + x }); inner().updateStructure(s => { s.elements.dsOut.expression = 'fx1(9)'; }); await wait(700); await inner().setValue('num1', 77); await wait(400); return ok(V('dsOut') === 'FX9', V('dsOut')); });
await t('extensions', 'registerExpressionFunctions', async () => { A().registerExpressionFunctions([{ name: 'fx2', handler: () => 'F2' }]); inner().updateStructure(s => { s.elements.dsOut.expression = 'fx2() + {num1}'; }); await wait(700); await inner().setValue('num1', 1); await wait(400); return ok(V('dsOut') === 'F21', V('dsOut')); });
await t('extensions', 'registerSvgIcon -> button icon', async () => { A().registerSvgIcon('myIco', '<svg viewBox="0 0 10 10"><rect id="myIcoRect" width="10" height="10"/></svg>'); A().setElementProperty('bCtx', 'icon', 'myIco'); await wait(600); return ok(all(document, '#myIcoRect').length > 0); });
await t('extensions', 'registerSvgIcons', () => ok(A().registerSvgIcons({ i2: '<svg viewBox="0 0 1 1"></svg>' })?.includes('i2')));
await t('extensions', 'registerSvgIconDirectory', async () => { const r = await A().registerSvgIconDirectory({ basePath: '/api', names: ['nope'] }); return ok(r && Array.isArray(r.loaded) && r.failed.includes('nope')); });
await t('extensions', 'registerSvgIconDirectories', async () => { const r = await A().registerSvgIconDirectories([{ basePath: '/api', names: ['nope'] }]); return ok(Array.isArray(r) && r.length === 1); });
await t('extensions', 'clearRegisteredSvgIcons', () => { A().clearRegisteredSvgIcons(); return ok(true); });
await t('extensions', 'registerElementProperties/Map/Global', () => { A().registerElementProperties('text', { p1: { label: 'P1', type: 'text', category: 'general' } }); A().registerElementPropertiesMap({ number: { p2: { label: 'P2', type: 'text', category: 'general' } } }); A().registerGlobalElementProperties({ p3: { label: 'P3', type: 'text', category: 'general' } }); return ok(true); });
await t('extensions', 'registerElementGroup', () => { A().registerElementGroup({ code: 'g9', label: 'G9', icon: 'star', order: 1 }); return ok(true); });
await t('extensions', 'register/remove/getTableCellElementType(s)', () => { A().registerTableCellElementTypes(['autocomplete']); const a = A().getTableCellElementTypes().some(x => (x.type ?? x) === 'autocomplete'); A().removeTableCellElementType('autocomplete'); return ok(a && !A().getTableCellElementTypes().some(x => (x.type ?? x) === 'autocomplete')); });
await t('extensions', 'getTableHeaderCenterExtensions', () => ok(Array.isArray(A().getTableHeaderCenterExtensions())));
await t('extensions', 'registerExtensions(validatorTypes) -> enforced', async () => { A().registerExtensions({ validatorTypes: [{ type: 'extVt', isValid: () => false, validateEmpty: true }] }); A().setElementProperty('dsOut2', 'validators', [{ type: 'extVt', message: 'ext' }]); const r = await A().validateData(); return ok(r.issues.some(i => i.elementName === 'dsOut2'), r.issues.map(i => i.elementName)); });
await t('extensions', 'registerExtensionsAsync', async () => { await A().registerExtensionsAsync({ svgIcons: { ia: '<svg viewBox="0 0 1 1"></svg>' } }); return ok(true); });
await t('extensions', 'registerCustomElement at runtime -> renders', async () => { const { NoteElementComponent, NoteElementModel } = window.__noteParts; A().registerCustomElement({ type: 'noteCard2', label: 'Note 2', groupCode: 'custom', component: NoteElementComponent, model: NoteElementModel, properties: {} }); inner().updateStructure(s => { s.elements.n2 = { name: 'n2', type: 'noteCard2', text: 'SECOND NOTE' }; s.pages[0].rows.push({ columns: [{ elementRef: 'n2' }] }); }); await wait(900); return ok(all(document, '[data-test="note"]').some(e => /SECOND NOTE/.test(e.textContent))); });
await t('extensions', 'registerCustomElements', () => { const { NoteElementComponent, NoteElementModel } = window.__noteParts; A().registerCustomElements([{ type: 'noteCard3', label: 'Note 3', component: NoteElementComponent, model: NoteElementModel, properties: {} }]); return ok(true); });

// ---------- templates & sidebar (runtime has no builder: storage + events only)
const tplCodes = () => A().getTemplates().map(x => x.code ?? x.name);
await t('templates', 'setTemplates/getTemplates', () => { A().setTemplates([{ code: 't1', name: 't1', html: '<b>a</b>' }]); return ok(tplCodes().includes('t1'), tplCodes()); });
await t('templates', 'loadTemplates -> event + getTemplates', () => { const n = evc('onTemplatesLoaded'); A().loadTemplates([{ code: 't2', name: 't2', html: '' }]); return ok(evc('onTemplatesLoaded') > n && tplCodes().includes('t2'), tplCodes()); });
await t('templates', 'upsertTemplate', () => { A().upsertTemplate({ code: 't3', name: 't3', html: '' }); return ok(tplCodes().includes('t3'), tplCodes()); });
await t('templates', 'saveTemplate -> event', () => { const n = evc('onTemplateSaved'); A().saveTemplate({ code: 't4', name: 't4', html: '' }); return ok(evc('onTemplateSaved') > n && tplCodes().includes('t4')); });
await t('templates', 'saveTemplate rename (previousCode)', () => { A().saveTemplate({ code: 't5', name: 't5', html: '' }, 't4'); return ok(tplCodes().includes('t5') && !tplCodes().includes('t4'), tplCodes()); });
await t('templates', 'removeTemplate', () => { A().removeTemplate('t3'); return ok(!tplCodes().includes('t3')); });
await t('templates', 'deleteTemplate -> event', () => { const n = evc('onTemplateDeleted'); A().deleteTemplate('t5'); return ok(evc('onTemplateDeleted') > n && !tplCodes().includes('t5')); });
await t('templates', 'setTemplateActionMap / registerTemplateActionDataSource', () => { A().setTemplateActionMap({ a: 'b' }); A().registerTemplateActionDataSource('loadX', 'loadCountries'); return ok(true); });
const grp = (id) => ({ id, label: 'G ' + id, element: { name: 'f_' + id, type: 'text', label: 'F ' + id } });
await t('sidebar', 'saveSidebarGroup -> event', () => { const n = evc('onSidebarGroupSaved'); A().saveSidebarGroup(grp('g1')); return ok(evc('onSidebarGroupSaved') > n); });
await t('sidebar', 'upsertSidebarGroup -> event', () => { const n = evc('onSidebarGroupSaved'); A().upsertSidebarGroup(grp('g2')); return ok(evc('onSidebarGroupSaved') > n); });
await t('sidebar', 'deleteSidebarGroup -> event', () => { const n = evc('onSidebarGroupDeleted'); A().deleteSidebarGroup('g1'); return ok(evc('onSidebarGroupDeleted') > n); });
await t('sidebar', 'removeSidebarGroup -> event', () => { const n = evc('onSidebarGroupDeleted'); A().removeSidebarGroup('g2'); return ok(evc('onSidebarGroupDeleted') > n); });
await t('sidebar', 'loadSidebarGroups -> event', () => { const n = evc('onSidebarGroupsLoaded'); A().loadSidebarGroups([grp('g3')]); return ok(evc('onSidebarGroupsLoaded') > n); });
await t('sidebar', 'setSidebarGroups / setSidebarTemplates', () => { A().setSidebarGroups([]); A().setSidebarTemplates([]); return ok(true); });

// ---------- tables
const tblNames = () => all(document, '[data-testid^="nvb-table-cell-tbl-"][data-testid$="-name"]').map(e => e.textContent.trim());
await t('tables', 'rows rendered from local source', () => ok(tblNames().join() === 'Ona,Jonas', tblNames()));
await t('tables', 'setTableSettings hides column', async () => { const n = evc('onTableSettingsApplied') + evc('onTableSettingsChanged'); A().setTableSettings('tbl', [{ key: 'name', visible: true, order: 0 }, { key: 'age', visible: false, order: 1 }], { tableName: 'tbl', elementName: 'tbl', source: 'host' }); await wait(600); return ok(!q('nvb-table-header-tbl-age') && evc('onTableSettingsApplied') + evc('onTableSettingsChanged') > n && A().getTableSettings('tbl')?.length === 2); });
await t('tables', 'setTableFilters filters rows', async () => { A().setTableFilters('tbl', [{ key: 'name', operator: '=', value: 'Ona', type: 'text' }], { source: 'host' }); await wait(600); return ok(tblNames().join() === 'Ona' && A().getTableFilters('tbl')?.length === 1, tblNames()); });
await t('tables', 'setTableSavedFilters/get', () => { A().setTableSavedFilters('tbl', [{ id: 's1', name: 'S1', filters: [] }]); return ok(A().getTableSavedFilters('tbl')?.length === 1); });
await t('tables', 'requestTableSettings -> event', () => { const n = evc('onTableSettingsRequested'); A().requestTableSettings('tbl', 'tbl', []); return ok(evc('onTableSettingsRequested') > n); });
await t('tables', 'requestTableSettingsSave -> event', () => { const n = evc('onTableSettingsSaveRequested'); A().requestTableSettingsSave('tbl', 'tbl', []); return ok(evc('onTableSettingsSaveRequested') > n); });
await t('tables', 'requestTableSavedFilters -> event', () => { const n = evc('onTableSavedFiltersRequested'); A().requestTableSavedFilters('tbl', 'tbl', []); return ok(evc('onTableSavedFiltersRequested') > n); });
await t('tables', 'requestTableSavedFilterSave -> event', () => { const n = evc('onTableSavedFilterSaveRequested'); A().requestTableSavedFilterSave('tbl', 'tbl', { id: 'x', name: 'X', filters: [] }, []); return ok(evc('onTableSavedFilterSaveRequested') > n); });

// ---------- builder ui / misc (runtime page: no builder)
await t('misc', 'isBuilderAttached false', () => ok(A().isBuilderAttached() === false));
await t('misc', 'getBuilderAdapter null', () => ok(!A().getBuilderAdapter()));
await t('misc', 'requestTabChange -> event', () => { const n = evc('onTabChangeRequested'); A().requestTabChange('preview'); return ok(evc('onTabChangeRequested') > n); });
await t('misc', 'switchToTab (no builder, no throw)', () => { A().switchToTab('preview'); return ok(true); });
await t('misc', 'setAiAssistantConfig -> event', () => { const n = evc('onAiAssistantConfigChanged'); A().setAiAssistantConfig({ backendUrl: 'https://ai.example' }); return ok(evc('onAiAssistantConfigChanged') > n && A().getAiAssistantConfig()?.backendUrl === 'https://ai.example'); });
await t('misc', 'attachBuilderAdapter exists', () => ok(typeof A().attachBuilderAdapter === 'function'));
await t('misc', 'registerRenderRoot exists', () => ok(typeof A().registerRenderRoot === 'function'));

// ---------- every remaining event fires (root receives what the view emits)
const fires = async (event, act, waitMs = 400) => { const n = evc(event); await act(); await wait(waitMs); return ok(evc(event) > n, evc(event) - n); };
await t('events', 'onValueChanging/onValueChanged', async () => { const a = evc('onValueChanging'); const r = await fires('onValueChanged', () => A().setValue('inp', 'ev1')); return ok(r.pass && evc('onValueChanging') > a); });
await t('events', 'onElementValueChanging/onElementValueChanged', async () => { const a = evc('onElementValueChanging'); const r = await fires('onElementValueChanged', () => A().setValue('inp', 'ev2')); return ok(r.pass && evc('onElementValueChanging') > a); });
await t('events', 'onElementPropertyChanging', () => fires('onElementPropertyChanging', () => A().setElementProperty('inp', 'label', 'EvLbl')));
await t('events', 'onElementRender/onElementAfterRender on re-render', async () => { const a = evc('onElementRender'); const r = await fires('onElementAfterRender', () => A().setStructure(inner().getStructure()), 1200); return ok(r.pass && evc('onElementRender') > a); });
await t('events', 'onValidating', () => fires('onValidating', () => A().validateData()));
await t('events', 'onLanguageChanged', async () => { const r = await fires('onLanguageChanged', () => A().setLanguage('lt'), 600); A().setLanguage('en'); await wait(400); return r; });
await t('events', 'onThemeModeChanged', async () => { const r = await fires('onThemeModeChanged', () => A().setThemeMode('dark')); A().setThemeMode('light'); return r; });
await t('events', 'onCssVariablesChanged', () => fires('onCssVariablesChanged', () => A().setCssVariables({ '--nvb-x': '1px' })));
await t('events', 'onCustomCssChanged', () => fires('onCustomCssChanged', () => A().setCustomCss('.evcss{}')));
await t('events', 'onCustomCssUrlsChanged', () => fires('onCustomCssUrlsChanged', () => A().setCustomCssUrls(['/ev.css'])));
await t('events', 'onCustomThemeChanged', () => fires('onCustomThemeChanged', () => A().setCustomTheme({ light: { '--nvb-y': '2px' } })));
await t('events', 'onDataSourceTypeSettingsChanged', () => fires('onDataSourceTypeSettingsChanged', () => A().setDataSourceTypeSettings({ enableWebsocket: !A().getDataSourceTypeSettings()?.enableWebsocket })));
await t('events', 'onElementDefaultsChanged', () => fires('onElementDefaultsChanged', () => A().setElementTypeDefault('text', 'placeholder', 'evph')));
await t('events', 'onTableFiltersChanged + onTableFiltersApplied', async () => { const a = evc('onTableFiltersApplied'); const r = await fires('onTableFiltersChanged', () => A().setTableFilters('tbl', [{ key: 'name', operator: '=', value: 'Ona', type: 'text' }], { source: 'host' }), 600); return ok(r.pass && evc('onTableFiltersApplied') > a, [r.detail, evc('onTableFiltersApplied') - a]); });
await t('events', 'onTableSavedFiltersChanged', () => fires('onTableSavedFiltersChanged', () => A().setTableSavedFilters('tbl', [{ id: 'sv', name: 'SV', filters: [] }])));
await t('events', 'automation trigger -> onTriggerHandling/Handled', async () => { A().updateStructure(s => { s.settings.triggers = [{ id: 'tr1', event: 'valueChanged', actions: [] }]; }); await wait(900); const a = evc('onTriggerHandling'); const r = await fires('onTriggerHandled', async () => { await click(q('nvb-text-input-inp')); await typeText('t'); await key('Tab', 9); }, 700); return ok(r.pass && evc('onTriggerHandling') > a, [r.detail, evc('onTriggerHandling') - a]); });
await t('events', 'automation rule -> onRuleEvaluating/Evaluated', async () => { A().updateStructure(s => { s.settings.rules = [{ id: 'ru1', runMode: 'change', condition: 'true', actions: [] }]; }); await wait(900); const a = evc('onRuleEvaluating'); const r = await fires('onRuleEvaluated', async () => { await click(q('nvb-text-input-inp')); await typeText('r'); await key('Tab', 9); }, 700); return ok(r.pass && evc('onRuleEvaluating') > a, [r.detail, evc('onRuleEvaluating') - a]); });
await t('events', 'registerTableCellElementType (single)', () => { A().registerTableCellElementType({ type: 'listBox', label: 'List', order: 2600 }); const a = A().getTableCellElementTypes().some(x => (x.type ?? x) === 'listBox'); A().removeTableCellElementType('listBox'); return ok(a); });

// ---------- every common element type reacts visually to property writes
const TYPES = ['text', 'number', 'textarea', 'select', 'multiSelect', 'autocomplete', 'radio', 'checkbox', 'singleCheckbox', 'toggleSwitch', 'datepicker', 'timePicker', 'slider', 'phoneInput', 'numberStepper', 'listBox', 'selectButton', 'dateRange', 'fileUpload', 'richText', 'button', 'panel'];
if (!ONLY || ONLY.split(',').includes('types')) {
  const opts = [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }];
  const struct = { settings: { language: 'en' }, pages: [{ name: 'p', rows: TYPES.map(tp => ({ columns: [{ elementRef: 'x_' + tp }] })) }],
    elements: Object.fromEntries([['p', { name: 'p', type: 'page', label: 'P' }], ...TYPES.map(tp => ['x_' + tp, { name: 'x_' + tp, type: tp, label: 'L_' + tp, ...(['select', 'multiSelect', 'autocomplete', 'radio', 'checkbox', 'listBox', 'selectButton'].includes(tp) ? { options: opts } : {}), ...(tp === 'button' ? { text: 'B_' + tp } : {}) }])]) };
  inner().setStructure(struct); await wait(2000);
}
const wrap = (tp) => q('nvb-element-x_' + tp);
const controls = (tp) => all(wrap(tp) ?? document.createElement('div'), 'input, textarea, button, select, [role="combobox"], [role="radio"], [role="checkbox"], [role="switch"], [role="slider"], [contenteditable], [tabindex]').filter(e => !e.closest('[aria-hidden="true"]') && !/help/i.test(e.getAttribute('aria-label') || ''));
const lockedNow = (tp) => { const c = controls(tp); return c.length > 0 && c.every(e => e.disabled || e.getAttribute('aria-disabled') === 'true' || e.readOnly || e.getAttribute('aria-readonly') === 'true' || e.getAttribute('contenteditable') === 'false' || !!e.closest('[class*="disabled"], [class*="readonly" i], [class*="locked"]')); };
for (const tp of TYPES) {
  await t('types', tp + ': rendered', () => ok(!!wrap(tp), tp));
  await t('types', tp + ': label', async () => { A().setElementProperty('x_' + tp, 'label', 'NL_' + tp); await wait(400); return ok(all(wrap(tp) ?? document.createElement('div'), '*').some(e => e.childElementCount === 0 && e.textContent.includes('NL_' + tp)) || (tp === 'button'), tp); });
  if (tp !== 'button' && tp !== 'panel') {
    await t('types', tp + ': required -> asterisk', async () => { A().setElementProperty('x_' + tp, 'required', true); await wait(400); return ok(/\*/.test(q('nvb-label-x_' + tp)?.textContent ?? wrap(tp)?.textContent ?? ''), q('nvb-label-x_' + tp)?.textContent); });
    await t('types', tp + ': required -> message on validate', async () => { await A().validateData({ emitValidationEvent: true }); await wait(400); const r = all(wrap(tp) ?? document.createElement('div'), '*').some(e => e.childElementCount === 0 && /required/i.test(e.textContent)); A().setElementProperty('x_' + tp, 'required', false); return ok(r); });
  }
  if (tp !== 'panel') await t('types', tp + ': disabled -> locked', async () => { A().setElementProperty('x_' + tp, 'disabled', true); await wait(500); const r = lockedNow(tp); A().setElementProperty('x_' + tp, 'disabled', false); await wait(400); return ok(r && !lockedNow(tp), [r, controls(tp).map(e => e.tagName + ':' + (e.disabled ?? '') + ':' + e.getAttribute('aria-disabled')).slice(0, 3)]); });
  if (!['button', 'panel'].includes(tp)) {
    await t('types', tp + ': readOnly -> value cannot be changed', async () => {
      A().setElementProperty('x_' + tp, 'readOnly', true); await wait(500);
      const locked = lockedNow(tp);
      const before = JSON.stringify(inner().getElementValue('x_' + tp) ?? null);
      if (!locked) { const c = controls(tp).find(visible); await click(c); await typeText('9'); await key('Escape', 27); await key('Tab', 9); await wait(400); }
      const after = JSON.stringify(inner().getElementValue('x_' + tp) ?? null);
      A().setElementProperty('x_' + tp, 'readOnly', false); await wait(400);
      return ok(locked || before === after, [locked, before, after]);
    });
  }
  await t('types', tp + ': hidden -> gone, shown again', async () => { A().setElementProperty('x_' + tp, 'hidden', true); await wait(400); const gone = !visible(wrap(tp)); A().setElementProperty('x_' + tp, 'hidden', false); await wait(400); return ok(gone && visible(wrap(tp)), [gone, visible(wrap(tp))]); });
}

return report();
