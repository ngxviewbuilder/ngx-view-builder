import { randomUUID } from 'node:crypto';

import { failedPairsPerIp } from './limits.js';

/**
 * One AI client connection, i.e. one MCP session.
 *
 * It starts unpaired. The AI asks the person for the key their builder shows, calls
 * nvb_pair with it, and from then on every tool call on this connection goes to that
 * tab. Pairing is by key, not by socket, so a builder reload (same key, new socket)
 * does not break it.
 *
 * One connection may hold several tabs (a person with two builders open, one AI chat).
 * Pairing with another tab adds it and makes it the one the calls go to; the tabs paired
 * before stay paired, and nvb_pair with one of their keys switches back.
 */
export interface ClientSession {
  /** Lets the builder tell two connections from the same client apart. */
  id: string;
  /** The tab tool calls go to: the one paired or switched to last. */
  pairedKey: string | null;
  /** Every tab this connection is paired with, the active one included. */
  pairedKeys: Set<string>;
  /** From the MCP initialize handshake, e.g. "claude-ai". Shown in the builder. */
  clientName: string | null;
  clientVersion: string | null;
  /** Where the connection came from, for the limits per address. */
  address: string;
  failedPairs: number;
  failedWindowStart: number;
  lastSeen: number;
  /** Documentation parts this connection has read, as "title#part". nvb_execute checks it. */
  docsRead: Set<string>;
  /** Set when this stands for an AI conversation rather than one MCP session (see below). */
  conversationId?: string;
  /**
   * Pushes a message into the client's session without a tool call: a Claude Code channel.
   * Clients without channels drop it. Set by the MCP server built for this connection.
   */
  channel?: (content: string, meta: Record<string, string>) => void;
}

/** Tabs one connection may hold at once. */
export const MAX_PAIRED_TABS = 10;

/** Wrong keys a connection may try per window before nvb_pair stops listening. */
export const MAX_FAILED_PAIRS = 10;

export const FAILED_PAIR_WINDOW_MS = 15 * 60 * 1000;

const clients = new Set<ClientSession>();

export function createClientSession(initialKey: string | null, address: string): ClientSession {
  const client: ClientSession = {
    id: randomUUID(),
    pairedKey: initialKey,
    pairedKeys: new Set(initialKey ? [initialKey] : []),
    address,
    clientName: null,
    clientVersion: null,
    failedPairs: 0,
    failedWindowStart: Date.now(),
    lastSeen: Date.now(),
    docsRead: new Set(),
  };

  clients.add(client);

  return client;
}

export function forgetClientSession(client: ClientSession): void {
  clients.delete(client);

  if (client.conversationId && conversations.get(client.conversationId) === client) {
    conversations.delete(client.conversationId);
  }
}

/**
 * ChatGPT apps (ChatGPT itself, and Codex through it) do not keep an MCP session: every
 * tool call can arrive on a new one, so a pairing made by nvb_pair would be gone on the
 * next call. They name the conversation instead, in _meta["openai/session"] next to the
 * user in _meta["openai/subject"]. Calls carrying those share one ClientSession per
 * conversation, which holds the pairing and the documentation read, just as one MCP
 * session does for every other client.
 */
const conversations = new Map<string, ClientSession>();

/** Conversations held at once. A full table makes room by dropping the idlest unpaired one. */
const MAX_CONVERSATIONS = Number(process.env['NVB_MCP_MAX_CONVERSATIONS'] ?? 5000);

const META_ID_MAX = 200;

function metaId(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && value.length <= META_ID_MAX ? value : null;
}

/** The conversation a call belongs to, or null for a client that keeps its MCP session. */
export function conversationIdOf(meta: Record<string, unknown> | undefined): string | null {
  const session = metaId(meta?.['openai/session']);

  if (!session) {
    return null;
  }

  return `openai:${metaId(meta?.['openai/subject']) ?? ''}:${session}`;
}

/**
 * The ClientSession a call works with: the conversation's when the call names one and
 * the MCP session itself holds no tab (a pairing through the x-nvb-session-key header
 * stays where it is), otherwise the MCP session's own.
 */
export function clientForCall(connection: ClientSession, meta: Record<string, unknown> | undefined): ClientSession {
  const id = conversationIdOf(meta);

  if (!id || connection.pairedKeys.size) {
    return connection;
  }

  let conversation = conversations.get(id);

  if (!conversation) {
    if (conversations.size >= MAX_CONVERSATIONS && !dropIdlestUnpairedConversation()) {
      return connection;
    }

    conversation = createClientSession(null, connection.address);
    conversation.conversationId = id;
    conversations.set(id, conversation);
  }

  conversation.clientName = connection.clientName;
  conversation.clientVersion = connection.clientVersion;
  conversation.lastSeen = Date.now();

  return conversation;
}

function dropIdlestUnpairedConversation(): boolean {
  let idlest: ClientSession | undefined;

  for (const conversation of conversations.values()) {
    if (!conversation.pairedKeys.size && (!idlest || conversation.lastSeen < idlest.lastSeen)) {
      idlest = conversation;
    }
  }

  if (idlest) {
    forgetClientSession(idlest);
  }

  return Boolean(idlest);
}

/** Conversations nobody used for the given time, paired or not. The caller releases them. */
export function idleConversations(now: number, pairedTtl: number, unpairedTtl: number): ClientSession[] {
  return [...conversations.values()].filter(
    (conversation) => now - conversation.lastSeen > (conversation.pairedKeys.size ? pairedTtl : unpairedTtl),
  );
}

export function clientsPairedTo(key: string): ClientSession[] {
  return [...clients].filter((client) => client.pairedKeys.has(key));
}

/** Adds a tab to the connection and makes it the one the calls go to. */
export function pairClient(client: ClientSession, key: string): void {
  client.pairedKeys.add(key);
  client.pairedKey = key;
}

/**
 * Lets go of one tab. When it was the active one, no other tab takes its place on its
 * own: the calls meant for one view must never land in another. The AI switches with
 * nvb_pair.
 */
export function unpairClient(client: ClientSession, key: string): void {
  client.pairedKeys.delete(key);

  if (client.pairedKey === key) {
    client.pairedKey = null;
  }
}

/** Drops every pairing to a key, for when the person revokes access from the builder. */
export function unpairAll(key: string): ClientSession[] {
  const affected = clientsPairedTo(key);

  affected.forEach((client) => unpairClient(client, key));

  return affected;
}

/**
 * Counts one wrong key. Returns false once the connection is out of attempts, so a
 * client looping over guesses stops getting answers long before it could matter.
 */
export function registerFailedPair(client: ClientSession): boolean {
  const now = Date.now();

  if (now - client.failedWindowStart >= FAILED_PAIR_WINDOW_MS) {
    client.failedWindowStart = now;
    client.failedPairs = 0;
  }

  client.failedPairs += 1;

  // Counted per address as well: opening a new connection does not buy new guesses.
  const addressOk = failedPairsPerIp.hit(client.address);

  return client.failedPairs <= MAX_FAILED_PAIRS && addressOk;
}

export function isPairingLocked(client: ClientSession): boolean {
  return (
    (client.failedPairs >= MAX_FAILED_PAIRS &&
      Date.now() - client.failedWindowStart < FAILED_PAIR_WINDOW_MS) ||
    failedPairsPerIp.exhausted(client.address)
  );
}

export function describeClient(client: ClientSession): {
  id: string;
  name: string;
  version: string | null;
} {
  return { id: client.id, name: client.clientName ?? 'AI client', version: client.clientVersion };
}
