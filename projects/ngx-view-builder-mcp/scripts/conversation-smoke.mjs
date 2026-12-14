// ChatGPT apps (and Codex through them) open a new MCP session for every tool call and
// name the conversation in _meta["openai/session"]. This walks that against a running
// server, with a fake builder tab:
//
//   npm start                     (first terminal)
//   npm run smoke:conversation    (second terminal)
//
// NVB_MCP_URL overrides the server address, default http://localhost:3200.

import assert from 'node:assert/strict';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';

const BASE = process.env.NVB_MCP_URL ?? 'http://localhost:3200';
const KEY = 'NVB-C4VR-S8TN-3QWE';

function openFakeBuilder(key) {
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
        socket.send(JSON.stringify({ type: 'rpc_result', id: frame.id, ok: true, result: { pages: [{ name: 'page1' }] } }));
      }
    });
  });

  return { socket, frames, ready };
}

/** One tool call on a brand new MCP session, the way a ChatGPT app makes it. */
async function callOnce(name, args = {}, meta = {}) {
  const client = new Client({ name: 'openai-mcp', version: '1.0.0' });

  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`)));

  try {
    const result = await client.callTool({ name, arguments: args, _meta: meta });
    const text = result.content?.[0]?.text ?? '';

    return { isError: Boolean(result.isError), text };
  } finally {
    await client.close();
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const builder = openFakeBuilder(KEY);
await builder.ready;

const chat = { 'openai/subject': 'v1/user-a', 'openai/session': `v1/conv-${Date.now()}` };
const otherChat = { 'openai/subject': 'v1/user-a', 'openai/session': `v1/conv-other-${Date.now()}` };

let reply = await callOnce('nvb_pair', { session_key: KEY }, chat);
assert.ok(!reply.isError && /"paired": true/.test(reply.text), 'pairing works');

reply = await callOnce('nvb_get_tree', {}, chat);
assert.ok(!reply.isError && /page1/.test(reply.text), 'the next call, on a new MCP session, is still paired');
console.log('pairing survives a new MCP session per call');

const rpc = builder.frames.find((f) => f.type === 'rpc');
assert.equal(rpc?.client?.name, 'openai-mcp', 'the builder hears which AI client is calling');

reply = await callOnce('nvb_get_tree', {}, otherChat);
assert.ok(reply.isError && /not paired/.test(reply.text), 'another conversation is not paired');

reply = await callOnce('nvb_get_tree');
assert.ok(reply.isError && /not paired/.test(reply.text), 'a call without _meta is not paired');
console.log('other conversations and plain clients stay unpaired');

await wait(200);
assert.equal(builder.frames.filter((f) => f.type === 'paired').length, 1, 'the builder sees one AI client, not one per call');

// The person presses Disconnect: the builder revokes the key.
builder.socket.send(JSON.stringify({ type: 'revoke' }));
await wait(200);

reply = await callOnce('nvb_get_tree', {}, chat);
assert.ok(reply.isError && /no longer paired|not paired/.test(reply.text), 'a revoke cuts the conversation off');
console.log('revoke cuts the conversation off');

builder.socket.close();
console.log('conversation smoke passed');
process.exit(0);
