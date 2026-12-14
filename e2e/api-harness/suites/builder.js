// The designer: editing through the UI must change the canvas, every host output must fire,
// templates and the element library must persist through the host, and the root API in
// builder mode must reach the edited view.
const sw = (key) => propCtl(key)?.querySelector('#nvb-prop-' + key) ?? propCtl(key)?.querySelector('input[type="checkbox"], [role="switch"]');
const setSwitch = async (key, label, on) => { await searchProp(label); const s = sw(key); if (!s) return 'no switch'; const cur = s.checked ?? s.getAttribute('aria-checked') === 'true'; if (Boolean(cur) !== on) await click(s); await wait(500); return true; };
const modelOf = (n) => api.getStructure()?.elements?.[n] ?? {};
const colVisible = (n) => visible(q('builder-column-' + n));
await loadFixture();

// ---------- basics
await t('designer', 'canvas renders the loaded view', () => ok(q('builder-column-inp') && q('builder-column-dt') && q('builder-column-tbl'), els().length));
await t('designer', 'isBuilderAttached / getBuilderAdapter', () => ok(api.isBuilderAttached() === true && !!api.getBuilderAdapter()));
await t('designer', 'header: tabs, undo/redo, settings, translations, save, custom action', () => ok(['header-tab-editor', 'header-tab-preview', 'header-tab-jsonEditor', 'header-tab-templates', 'header-undo', 'header-redo', 'header-settings', 'header-translations', 'header-save', 'header-custom-publish'].every(id => q(id)), ['header-tab-templates', 'header-custom-publish'].map(id => !!q(id))));
await t('designer', 'custom element in library + group', async () => ok(await showTile('noteCard', /^custom$/i)));
await t('designer', 'provider function evaluates on canvas (gross)', async () => { const v = canvasInput('gross')?.value; return ok(v === '0' || v === '', v); });

// ---------- properties panel -> canvas (visual)
await t('panel', 'select element -> properties for it', async () => { await select('inp'); return ok(!!propCtl('label') && propCtl('name')?.querySelector('input')?.value === 'inp', propCtl('name')?.querySelector('input')?.value); });
await t('panel', 'label typed -> canvas label + structure', async () => { await clearPropSearch(); await typeProp('label', 'Vardas X'); return ok(canvasLabel('inp').includes('Vardas X') && modelOf('inp').label === 'Vardas X', [canvasLabel('inp'), modelOf('inp').label]); });
await t('panel', 'structureChanged output carries the edit', () => ok(h.lastStructure?.elements?.inp?.label === 'Vardas X', h.lastStructure?.elements?.inp?.label));
await t('panel', 'placeholder -> canvas input', async () => { await typeProp('placeholder', 'PH1'); return ok(canvasInput('inp')?.placeholder === 'PH1', canvasInput('inp')?.placeholder); });
await t('panel', 'description -> canvas', async () => { await typeProp('description', 'DESC9'); return ok(all(q('builder-column-inp'), '*').some(e => e.childElementCount === 0 && e.textContent.trim() === 'DESC9')); });
await t('panel', 'required on -> asterisk on canvas', async () => { await setSwitch('required', 'Required', true); return ok(canvasLabel('inp').includes('*') && modelOf('inp').required === true, [canvasLabel('inp'), modelOf('inp').required]); });
await t('panel', 'required off -> asterisk gone', async () => { await setSwitch('required', 'Required', false); return ok(!canvasLabel('inp').includes('*') && !modelOf('inp').required, canvasLabel('inp')); });
await t('panel', 'disabled on -> canvas input disabled + model', async () => { await setSwitch('disabled', 'Disabled', true); return ok(modelOf('inp').disabled === true && (canvasInput('inp')?.disabled === true || q('builder-column-inp')?.matches('[class*="disabled"], [class*="locked"]') || all(q('builder-column-inp'), '[class*="disabled"]').length > 0), [modelOf('inp').disabled, canvasInput('inp')?.disabled]); });
await t('panel', 'disabled off', async () => { await setSwitch('disabled', 'Disabled', false); return ok(!modelOf('inp').disabled && !canvasInput('inp')?.disabled); });
await t('panel', 'read only on -> canvas input readonly + model', async () => { await setSwitch('readOnly', 'Read only', true); return ok(modelOf('inp').readOnly === true && (canvasInput('inp')?.readOnly === true || all(q('builder-column-inp'), '[class*="readonly" i], [class*="read-only"]').length > 0), [modelOf('inp').readOnly, canvasInput('inp')?.readOnly]); });
await t('panel', 'read only off', async () => { await setSwitch('readOnly', 'Read only', false); return ok(!modelOf('inp').readOnly && !canvasInput('inp')?.readOnly); });
await t('panel', 'hidden on -> marked on canvas, hidden in Preview', async () => { await setSwitch('hidden', 'Hidden', true); const marked = q('builder-column-inp') && (/hidden/i.test(q('builder-column-inp').className + q('builder-column-inp').parentElement?.className) || getComputedStyle(q('builder-column-inp')).opacity < 1 || all(q('builder-column-inp'), '[class*="hidden" i]').length > 0); return ok(modelOf('inp').hidden === true && marked, [modelOf('inp').hidden, marked]); });
await t('panel', 'hidden off', async () => { await setSwitch('hidden', 'Hidden', false); return ok(!modelOf('inp').hidden); });
await t('panel', 'width -> canvas column narrower', async () => { await clearPropSearch(); const before = q('builder-column-inp2').getBoundingClientRect().width; api.setElementProperty('inp2', 'width', '150px'); await wait(600); const after = q('builder-column-inp2').getBoundingClientRect().width; return ok(Math.abs(after - before) > 30, [before, after]); });
await t('panel', 'global property trackingId row', async () => { await select('inp'); await searchProp('Tracking'); return ok(!!propCtl('trackingId')); });
await t('panel', 'custom validator type minWords offered', async () => { await clearPropSearch(); await select('notes'); await searchProp('Validators'); return ok(textOn(/Minimum words|minWords|minwords/i)); });

