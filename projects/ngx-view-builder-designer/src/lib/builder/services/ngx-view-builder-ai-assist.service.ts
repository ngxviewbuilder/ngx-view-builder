import { Injectable, computed, signal } from '@angular/core';

/** What the person asks the AI from inside the builder. */
export type NgxViewBuilderAiAssistKind = 'expression' | 'explainExpression';

/** Whether an expression answers yes/no (visibleIf) or produces a value (expression). */
export type NgxViewBuilderAiAssistResultKind = 'condition' | 'value';

/**
 * One request from the builder to an AI, plain JSON so it survives the trip through the
 * MCP server and into a chat. Everything the model needs to answer without asking back
 * is in here: the person's words, where the expression lives and what it may refer to.
 */
export interface INgxViewBuilderAiAssistRequest {
  id: string;

  kind: NgxViewBuilderAiAssistKind;

  /** The person's own words. For an explanation, an optional question about the expression. */
  text: string;

  /** The property the expression belongs to, e.g. `visibleIf`. */
  propertyKey?: string;

  /** The property as the sidebar names it, e.g. "Visible if". */
  propertyLabel?: string;

  resultKind?: NgxViewBuilderAiAssistResultKind;

  /** The expression in the field right now, when there is a valid one. */
  currentValue?: string;

  /** The element whose property this is. */
  element?: { name: string; path?: string; type?: string; label?: string } | null;

  /** Field references the expression may use, as the editor completes them: `{qty}`. */
  fields?: string[];

  createdAt: number;
}

/** What an AI sends back for a request. */
export interface INgxViewBuilderAiAssistAnswer {
  /** The finished expression, for an `expression` request. */
  expression?: string;

  /** A sentence or two in plain words: what the expression does. */
  explanation?: string;
}

/** The builder's verdict on an answer, returned to the AI so it can correct itself. */
export interface INgxViewBuilderAiAssistVerdict {
  accepted: boolean;

  error?: string;

  hint?: string;
}

export type NgxViewBuilderAiAssistState = 'waiting' | 'answered' | 'failed' | 'cancelled';

export interface INgxViewBuilderAiAssistEntry {
  request: INgxViewBuilderAiAssistRequest;

  state: NgxViewBuilderAiAssistState;

  answer?: INgxViewBuilderAiAssistAnswer;

  error?: string;

  /** Answers the builder turned back (syntax errors), so a stuck model can be noticed. */
  rejectedAnswers: number;
}

/**
 * Answers a request without any chat: a host that runs its own model endpoint plugs it
 * in here, and the builder asks it directly instead of going through an MCP client.
 */
export type NgxViewBuilderAiAssistHandler = (
  request: INgxViewBuilderAiAssistRequest,
) => Promise<INgxViewBuilderAiAssistAnswer>;

/** Checks an answer before the person sees it. Returns the problem, or null. */
export type NgxViewBuilderAiAssistValidator = (
  answer: INgxViewBuilderAiAssistAnswer,
) => { error: string; hint?: string } | null;

interface IPendingAssist {
  resolve: (answer: INgxViewBuilderAiAssistAnswer) => void;
  reject: (error: Error) => void;
  validate?: NgxViewBuilderAiAssistValidator;
  timer: ReturnType<typeof setTimeout>;
}

/** A request nobody answers in this long is given up on, and the person hears why. */
const ASSIST_TIMEOUT_MS = 5 * 60 * 1000;

/** After this many turned back answers the request fails instead of looping forever. */
const MAX_REJECTED_ANSWERS = 4;

/** Requests kept for the AI to list; older finished ones fall off. */
const ENTRY_LIMIT = 20;

/**
 * Requests from the builder to an AI: "turn these words into an expression", "explain
 * this one". The builder asks, an AI answers, and the answer is checked here before
 * anyone sees it, so a model that writes a broken expression is told why and tries
 * again instead of the person pasting it in.
 *
 * Two ways to an AI: a host handler (its own model endpoint), or the MCP bridge, which
 * hands the request to the paired AI client and brings its answer back through the AI
 * API (`answerAssist`). Neither is required; with none, the builder offers no AI button.
 */
