#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import express, { type Request, type Response } from 'express';
import { type WebSocket, WebSocketServer } from 'ws';

import {
  type ClientSession,
  clientsPairedTo,
  createClientSession,
  describeClient,
  forgetClientSession,
  idleConversations,
  registerFailedPair,
  unpairAll,
} from './clients.js';
import {
  type BuilderSession,
  CLOSE_KEY_REJECTED,
  CLOSE_BUSY,
  CLOSE_TRY_AGAIN_LATER,
  allSessions,
  createSession,
  DEMO_KEY_TTL_MS,
  KEY_TTL_MS,
  isKeyFresh,
  dropSession,
  findSession,
  isAcceptableKey,
  logKey,
  normalizeKey,
  notify,
  pushListenerCount,
  sessionCount,
  settle,
} from './sessions.js';
import { createMcpServer } from './tools.js';
import {
  HELLO_TIMEOUT_MS,
  MAX_CONNECTIONS,
  MAX_CONNECTIONS_PER_IP,
  MAX_DEMO_TABS_PER_IP,
  MAX_SOCKETS,
  MAX_SOCKETS_PER_IP,
  UNPAIRED_IDLE_TIMEOUT_MS,
  clientAddress,
  connectionsPerIp,
  demoTabsPerIp,
  hellosPerIp,
  newSessionsPerIp,
  normalizeAddress,
  socketsPerIp,
} from './limits.js';
import { cancel as cancelAssist, describeRequest, dropQueue, enqueue, sanitizeRequest } from './assist.js';

/**
 * Origins of public demos, e.g. https://demo.ngxviewbuilder.io. Comma separated. They
 * still need to pass NVB_MCP_ALLOWED_ORIGINS when that is set. A demo is open to anyone,
 * so its tabs share one pool of NVB_MCP_DEMO_MAX_TABS, get fewer calls and a shorter
 * pairing key: enough to try AI access, not enough to live on someone else's demo.
 */
const DEMO_ORIGINS = (process.env['NVB_MCP_DEMO_ORIGINS'] ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);

const DEMO_MAX_TABS = Number(process.env['NVB_MCP_DEMO_MAX_TABS'] ?? 30);

/** Demo tabs connected right now, against DEMO_MAX_TABS. */
let demoTabsOpen = 0;

function validDeviceId(raw: unknown): string | null {
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(raw) ? raw : null;
}

/**
 * ngx-view-builder MCP server.
 *
 *   AI client  --HTTP/MCP-->  this server  --WebSocket-->  browser (ngx-view-builder)
 *
 * The browser dials out, so the user's machine never accepts an inbound connection. This
 * server is a router: it holds open sockets, pairs AI connections to them by key, and
 * forwards method calls. It has no idea what any command means.
 *
 * Pairing: the builder shows a session key. The AI client connects to /mcp with no key,
 * asks the person for it, and calls nvb_pair. From then on that MCP session is bound to
 * the tab, and a reload of the tab (same key) does not undo it.
 */

const PORT = Number(process.env['NVB_MCP_PORT'] ?? 3200);

const ALLOWED_ORIGINS = (process.env['NVB_MCP_ALLOWED_ORIGINS'] ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);

/** An MCP session nobody has used for this long is closed, pairing and all. */
const CLIENT_IDLE_TIMEOUT_MS = Number(
  process.env['NVB_MCP_CLIENT_IDLE_TIMEOUT_MS'] ?? 12 * 60 * 60 * 1000,
);

interface McpConnection {
  transport: StreamableHTTPServerTransport;
  client: ClientSession;
  close: () => Promise<void>;
}

const connections = new Map<string, McpConnection>();

/**
 * Host headers /mcp answers to, e.g. "mcp.example.com,localhost:3200". Set it and a page
 * that rebinds its own domain to this server's address is turned away (DNS rebinding).
 */
const ALLOWED_HOSTS = (process.env['NVB_MCP_ALLOWED_HOSTS'] ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);

const app = express();

app.disable('x-powered-by');

/**
 * Which proxies may name the client address in X-Forwarded-For. The default takes it only
 * from a proxy on this machine or a private network (nginx, a Docker bridge), so a client
 * reaching the server directly cannot pick its own address and dodge the limits.
 */
