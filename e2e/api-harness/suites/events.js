// Every trigger and every action type, clicked and typed through real CDP input.
const rt = window.__rt;
const inner = () => ng.getComponent(document.querySelector('ngx-view-builder-runtime')).ngxViewBuilderApiService;
const FULL = await (await fetch('/full.json')).json();
rt.structure.set(JSON.parse(JSON.stringify(FULL))); rt.initialData.set({}); await wait(2500);
const v = (p) => inner().getElementValue(p) ?? inner().getData()[p] ?? inner().getData({ includeInternal: true }).__variables?.[p] ?? null;
const evc = (k) => rt.events[k]?.length ?? 0;
const B = async (n, w = 500) => { await click(q('nvb-button-trigger-' + n)); await wait(w); };
const btnByText = (txt) => all(document, 'button').find(b => b.textContent.trim() === txt);
const dlgOpen = () => visible(q('nvb-text-input-dlgText'));

await t('load', 'element beforeLoad/onLoad/afterLoad', () => ok(v('ev_beforeLoad') === 'yes' && v('ev_onLoad') === 'yes' && v('ev_afterLoad') === 'yes', [v('ev_beforeLoad'), v('ev_onLoad'), v('ev_afterLoad')]));
await t('load', 'page onLoad/afterLoad', () => ok(v('ev_pageOnLoad') === 'yes' && v('ev_pageAfterLoad') === 'yes', [v('ev_pageOnLoad'), v('ev_pageAfterLoad')]));
await t('load', 'always ran on load', () => ok(Number(v('ev_always')) >= 1, v('ev_always')));

await t('gesture', 'focus', async () => { await click(q('nvb-text-input-inp')); return ok(v('ev_focus') === 'yes'); });
await t('gesture', 'input', async () => { await typeText('go'); await wait(200); return ok(v('ev_input') === 'yes'); });
await t('gesture', 'change + blur (Tab)', async () => { await key('Tab', 9); await wait(500); return ok(v('ev_change') === 'yes' && v('ev_blur') === 'yes', [v('ev_change'), v('ev_blur')]); });
await t('gesture', 'always counts every event', async () => { const n0 = Number(v('ev_always')); await click(q('nvb-text-input-alw')); await typeText('z'); await key('Tab', 9); await wait(400); return ok(Number(v('ev_always')) > n0, [n0, v('ev_always')]); });
await t('gesture', 'change on checkbox', async () => { await click(all(document, '[data-testid*="chk"]').find(e => e.tagName === 'INPUT' || e.getAttribute('role') === 'checkbox') ?? q('nvb-element-chk')); return ok(v('ev_chk') === 'yes'); });
await t('gesture', 'change on select + contextPath "value"', async () => { await click(q('nvb-select-trigger-sel2')); await click(q('nvb-sel2-option-b')); return ok(v('ev_sel2') === 'b', v('ev_sel2')); });
await t('gesture', 'click', async () => { await B('bClick'); return ok(v('ev_click') === 'yes'); });

await t('options', 'condition true', async () => { await inner().setValue('inp', 'go'); await B('bCond'); return ok(v('ev_cond') === 'yes'); });
await t('options', 'condition false -> not run', async () => { await inner().setValue('ev_cond', null); await inner().setValue('inp', 'nope'); await B('bCond'); return ok(v('ev_cond') == null, v('ev_cond')); });
await t('options', 'debounceMs 800 (not before, yes after)', async () => { const b = q('nvb-button-trigger-bDeb'); b.scrollIntoView({ block: 'center' }); await wait(150); const r = b.getBoundingClientRect(); cdpType(JSON.stringify({ click: [r.x + 10, r.y + r.height / 2] })); await wait(400); const early = v('ev_deb'); await wait(900); return ok(early == null && v('ev_deb') === 'yes', [early, v('ev_deb')]); });
await t('options', 'validateForm aborts when invalid', async () => { await B('bVf'); return ok(v('ev_vf') == null && textOn(/required/i)); });
await t('options', 'confirm dialog texts', async () => { await B('bConfirm'); return ok(textOn(/Sure\?/) && textOn(/Really/) && !!btnByText('YesGo') && !!btnByText('NoStop')); });
await t('options', 'confirm: nothing runs before answer', () => ok(v('ev_confirm') == null));
await t('options', 'confirm: cancel -> not run', async () => { await click(btnByText('NoStop')); return ok(v('ev_confirm') == null && !btnByText('YesGo')); });
await t('options', 'confirm: yes -> run', async () => { await B('bConfirm'); await click(btnByText('YesGo')); return ok(v('ev_confirm') === 'yes'); });
await t('options', 'multiple actions in order', async () => { await B('bMulti'); return ok(v('ev_m1') === 'yes' && v('ev_m2') === 'yes'); });

