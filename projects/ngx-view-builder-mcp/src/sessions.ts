import { randomBytes, randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';

import { listenerCount } from './assist.js';

/**
 * One open builder tab.
 *
 * The key is what a person reads off the builder and gives to their AI client. It is
 * the only secret in the whole flow: whoever holds it drives this tab, for as long as
 * the tab stays open.
 */
export interface BuilderSession {
  id: string;
  key: string;
  socket: WebSocket;
  pending: Map<string, PendingCall>;
  /** Labels the host passed in hello, so a person with several tabs can tell them apart. */
  client: BuilderClientLabel;
  callCount: number;
  windowStart: number;
  /** Connected from a public demo origin, with the demo's smaller limits. */
  demo?: boolean;
  /** The browser the tab runs in (its deviceId, or its key for builders that send none). */
  deviceId?: string;
  /** The address the tab connected from, which a demo tab's call budget is counted on. */
  address?: string;
  /** The listener count last told to the tab, so it only hears about changes. */
  lastListenerCount?: number;
}

export interface BuilderClientLabel {
  app?: string;
  page?: string;
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

/** Close code sent to a socket whose key was taken over by a newer one. The builder
 * answers it with a fresh key instead of fighting over the old one. */
export const CLOSE_KEY_TAKEN_OVER = 4001;

/** Close code for a hello whose key does not look like a key. */
export const CLOSE_KEY_REJECTED = 4002;

/** No room for the tab right now (the demo pool is full); the builder tries again later. */
export const CLOSE_BUSY = 4004;

/** Try again later (the tab never said hello). */
export const CLOSE_TRY_AGAIN_LATER = 1013;

/**
 * How long a builder-generated pairing key is honoured after the server first saw it.
 * The builder rotates its key after the same time; this stops a tab that does not.
 */
export const KEY_TTL_MS = Number(process.env['NVB_MCP_KEY_TTL_MS'] ?? 24 * 60 * 60 * 1000);

/** The public demo gets far less: long enough to try AI access, too short to live on. */
export const DEMO_KEY_TTL_MS = Number(process.env['NVB_MCP_DEMO_KEY_TTL_MS'] ?? 2 * 60 * 60 * 1000);

const keyFirstSeen = new Map<string, number>();

/** False once a key is older than KEY_TTL_MS. Keys issued by a host backend never expire here. */
export function isKeyFresh(key: string, ttlMs = KEY_TTL_MS): boolean {
  if (HOST_KEY_PATTERN.test(key) && !key.startsWith('NVB-')) {
    return true;
  }
  const now = Date.now();
  const first = keyFirstSeen.get(key);
  if (first === undefined) {
    keyFirstSeen.set(key, now);
    if (keyFirstSeen.size > 20_000) {
      for (const [k, at] of keyFirstSeen) {
        if (now - at > KEY_TTL_MS) {
          keyFirstSeen.delete(k);
        }
      }
    }
    return true;
  }
  return now - first < ttlMs;
}

const sessions = new Map<string, BuilderSession>();

/**
 * Crockford's base32 without the letters people misread: no I, L, O or U. A key is
 * read off one screen and typed or pasted into another, so it has to survive both.
 */
const KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** NVB- and three groups of four, 60 bits: far past guessing through a rate limited tool. */
const KEY_PATTERN = /^NVB(-[0-9A-HJKMNP-TV-Z]{4}){3}$/;

/** Host issued keys are the host's business; only their length and charset are checked. */
const HOST_KEY_PATTERN = /^[A-Za-z0-9._~-]{16,128}$/;

/**
 * A key as the logs show it: enough to follow one tab through them, not enough to pair
 * with it. The logs never hold a whole key, nor anything a tab sends or receives.
 */
export function logKey(key: string): string {
  return key.length > 8 ? `${key.slice(0, 4)}…${key.slice(-4)}` : '…';
}

export function generateKey(): string {
  const bytes = randomBytes(12);
  const chars = Array.from(bytes, (byte) => KEY_ALPHABET[byte % KEY_ALPHABET.length]);

  return `NVB-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

/**
 * Brings what a person typed into the canonical form: upper case, dashes where they
 * belong. Someone reading a key aloud or retyping it will drop dashes and use lower case.
 */
export function normalizeKey(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();

  if (HOST_KEY_PATTERN.test(trimmed) && !/^nvb/i.test(trimmed)) {
    return trimmed;
  }

  const compact = trimmed.toUpperCase().replace(/[^0-9A-Z]/g, '');

  if (compact.startsWith('NVB') && compact.length === 15) {
    // Crockford's decoding: the letters left out of the alphabet read as the digits they
    // look like, so a key copied by eye still matches.
    const body = compact.slice(3).replace(/O/g, '0').replace(/[IL]/g, '1');

    return `NVB-${body.slice(0, 4)}-${body.slice(4, 8)}-${body.slice(8, 12)}`;
  }

  return trimmed.toUpperCase();
}

export function isAcceptableKey(key: string): boolean {
  // The 0.1 format (NVB- and eight hex digits, 32 bits) is no longer taken: it is short
  // enough to guess. A tab that still has one is refused at hello and draws a new key.
  return KEY_PATTERN.test(key) || HOST_KEY_PATTERN.test(key);
}

/**
 * Registers a tab under the key it brought, or a fresh one.
 *
 * A tab that reloads comes back with the key it had. Its old socket is on its way out
 * but may not have closed yet, so the stale session is retired here rather than being
 * silently overwritten, which would leave its pending calls hanging forever.
 */
export function createSession(
  socket: WebSocket,
  requestedKey: string | undefined,
  client: BuilderClientLabel,
): BuilderSession {
  const key = requestedKey && isAcceptableKey(requestedKey) ? requestedKey : generateKey();
  const existing = sessions.get(key);

  if (existing) {
    dropSession(existing);
    existing.socket.close(CLOSE_KEY_TAKEN_OVER, 'Another tab took over this key.');
  }

  const session: BuilderSession = {
    id: randomUUID(),
    key,
    socket,
    pending: new Map(),
    client,
    callCount: 0,
    windowStart: Date.now(),
  };

  sessions.set(session.key, session);

  return session;
}

/**
 * Counts one tool call against the session's window, rolling the window over once it has
 * elapsed. A session that never calls a tool never resets on its own, which is fine: the
 * window only matters while calls are coming in.
 */
export function registerCall(
  session: BuilderSession,
  maxCalls: number,
  windowMs: number,
): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();

  if (now - session.windowStart >= windowMs) {
    session.windowStart = now;
    session.callCount = 0;
  }

  const resetInMs = windowMs - (now - session.windowStart);

  if (session.callCount >= maxCalls) {
    return { allowed: false, remaining: 0, resetInMs };
  }

  session.callCount += 1;

  return { allowed: true, remaining: maxCalls - session.callCount, resetInMs };
}

/**
 * The public demo's call budget per address. Counting only per session let anyone start
 * over by pressing New key or opening another tab, since each of those is a new session.
 * The address stays the same, so the budget does too. Only demo tabs are counted here:
 * AI clients are never limited by address.
 */
const demoBudgets = new Map<string, { count: number; windowStart: number }>();

export function registerDemoCall(
  address: string,
  maxCalls: number,
  windowMs: number,
): { allowed: boolean; remaining: number; resetInMs: number } {
  const now = Date.now();

  if (demoBudgets.size > 10_000) {
    for (const [key, budget] of demoBudgets) {
      if (now - budget.windowStart >= windowMs) {
        demoBudgets.delete(key);
      }
    }
  }

  let budget = demoBudgets.get(address);

  if (!budget || now - budget.windowStart >= windowMs) {
    budget = { count: 0, windowStart: now };
    demoBudgets.set(address, budget);
  }

  const resetInMs = windowMs - (now - budget.windowStart);

  if (budget.count >= maxCalls) {
    return { allowed: false, remaining: 0, resetInMs };
  }

  budget.count += 1;

  return { allowed: true, remaining: maxCalls - budget.count, resetInMs };
}

/** What is left of an address's demo budget, without spending any of it. */
export function demoCallsRemaining(address: string, maxCalls: number, windowMs: number): number {
  const budget = demoBudgets.get(address);

  if (!budget || Date.now() - budget.windowStart >= windowMs) {
    return maxCalls;
  }

  return Math.max(0, maxCalls - budget.count);
}

/** Pushes a frame to the tab. The tab has no other way to hear from the server. */
export function notify(session: BuilderSession, frame: Record<string, unknown>): void {
  if (session.socket.readyState === session.socket.OPEN) {
    session.socket.send(JSON.stringify(frame));
  }
}

/** Tells a tab how many AI clients would see its requests now, when that changed. */
export function pushListenerCount(session: BuilderSession): void {
  const count = listenerCount(session.key);

  if (count !== session.lastListenerCount) {
    session.lastListenerCount = count;
    notify(session, { type: 'assist_listeners', count });
  }
}

/** Tells the builder tab its AI client hit the session limit, so it can show a toast
 * instead of the person wondering why nothing is happening anymore. */
export function notifySessionLimit(
  session: BuilderSession,
  maxCalls: number,
  resetInMs: number,
): void {
  const resetInMinutes = Math.max(1, Math.ceil(resetInMs / 60_000));

  notify(session, {
    type: 'toast',
    variant: 'warning',
    title: 'AI session limit reached',
    message: `The connected AI client used its ${maxCalls} calls for this window. It can call again in about ${resetInMinutes} min.`,
  });
}

/** Every connected builder tab, for the periodic key checks. */
export function allSessions(): BuilderSession[] {
  return [...sessions.values()];
}

export function findSession(key: string): BuilderSession | undefined {
  return sessions.get(normalizeKey(key));
}

/** Called when the socket closes. Every waiting call is failed rather than left hanging
 * until its timeout, so an AI client learns immediately that the tab is gone. */
export function dropSession(session: BuilderSession): void {
  if (sessions.get(session.key) === session) {
    sessions.delete(session.key);
  }

  for (const entry of session.pending.values()) {
    entry.reject(new Error('The builder tab disconnected.'));
  }

  session.pending.clear();
}

export function sessionCount(): number {
  return sessions.size;
}

/**
 * Sends one method call to the browser and waits for the answer.
 *
 * This is the whole bridge. The server never looks inside `params` or the result: the
 * builder owns what the commands mean, so a new command in the library needs no change
 * here.
 */
export function callBuilder(
  session: BuilderSession,
  method: string,
  params: unknown[],
  caller?: { id: string; name: string; version: string | null },
  timeoutMs = 30_000,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = randomUUID();

    const timer = setTimeout(() => {
      session.pending.delete(id);
      reject(new Error(`The builder did not answer '${method}' in time.`));
    }, timeoutMs);

    session.pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });

    // Who is calling, so a tab with several AI clients names the one at work.
    session.socket.send(JSON.stringify({ type: 'rpc', id, method, params, ...(caller ? { client: caller } : {}) }));
  });
}

/** Matches an answer from the browser back to the call that is waiting for it. */
export function settle(
  session: BuilderSession,
  id: string,
  ok: boolean,
  result: unknown,
  message?: string,
): void {
  const entry = session.pending.get(id);

  if (!entry) {
    return;
  }

  session.pending.delete(id);

  if (ok) {
    entry.resolve(result);
  } else {
    entry.reject(new Error(message ?? 'The builder refused the call.'));
  }
}