app.set('trust proxy', process.env['NVB_MCP_TRUST_PROXY'] ?? 'loopback, linklocal, uniquelocal');

const trustProxy = app.get('trust proxy fn') as (address: string, hop: number) => boolean;

app.use(express.json({ limit: '8mb' }));

app.get('/health', (_request, response) => {
  response.json({ ok: true, sessions: sessionCount(), connections: connections.size });
});

/**
 * A key in a header pre-pairs the connection. It stays for hosts whose backend wires the
 * AI client up itself; everyone else pairs in chat. Never in the URL: query strings end
 * up in proxy logs and browser history, and the key is as good as a password.
 */
function readHostKey(request: Request): string | null {
  const raw = String(request.header('x-nvb-session-key') ?? '').trim();

  return raw ? normalizeKey(raw) : null;
}

function jsonRpcError(response: Response, status: number, message: string): void {
  response.status(status).json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null });
}

/**
 * The MCP endpoint. Stateful: the pairing lives on the MCP session, so a client keeps it
 * for as long as it keeps its Mcp-Session-Id.
 */
app.post('/mcp', async (request, response) => {
  const sessionId = request.header('mcp-session-id');
  const existing = sessionId ? connections.get(sessionId) : undefined;

  if (existing) {
    existing.client.lastSeen = Date.now();
    await existing.transport.handleRequest(request, response, request.body);

    return;
  }

  if (sessionId) {
    // The spec's answer to an unknown session: 404, and the client starts a new one.
    jsonRpcError(response, 404, 'Session not found. Start a new MCP session.');

    return;
  }

  if (!isInitializeRequest(request.body)) {
    jsonRpcError(response, 400, 'No MCP session. Send an initialize request first.');

    return;
  }

  const address = normalizeAddress(request.ip);

  // Address limits are off unless configured: hosted AI clients share their provider's
  // addresses (see limits.ts).
  if (
    (MAX_CONNECTIONS_PER_IP > 0 && connectionsPerIp.count(address) >= MAX_CONNECTIONS_PER_IP) ||
    !newSessionsPerIp.hit(address)
  ) {
    response.setHeader('Retry-After', '60');
    jsonRpcError(response, 429, 'Too many MCP sessions from this address. Try again in a minute.');

    return;
  }

  // A full server makes room by closing the unpaired session idle the longest, so a
  // flood of empty sessions only pushes out other empty ones, never a working pairing.
  if (connections.size >= MAX_CONNECTIONS && !(await evictIdlestUnpaired())) {
    response.setHeader('Retry-After', '60');
    jsonRpcError(response, 503, 'The MCP server is full right now. Try again in a minute.');

    return;
  }

  // A key in the header pre-pairs the connection only when a builder tab actually holds it.
  // Otherwise the session starts unpaired (nvb_pair still works), counts as one wrong key,
  // and can be evicted like any other empty session: a made-up key must not buy a slot that
  // nothing can reclaim for twelve hours.
  const hostKey = readHostKey(request);
  const hostKeyLive = hostKey !== null && findSession(hostKey) !== undefined;
  const client = createClientSession(hostKeyLive ? hostKey : null, address);

  if (hostKey !== null && !hostKeyLive) {
    registerFailedPair(client);
    console.log(`host key ignored, no builder tab holds it: ${logKey(hostKey)}`);
  }

  const server = createMcpServer(client);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    enableJsonResponse: true,
    onsessioninitialized: (id) => {
      connections.set(id, connection);
      connectionsPerIp.add(address);
    },
    ...(ALLOWED_HOSTS.length > 0
      ? { allowedHosts: ALLOWED_HOSTS, enableDnsRebindingProtection: true }
      : {}),
  });

  const connection: McpConnection = {
    transport,
    client,
    close: async () => {
      await transport.close();
      await server.close();
    },
  };

  transport.onclose = () => {
    if (transport.sessionId && connections.delete(transport.sessionId)) {
      connectionsPerIp.remove(address);
    }

    releaseClient(client);
  };

  await server.connect(transport);
  await transport.handleRequest(request, response, request.body);
});

