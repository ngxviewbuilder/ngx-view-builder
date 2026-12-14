/**
 * Requests from a builder tab to its AI client: the person writes what an expression
 * should do, presses the AI button, and the paired AI answers.
 *
 * MCP has no way for a server to start a turn in a chat, so a request reaches the AI one
 * of two ways. An AI that called nvb_wait_for_request is handed it at once; that works
 * with every client. Claude Code started with channels enabled is also sent a channel
 * notification, which wakes it without the loop. A request nobody picks up waits here
 * until it is answered, cancelled or old.
 *
 * Privacy: requests hold the person's words and the names of fields, never form data.
 * They live in memory only, are dropped when answered or after ASSIST_TTL_MS, and are
 * never logged.
 */

/** What the builder sends. Checked and trimmed on arrival: it comes from a browser. */
export interface AssistRequest {
  id: string;
  kind: 'expression' | 'explainExpression';
  text: string;
  propertyKey?: string;
  propertyLabel?: string;
  resultKind?: 'condition' | 'value';
  currentValue?: string;
  element?: { name: string; path?: string; type?: string; label?: string } | null;
  fields?: string[];
  createdAt: number;
}

interface QueuedRequest {
  request: AssistRequest;
  receivedAt: number;
  /** When it was last handed to an AI; handed again only if that one never answered. */
  deliveredAt: number | null;
}

interface Waiter {
  clientId: string;
  resolve: (request: AssistRequest | null) => void;
}

interface KeyState {
  queue: QueuedRequest[];
  waiters: Waiter[];
  /** Last time each client waited, so a client between two waits still counts as listening. */
  lastWaitAt: Map<string, number>;
}

/** A request older than this is dropped; the builder gives up after 5 minutes too. */
export const ASSIST_TTL_MS = 5 * 60 * 1000;

/** A request handed out but not answered in this long goes to the next waiter. */
const REDELIVER_AFTER_MS = 2 * 60 * 1000;

/** A client that waited this recently counts as listening while it handles a request. */
const LISTENING_GRACE_MS = 90 * 1000;

const MAX_QUEUE = 10;

const states = new Map<string, KeyState>();

function stateOf(key: string): KeyState {
  let state = states.get(key);

  if (!state) {
    state = { queue: [], waiters: [], lastWaitAt: new Map() };
    states.set(key, state);
  }

  return state;
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** Whatever the browser sent, as a request we are willing to forward, or null. */
export function sanitizeRequest(raw: unknown): AssistRequest | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const input = raw as Record<string, unknown>;
  const id = text(input['id'], 64);
  const kind = input['kind'] === 'explainExpression' ? 'explainExpression' : input['kind'] === 'expression' ? 'expression' : null;

  if (!/^[A-Za-z0-9_-]{4,64}$/.test(id) || !kind) {
    return null;
  }

  const element = input['element'] && typeof input['element'] === 'object' ? (input['element'] as Record<string, unknown>) : null;
  const fields = Array.isArray(input['fields'])
    ? (input['fields'] as unknown[]).filter((field): field is string => typeof field === 'string').slice(0, 300).map((field) => field.slice(0, 120))
    : undefined;
  const resultKind = input['resultKind'] === 'value' ? 'value' : input['resultKind'] === 'condition' ? 'condition' : undefined;

  return {
    id,
    kind,
    text: text(input['text'], 2000),
    ...(input['propertyKey'] ? { propertyKey: text(input['propertyKey'], 80) } : {}),
    ...(input['propertyLabel'] ? { propertyLabel: text(input['propertyLabel'], 120) } : {}),
    ...(resultKind ? { resultKind } : {}),
    ...(input['currentValue'] ? { currentValue: text(input['currentValue'], 4000) } : {}),
    element: element
      ? {
          name: text(element['name'], 120),
          ...(element['path'] ? { path: text(element['path'], 200) } : {}),
          ...(element['type'] ? { type: text(element['type'], 60) } : {}),
          ...(element['label'] ? { label: text(element['label'], 200) } : {}),
        }
      : null,
    ...(fields ? { fields } : {}),
    createdAt: Date.now(),
  };
}

/** A new request from the tab. Handed to a waiting AI right away when there is one. */
export function enqueue(key: string, request: AssistRequest): { delivered: boolean } {
  const state = stateOf(key);

  prune(state);
  state.queue = state.queue.filter((entry) => entry.request.id !== request.id);
  state.queue.push({ request, receivedAt: Date.now(), deliveredAt: null });

  if (state.queue.length > MAX_QUEUE) {
    state.queue.splice(0, state.queue.length - MAX_QUEUE);
  }

  return { delivered: serveWaiters(state) };
}

export function cancel(key: string, id: string): void {
  const state = states.get(key);

  if (state) {
    state.queue = state.queue.filter((entry) => entry.request.id !== id);
  }
}

/** The request was answered and the builder took it: nobody else should see it. */
export function complete(key: string, id: string): void {
  cancel(key, id);
}

/** The tab went away: its open requests can never be answered. Waiters stay for its return. */
export function dropQueue(key: string): void {
  const state = states.get(key);

  if (state) {
    state.queue = [];
  }
}