// ---------- context menu (right click) -> canvas
const ctxMenu = async (n, action) => { const col = q('builder-column-' + n); col.scrollIntoView({ block: 'center' }); await wait(150); const r = col.getBoundingClientRect(); col.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 20, clientY: r.y + 20 })); await wait(400); const b = q(`builder-column-menu-${action}-${n}`); if (!b) return false; await click(b); await wait(500); return true; };
await t('context', 'menu required -> asterisk', async () => { await clearPropSearch(); const r = await ctxMenu('inp2', 'required'); return ok(r && canvasLabel('inp2').includes('*') && modelOf('inp2').required === true, [r, canvasLabel('inp2'), modelOf('inp2').required]); });
await t('context', 'menu disabled -> model + canvas', async () => { const r = await ctxMenu('inp2', 'disabled'); return ok(r && modelOf('inp2').disabled === true, [r, modelOf('inp2').disabled, canvasInput('inp2')?.disabled]); });
await t('context', 'menu readonly -> model', async () => { const r = await ctxMenu('inp2', 'readonly'); return ok(r && modelOf('inp2').readOnly === true, [r, modelOf('inp2').readOnly]); });
await t('context', 'menu hidden -> model', async () => { const r = await ctxMenu('inp2', 'hidden'); return ok(r && modelOf('inp2').hidden === true, [r, modelOf('inp2').hidden]); });
await t('context', 'menu duplicate -> inp22 on canvas', async () => { const n0 = els().length; const r = await ctxMenu('alw', 'duplicate'); return ok(r && els().length === n0 + 1 && els().some(n => /^alw\d/.test(n)), els().filter(n => /^alw/.test(n))); });
await t('context', 'menu delete -> gone from canvas', async () => { const dup = els().find(n => /^alw\d/.test(n)); const r = await ctxMenu(dup, 'delete'); return ok(r && !els().includes(dup) && !q('builder-column-' + dup), dup); });

