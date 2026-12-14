// The public demo's call budget belongs to the address, not to the pairing key: pressing
// New key or opening another tab must not bring a fresh budget.
//
//   npm run build && node scripts/demo-budget-smoke.mjs
//
// Starts its own server with a budget of 5 calls, uses it up from one demo tab, then
// checks that a second tab with a new key on the same address is refused too.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';

const PORT = 3297;
const BASE = `http://localhost:${PORT}`;
const ORIGIN = 'https://demo.example';
const BUDGET = 5;

const server = spawn(process.execPath, ['dist/index.js'], {
  env: {
    ...process.env,
    NVB_MCP_PORT: String(PORT),
    NVB_MCP_DEMO_ORIGINS: ORIGIN,
    NVB_MCP_DEMO_MAX_CALLS_PER_ADDRESS: String(BUDGET),
  },
  stdio: 'ignore',
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** A demo builder tab that draws no key of its own, as a fresh tab or New key does. */
function openDemoTab() {
  const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/bridge`, { origin: ORIGIN });

  return new Promise((resolve, reject) => {
    socket.on('open', () => socket.send(JSON.stringify({ type: 'hello', client: { app: 'demo-smoke' } })));
    socket.on('error', reject);
    socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));

      if (frame.type === 'welcome') {
        resolve({ socket, key: frame.key });
      }

      if (frame.type === 'rpc') {
        socket.send(JSON.stringify({ type: 'rpc_result', id: frame.id, ok: true, result: { pages: [] } }));
      }
    });
  });
}

async function pairedClient(key) {
  const client = new Client({ name: 'demo-smoke', version: '1.0.0' });

  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`)));
  const paired = await client.callTool({ name: 'nvb_pair', arguments: { session_key: key } });

  assert.ok(!paired.isError, `pairing with ${key} works`);

  return client;
}

async function getTree(client) {
  const result = await client.callTool({ name: 'nvb_get_tree', arguments: {} });

  return { isError: Boolean(result.isError), text: result.content?.[0]?.text ?? '' };
}

try {
  await wait(800);

  const first = await openDemoTab();
  const firstClient = await pairedClient(first.key);

  for (let i = 1; i <= BUDGET; i += 1) {
    const reply = await getTree(firstClient);

    assert.ok(!reply.isError, `call ${i} of ${BUDGET} goes through`);
  }

  let reply = await getTree(firstClient);

  assert.ok(reply.isError && /limit reached/.test(reply.text), 'the next call is refused');
  console.log(`first tab: ${BUDGET} calls, then refused`);

  // New key: the builder drops its key and draws another, which is a new session.
  first.socket.close();
  const second = await openDemoTab();

  assert.notEqual(second.key, first.key, 'the second tab has a new key');
  const secondClient = await pairedClient(second.key);

  reply = await getTree(secondClient);
  assert.ok(reply.isError && /limit reached/.test(reply.text), 'a new key brings no new budget');
  console.log('new key on the same address: still refused');

  console.log('DEMO_BUDGET_OK');
} finally {
  server.kill();
}