await t('setValue', 'contextPath', async () => { await inner().setValue('inp', 'abc'); await B('bCtx'); return ok(v('ev_ctx') === 'abc', v('ev_ctx')); });
await t('setValue', 'json object (paths)', async () => { await B('bJson'); const j = v('ev_json'); return ok(j && j.v === 'abc' && Number(j.n) === 21, j); });
await t('setValue', 'json array', async () => { await B('bJsonArr'); return ok(JSON.stringify(v('ev_jsonArr')) === '[1,2]', v('ev_jsonArr')); });
await t('setValue', 'expression', async () => { await B('bExpr'); return ok(Number(v('ev_expr')) === 42, v('ev_expr')); });
await t('setValue', 'template', async () => { await B('bTpl'); return ok(v('ev_tpl') === 'Hi abc!', v('ev_tpl')); });
await t('setValue', '-> __variables + read by expression + DOM', async () => { await B('bVar', 700); return ok(inner().getData({ includeInternal: true }).__variables?.picked === 'V21' && q('nvb-text-input-varOut')?.value === 'V21', [inner().getData({ includeInternal: true }).__variables?.picked, q('nvb-text-input-varOut')?.value]); });

await t('dataSource', 'responseMode setValue -> element DOM', async () => { await B('bDs', 900); return ok(v('dsOut') === 'Lithuania' && q('nvb-text-input-dsOut')?.value === 'Lithuania', v('dsOut')); });
await t('dataSource', 'showToastAfter', () => ok(textOn(/^DS ok$/)));
await t('dataSource', 'params {file}=inp2 -> responseTargetPath', async () => { await B('bDsP', 900); return ok(v('dsOut2') === 'Latvia', v('dsOut2')); });
await t('dataSource', 'failure -> event, chain stops', async () => { const f0 = evc('onDataSourceLoadFailed'); await B('bDsFail', 900); return ok(evc('onDataSourceLoadFailed') > f0 && v('ev_afterFail') == null); });
await t('dataSource', 'reloadElements', async () => { const l0 = evc('onDataSourceLoaded'); await B('bReload', 900); return ok(evc('onDataSourceLoaded') > l0); });
await t('dataSource', 'dataSource + reloadElementNames reloads the element', async () => { const l0 = evc('onDataSourceLoading'); await B('bReloadDs', 900); return ok(evc('onDataSourceLoading') - l0 >= 2, evc('onDataSourceLoading') - l0); });

const selOpts = async () => { await click(q('nvb-select-trigger-selX')); const r = all(document, '[data-testid^="nvb-selX-option-"]').map(e => e.textContent.trim()); await key('Escape', 27); return r; };
await t('setOptions', 'json', async () => { await B('bOpts'); const o = await selOpts(); return ok(o.join() === 'N1,N2', o); });
await t('setOptions', 'template ({inp} in label)', async () => { await B('bOptsTpl'); const o = await selOpts(); return ok(o.join() === 'abc', o); });
await t('setOptions', 'contextPath (__variables.opts)', async () => { await B('bOptsCtx'); const o = await selOpts(); return ok(o.join() === 'C1', o); });