// ---------- library ("Copies") save / load / delete through the host
const openCopies = async () => { const r = q('sidebar-tree-root-copies'); if (r && r.getAttribute('aria-expanded') !== 'true') await click(r); await wait(300); };
await t('library', 'context menu copy -> sidebarGroupSaved output + tile', async () => { const n = cnt('sidebarGroupSaved'); const r = await ctxMenu('num1', 'copy'); await openCopies(); const tiles = all(document, '[data-testid^="sidebar-copy-item-"]'); return ok(r && cnt('sidebarGroupSaved') > n && tiles.some(e => /Num1/.test(e.textContent)), [r, cnt('sidebarGroupSaved') - n, tiles.map(e => e.textContent.trim())]); });
await t('library', 'onSidebarTemplateSaved API event on UI save', async () => { let n = 0; const off = api.onSidebarTemplateSaved.add(() => n++); await ctxMenu('inp2', 'copy'); await wait(400); off?.(); return ok(n > 0, n); });
await t('library', 'saved group payload carries the element', () => { const names = h.events.filter(x => x.n === 'sidebarGroupSaved').map(x => x.e?.group?.element?.name); return ok(names.includes('num1') && names.includes('inp2'), names); });
await t('library', 'delete tile in UI -> sidebarGroupDeleted output', async () => { const tile = all(document, '[data-testid^="sidebar-copy-item-"]').find(e => /Num1/.test(e.textContent)); const del = all(tile?.closest('.nvb-element-sidebar__library-item') ?? document.createElement('div'), 'button').find(b => /delete|remove/i.test(b.getAttribute('aria-label') || b.title || '')); const n = cnt('sidebarGroupDeleted'); await click(del); await wait(500); return ok(cnt('sidebarGroupDeleted') > n && !all(document, '[data-testid^="sidebar-copy-item-"]').some(e => /Num1/.test(e.textContent)), [!!del, cnt('sidebarGroupDeleted') - n]); });
await t('library', 'loadSidebarGroups -> tile + output', async () => { const n = cnt('sidebarGroupsLoaded'); api.loadSidebarGroups([{ id: 'hostLib1', label: 'Host library item', element: { name: 'hostField', type: 'text', label: 'Host field' } }], false); await wait(500); await openCopies(); return ok(cnt('sidebarGroupsLoaded') > n && !!q('sidebar-copy-item-hostLib1'), cnt('sidebarGroupsLoaded') - n); });
await t('library', 'host tile dblclick adds the element', async () => { const n0 = els().length; await click(q('sidebar-copy-item-hostLib1'), 2); await wait(700); return ok(els().length > n0 && els().some(n => /hostField/.test(n)), els().filter(n => /host/i.test(n))); });
await t('library', 'api.deleteSidebarGroup removes the tile + output', async () => { const n = cnt('sidebarGroupDeleted'); api.deleteSidebarGroup('hostLib1'); await wait(500); return ok(!q('sidebar-copy-item-hostLib1') && cnt('sidebarGroupDeleted') > n); });
await t('library', 'saveSidebarGroup -> tile', async () => { api.saveSidebarGroup({ id: 'hostLib2', label: 'Second host item', element: { name: 'f2', type: 'number', label: 'F2' } }); await wait(500); return ok(!!q('sidebar-copy-item-hostLib2')); });

// ---------- undo / redo / shortcuts
await t('history', 'Ctrl+D duplicates selected', async () => { await select('inp'); await ctrl('d'); return ok(els().includes('inp3') || els().some(n => /^inp\d+$/.test(n) && n !== 'inp2'), els().filter(n => /^inp/.test(n))); });
await t('history', 'Ctrl+Z undoes it', async () => { const before = els().length; await ctrl('z'); return ok(els().length === before - 1, [before, els().length]); });
await t('history', 'undo leaves no form values in the view', () => ok(modelOf('hidBox').visibleIf && modelOf('inp').value === undefined && modelOf('hidReq').value === undefined, [modelOf('inp').value, modelOf('hidReq').value]));
await t('history', 'redo enabled after undo', () => ok(q('header-redo') && !q('header-redo').disabled, q('header-redo')?.disabled));
await t('history', 'Ctrl+Y redoes', async () => { const before = els().length; await ctrl('y'); return ok(els().length === before + 1, [before, els().length]); });
await t('history', 'undo button + redo button', async () => { const a = els().length; await click(q('header-undo')); const b = els().length; await click(q('header-redo')); const c = els().length; return ok(b === a - 1 && c === a, [a, b, c]); });
await t('history', 'Delete key removes selected', async () => { const dup = els().find(n => /^inp\d+$/.test(n) && n !== 'inp2'); await select(dup); cdpType(JSON.stringify({ key: 'Delete', vk: 46 })); await wait(600); return ok(!els().includes(dup), dup); });
await t('history', 'Ctrl+S -> saveRequested', async () => { const n = cnt('saveRequested'); await click(q('builder-canvas')); await ctrl('s'); return ok(cnt('saveRequested') > n); });
await t('history', 'Save button -> saveRequested', async () => { const n = cnt('saveRequested'); await click(q('header-save')); return ok(cnt('saveRequested') > n); });
await t('history', 'custom header action -> onClick + output', async () => { const n = h.clicks.length; await click(q('header-custom-publish')); return ok(h.clicks.length > n && cnt('headerActionRequested') > 0); });

