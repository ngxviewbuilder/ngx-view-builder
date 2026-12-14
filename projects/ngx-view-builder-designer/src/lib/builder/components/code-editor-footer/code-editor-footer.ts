import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NativeCodeEditor } from '../native-code-editor/native-code-editor';
import { CodeEditorDockService, CodeEditorMode } from '../../services/code-editor-dock.service';
import { ExpressionService, UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderAiAssistService } from '../../services/ngx-view-builder-ai-assist.service';
import { NvbExpressionAiPanel, looksLikeWords } from '../expression-ai-panel/expression-ai-panel';
import { findPropertyExpressionError } from '../../utils/expression-syntax';
import { BuilderActionButton } from '../builder-action-button/builder-action-button';
import { BuilderIconButton } from '../builder-icon-button/builder-icon-button';
import { NvbExpressionBuilder } from '../expression-builder/expression-builder';
import {
  parseExpression,
  type ExpressionResultKind,
} from '../expression-builder/expression-builder.model';

@Component({
  selector: 'code-editor-footer',
  imports: [NativeCodeEditor, UiTranslatePipe, BuilderActionButton, BuilderIconButton, NvbExpressionBuilder, NvbExpressionAiPanel],
  templateUrl: './code-editor-footer.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './code-editor-footer.scss',
})
export class CodeEditorFooter {
  private autosaveTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private codeEditorDockService = inject(CodeEditorDockService);
  private hostElement = inject(ElementRef<HTMLElement>);
  private documentRef = inject(DOCUMENT);
  private lastSessionSignature = '';

  session = computed(() => this.codeEditorDockService.session());

  private expressionService = inject(ExpressionService);

  /** The parser's message while the draft does not compile; the draft is still kept. */
  syntaxError = computed<string | null>(() => {
    const session = this.session();
    if (!session || session.language !== 'expression') {
      return null;
    }
    return findPropertyExpressionError(this.expressionService, session.propertyKey, session.draft);
  });

  private readonly builderPropertyKeys = new Set([
    'condition',
    'visibleIf',
    'hiddenIf',
    'disableIf',
    'disabledIf',
    'requireIf',
    'requiredIf',
    'readonlyIf',
    'resetIf',
    'openIf',
    'hideRowIf',
    'disallowAddRowsIf',
    'disallowDeleteRowsIf',
    'quickSearchCondition',
    'autoSelectCondition',
    'filterOptionsBy',
    // These produce a value rather than a yes/no, but they are written in the same
    // language and deserve the same builder. They start with a result for that reason.
    'expression',
    'defaultValue',
    'variantExpression',
    'iconExpression',
    'trendDirectionExpression',
  ]);

  /**
   * Keys whose answer is a value, not a condition. A bare `a == b` is useless as a default
   * value or a computed expression, so their builder starts with "return ... otherwise ...".
   */
  private readonly valueResultPropertyKeys = new Set([
    'expression',
    'defaultValue',
    'variantExpression',
    'iconExpression',
    'trendDirectionExpression',
  ]);

  private readonly assist = inject(NgxViewBuilderAiAssistService);

  /** The AI panel ("describe it, get the expression") is open. */
  aiOpen = signal(false);

  /** Expressions only: templates are markup and plain JavaScript is not ours to write. */
  canAskAi = computed(() => this.session()?.language === 'expression' && this.assist.available());

  /** Words written where the expression goes: one click sends them to the AI. */
  draftIsSentence = computed(
    () => this.canAskAi() && !this.aiOpen() && Boolean(this.syntaxError()) && looksLikeWords(String(this.session()?.draft ?? '').trim()),
  );

  builderResultKind = computed<ExpressionResultKind>(() =>
    this.valueResultPropertyKeys.has(String(this.session()?.propertyKey ?? '').trim())
      ? 'value'
      : 'condition',
  );

  constructor() {
    // A freshly opened expression starts in the visual builder whenever the builder can
    // show it, so people who do not write code land on the friendly view. Expressions the
    // builder cannot read stay on Code, where nothing about them is hidden.
    effect(() => {
      const currentSession = this.session();
      if (!currentSession) {
        this.lastSessionSignature = '';
        return;
      }
      const signature = [currentSession.title, currentSession.propertyKey ?? '', currentSession.openAi ? 'ai' : ''].join('::');
      if (signature === this.lastSessionSignature) {
        return;
      }
      this.lastSessionSignature = signature;
      untracked(() => {
        this.aiOpen.set(Boolean(currentSession.openAi));

        if (!this.canUseBuilder()) {
          return;
        }
        const readable = parseExpression(currentSession.value ?? '', this.builderResultKind());
        this.codeEditorDockService.setMode(readable ? 'builder' : 'code');
      });
    });
  }

  canUseBuilder(): boolean {
    const session = this.session();

    if (session?.language !== 'javascript' && session?.language !== 'expression') {
      return false;
    }

    return this.builderPropertyKeys.has(String(session.propertyKey ?? '').trim());
  }

  onEditorChange(value: string): void {
    this.codeEditorDockService.setDraft(value);
    this.scheduleAutosave();
  }

  toggleAi(): void {
    this.aiOpen.update((open) => !open);
  }

  /** The person took the AI's answer: it becomes the draft and is saved like any edit. */
  useAiExpression(expression: string): void {
    this.codeEditorDockService.setMode('code');
    this.onEditorChange(expression);
  }

  close(): void {
    this.aiOpen.set(false);
    this.clearAutosaveTimeout();
    this.codeEditorDockService.save();
    this.codeEditorDockService.close();
  }

  @HostListener('focusout', ['$event'])
  onHostFocusOut(event: FocusEvent): void {
    const session = this.session();
    if (!session) {
      return;
    }
    const nextTarget = event.relatedTarget as Node | null;
    if (nextTarget && this.hostElement.nativeElement.contains(nextTarget)) {
      return;
    }
    queueMicrotask(() => {
      const activeElement = this.resolveActiveElement();
      if (activeElement && this.hostElement.nativeElement.contains(activeElement)) {
        return;
      }
      this.clearAutosaveTimeout();
      this.codeEditorDockService.save();
    });
  }

  @HostListener('window:blur')
  onWindowBlur(): void {
    if (!this.session()) {
      return;
    }
    this.clearAutosaveTimeout();
    this.codeEditorDockService.save();
  }

  setMode(mode: CodeEditorMode): void {
    this.codeEditorDockService.setMode(mode);
  }

  private resolveActiveElement(): Element | null {
    const rootNode = this.hostElement.nativeElement.getRootNode();
    if (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot) {
      return rootNode.activeElement;
    }
    if (rootNode instanceof Document) {
      return rootNode.activeElement;
    }
    return this.documentRef?.activeElement ?? null;
  }

  private scheduleAutosave(): void {
    this.clearAutosaveTimeout();
    this.autosaveTimeoutId = setTimeout(() => {
      this.autosaveTimeoutId = null;
      this.codeEditorDockService.save();
    }, 180);
  }

  private clearAutosaveTimeout(): void {
    if (!this.autosaveTimeoutId) {
      return;
    }
    clearTimeout(this.autosaveTimeoutId);
    this.autosaveTimeoutId = null;
  }
}
