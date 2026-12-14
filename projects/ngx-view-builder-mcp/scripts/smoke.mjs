// Walks the whole pairing cycle against a running server, with a fake builder tab:
//
//   npm start            (first terminal)
//   npm run smoke        (second terminal)
//
// NVB_MCP_URL overrides the server address, default http://localhost:3200.

import assert from 'node:assert/strict';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';

const BASE = process.env.NVB_MCP_URL ?? 'http://localhost:3200';
const KEY = 'NVB-7K3M-Q9TX-2HPD';

/** A builder tab that answers getTree and remembers every frame the server pushed. */
function openFakeBuilder(key, page = 'page1') {
  const frames = [];
  const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/bridge`);

  const ready = new Promise((resolve, reject) => {
    socket.on('open', () => {
      socket.send(JSON.stringify({ type: 'hello', sessionKey: key, client: { app: 'smoke', page: 'builder' } }));
    });
    socket.on('error', reject);
    socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));

      frames.push(frame);

      if (frame.type === 'welcome') {
        resolve();
      }

      if (frame.type === 'rpc') {
        const result = frame.method === 'getTree' ? { pages: [{ name: page }] } : null;

        socket.send(JSON.stringify({ type: 'rpc_result', id: frame.id, ok: true, result }));
      }
    });
  });

  return { socket, frames, ready };
}

async function call(client, name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content?.[0]?.text ?? '';

  return { isError: Boolean(result.isError), text, json: safeJson(text) };
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const builder = openFakeBuilder(KEY);
await builder.ready;
console.log('builder connected with', KEY);

const client = new Client({ name: 'smoke-client', version: '1.0.0' });
await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`)));

assert.match(client.getInstructions() ?? '', /nvb_pair/, 'instructions tell the model to pair');

const tools = (await client.listTools()).tools.map((tool) => tool.name);
assert.ok(tools.includes('nvb_pair') && tools.includes('nvb_execute'), 'tools are listed');
console.log('tools:', tools.join(', '));

let reply = await call(client, 'nvb_get_tree');
assert.ok(reply.isError && /not paired/.test(reply.text), 'an unpaired call asks for the key');
console.log('unpaired call refused, as it should be');

reply = await call(client, 'nvb_pair', { session_key: 'NVB-0000-0000-0000' });
assert.ok(reply.isError, 'a wrong key is refused');

// Lower case and no dashes: the way a person retypes a key.
reply = await call(client, 'nvb_pair', { session_key: KEY.toLowerCase().replaceAll('-', '') });
assert.ok(!reply.isError && reply.json?.paired === true, 'the right key pairs');
await wait(100);
assert.ok(
  builder.frames.some((frame) => frame.type === 'paired' && frame.client?.name === 'smoke-client'),
  'the builder hears who paired',
);
console.log('paired, builder notified');

reply = await call(client, 'nvb_get_tree');
assert.deepEqual(reply.json, { pages: [{ name: 'page1' }] }, 'calls reach the builder');
console.log('nvb_get_tree answered by the builder');

// Reload: new socket, same key. The pairing must survive it.
builder.socket.close();
await wait(100);
const reloaded = openFakeBuilder(KEY);
await reloaded.ready;
await wait(100);
assert.ok(
  reloaded.frames.some((frame) => frame.type === 'paired' && frame.restored),
  'a reloaded tab learns it is still paired',
);
reply = await call(client, 'nvb_get_tree');
assert.ok(!reply.isError, 'the pairing survives a reload');
console.log('pairing survived a builder reload');

// Revoke from the builder.
reloaded.socket.send(JSON.stringify({ type: 'revoke' }));
await wait(100);
reply = await call(client, 'nvb_get_tree');
assert.ok(reply.isError && /not paired/.test(reply.text), 'revoke unpairs');
console.log('revoke unpaired the client');

// Two tabs, one AI connection: pairing the second must not cut the first off.
const SECOND_KEY = 'NVB-5RWE-8NJC-4TQA';
const second = openFakeBuilder(SECOND_KEY, 'second');
await second.ready;
reply = await call(client, 'nvb_pair', { session_key: KEY });
assert.ok(!reply.isError, 'pairs again with the first tab after the revoke');
const framesBefore = reloaded.frames.length;
reply = await call(client, 'nvb_pair', { session_key: SECOND_KEY });
assert.ok(!reply.isError && reply.json?.tabs?.length === 2, 'the second tab is added, both are listed');
await wait(100);
assert.ok(
  !reloaded.frames.slice(framesBefore).some((frame) => frame.type === 'unpaired'),
  'the first tab is not told it lost the AI',
);
reply = await call(client, 'nvb_get_tree');
assert.deepEqual(reply.json, { pages: [{ name: 'second' }] }, 'calls go to the tab paired last');
reply = await call(client, 'nvb_pair', { session_key: KEY });
reply = await call(client, 'nvb_get_tree');
assert.deepEqual(reply.json, { pages: [{ name: 'page1' }] }, 'pairing a held key switches back');
console.log('one connection holds two tabs and switches between them');

// Letting go of the active tab leaves the other paired, but never redirects the calls to it.
reply = await call(client, 'nvb_unpair', { session_key: KEY });
assert.ok(reply.json?.paired === false && reply.json?.tabs?.length === 1, 'one tab let go, one still held');
reply = await call(client, 'nvb_get_tree');
assert.ok(reply.isError && /still hold/.test(reply.text), 'no silent switch to the other tab');
reply = await call(client, 'nvb_unpair');
assert.ok(second.frames.some((frame) => frame.type === 'unpaired'), 'unpair without a key lets go of every tab');
console.log('unpair by key and unpair all');

await client.close();
reloaded.socket.close();
second.socket.close();
console.log('\nsmoke test passed');
