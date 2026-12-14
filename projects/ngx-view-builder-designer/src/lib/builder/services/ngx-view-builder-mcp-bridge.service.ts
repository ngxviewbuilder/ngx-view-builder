import { Injectable, computed, effect, inject, signal } from '@angular/core';

import { NgxViewBuilderAiApiService } from './ngx-view-builder-ai-api.service';
import { NgxViewBuilderAiAssistService } from './ngx-view-builder-ai-assist.service';
import { RuntimeToastService } from '@ngxviewbuilder/runtime';

/**
 * Where the key is remembered between reloads.
 *
 * `sessionStorage`, not `localStorage`, and that is the whole point: it is scoped to one
 * tab. Two builder tabs are two sessions, which is what the server expects, and closing
 * the tab forgets the key on its own.
 */
const SESSION_KEY_STORAGE = 'ngx-view-builder.mcp.session-key';

/**
 * How long a pairing key lives. A tab left open for weeks should not keep the door open
 * that long: after this the tab takes a new key and the old pairings end. The hosted
 * server enforces the same limit on its side.
 */
export const NGX_VIEW_BUILDER_MCP_KEY_TTL_MS = 24 * 60 * 60 * 1000;

/** The server closed the socket because another tab took over this key. */
const CLOSE_KEY_TAKEN_OVER = 4001;

/** The server refused the key as malformed. */
const CLOSE_KEY_REJECTED = 4002;

/** The server has no room for the tab right now and wants it to try again later. */
const CLOSE_BUSY = 4004;

/** How long a tab the server had no room for waits before asking again. */
const BUSY_RETRY_MS = 60_000;

/**
 * Identifies this browser to the server, in `localStorage` so every tab shares it: a
 * reload or a duplicated tab may take over its own key, a tab in another browser may not.
 */
const DEVICE_ID_STORAGE = 'ngx-view-builder.mcp.device-id';

/** The MCP server NGX View Builder hosts, free for every builder. */
export const NGX_VIEW_BUILDER_HOSTED_MCP_URL = 'wss://mcp.ngxviewbuilder.io/bridge';

/** Crockford's base32 without I, L, O and U: the key is read off a screen and retyped. */
const KEY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const RECONNECT_BASE_DELAY_MS = 1000;

const RECONNECT_MAX_DELAY_MS = 30_000;

export interface INgxViewBuilderMcpSettings {
  /** Bridge endpoint, e.g. `wss://mcp.example.com/bridge`. http(s) is upgraded to ws(s). */
  url: string;

  /** Key issued by the host's backend. Left out, the builder generates one. */
  sessionKey?: string;

  /** Labels the server repeats back to the AI client, so a person with several builder
   * tabs open can tell which one it is driving. */
  client?: { app?: string; page?: string };
}

export type NgxViewBuilderMcpStatus = 'off' | 'connecting' | 'connected' | 'error';

/** An AI client paired with this tab, as the server described it. */
export interface INgxViewBuilderMcpClient {
  id: string;
  name: string;
  version: string | null;
}

/**
 * Connects the builder to an MCP server and answers the calls it forwards.
 *
 * The browser dials out: an AI client talks to the MCP server, the server talks down this
 * socket, and the user's machine never accepts an inbound connection. Nothing here knows
 * what a command means, every call goes straight to the AI API service.
 *
 * Access works by pairing. This tab holds a session key and shows it; an AI client that
 * connects to the server asks the person for it and pairs with it. Until then the client
 * can call nothing. The key survives reloads of this tab, so a pairing does too.
 */
