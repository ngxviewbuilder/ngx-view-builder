// Requests from the builder to the AI (the AI button by an expression), against a running
// server with a fake builder tab:
//
//   npm start               (first terminal)
//   npm run smoke:assist    (second terminal)
//
// Covers: a waiting AI gets a request at once, a request sent while nobody waits is
// queued for the next wait, a Claude Code channel message goes out, the builder's
// verdict comes back to the AI, the tab hears how many AIs listen, oversized input is
// trimmed. NVB_MCP_URL overrides the server address, default http://localhost:3200.

import assert from 'node:assert/strict';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';

const BASE = process.env.NVB_MCP_URL ?? 'http://localhost:3200';
const KEY = 'NVB-A55K-T3ST-0RD7';

/** A builder tab that answers answerAssist like the real one: refuses expressions with "{bad". */
function openFakeBuilder(key) {
  const frames = [];
  const socket = new WebSocket(`${BASE.replace(/^http/, 'ws')}/bridge`);

  const ready = new Promise((resolve, reject) => {
    socket.on('open', () => {
      socket.send(JSON.stringify({ type: 'hello', sessionKey: key, client: { app: 'smoke', page: 'assist' } }));
    });
    socket.on('error', reject);
    socket.on('message', (raw) => {
      const frame = JSON.parse(String(raw));

      frames.push(frame);

      if (frame.type === 'welcome') {
        resolve();
      }

      if (frame.type === 'rpc' && frame.method === 'answerAssist') {
        const [, answer] = frame.params;
        const result = String(answer?.expression ?? '').includes('{bad')
          ? { accepted: false, error: 'The expression reads {bad}, but this view has no such field.' }
          : { accepted: true };

        socket.send(JSON.stringify({ type: 'rpc_result', id: frame.id, ok: true, result }));
      }
    });
  });

  const ask = (request) => socket.send(JSON.stringify({ type: 'assist', request }));

  return { socket, frames, ready, ask };
}

async function connect(name) {
  const client = new Client({ name, version: 'smoke' });
  const notifications = [];

  client.fallbackNotificationHandler = async (notification) => {
    notifications.push(notification);
  };

  const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`));

  await client.connect(transport);

  const call = async (tool, args = {}) => {
    const result = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 70_000 });

    return { isError: Boolean(result.isError), body: JSON.parse(result.content?.[0]?.text ?? 'null') };
  };

  return {
    call,
    notifications,
    close: async () => {
      await transport.terminateSession().catch(() => undefined);
      await client.close();
    },
  };
}

const request = (id, extra = {}) => ({
  id,
  kind: 'expression',
  text: 'show when the total is over 1000',
  propertyKey: 'visibleIf',
  resultKind: 'condition',
  element: { name: 'discountCode', type: 'text' },
  fields: ['{total}: number, "Total"'],
  ...extra,
});

const builder = openFakeBuilder(KEY);

await builder.ready;

const ai = await connect('claude-code');

assert.equal((await ai.call('nvb_pair', { session_key: KEY })).body.paired, true);

// 1. Nobody waits: the request is queued and the next wait gets it at once.
builder.ask(request('ask-queued-001'));
await new Promise((resolve) => setTimeout(resolve, 200));

const queued = await ai.call('nvb_wait_for_request', { timeout_seconds: 5 });

assert.equal(queued.body.request.id, 'ask-queued-001');
assert.match(queued.body.answerWith, /nvb_reply/);
console.log('ok  a request sent while nobody waits is handed to the next wait');

// 2. The builder refuses a broken answer and the AI hears why; a fixed one is accepted.
const refused = await ai.call('nvb_reply', { request_id: 'ask-queued-001', expression: '{bad} > 1', explanation: 'x' });

assert.equal(refused.isError, true);
assert.match(refused.body.error, /no such field/);

const accepted = await ai.call('nvb_reply', { request_id: 'ask-queued-001', expression: '{total} > 1000', explanation: 'Shown above 1000.' });

assert.equal(accepted.body.accepted, true);
assert.equal((await ai.call('nvb_get_requests')).body.requests.length, 0);
console.log('ok  the builder verdict reaches the AI, an accepted request leaves the queue');

// 3. A waiting AI gets a new request right away; the tab hears that someone listens.
const waiting = ai.call('nvb_wait_for_request', { timeout_seconds: 20 });

await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(builder.frames.some((frame) => frame.type === 'assist_listeners' && frame.count >= 1), 'the tab hears about the listener');

const started = Date.now();

builder.ask(request('ask-live-002'));

const live = await waiting;

assert.equal(live.body.request.id, 'ask-live-002');
assert.ok(Date.now() - started < 2000, 'handed over without waiting out the timeout');
console.log('ok  a waiting AI gets the request at once, the tab sees a listener');

// 4. The channel message goes out to the paired client (Claude Code with channels on).
await new Promise((resolve) => setTimeout(resolve, 300));
assert.ok(
  ai.notifications.some((notification) => notification.method === 'notifications/claude/channel' && notification.params?.meta?.request_id === 'ask-live-002'),
  'channel notification sent',
);
console.log('ok  a Claude Code channel message carries the request');

// 5. Empty waits time out with request: null.
await ai.call('nvb_reply', { request_id: 'ask-live-002', expression: '{total} > 1000', explanation: 'ok' });

const empty = await ai.call('nvb_wait_for_request', { timeout_seconds: 5 });

assert.equal(empty.body.request, null);
console.log('ok  an empty wait returns request: null');

// 6. Oversized and malformed input from the browser is trimmed or dropped.
builder.ask(request('ask-big-0003', { text: 'x'.repeat(10_000), fields: Array.from({ length: 1000 }, (_, i) => `{f${i}}`) }));
builder.ask({ id: 'bad id with spaces', kind: 'expression', text: 'nope' });
builder.ask({ id: 'ask-kind-0004', kind: 'deleteEverything', text: 'nope' });
await new Promise((resolve) => setTimeout(resolve, 300));

const open = (await ai.call('nvb_get_requests')).body.requests.map((entry) => entry.request);

assert.deepEqual(open.map((entry) => entry.id), ['ask-big-0003']);
assert.equal(open[0].text.length, 2000);
assert.equal(open[0].fields.length, 300);
console.log('ok  oversized requests are trimmed, malformed ones dropped');

// 7. A cancelled request is gone for the AI too.
builder.socket.send(JSON.stringify({ type: 'assist_cancel', id: 'ask-big-0003' }));
await new Promise((resolve) => setTimeout(resolve, 200));
assert.equal((await ai.call('nvb_get_requests')).body.requests.length, 0);
console.log('ok  a cancelled request leaves the queue');

await ai.close();
builder.socket.close();
console.log('assist smoke passed');