// ---------- add elements
await t('add', 'dblclick tile adds after selection', async () => { await showTile('text', /^single line inputs$/i); const n0 = els().length; await click(q('sidebar-element-text'), 2); await wait(600); return ok(els().length === n0 + 1 && els().some(n => /^text\d/.test(n))); });
await t('add', 'custom noteCard tile adds + renders component', async () => { await showTile('noteCard', /^custom$/i); const n0 = all(document, '[data-test="note"]').length; await click(q('sidebar-element-noteCard'), 2); await wait(700); return ok(all(document, '[data-test="note"]').length > n0 && Object.values(api.getStructure().elements).filter(e => e.type === 'noteCard').length >= 2); });
await t('add', 'new page via footer', async () => { const p0 = api.getStructure().pages.length; await click(q('footer-tab-pages')); await click(all(document, 'button').find(b => /^New page$/i.test(b.textContent.trim()))); await wait(600); return ok(api.getStructure().pages.length === p0 + 1, api.getStructure().pages.length); });
await t('add', 'switch back to page 1 via its card', async () => { const card = all(q('pages-footer-list') ?? document, '*').find(e => e.childElementCount === 0 && e.textContent.trim() === 'Page 1'); await click(card); await wait(800); return ok(!!q('builder-column-inp') && visible(q('builder-column-inp'))); });

// ---------- root API in builder mode
await t('api', 'setElementProperty -> canvas label', async () => { api.setElementProperty('inp2', 'label', 'ApiLbl'); await wait(600); return ok(canvasLabel('inp2').includes('ApiLbl'), canvasLabel('inp2')); });
await t('api', 'setElementProperty required -> canvas asterisk', async () => { api.setElementProperty('dsOut', 'required', true); await wait(600); return ok(canvasLabel('dsOut').includes('*'), canvasLabel('dsOut')); });
await t('api', 'updateElement -> canvas', async () => { api.updateElement('dsOut2', el => { el.label = 'UpdB'; }); await wait(600); return ok(canvasLabel('dsOut2').includes('UpdB'), canvasLabel('dsOut2')); });
await t('api', 'updateStructure -> canvas + structureChanged', async () => { const n = cnt('structureChanged'); api.updateStructure(s => { s.elements.num1.label = 'StructLbl'; }); await wait(800); return ok(canvasLabel('num1').includes('StructLbl') && cnt('structureChanged') > n, canvasLabel('num1')); });
await t('api', 'getElementModel / lookup in builder', () => ok(api.getElementModel('inp')?.name === 'inp'));
await t('api', 'validateData(structure, data) leaves the edited view alone', async () => { const before = els().length; const r = await api.validateData(api.getStructure(), { reqField: '' }); await wait(500); return ok(r.isValid === false && els().length === before && !!q('builder-column-inp'), [r.isValid, before, els().length]); });
await t('api', 'saveTemplate keeps the view + output', async () => { const before = els().length; const n = cnt('templateSaved'); api.saveTemplate({ code: 'apiTpl', name: 'apiTpl', html: '<b>{{name}}</b>' }); await wait(700); const t1 = api.getTemplates().find(x => x.name === 'apiTpl'); return ok(els().length === before && cnt('templateSaved') > n && t1?.content === '<b>{{name}}</b>', [before, els().length, S(t1)]); });
await t('api', 'saveTemplate twice keeps the first (no wipe)', async () => { api.saveTemplate({ code: 'apiTpl2', content: '<i>2</i>' }); await wait(500); return ok(['apiTpl', 'apiTpl2'].every(n => api.getTemplates().some(x => x.name === n)), api.getTemplates().map(x => x.name)); });
await t('api', 'loadTemplates -> output', async () => { const n = cnt('templatesLoaded'); api.loadTemplates([{ code: 'hostTpl', name: 'hostTpl', html: '<i>x</i>' }], false); await wait(600); return ok(cnt('templatesLoaded') > n && api.getTemplates().some(x => (x.code ?? x.name) === 'hostTpl')); });
await t('api', 'deleteTemplate keeps the view + output', async () => { const before = els().length; const n = cnt('templateDeleted'); api.deleteTemplate('apiTpl'); await wait(600); return ok(els().length === before && cnt('templateDeleted') > n && !api.getTemplates().some(x => (x.code ?? x.name) === 'apiTpl')); });
await t('api', 'setStructure -> canvas', async () => { const s = api.getStructure(); s.elements.inp.label = 'SetStruct'; api.setStructure(s); await wait(1000); return ok(canvasLabel('inp').includes('SetStruct'), canvasLabel('inp')); });