/** A connection counts as unpaired when none of its keys has a live builder tab behind it. */
function isEffectivelyUnpaired(connection: McpConnection): boolean {
  for (const key of connection.client.pairedKeys) {
    if (findSession(key)) {
      return false;
    }
  }

  return true;
}

async function evictIdlestUnpaired(): Promise<boolean> {
  let idlest: McpConnection | undefined;

  for (const connection of connections.values()) {
    if (isEffectivelyUnpaired(connection) && (!idlest || connection.client.lastSeen < idlest.client.lastSeen)) {
      idlest = connection;
    }
  }

  if (!idlest) {
    return false;
  }

  await idlest.close();

  return true;
}

/** GET opens the server-to-client stream, DELETE ends the session. Both need a session. */
async function handleSessionRequest(request: Request, response: Response): Promise<void> {
  const sessionId = request.header('mcp-session-id');
  const connection = sessionId ? connections.get(sessionId) : undefined;

  if (!connection) {
    jsonRpcError(response, sessionId ? 404 : 400, 'Unknown or missing MCP session.');

    return;
  }

  connection.client.lastSeen = Date.now();
  await connection.transport.handleRequest(request, response);
}

app.get('/mcp', handleSessionRequest);
app.delete('/mcp', handleSessionRequest);

/** A closed connection lets go of its pairings, and every tab it held hears about it. */
function releaseClient(client: ClientSession): void {
  const keys = [...client.pairedKeys];

  forgetClientSession(client);

  keys.forEach((key) => {
    const session = findSession(key);

    if (session) {
      notify(session, { type: 'unpaired', client: describeClient(client) });
    }
  });
}

/**
 * Idle sessions are closed: a paired one after CLIENT_IDLE_TIMEOUT_MS, one that never
 * paired much sooner, since it holds memory and has nothing to lose.
 */
setInterval(() => {
  const now = Date.now();

  for (const connection of connections.values()) {
    const limit = isEffectivelyUnpaired(connection) ? UNPAIRED_IDLE_TIMEOUT_MS : CLIENT_IDLE_TIMEOUT_MS;

    if (now - connection.client.lastSeen > limit) {
      void connection.close();
    }
  }

  // A conversation has no MCP session of its own to close; it is let go of the same way.
  idleConversations(now, CLIENT_IDLE_TIMEOUT_MS, UNPAIRED_IDLE_TIMEOUT_MS).forEach(releaseClient);
}, 60 * 1000).unref();

const httpServer = createServer(app);

const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 });

