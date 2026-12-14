import type { IncomingMessage } from 'node:http';

/**
 * Limits that keep one client from filling the server.
 *
 * AI clients are not counted by address by default. Hosted ones (claude.ai, ChatGPT)
 * reach /mcp from their provider's servers, so thousands of unrelated people share a
 * few addresses: a cap per address would throttle all of them together, and one person
 * typing wrong keys could lock pairing for everyone. Guessing is no threat anyway: a
 * key carries 60 bits and lives a day, and nvb_pair stops a connection after ten wrong
 * keys. Memory is protected by the total cap, where an unpaired session gives way to a
 * new one, and by closing unpaired sessions early.
 *
 * Builder tabs are counted by address: they come from people's own networks, where an
 * office of a few hundred shares one address at most.
 *
 * Every limit is an environment variable; 0 turns an address limit off.
 */

const env = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);

  return Number.isFinite(value) && value >= 0 && process.env[name] !== '' && process.env[name] !== undefined
    ? value
    : fallback;
};

/** Open MCP sessions across the server. Past it, the oldest unpaired one is closed. */
export const MAX_CONNECTIONS = env('NVB_MCP_MAX_CONNECTIONS', 5000);

/** Optional address limits for AI clients, for a self-hosted server whose AI clients run on people's own machines. */
export const MAX_CONNECTIONS_PER_IP = env('NVB_MCP_MAX_CONNECTIONS_PER_IP', 0);
export const NEW_SESSIONS_PER_IP_PER_MINUTE = env('NVB_MCP_NEW_SESSIONS_PER_IP_PER_MINUTE', 0);
export const MAX_FAILED_PAIRS_PER_IP = env('NVB_MCP_MAX_FAILED_PAIRS_PER_IP', 0);
export const FAILED_PAIRS_PER_IP_WINDOW_MS = 15 * 60 * 1000;

/** Builder tabs across the server, and per address (a whole office shares one). */
export const MAX_SOCKETS = env('NVB_MCP_MAX_SOCKETS', 10000);
export const MAX_SOCKETS_PER_IP = env('NVB_MCP_MAX_SOCKETS_PER_IP', 500);

/** A builder tab must say hello this soon after connecting, or it is closed. */
export const HELLO_TIMEOUT_MS = env('NVB_MCP_HELLO_TIMEOUT_MS', 15_000);

/**
 * Hello frames one address may send per minute, so a socket that reconnects in a loop
 * with made-up keys is slowed down here. An office reconnecting after an outage fits comfortably; 0 turns it off.
 */
export const HELLOS_PER_IP_PER_MINUTE = env('NVB_MCP_HELLOS_PER_IP_PER_MINUTE', 120);

/** Demo tabs one address may hold, so one network cannot take the whole demo pool. */
export const MAX_DEMO_TABS_PER_IP = env('NVB_MCP_DEMO_MAX_TABS_PER_IP', 5);

/** A connection that never paired is closed after this long without a request. */
export const UNPAIRED_IDLE_TIMEOUT_MS = env('NVB_MCP_UNPAIRED_IDLE_TIMEOUT_MS', 15 * 60 * 1000);

interface Window {
  count: number;
  start: number;
}

/** Counts events per key inside a fixed window. */
export class WindowCounter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {
    setInterval(() => this.sweep(), Math.max(windowMs, 60_000)).unref();
  }

  /** Counts one event. False once the key is past its limit for this window. A limit of 0 is off. */
  hit(key: string): boolean {
    if (this.limit <= 0) {
      return true;
    }

    const window = this.current(key);

    window.count += 1;

    return window.count <= this.limit;
  }

  /** True while the key is at or past its limit, without counting anything. */
  exhausted(key: string): boolean {
    if (this.limit <= 0) {
      return false;
    }

    const window = this.windows.get(key);

    return !!window && Date.now() - window.start < this.windowMs && window.count >= this.limit;
  }

  private current(key: string): Window {
    const now = Date.now();
    const existing = this.windows.get(key);

    if (existing && now - existing.start < this.windowMs) {
      return existing;
    }

    const fresh = { count: 0, start: now };

    this.windows.set(key, fresh);

    return fresh;
  }

  private sweep(): void {
    const cutoff = Date.now() - this.windowMs;

    for (const [key, window] of this.windows) {
      if (window.start < cutoff) {
        this.windows.delete(key);
      }
    }
  }
}

/** How many of something each address holds right now. */
export class OpenCounter {
  private readonly open = new Map<string, number>();

  count(key: string): number {
    return this.open.get(key) ?? 0;
  }

  add(key: string): void {
    this.open.set(key, this.count(key) + 1);
  }

  remove(key: string): void {
    const next = this.count(key) - 1;

    if (next > 0) {
      this.open.set(key, next);
    } else {
      this.open.delete(key);
    }
  }
}

export const newSessionsPerIp = new WindowCounter(NEW_SESSIONS_PER_IP_PER_MINUTE, 60_000);
export const failedPairsPerIp = new WindowCounter(MAX_FAILED_PAIRS_PER_IP, FAILED_PAIRS_PER_IP_WINDOW_MS);
export const hellosPerIp = new WindowCounter(HELLOS_PER_IP_PER_MINUTE, 60_000);
export const connectionsPerIp = new OpenCounter();
export const socketsPerIp = new OpenCounter();
export const demoTabsPerIp = new OpenCounter();

/**
 * The address a request came from. Behind a reverse proxy that is the last
 * X-Forwarded-For entry the proxy added, and only proxies `trust` accepts may add one;
 * straight from the internet the header is ignored, so nobody picks their own address.
 */
export function clientAddress(
  request: IncomingMessage,
  trust: (address: string, hop: number) => boolean,
): string {
  const chain = [request.socket.remoteAddress ?? ''];
  const forwarded = String(request.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .reverse();

  chain.push(...forwarded);

  for (let hop = 0; hop < chain.length - 1; hop += 1) {
    if (!trust(chain[hop], hop)) {
      return normalizeAddress(chain[hop]);
    }
  }

  return normalizeAddress(chain[chain.length - 1]);
}

export function normalizeAddress(address: string | undefined): string {
  const value = String(address ?? '').trim();

  return value.startsWith('::ffff:') ? value.slice(7) : value || 'unknown';
}