/**
 * Waits for the next request for this tab. Resolves null when the time is up, so the AI
 * can call again; a client that goes away cancels through the abort signal.
 */
export function waitForRequest(key: string, clientId: string, timeoutMs: number, signal?: AbortSignal): Promise<AssistRequest | null> {
  const state = stateOf(key);

  prune(state);
  state.lastWaitAt.set(clientId, Date.now());

  const ready = takeNext(state);

  if (ready) {
    return Promise.resolve(ready);
  }

  return new Promise((resolve) => {
    // One wait per client and tab: a second call replaces the first.
    state.waiters.filter((waiter) => waiter.clientId === clientId).forEach((waiter) => waiter.resolve(null));

    const finish = (request: AssistRequest | null): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      state.waiters = state.waiters.filter((waiter) => waiter !== entry);
      state.lastWaitAt.set(clientId, Date.now());
      resolve(request);
    };
    const entry: Waiter = { clientId, resolve: finish };
    const timer = setTimeout(() => finish(null), timeoutMs);
    const onAbort = (): void => finish(null);

    signal?.addEventListener('abort', onAbort);
    state.waiters.push(entry);
  });
}

/** How many clients would see a request from this tab without the person going to the chat. */
export function listenerCount(key: string): number {
  const state = states.get(key);

  if (!state) {
    return 0;
  }

  const now = Date.now();
  const listening = new Set(state.waiters.map((waiter) => waiter.clientId));

  state.lastWaitAt.forEach((at, clientId) => {
    if (now - at < LISTENING_GRACE_MS) {
      listening.add(clientId);
    }
  });

  return listening.size;
}

/** A client unpaired from the tab stops counting as listening. */
export function forgetListener(key: string, clientId: string): void {
  const state = states.get(key);

  if (!state) {
    return;
  }

  state.lastWaitAt.delete(clientId);
  state.waiters.filter((waiter) => waiter.clientId === clientId).forEach((waiter) => waiter.resolve(null));
}

/** Requests still open for this tab, for an AI that was woken by a channel message. */
export function openRequests(key: string): AssistRequest[] {
  const state = states.get(key);

  if (!state) {
    return [];
  }

  prune(state);

  return state.queue.map((entry) => entry.request);
}

function serveWaiters(state: KeyState): boolean {
  let served = false;

  while (state.waiters.length > 0) {
    const request = takeNext(state);

    if (!request) {
      break;
    }

    state.waiters.shift()!.resolve(request);
    served = true;
  }

  return served;
}

function takeNext(state: KeyState): AssistRequest | null {
  const now = Date.now();
  const entry = state.queue.find((item) => item.deliveredAt === null || now - item.deliveredAt > REDELIVER_AFTER_MS);

  if (!entry) {
    return null;
  }

  entry.deliveredAt = now;

  return entry.request;
}

function prune(state: KeyState): void {
  const now = Date.now();

  state.queue = state.queue.filter((entry) => now - entry.receivedAt < ASSIST_TTL_MS);
  state.lastWaitAt.forEach((at, clientId) => {
    if (now - at > LISTENING_GRACE_MS * 4) {
      state.lastWaitAt.delete(clientId);
    }
  });
}

/** Keys with nothing left in them are let go, so the map does not grow with every tab ever seen. */
setInterval(() => {
  for (const [key, state] of states) {
    prune(state);

    if (!state.queue.length && !state.waiters.length && !state.lastWaitAt.size) {
      states.delete(key);
    }
  }
}, 60_000).unref();

/** The prompt an AI gets with a request: what to do and how to answer. */
export function describeRequest(request: AssistRequest): Record<string, unknown> {
  const where = request.element
    ? `${request.propertyLabel ?? request.propertyKey ?? 'an expression'} of "${request.element.label ?? request.element.name}" (${request.element.type ?? 'element'}, name ${request.element.path ?? request.element.name})`
    : request.propertyLabel ?? request.propertyKey ?? 'an expression';

  const task =
    request.kind === 'expression'
      ? `The person wrote, in their own words, what ${where} should do. Turn it into an NGX View Builder expression${request.resultKind === 'condition' ? ' that evaluates to true or false' : ' that evaluates to the value the field should hold'}, and explain it back in one or two plain sentences in the language the person wrote in. Refer to fields only as {name}, using the names in "fields". If the words are ambiguous, pick the most likely meaning and say which in the explanation.`
      : `The person wants ${where} explained. Describe in one or two plain sentences, in the language of their question (English if there is none), what the expression does and when; no code.`;

  return {
    request,
    task,
    answerWith:
      request.kind === 'expression'
        ? `nvb_reply with request_id "${request.id}", expression and explanation. The builder checks the expression; if it answers accepted: false, fix what it says and call nvb_reply again.`
        : `nvb_reply with request_id "${request.id}" and explanation.`,
    reference: 'Expression syntax and functions: nvb_read_docs page "logic-and-expressions" (read it once per connection if you have not).',
    then: 'Call nvb_wait_for_request again to keep listening.',
  };
}