@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderAiAssistService {
  private readonly entriesSignal = signal<INgxViewBuilderAiAssistEntry[]>([]);

  private readonly pending = new Map<string, IPendingAssist>();

  private handler: NgxViewBuilderAiAssistHandler | null = null;

  private readonly handlerSetSignal = signal(false);

  private transport: ((request: INgxViewBuilderAiAssistRequest) => void) | null = null;

  private cancelTransport: ((id: string) => void) | null = null;

  private readonly transportReadySignal = signal(false);

  private readonly listenersSignal = signal(0);

  /** Every request this session, newest last. */
  readonly entries = this.entriesSignal.asReadonly();

  /**
   * AI clients ready to take a request right now: waiting on the builder, or able to be
   * woken by it. Zero means a request waits until the AI next looks.
   */
  readonly listeners = this.listenersSignal.asReadonly();

  /** True when a request can reach some AI: a host handler, or a paired MCP client. */
  readonly available = computed(() => this.handlerSetSignal() || this.transportReadySignal());

  /** True when an answer can come back without the person going to the chat first. */
  readonly answersRightAway = computed(() => this.handlerSetSignal() || this.listenersSignal() > 0);

  /**
   * Plugs in a host's own model endpoint. Requests then go there and never through MCP.
   * Pass null to go back to MCP.
   */
  useHandler(handler: NgxViewBuilderAiAssistHandler | null): void {
    this.handler = handler;
    this.handlerSetSignal.set(Boolean(handler));
  }

  /** The bridge's side: where requests go when there is no host handler. */
  setTransport(
    transport: ((request: INgxViewBuilderAiAssistRequest) => void) | null,
    cancel?: (id: string) => void,
  ): void {
    this.transport = transport;
    this.cancelTransport = transport ? (cancel ?? null) : null;
    this.transportReadySignal.set(Boolean(transport));

    if (!transport) {
      this.listenersSignal.set(0);
    }
  }

  setListeners(count: number): void {
    this.listenersSignal.set(Math.max(0, Math.floor(Number(count) || 0)));
  }

  /**
   * Asks the AI. Resolves with an answer that already passed `validate`, rejects when
   * the request is cancelled, times out or keeps coming back broken.
   */
  ask(
    input: Omit<INgxViewBuilderAiAssistRequest, 'id' | 'createdAt'>,
    validate?: NgxViewBuilderAiAssistValidator,
  ): { id: string; answer: Promise<INgxViewBuilderAiAssistAnswer> } {
    const request: INgxViewBuilderAiAssistRequest = {
      ...input,
      text: String(input.text ?? '').trim(),
      id: this.newId(),
      createdAt: Date.now(),
    };

    this.addEntry({ request, state: 'waiting', rejectedAnswers: 0 });

    const answer = new Promise<INgxViewBuilderAiAssistAnswer>((resolve, reject) => {
      const timer = setTimeout(
        () => this.fail(request.id, 'No AI answered in time. Check that your AI client is connected and listening, then try again.'),
        ASSIST_TIMEOUT_MS,
      );

      this.pending.set(request.id, { resolve, reject, validate, timer });
    });

    // Keeps an unawaited promise from showing up as an unhandled rejection.
    answer.catch((): void => undefined);

    if (this.handler) {
      void this.askHandler(request);
    } else if (this.transport) {
      this.transport(request);
    } else {
      this.fail(request.id, 'No AI is connected to this builder.');
    }

    return { id: request.id, answer };
  }

  /**
   * An AI's answer. Checked before it is taken: the verdict goes back to the AI, so a
   * rejected answer can be corrected in the same turn.
   */
  answer(id: string, payload: INgxViewBuilderAiAssistAnswer | null | undefined): INgxViewBuilderAiAssistVerdict {
    const requestId = String(id ?? '').trim();
    const entry = this.entriesSignal().find((item) => item.request.id === requestId);
    const pending = this.pending.get(requestId);

    if (!entry || !pending) {
      return {
        accepted: false,
        error: entry
          ? `Request ${requestId} is already ${entry.state}.`
          : `No request ${requestId}. It may have been cancelled or the builder reloaded.`,
      };
    }

    const answer: INgxViewBuilderAiAssistAnswer = {
      ...(typeof payload?.expression === 'string' ? { expression: payload.expression.trim() } : {}),
      ...(typeof payload?.explanation === 'string' ? { explanation: payload.explanation.trim() } : {}),
    };

    if (entry.request.kind === 'expression' && !answer.expression) {
      return this.reject(entry, { error: 'This request needs an expression. Send it in `expression`.' });
    }

    if (entry.request.kind === 'explainExpression' && !answer.explanation) {
      return this.reject(entry, { error: 'This request needs an explanation. Send it in `explanation`.' });
    }

    const problem = pending.validate?.(answer) ?? null;

    if (problem) {
      return this.reject(entry, problem);
    }

    clearTimeout(pending.timer);
    this.pending.delete(requestId);
    this.updateEntry(requestId, { state: 'answered', answer });
    pending.resolve(answer);

    return { accepted: true };
  }

  /** The person closed the request; an answer that comes later is refused. */
  cancel(id: string): void {
    const pending = this.pending.get(id);

    if (!pending) {
      return;
    }

    clearTimeout(pending.timer);
    this.pending.delete(id);
    this.updateEntry(id, { state: 'cancelled' });
    this.cancelTransport?.(id);
    pending.reject(new Error('Cancelled.'));
  }

  /** Requests still waiting for an answer, oldest first. */
  waitingRequests(): INgxViewBuilderAiAssistRequest[] {
    return this.entriesSignal()
      .filter((entry) => entry.state === 'waiting')
      .map((entry) => entry.request);
  }

  private async askHandler(request: INgxViewBuilderAiAssistRequest): Promise<void> {
    // A handler gets the same correction loop an MCP client gets, just without a chat.
    for (let attempt = 0; attempt <= MAX_REJECTED_ANSWERS; attempt++) {
      if (!this.pending.has(request.id) || !this.handler) {
        return;
      }

      try {
        const previous = this.entriesSignal().find((entry) => entry.request.id === request.id);
        const retry = previous?.error && attempt > 0 ? `\n\nYour previous answer was refused: ${previous.error}` : '';
        const verdict = this.answer(request.id, await this.handler({ ...request, text: request.text + retry }));

        if (verdict.accepted) {
          return;
        }
      } catch (error) {
        this.fail(request.id, error instanceof Error ? error.message : String(error));

        return;
      }
    }
  }

  private reject(
    entry: INgxViewBuilderAiAssistEntry,
    problem: { error: string; hint?: string },
  ): INgxViewBuilderAiAssistVerdict {
    const rejectedAnswers = entry.rejectedAnswers + 1;

    this.updateEntry(entry.request.id, { rejectedAnswers, error: problem.error });

    if (rejectedAnswers > MAX_REJECTED_ANSWERS) {
      this.fail(entry.request.id, `The AI could not produce a working answer: ${problem.error}`);

      return { accepted: false, error: `${problem.error} Too many attempts: the request was closed.` };
    }

    return { accepted: false, error: problem.error, ...(problem.hint ? { hint: problem.hint } : {}) };
  }

  private fail(id: string, message: string): void {
    const pending = this.pending.get(id);

    if (!pending) {
      return;
    }

    clearTimeout(pending.timer);
    this.pending.delete(id);
    this.updateEntry(id, { state: 'failed', error: message });
    pending.reject(new Error(message));
  }

  private addEntry(entry: INgxViewBuilderAiAssistEntry): void {
    this.entriesSignal.update((entries) => {
      const next = [...entries, entry];
      const overflow = next.length - ENTRY_LIMIT;

      if (overflow <= 0) {
        return next;
      }

      // Waiting requests are never dropped, only finished ones.
      let toDrop = overflow;

      return next.filter((item) => {
        if (toDrop > 0 && item.state !== 'waiting') {
          toDrop -= 1;

          return false;
        }

        return true;
      });
    });
  }

  private updateEntry(id: string, patch: Partial<INgxViewBuilderAiAssistEntry>): void {
    this.entriesSignal.update((entries) =>
      entries.map((entry) => (entry.request.id === id ? { ...entry, ...patch } : entry)),
    );
  }

  private newId(): string {
    const bytes = new Uint8Array(6);

    globalThis.crypto.getRandomValues(bytes);

    return `ask-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }
}