@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderMcpBridgeService {
  private readonly aiApi = inject(NgxViewBuilderAiApiService);

  private readonly toast = inject(RuntimeToastService);

  private readonly assist = inject(NgxViewBuilderAiAssistService);

  private readonly statusSignal = signal<NgxViewBuilderMcpStatus>('off');

  private readonly keySignal = signal<string | null>(null);

  private readonly errorSignal = signal<string | null>(null);

  private readonly pairedClientsSignal = signal<INgxViewBuilderMcpClient[]>([]);

  private readonly bridgeUrlSignal = signal<string | null>(null);

  private readonly accessProblemSignal = signal<string | null>(null);

  private readonly disabledByHostSignal = signal(false);

  /** The host set `mcp: false`: no connection, and the builder offers none. */
  readonly disabledByHost = this.disabledByHostSignal.asReadonly();

  setDisabledByHost(disabled: boolean): void {
    this.disabledByHostSignal.set(disabled);

    if (disabled) {
      this.disconnect();
    }
  }

  /** Why the server has no room for this tab right now, in a sentence for the person, or null. */
  readonly accessProblem = this.accessProblemSignal.asReadonly();

  /** For a host that wants to show its own indicator. */
  readonly status = this.statusSignal.asReadonly();

  /** What a person gives their AI client when it asks. Known before the socket opens. */
  readonly sessionKey = this.keySignal.asReadonly();

  readonly lastError = this.errorSignal.asReadonly();

  /** The AI clients currently paired with this tab. */
  readonly pairedClients = this.pairedClientsSignal.asReadonly();

  readonly isPaired = computed(() => this.pairedClientsSignal().length > 0);

  private readonly callsInFlightSignal = signal(0);

  /** True while a paired AI client's call is running, for a "working" indicator. */
  readonly aiBusy = computed(() => this.callsInFlightSignal() > 0);

  private readonly lastCallSignal = signal<NgxViewBuilderAiActivity | null>(null);

  /** What the AI did last, for a status line that says more than "working". */
  readonly aiActivity = this.lastCallSignal.asReadonly();

  private readonly lastCallerSignal = signal<INgxViewBuilderMcpClient | null>(null);

  /** The AI client behind the last call. Null from a server too old to say. */
  readonly aiCaller = this.lastCallerSignal.asReadonly();

  private readonly keyIssuedByHostSignal = signal(false);

  /** A key from the host's backend cannot be rotated from here: the backend handed that
   * same key to whatever AI client it wired up. */
  readonly keyIssuedByHost = this.keyIssuedByHostSignal.asReadonly();

  /**
   * The endpoint a person adds to their AI client. No key in it: the client asks for the
   * key in the conversation, which is what lets one connector serve every builder tab.
   *
   * Derived from the bridge url rather than configured separately: the two always live
   * on the same server, and asking a host to keep two urls in step is asking for one of
   * them to be wrong.
   */
  readonly clientUrl = computed(() => {
    const bridge = this.bridgeUrlSignal();

    return bridge ? bridge.replace(/^ws/, 'http').replace(/\/bridge\/?$/, '/mcp') : null;
  });

  private socket: WebSocket | null = null;

  /**
   * Requests from the builder (the AI button by an expression) go to the paired AI
   * clients through this socket, and only while one is paired: with nobody there, the
   * builder offers no button rather than one that waits forever.
   */
  private readonly syncAssistTransport = effect(() => {
    const ready = this.statusSignal() === 'connected' && this.pairedClientsSignal().length > 0;

    this.assist.setTransport(
      ready ? (request) => this.send({ type: 'assist', request }) : null,
      (id) => this.send({ type: 'assist_cancel', id }),
    );
  });

  private settings: INgxViewBuilderMcpSettings | null = null;

  private readonly startedFromSettingsSignal = signal(false);

  /** True when the person connected from the builder's settings, not from host config. */
  readonly startedFromSettings = this.startedFromSettingsSignal.asReadonly();

  private keyExpiryTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Connects to the hosted server from the builder's own settings, for a host that
   * configured no MCP server. Nothing dials out until the person asks for it.
   */
  connectFromSettings(client?: INgxViewBuilderMcpSettings['client']): void {
    if (this.disabledByHostSignal()) {
      return;
    }

    this.connect({ url: NGX_VIEW_BUILDER_HOSTED_MCP_URL, client });
    this.startedFromSettingsSignal.set(true);
  }

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private reconnectAttempt = 0;

  connect(settings: INgxViewBuilderMcpSettings): void {
    const url = String(settings?.url ?? '').trim();

    if (!url || typeof WebSocket === 'undefined' || this.disabledByHostSignal()) {
      return;
    }

    this.disconnect();
    this.accessProblemSignal.set(null);
    this.startedFromSettingsSignal.set(false);
    this.settings = { ...settings, url };
    this.bridgeUrlSignal.set(url.replace(/^http/, 'ws'));

    // A host issued key wins. Otherwise the tab reuses the key it was given before, so a
    // page reload does not invalidate what the user already told their AI client.
    const hostKey = settings.sessionKey?.trim();

    this.keyIssuedByHostSignal.set(Boolean(hostKey));
    const stored = this.readStoredKey();
    this.keySignal.set(hostKey || stored?.key || this.generateKey());
    this.storeKey(this.keySignal(), hostKey ? null : stored?.issuedAt);
    this.scheduleKeyExpiry();

    // Opening the API before the socket exists would be a window where the builder is
    // reachable with nothing having asked for it.
    this.aiApi.arm();

    this.openSocket();
  }

  /**
   * Closes the API first, then the socket. The order matters: closing the socket alone
   * would leave the surface open to anything that had captured it.
   *
   * With revoke, every AI client paired to the key loses it too. Without it the server
   * keeps the pairings for the key, so a tab that is only being torn down (a reload, the
   * designer leaving the page) finds its AI clients again when it comes back.
   */
  disconnect(options: { revoke?: boolean } = {}): void {
    if (options.revoke) {
      // On the socket that still carries the key, before it closes.
      this.send({ type: 'revoke' });
    }

    this.aiApi.disarm();

    this.clearReconnectTimer();
    this.clearKeyExpiryTimer();
    this.settings = null;
    this.startedFromSettingsSignal.set(false);

    const socket = this.socket;

    this.socket = null;
    socket?.close();

    this.statusSignal.set('off');
    this.pairedClientsSignal.set([]);
  }

  /**
   * Cuts every paired AI client off and starts over with a new key. The server drops the
   * pairings before the socket goes, so nothing paired to the old key gets another call
   * through.
   */
  regenerateKey(): void {
    const settings = this.settings;

    if (!settings || this.keyIssuedByHost()) {
      return;
    }

    // On the socket that still carries the old key, so the server knows which to revoke.
    this.send({ type: 'revoke' });
    this.storeKey(null);

    // Swapped in place rather than through disconnect() and connect(): those pass through
    // 'off' and 'connecting', and the settings panel would hide the key row and draw it
    // again, a visible jump for what is only a new key.
    this.clearReconnectTimer();
    const old = this.socket;

    this.socket = null;
    old?.close();
    this.pairedClientsSignal.set([]);
    this.keySignal.set(this.generateKey());
    this.storeKey(this.keySignal());
    this.scheduleKeyExpiry();
    this.openSocket(true);
  }


  /** When the key is how long it may live, replaces it (and with it every pairing). */
  private scheduleKeyExpiry(): void {
    this.clearKeyExpiryTimer();

    if (this.keyIssuedByHost()) {
      return;
    }

    const issuedAt = this.readStoredKey()?.issuedAt ?? Date.now();
    const remaining = Math.max(0, issuedAt + NGX_VIEW_BUILDER_MCP_KEY_TTL_MS - Date.now());

    this.keyExpiryTimer = setTimeout(() => {
      this.keyExpiryTimer = null;
      this.regenerateKey();
    }, remaining);
  }

  private clearKeyExpiryTimer(): void {
    if (this.keyExpiryTimer) {
      clearTimeout(this.keyExpiryTimer);
      this.keyExpiryTimer = null;
    }
  }

  /** `keepStatus`: a key swap on a live connection keeps showing it as connected until the
   * server answers; a refusal still turns it into an error. */
  private openSocket(keepStatus = false): void {
    const settings = this.settings;

    if (!settings) {
      return;
    }

    if (!keepStatus || this.statusSignal() !== 'connected') {
      this.statusSignal.set('connecting');
    }
    this.errorSignal.set(null);

    const socket = new WebSocket(settings.url.replace(/^http/, 'ws'));

    this.socket = socket;

    socket.onopen = () => {
      socket.send(
        JSON.stringify({
          type: 'hello',
          sessionKey: this.keySignal(),
          client: settings.client,
          deviceId: this.readDeviceId(),
          protocol: 3,
        }),
      );
    };

    socket.onmessage = (event) => void this.onMessage(String(event.data));

    socket.onerror = () => {
      this.errorSignal.set('Could not reach the MCP server.');
    };

    socket.onclose = (event) => this.onClose(socket, event);
  }

  private onClose(socket: WebSocket, event: CloseEvent): void {
    // A socket replaced on purpose (new key, disconnect) is not a dropped connection.
    if (this.socket !== socket) {
      return;
    }

    this.socket = null;
    this.pairedClientsSignal.set([]);

    if (!this.settings) {
      this.statusSignal.set('off');

      return;
    }

    // No room right now. The server's sentence stays up and the tab asks again in a
    // minute, so it gets in as soon as someone else disconnects.
    if (event.code === CLOSE_BUSY) {
      this.statusSignal.set('error');
      this.accessProblemSignal.set(this.accessProblemSignal() ?? 'The MCP server is busy right now.');
      this.errorSignal.set(this.accessProblemSignal());
      this.clearReconnectTimer();
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.openSocket();
      }, BUSY_RETRY_MS);

      return;
    }

    // Another tab came in with this key (a duplicated tab carries sessionStorage along),
    // or the server did not like it. Either way this tab needs a key of its own. A host
    // issued key cannot be replaced from here, so that case stops with an error.
    if (event.code === CLOSE_KEY_TAKEN_OVER || event.code === CLOSE_KEY_REJECTED) {
      if (this.keyIssuedByHost()) {
        this.statusSignal.set('error');
        this.errorSignal.set(
          event.code === CLOSE_KEY_TAKEN_OVER
            ? 'Another tab is using this session key.'
            : 'The MCP server rejected the session key.',
        );

        return;
      }

      this.keySignal.set(this.generateKey());
      this.storeKey(this.keySignal());
      this.scheduleKeyExpiry();
    }

    this.statusSignal.set('error');
    this.errorSignal.set(this.errorSignal() ?? 'The connection to the MCP server dropped.');
    this.scheduleReconnect();
  }

  /** Backs off to 30 s between attempts. The key does not change, so neither does the
   * pairing: once the server is back, the AI client carries on where it stopped. */
  private scheduleReconnect(): void {
    this.clearReconnectTimer();

    const delay = Math.min(
      RECONNECT_MAX_DELAY_MS,
      RECONNECT_BASE_DELAY_MS * 2 ** this.reconnectAttempt,
    );

    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async onMessage(raw: string): Promise<void> {
    let frame: {
      type?: string;
      key?: string;
      id?: string;
      method?: string;
      params?: unknown[];
      title?: string;
      message?: string;
      variant?: 'error' | 'warning' | 'info' | 'success';
      client?: Partial<INgxViewBuilderMcpClient>;
      restored?: boolean;
      ok?: boolean;
      count?: number;
    };

    try {
      frame = JSON.parse(raw);
    } catch {
      return;
    }

    if (frame.type === 'welcome') {
      // A 0.1 server issues its own key and ignores ours; take whichever it settled on.
      const serverKey = frame.key ?? this.keySignal();
      if (serverKey !== this.keySignal()) {
        this.keySignal.set(serverKey);
        this.storeKey(serverKey);
      }
      this.statusSignal.set('connected');
      this.errorSignal.set(null);
      this.accessProblemSignal.set(null);
      this.reconnectAttempt = 0;

      return;
    }

    // Sent right before the server closes a tab it has no room for, with a sentence meant
    // for the person.
    if (frame.type === 'refused') {
      this.accessProblemSignal.set(frame.message ?? 'The MCP server is busy right now.');
      this.errorSignal.set(this.accessProblemSignal());

      return;
    }

    // How many paired AI clients would see a request from the builder right away.
    if (frame.type === 'assist_listeners') {
      this.assist.setListeners(Number(frame.count ?? 0));

      return;
    }

    if (frame.type === 'paired' || frame.type === 'unpaired') {
      this.onPairingChange(frame.type, frame.client, Boolean(frame.restored));

      return;
    }

    // The server has no UI of its own. When it needs to tell the person at the keyboard
    // something, this is the only channel it has: a toast pushed down the same socket.
    if (frame.type === 'toast') {
      this.toast.show({
        title: frame.title,
        message: frame.message,
        variant: frame.variant ?? 'info',
      });

      return;
    }

    if (frame.type !== 'rpc' || !frame.id || !frame.method) {
      return;
    }

    this.callsInFlightSignal.update((count) => count + 1);
    this.lastCallSignal.set(describeAiActivity(frame.method, frame.params));
    this.lastCallerSignal.set(
      frame.client?.name
        ? { id: String(frame.client.id ?? frame.client.name), name: String(frame.client.name), version: frame.client.version ?? null }
        : null,
    );

    try {
      const result = await this.aiApi.invoke(frame.method, frame.params ?? []);

      this.send({ type: 'rpc_result', id: frame.id, ok: true, result });
    } catch (error) {
      this.send({
        type: 'rpc_result',
        id: frame.id,
        ok: false,
        error: { message: error instanceof Error ? error.message : String(error) },
      });
    } finally {
      // Kept on a little, so a burst of quick calls reads as one stretch of work.
      setTimeout(() => this.callsInFlightSignal.update((count) => Math.max(0, count - 1)), 600);
    }
  }

  /**
   * Keeps the list of who is driving this tab, and says so out loud when it changes: a
   * person should never find out from the canvas moving that an AI got access.
   */
  private onPairingChange(
    type: 'paired' | 'unpaired',
    rawClient: Partial<INgxViewBuilderMcpClient> | undefined,
    restored: boolean,
  ): void {
    const client: INgxViewBuilderMcpClient = {
      id: String(rawClient?.id ?? rawClient?.name ?? 'client'),
      name: String(rawClient?.name ?? 'AI client'),
      version: rawClient?.version ?? null,
    };

    const others = this.pairedClientsSignal().filter((entry) => entry.id !== client.id);

    if (type === 'paired') {
      this.pairedClientsSignal.set([...others, client]);

      if (!restored) {
        this.toast.show({
          title: 'AI client connected',
          message: `${client.name} can now edit this builder.`,
          variant: 'info',
        });
      }

      return;
    }

    if (others.length !== this.pairedClientsSignal().length) {
      this.pairedClientsSignal.set(others);
      this.toast.show({
        title: 'AI client disconnected',
        message: `${client.name} no longer has access to this builder.`,
        variant: 'info',
      });
    }
  }

  private generateKey(): string {
    const bytes = new Uint8Array(12);

    globalThis.crypto.getRandomValues(bytes);

    const chars = Array.from(bytes, (byte) => KEY_ALPHABET[byte % KEY_ALPHABET.length]);

    return `NVB-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
  }

  /** Storage can throw in a sandboxed iframe or with cookies blocked, and a builder that
   * refused to open because of that would be a poor trade for a convenience. */
  /** The stored key with the time it was issued; an expired one reads as none. */
  private readDeviceId(): string | undefined {
    try {
      let id = localStorage.getItem(DEVICE_ID_STORAGE);

      if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
        id = this.generateDeviceId();
        localStorage.setItem(DEVICE_ID_STORAGE, id);
      }

      return id;
    } catch {
      // No storage (private mode, blocked): the server treats this tab as a browser of its own.
      return undefined;
    }
  }

  private generateDeviceId(): string {
    const bytes = new Uint8Array(16);

    crypto.getRandomValues(bytes);

    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  private readStoredKey(): { key: string; issuedAt: number } | undefined {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY_STORAGE);
      if (!raw) {
        return undefined;
      }
      // Before expiry existed the key was stored bare; treat it as issued now.
      const parsed = raw.startsWith('{') ? (JSON.parse(raw) as { key?: string; issuedAt?: number }) : { key: raw };
      const issuedAt = Number(parsed.issuedAt ?? Date.now());
      if (!parsed.key || Date.now() - issuedAt >= NGX_VIEW_BUILDER_MCP_KEY_TTL_MS) {
        sessionStorage.removeItem(SESSION_KEY_STORAGE);
        return undefined;
      }
      return { key: parsed.key, issuedAt };
    } catch {
      return undefined;
    }
  }

  private storeKey(key: string | null, issuedAt?: number | null): void {
    try {
      if (key) {
        sessionStorage.setItem(SESSION_KEY_STORAGE, JSON.stringify({ key, issuedAt: issuedAt ?? Date.now() }));
      } else {
        sessionStorage.removeItem(SESSION_KEY_STORAGE);
      }
    } catch {
      // Nothing to do: the key is on screen, it just will not survive a reload.
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(payload));
    }
  }
}

/** What a paired AI is doing, in words a person reads on the canvas. */
export type NgxViewBuilderAiActivity = 'reading' | 'checking' | 'building' | 'working';

function describeAiActivity(method: string, params: unknown): NgxViewBuilderAiActivity {
  if (method === 'execute') {
    const options = Array.isArray(params) ? (params[1] as { dryRun?: unknown } | undefined) : undefined;

    return options?.dryRun ? 'checking' : 'building';
  }

  if (/^(get|describe|help|available|list|read)/.test(method)) {
    return 'reading';
  }

  return 'working';
}
