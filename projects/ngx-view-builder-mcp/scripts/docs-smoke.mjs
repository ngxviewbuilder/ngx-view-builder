// Checks the documentation gate against a fresh server: nvb_execute is refused until the
// required pages were read with nvb_read_docs, then it goes through.
//
//   npm run build && node scripts/docs-smoke.mjs

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';

const PORT = 3298;
const server = spawn(process.execPath, ['dist/index.js'], {
  env: { ...process.env, NVB_MCP_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((r) => server.stdout.on('data', (c) => String(c).includes('demo origins') && r()));

try {
  const tab = new WebSocket(`ws://localhost:${PORT}/bridge`);
  await new Promise((r) => {
    tab.on('open', () => tab.send(JSON.stringify({ type: 'hello', sessionKey: 'NVB-DOCS-TEST-0001', protocol: 3 })));
    tab.on('message', (m) => {
      const f = JSON.parse(String(m));
      if (f.type === 'welcome') r();
      if (f.type === 'rpc') tab.send(JSON.stringify({ type: 'rpc_result', id: f.id, ok: true, result: { applied: true } }));
    });
  });

  const client = new Client({ name: 'docs-smoke', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://localhost:${PORT}/mcp`)));
  assert.ok(!(await client.callTool({ name: 'nvb_pair', arguments: { session_key: 'NVB-DOCS-TEST-0001' } })).isError);

  const execute = () => client.callTool({ name: 'nvb_execute', arguments: { commands: [{ op: 'addElement', type: 'text' }] } });
  const refused = await execute();
  assert.equal(refused.isError, true, 'execute is refused before reading');
  console.log('before reading ->', JSON.parse(refused.content[0].text).error.slice(0, 120), '...');

  const list = JSON.parse((await client.callTool({ name: 'nvb_read_docs', arguments: {} })).content[0].text);
  const required = list.pages.filter((p) => p.required);
  console.log(`${list.pages.length} pages, ${required.length} required:`, required.map((p) => `${p.title} (${p.parts})`).join(', '));

  let chars = 0;
  for (const page of required) {
    for (let part = 1; part <= page.parts; part++) {
      const r = await client.callTool({ name: 'nvb_read_docs', arguments: { page: page.title, part } });
      assert.ok(!r.isError, page.title);
      chars += r.content[0].text.length;
      assert.ok(r.content[0].text.length <= 60_000, 'every part fits the answer limit');
    }
  }
  console.log(`read ${chars} characters`);

  const allowed = await execute();
  assert.ok(!allowed.isError, JSON.stringify(allowed.content));
  console.log('after reading -> execute went through');

  const slug = await client.callTool({ name: 'nvb_read_docs', arguments: { page: 'common-mistakes' } });
  assert.ok(slug.content[0].text.startsWith('# AI: Common mistakes'), 'a URL slug finds the page');

  await client.close();
  tab.close();
  console.log('docs smoke OK');
} finally {
  server.kill();
}
