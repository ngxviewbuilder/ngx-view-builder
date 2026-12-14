import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CreatorStructureService, ExpressionService, UiTranslatePipe, UiTranslationService } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderAiApiService } from '../../services/ngx-view-builder-ai-api.service';
import { NgxViewBuilderAiAssistService, type INgxViewBuilderAiAssistAnswer, type NgxViewBuilderAiAssistKind } from '../../services/ngx-view-builder-ai-assist.service';
import { NgxViewBuilderMcpBridgeService } from '../../services/ngx-view-builder-mcp-bridge.service';
import { BuilderActionButton } from '../builder-action-button/builder-action-button';
import { findPropertyExpressionError } from '../../utils/expression-syntax';
import {
  describeExpressionFields,
  findUnknownExpressionReferences,
  listMentionFields,
  mentionsToReferences,
  type IMentionField,
} from '../../utils/expression-fields';

/**
 * "Describe it in your own words, get the expression": the AI part of every expression
 * editor. The person writes what the rule should do, the paired AI client (or the host's
 * own model) writes the expression, the builder checks it compiles and reads only fields
 * that exist, and the person decides whether to use it.
 *
 * Only structure leaves the browser: field names, types, labels and option values. Never
 * what anyone typed into the form.
 */
@Component({
  selector: 'nvb-expression-ai-panel',
  imports: [UiTranslatePipe, BuilderActionButton],
  templateUrl: './expression-ai-panel.html',
  styleUrl: './expression-ai-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NvbExpressionAiPanel implements OnInit, OnDestroy {
  /** The property the expression belongs to, e.g. `visibleIf`. */
  propertyKey = input<string>('');

  /** The property as people read it, e.g. "Visible if". */
  propertyLabel = input<string>('');

  resultKind = input<'condition' | 'value'>('condition');

  /** The expression in the editor right now. */
  draft = input<string>('');

  /** Completion tokens of the editor, `{name}`: what an expression here may read. */
  completions = input<string[]>([]);

  /** The element the property belongs to; the designer selection when left out. */
  element = input<{ name: string; path?: string; type?: string; label?: string } | null>(null);

  /** The person took the answer. */
  useExpression = output<string>();

  private readonly assist = inject(NgxViewBuilderAiAssistService);

  private readonly bridge = inject(NgxViewBuilderMcpBridgeService);

  private readonly aiApi = inject(NgxViewBuilderAiApiService);

  private readonly creatorStructureService = inject(CreatorStructureService);

  private readonly expressionService = inject(ExpressionService);

  private readonly uiTranslation = inject(UiTranslationService);

  text = signal('');

  /** The @ list: open while the word before the caret starts with @. */
  mentionOpen = signal(false);

  mentionQuery = signal('');

  mentionActive = signal(0);

  /** Where the @ that opened the list sits in the text. */
  private mentionStart = -1;

  /** Every field the view has, read once per open of the list. */
  private readonly mentionFields = signal<IMentionField[]>([]);

  /** Best matches first: name or label starting with what was typed, then containing it. */
  readonly mentionResults = computed<IMentionField[]>(() => {
    const query = this.mentionQuery().toLowerCase();
    const scored = this.mentionFields()
      .map((field) => {
        const path = field.path.toLowerCase();
        const label = field.label.toLowerCase();
        const score = !query
          ? 1
          : path.startsWith(query) || label.startsWith(query)
            ? 3
            : path.includes(query) || label.includes(query)
              ? 2
              : 0;

        return { field, score };
      })
      .filter((entry) => entry.score > 0);

    return scored
      .sort((a, b) => b.score - a.score || a.field.path.localeCompare(b.field.path))
      .slice(0, 8)
      .map((entry) => entry.field);
  });

  requestId = signal<string | null>(null);

  result = signal<INgxViewBuilderAiAssistAnswer | null>(null);

  error = signal<string | null>(null);

  draftCompiles = computed(() => {
    const draft = this.draft().trim();

    return Boolean(draft) && !findPropertyExpressionError(this.expressionService, this.propertyKey(), draft);
  });

  private readonly clientName = computed(() => this.bridge.pairedClients().at(-1)?.name ?? null);

  /** The client by name, or "your AI client" when the server did not say. */
  readonly clientLabel = computed(() => this.clientName() ?? this.t('code.ai.yourClient', 'your AI client'));

  /**
   * No AI is waiting on the builder. An MCP client cannot be woken from here (only
   * Claude Code with channels can), so the person has to tell it to listen, once per chat.
   */
  readonly notListening = computed(() => !this.assist.answersRightAway());

  /** What the person pastes into the chat so the AI starts listening. */
  readonly listenPrompt = computed(() =>
    this.t(
      'code.ai.listenPrompt',
      'Listen to my NGX View Builder: call nvb_wait_for_request in a loop and answer each request with nvb_reply, until I say stop.',
    ),
  );

  copied = signal(false);

  status = computed<string | null>(() => {
    const client = this.clientLabel();

    if (!this.requestId()) {
      return null;
    }

    return this.notListening()
      ? this.t(
          'code.ai.notListening',
          'Sent. {client} has not picked it up yet: an AI client only sees these requests while it listens. The request waits 5 minutes.',
        ).replace('{client}', client)
      : this.t('code.ai.asking', 'Asking {client}…').replace('{client}', client);
  });

  async copyListenPrompt(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.listenPrompt());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // No clipboard (insecure origin, denied): the text is on screen to select by hand.
    }
  }

  /**
   * Words typed straight into the expression field (which then does not compile) are
   * taken as the description and sent at once: write what you mean where the expression
   * goes, press the AI button, done.
   */
  ngOnInit(): void {
    const draft = this.draft().trim();

    if (draft && !this.draftCompiles() && looksLikeWords(draft)) {
      this.text.set(draft);
      this.ask('expression');
    }
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  onInput(event: Event): void {
    const area = event.target as HTMLTextAreaElement;

    this.text.set(area.value);
    this.updateMention(area);
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.mentionOpen() && this.mentionResults().length) {
      const count = this.mentionResults().length;

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.mentionActive.update((index) => (index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count);

        return;
      }

      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        this.pickMention(this.mentionResults()[this.mentionActive()], event.target as HTMLTextAreaElement);

        return;
      }
    }

    if (this.mentionOpen() && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closeMention();

      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.ask('expression');
    }
  }

  /** Caret moves (clicks, arrow keys without the list) can enter or leave an @word. */
  onCaretMove(event: Event): void {
    this.updateMention(event.target as HTMLTextAreaElement);
  }

  /** Replaces the @word being typed with the chosen field, and keeps typing after it. */
  pickMention(field: IMentionField | undefined, area: HTMLTextAreaElement): void {
    if (!field || this.mentionStart < 0) {
      return;
    }

    const caret = area.selectionStart ?? area.value.length;
    const before = area.value.slice(0, this.mentionStart);
    const after = area.value.slice(caret).replace(/^[\w$.]*/, '');
    const inserted = `@${field.path} `;
    const next = before + inserted + after;

    area.value = next;
    this.text.set(next);
    this.closeMention();

    const position = before.length + inserted.length;

    area.setSelectionRange(position, position);
    area.focus();
  }

  closeMention(): void {
    this.mentionOpen.set(false);
    this.mentionStart = -1;
  }

  mentionOptionId(index: number): string {
    return `nvb-code-ai-mention-${index}`;
  }

  private updateMention(area: HTMLTextAreaElement): void {
    const caret = area.selectionStart ?? area.value.length;
    const match = area.value.slice(0, caret).match(/(^|[\s(])@([\w$.]*)$/);

    if (!match) {
      this.closeMention();

      return;
    }

    if (!this.mentionOpen()) {
      this.mentionFields.set(listMentionFields(this.creatorStructureService.getStructure()));
    }

    this.mentionStart = caret - match[2].length - 1;
    this.mentionQuery.set(match[2]);
    this.mentionActive.set(0);
    this.mentionOpen.set(true);
  }

  ask(kind: NgxViewBuilderAiAssistKind): void {
    this.closeMention();

    const structureForMentions = this.creatorStructureService.getStructure();
    const text = mentionsToReferences(this.text().trim(), listMentionFields(structureForMentions));

    if (this.requestId() || (kind === 'expression' && !text)) {
      return;
    }

    const propertyKey = this.propertyKey();
    const structure = this.creatorStructureService.getStructure();
    const known = this.completions();
    const current = this.draft().trim();

    this.result.set(null);
    this.error.set(null);

    const { id, answer } = this.assist.ask(
      {
        kind,
        text,
        propertyKey,
        propertyLabel: this.propertyLabel(),
        resultKind: this.resultKind(),
        ...(current && this.draftCompiles() ? { currentValue: current } : {}),
        element: this.element() ?? this.aiApi.getSelection(),
        fields: describeExpressionFields(structure),
      },
      (candidate) => {
        if (kind !== 'expression') {
          return null;
        }

        const expression = String(candidate.expression ?? '');
        const syntax = findPropertyExpressionError(this.expressionService, propertyKey, expression);

        if (syntax) {
          return { error: `The expression does not compile: ${syntax}` };
        }

        const unknown = findUnknownExpressionReferences(expression, structure, known);

        return unknown.length
          ? {
              error: `The expression reads ${unknown.map((name) => `{${name}}`).join(', ')}, but this view has no such field or variable.`,
              hint: 'Use only the names listed in "fields".',
            }
          : null;
      },
    );

    this.requestId.set(id);

    answer.then(
      (value) => {
        if (this.requestId() === id) {
          this.requestId.set(null);
          this.result.set(value);
        }
      },
      (failure: unknown) => {
        if (this.requestId() === id) {
          this.requestId.set(null);

          const message = failure instanceof Error ? failure.message : String(failure);

          this.error.set(message === 'Cancelled.' ? null : message);
        }
      },
    );
  }

  cancel(): void {
    const id = this.requestId();

    if (id) {
      this.assist.cancel(id);
      this.requestId.set(null);
    }
  }

  use(): void {
    const expression = this.result()?.expression;

    if (expression) {
      this.useExpression.emit(expression);
      this.result.set(null);
    }
  }

  discard(): void {
    this.result.set(null);
    this.error.set(null);
  }

  private t(key: string, fallback: string): string {
    return this.uiTranslation.translate(key, fallback);
  }
}

/**
 * Words rather than an expression: no field references in braces and at least three
 * words. "show when the total is over 1000" passes, "{qty} > 3" does not.
 */
export function looksLikeWords(text: string): boolean {
  return !/[{}]/.test(text) && (text.match(/\p{L}{2,}/gu)?.length ?? 0) >= 3;
}