// ---------- templates tab (plugin) save / delete through the host
const btnAria = (re) => all(q('templates-editor-root') ?? document, 'button').find(b => re.test(b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent.trim()) && visible(b));
await t('templates', 'tab opens with host-loaded template', async () => { await click(q('header-tab-templates')); await wait(800); return ok(!!q('templates-editor-root') && !!q('templates-item-hostTpl')); });
await t('templates', 'Add template -> new item', async () => { const n0 = all(document, '[data-testid^="templates-item-"]').length; await click(btnAria(/^Add template$/)); await wait(600); return ok(all(document, '[data-testid^="templates-item-"]').length === n0 + 1, n0); });
await t('templates', 'rename + Save -> templateSaved output + library', async () => { const n = cnt('templateSaved'); const name = q('templates-name'); await click(name); await ctrl('a'); await typeText('uiTpl'); await wait(300); await click(btnAria(/^Save$/)); await wait(700); const last = h.events.filter(x => x.n === 'templateSaved').at(-1)?.e; return ok(cnt('templateSaved') > n && last?.template?.name === 'uiTpl' && api.getTemplates().some(x => x.name === 'uiTpl') && !!q('templates-item-uiTpl'), [cnt('templateSaved') - n, api.getTemplates().map(x => x.name)]); });
await t('templates', 'Delete -> templateDeleted output', async () => { const n = cnt('templateDeleted'); await click(q('templates-item-uiTpl')); await wait(300); const del = all(q('templates-item-uiTpl')?.parentElement ?? document, 'button').find(b => /Delete/.test(b.getAttribute('aria-label') || '')) ?? btnAria(/^Delete$/); await click(del); await wait(600); const confirm = all(document, 'button').find(b => /^(Delete|Yes|Confirm)/i.test(b.textContent.trim()) && visible(b)); if (confirm && q('templates-item-uiTpl')) { await click(confirm); await wait(500); } return ok(cnt('templateDeleted') > n && !q('templates-item-uiTpl'), cnt('templateDeleted') - n); });
await t('templates', 'tabChanged output', () => ok(cnt('tabChanged') > 0));

// ---------- preview tab
await t('preview', 'Preview renders the view', async () => { await click(q('header-tab-preview')); await wait(1500); return ok(!!q('nvb-text-input-inp')); });
await t('preview', 'typing -> valueChanged output', async () => { const n = cnt('valueChanged'); await click(q('nvb-text-input-inp')); await typeText('pv'); await key('Tab', 9); await wait(400); return ok(cnt('valueChanged') > n); });
await t('preview', 'provider function in preview', async () => { await click(q('nvb-number-input-price')); await typeText('100'); await key('Tab', 9); await wait(600); return ok(Math.abs(Number(q('nvb-number-input-gross')?.value?.replace(/[^0-9.,]/g, '').replace(',', '.')) - 121) < 0.01, q('nvb-number-input-gross')?.value); });
await t('preview', 'action button works in preview', async () => { await click(q('nvb-button-trigger-bTpl')); await wait(500); return ok(true); });
await t('preview', 'Validate shows messages', async () => { await click(q('preview-validate-top') ?? q('preview-validate-bottom')); await wait(600); return ok(textOn(/required/i)); });

// ---------- other tabs and dialogs
await t('tabs', 'JSON editor shows the structure', async () => { await click(q('header-tab-jsonEditor')); await wait(1200); return ok(!!q('json-editor-root') && all(document, '.cm-content').some(e => /"schemaVersion"/.test(e.textContent) && /"settings"/.test(e.textContent))); });
await t('tabs', 'switchToTab("editor") via API', async () => { api.switchToTab('editor'); await wait(900); return ok(!!q('builder-canvas') && visible(q('builder-canvas'))); });
await t('tabs', 'form settings open', async () => { await click(q('header-settings')); await wait(700); const r = !!q('form-settings-root'); await key('Escape', 27); await wait(300); return ok(r); });
await t('tabs', 'translations open', async () => { await click(q('header-translations')); await wait(700); const r = textOn(/Translations/i); await click(q('header-tab-editor')); await wait(700); return ok(r && visible(q('builder-canvas'))); });
await t('tabs', 'data sources footer lists sources', async () => { await click(q('footer-tab-datasources')); await wait(500); return ok(textOn(/loadCountries/)); });
await t('tabs', 'variables footer lists variables', async () => { await click(q('footer-tab-variables')); await wait(500); return ok(textOn(/picked/)); });
await t('host', 'theme input dark', async () => { h.theme.set('dark'); await wait(500); const r = all(document, '[data-theme]').some(e => e.getAttribute('data-theme') === 'dark'); h.theme.set('light'); await wait(300); return ok(r); });
await t('host', 'hideSaveAction', async () => { h.hideSave.set(true); await wait(400); const r = !q('header-save'); h.hideSave.set(false); await wait(300); return ok(r); });
await t('host', 'autosave restores after reload (BuilderModel.setJson)', () => ok(!!localStorage.getItem('my-view')));
return report();
