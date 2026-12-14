// usage: node run.mjs <url> <testfile.js> [prelude]   (env SHOT=file.png for a screenshot)
import fs from 'node:fs';
const [url, file, prelude = ''] = process.argv.slice(2);
const tab = await (await fetch('http://localhost:9333/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl); let id = 0; const pend = {}; const logs = [];
const raw = (method, params) => ws.send(JSON.stringify({ id: 900000 + (++id), method, params }));
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  if (d.method === 'Runtime.bindingCalled') { const a = JSON.parse(d.params.payload);
    if (a.click) { const [x, y] = a.click; const n = a.count || 1; for (let c = 1; c <= n; c++) for (const t of ['mousePressed', 'mouseReleased']) raw('Input.dispatchMouseEvent', { type: t, x, y, button: 'left', clickCount: c }); }
    if (a.hover) raw('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.hover[0], y: a.hover[1] });
    if (a.mods) for (const t of ['keyDown', 'keyUp']) raw('Input.dispatchKeyEvent', { type: t, key: a.mods.key, code: a.mods.code, modifiers: a.mods.m, windowsVirtualKeyCode: a.mods.vk });
    if (a.key) for (const t of ['keyDown', 'keyUp']) raw('Input.dispatchKeyEvent', { type: t, key: a.key, code: a.key, windowsVirtualKeyCode: a.vk || 0 });
    if (a.text) raw('Input.insertText', { text: a.text }); }
  if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(d.params.type + ': ' + d.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300));
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 300)); };
await new Promise(r => ws.onopen = r);
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send('Runtime.enable'); await send('Page.enable'); await send('Runtime.addBinding', { name: 'cdpType' });
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url }); await new Promise(r => setTimeout(r, 3000));
const code = prelude + fs.readFileSync(file, 'utf8');
const res = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true, timeout: 300000 });
if (res.result?.exceptionDetails) console.log('EXCEPTION', res.result.exceptionDetails.exception?.description);
console.log(JSON.stringify(res.result?.result?.value ?? null, null, 1));
if (process.env.SHOT) { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(process.env.SHOT, Buffer.from(s.result.data, 'base64')); }
console.log('--- console:'); [...new Set(logs)].slice(0, 40).forEach(l => console.log(l));
await fetch('http://localhost:9333/json/close/' + tab.id); process.exit(0);