httpServer.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host}`);
  const origin = request.headers.origin;

  // An empty allowlist lets any page connect: builders live in every host's own app.
  const originAllowed =
    ALLOWED_ORIGINS.length === 0 ||
    (typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin));

  if (url.pathname !== '/bridge' || !originAllowed) {
    socket.destroy();

    return;
  }

  const address = clientAddress(request, trustProxy);

  if (
    liveSockets.size >= MAX_SOCKETS ||
    (MAX_SOCKETS_PER_IP > 0 && socketsPerIp.count(address) >= MAX_SOCKETS_PER_IP)
  ) {
    socket.write('HTTP/1.1 429 Too Many Requests\r\nRetry-After: 60\r\nConnection: close\r\n\r\n');
    socket.destroy();

    return;
  }

  // The Origin header proves nothing outside a browser: any script can send the demo's.
  // That only ever puts a tab in the demo's small shared pool, a few tabs per address.
  const demo = typeof origin === 'string' && DEMO_ORIGINS.includes(origin);

  wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, { demo, address }));
});

interface BridgeFrame {
  type?: string;
  request?: unknown;
  sessionKey?: string;
  /** Kept in the browser's localStorage, so the tabs of one browser are known as one. */
  deviceId?: string;
  client?: { app?: string; page?: string };
  id?: string;
  ok?: boolean;
  result?: unknown;
  error?: { message?: string };
}

/**
 * A socket carries no session until it says hello, which is also where it names its
 * key. The builder generates its own; a host that issues keys from its backend passes
 * that one instead. A socket that brings none still gets one, for 0.1 builders.
 */
wss.on('connection', (socket, { demo, address }: { demo: boolean; address: string }) => {
  let session: BuilderSession | null = null;
  let helloSeen = false;
  let holdsDemoTab = false;

  liveSockets.set(socket, true);
  socketsPerIp.add(address);

  // A socket that never introduces itself only holds a slot: it has this long to say hello.
  const helloTimer = setTimeout(() => {
    if (!helloSeen) {
      socket.close(CLOSE_TRY_AGAIN_LATER, 'No hello.');
    }
  }, HELLO_TIMEOUT_MS);
  socket.on('pong', () => liveSockets.set(socket, true));

  socket.on('message', async (raw) => {
    let frame: BridgeFrame;

    try {
      frame = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (frame.type === 'hello' && !session && !helloSeen) {
      helloSeen = true;
      clearTimeout(helloTimer);

      // An address that reconnects in a loop is told to wait instead of opening tab after tab.
      if (!hellosPerIp.hit(address)) {
        socket.close(CLOSE_TRY_AGAIN_LATER, 'Too many connections from this address. Try again in a minute.');

        return;
      }

      const requestedKey = frame.sessionKey ? normalizeKey(frame.sessionKey) : undefined;

      if (requestedKey && !isAcceptableKey(requestedKey)) {
        socket.close(CLOSE_KEY_REJECTED, 'Malformed session key.');

        return;
      }

      // A pairing key does not live forever: an old one makes the builder take a new key.
      const keyTtl = demo ? DEMO_KEY_TTL_MS : KEY_TTL_MS;

      if (requestedKey && !isKeyFresh(requestedKey, keyTtl)) {
        socket.close(CLOSE_KEY_REJECTED, 'The session key expired.');

        return;
      }

      const deviceId = validDeviceId(frame.deviceId) ?? requestedKey ?? socketFallbackId();

      // A key already held by a tab in another browser is not taken over: two builders
      // that drew the same random key (or someone replaying a key they saw) would
      // otherwise knock the first one off. The newcomer is told to pick a new key. A
      // reload or a duplicated tab comes from the same browser and takes over as before.
      const holder = requestedKey ? findSession(requestedKey) : undefined;

      if (holder && holder.deviceId !== deviceId && holder.socket.readyState === holder.socket.OPEN) {
        socket.close(CLOSE_KEY_REJECTED, 'This session key is in use.');

        return;
      }

      if (demo && MAX_DEMO_TABS_PER_IP > 0 && demoTabsPerIp.count(address) >= MAX_DEMO_TABS_PER_IP) {
        refuseBusy(
          socket,
          `AI access in the live demo is limited to ${MAX_DEMO_TABS_PER_IP} tabs per network. Close one, and this tab tries again in a minute.`,
        );

        return;
      }

      if (demo && demoTabsOpen >= DEMO_MAX_TABS) {
        refuseBusy(
          socket,
          'AI access in the live demo is busy right now: everyone it has room for is using it. This tab tries again in a minute.',
        );
        console.log(`demo session refused, pool full (${demoTabsOpen}/${DEMO_MAX_TABS})`);

        return;
      }

      session = createSession(socket, requestedKey, {
        app: typeof frame.client?.app === 'string' ? frame.client.app.slice(0, 80) : undefined,
        page: typeof frame.client?.page === 'string' ? frame.client.page.slice(0, 80) : undefined,
      });

      socket.send(
        JSON.stringify({
          type: 'welcome',
          sessionId: session.id,
          key: session.key,
          protocol: 3,
        }),
      );
      session.demo = demo;
      session.address = address;

      if (demo) {
        demoTabsPerIp.add(address);
        demoTabsOpen += 1;
        holdsDemoTab = true;
      }
      session.deviceId = deviceId;
      isKeyFresh(session.key, keyTtl);

      // A reload keeps its key, and so keeps whoever was paired to it. Tell the fresh
      // tab, or it would show "waiting for an AI client" while one is already driving it.
      clientsPairedTo(session.key).forEach((client) => {
        notify(session!, { type: 'paired', client: describeClient(client), restored: true });
      });
      session.lastListenerCount = undefined;
      pushListenerCount(session);

      console.log(`session opened: ${logKey(session.key)}${demo ? ' (demo)' : ''}`);

      return;
    }

    if (!session) {
      return;
    }

    if (frame.type === 'rpc_result' && frame.id) {
      settle(session, frame.id, frame.ok === true, frame.result, frame.error?.message);

      return;
    }

    // The person asked their AI something from the builder (the AI button by an
    // expression). Handed to an AI waiting in nvb_wait_for_request, and pushed to Claude
    // Code clients as a channel message. Neither the words nor the answer are logged.
    if (frame.type === 'assist') {
      const request = sanitizeRequest(frame.request);
      const paired = clientsPairedTo(session.key);

      if (!request || paired.length === 0) {
        return;
      }

      enqueue(session.key, request);

      const message = JSON.stringify(describeRequest(request));

      paired.forEach((client) =>
        client.channel?.(`The person asked you something from the NGX View Builder designer.\n${message}`, {
          source: 'ngx-view-builder',
          request_id: request.id,
        }),
      );

      return;
    }

    if (frame.type === 'assist_cancel' && typeof frame.id === 'string') {
      cancelAssist(session.key, frame.id);

      return;
    }

    // The person pressed "Revoke" in the builder: every AI connection paired to this
    // key loses it now, not whenever the tab next reconnects.
    if (frame.type === 'revoke') {
      const affected = unpairAll(session.key);

      console.log(`session revoked: ${logKey(session.key)} (${affected.length} client(s) unpaired)`);
    }
  });

  socket.on('close', () => {
    clearTimeout(helloTimer);
    liveSockets.delete(socket);
    socketsPerIp.remove(address);

    if (holdsDemoTab) {
      demoTabsPerIp.remove(address);
      demoTabsOpen = Math.max(0, demoTabsOpen - 1);
      holdsDemoTab = false;
    }

    if (session) {
      console.log(`session closed: ${logKey(session.key)}`);
      dropSession(session);
      dropQueue(session.key);
      session = null;
    }
  });
});

/**
 * A laptop that sleeps or loses its network leaves a socket that never closes on its own,
 * and it would hold its place forever. Every 30 s each socket is pinged; one that did not
 * answer the previous ping is cut.
 */
const liveSockets = new Map<WebSocket, boolean>();

setInterval(() => {
  for (const [socket, alive] of liveSockets) {
    if (!alive) {
      socket.terminate();
      continue;
    }

    liveSockets.set(socket, false);
    socket.ping();
  }
}, 30_000).unref();

// A client that stops waiting drops out of the count after a grace period, with no event
// to say so; this catches that.
setInterval(() => allSessions().forEach(pushListenerCount), 15_000).unref();

let fallbackIds = 0;

/** A 0.1 builder brings neither a device id nor a key: its tab counts as a browser of its own. */
function socketFallbackId(): string {
  fallbackIds += 1;

  return `socket-${fallbackIds}`;
}

/** Every 5 minutes: a pairing key past its time is closed, and the builder takes a new one. */
setInterval(() => {
  for (const session of allSessions()) {
    if (!isKeyFresh(session.key, session.demo ? DEMO_KEY_TTL_MS : KEY_TTL_MS)) {
      unpairAll(session.key);
      session.socket.close(CLOSE_KEY_REJECTED, 'The session key expired.');
    }
  }
}, 5 * 60 * 1000).unref();

/** Tells the tab why it was turned away and closes it; the builder tries again in a minute. */
function refuseBusy(socket: WebSocket, message: string): void {
  socket.send(JSON.stringify({ type: 'refused', message }));
  socket.close(CLOSE_BUSY, message.slice(0, 120));
}

httpServer.listen(PORT, () => {
  console.log(`ngx-view-builder-mcp on http://localhost:${PORT}`);
  console.log(`  MCP endpoint   POST /mcp   (pair in chat with nvb_pair)`);
  console.log(`  browser bridge WS   /bridge`);
  console.log(`  origins        ${ALLOWED_ORIGINS.join(', ') || 'any (development)'}`);
  if (ALLOWED_ORIGINS.length === 0 || ALLOWED_HOSTS.length === 0) {
    console.warn(
      '  WARNING: set NVB_MCP_ALLOWED_ORIGINS and NVB_MCP_ALLOWED_HOSTS on any server reachable from a browser: ' +
        'without them any page may open /bridge and a rebound domain may reach /mcp (development only).',
    );
  }
  console.log(`  demo origins   ${DEMO_ORIGINS.join(', ') || 'none'}`);
});