await t('dialog', 'open', async () => { await B('bDlgOpen', 700); return ok(dlgOpen() && textOn(/My dialog/)); });
await t('dialog', 'close (button inside)', async () => { await click(q('nvb-button-trigger-bDlgClose')); await wait(500); return ok(!dlgOpen()); });
await t('dialog', 'toggle opens, Esc closes', async () => { await B('bDlgToggle', 700); const a = dlgOpen(); await key('Escape', 27); await wait(500); return ok(a && !dlgOpen()); });

await t('validate', 'validate action -> onValidated + messages', async () => { const n = evc('onValidated'); await B('bValidate'); return ok(evc('onValidated') > n && textOn(/required/i)); });
await t('submit', 'submit action invalid -> onComplete(false)', async () => { const n = evc('onComplete'); await B('bSubmit', 800); return ok(evc('onComplete') > n && rt.events.onComplete.at(-1).isValid === false); });
await t('toast', 'toast text + position + autohide', async () => { await B('bToast', 300); const shown = textOn(/^TM$/); const el = all(document, '*').find(e => e.childElementCount === 0 && e.textContent.trim() === 'TM'); const rect = el?.getBoundingClientRect(); await wait(1600); return ok(shown && rect && rect.left < 700 && rect.top > 500 && !textOn(/^TM$/), rect && [rect.left, rect.top]); });

const names = () => all(document, '[data-testid^="nvb-table-cell-tbl-"][data-testid$="-name"]').map(e => e.textContent.trim());
await t('table', 'rows rendered', () => ok(names().join() === 'Ona,Jonas', names()));
await t('table', 'rowAction (contextPath row.name)', async () => { await click(btnByText('Pick')); return ok(v('ev_row') === 'Ona', v('ev_row')); });
await t('table', 'rowClickActions {row.age}', async () => { await click(all(document, '[data-testid^="nvb-table-cell-tbl-1-name"]')[0]); return ok(v('ev_rowClick') === 'R41', v('ev_rowClick')); });

await t('submit', 'built-in Submit valid -> onComplete(true) + element submit trigger', async () => { await inner().setValue('reqField', 'ok'); await inner().setValue('notes', 'one two three'); const n = evc('onComplete'); await click(q('preview-submit-top') ?? q('preview-submit-bottom')); await wait(900); return ok(evc('onComplete') > n && rt.events.onComplete.at(-1).isValid === true && v('ev_submitTrigger') === 'yes', [rt.events.onComplete.at(-1)?.isValid, rt.events.onComplete.at(-1)?.issues?.map(i => i.elementName), v('ev_submitTrigger')]); });
await t('options', 'validateForm when valid -> runs', async () => { await B('bVf'); return ok(v('ev_vf') === 'yes'); });
await t('navigate', 'navigateTo with {inp}', async () => { await inner().setValue('inp', 'q1'); await B('bNav', 800); return ok(location.search === '?x=q1', location.search); });
await t('navigate', 'beforeNavigateDataSource -> variable', async () => { await B('bNavDs', 1100); return ok(location.search === '?y=1' && inner().getData({ includeInternal: true }).__variables?.navDraft === 'Latvia', [location.search, inner().getData({ includeInternal: true }).__variables?.navDraft]); });
await t('pages', 'Next -> page2, onCurrentPageChanged, page2 onLoad', async () => { const n = evc('onCurrentPageChanged'); await click(q('preview-page-next-top') ?? q('preview-page-next-bottom')); await wait(900); return ok(evc('onCurrentPageChanged') > n && visible(q('nvb-text-input-p2text')) && v('ev_page2Load') === 'yes', [evc('onCurrentPageChanged') - n, visible(q('nvb-text-input-p2text')), v('ev_page2Load')]); });
await t('pages', 'Prev -> page1', async () => { await click(q('preview-page-prev-top') ?? q('preview-page-prev-bottom')); await wait(800); return ok(visible(q('nvb-text-input-inp'))); });
return report();
