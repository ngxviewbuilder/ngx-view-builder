import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  autocompletion,
  Completion,
  CompletionContext,
  completionKeymap,
  snippetCompletion,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { css as cssLanguage } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import { javascript } from '@codemirror/lang-javascript';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { goToNextChunk, goToPreviousChunk, unifiedMergeView } from '@codemirror/merge';
import { jexlLanguage } from './jexl-language';
import { EditorState, Extension } from '@codemirror/state';
import { EditorView, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { UiTranslationService } from '@ngxviewbuilder/runtime';

type NativeEditorLanguage = 'json' | 'javascript' | 'expression' | 'template' | 'css';

const editorHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--nvb-code-token-keyword, #8b5cf6)', fontWeight: '600' },
  { tag: tags.string, color: 'var(--nvb-code-token-string, #16a34a)' },
  { tag: tags.number, color: 'var(--nvb-code-token-number, #0ea5e9)' },
  { tag: tags.comment, color: 'var(--nvb-code-token-comment, #6b7280)', fontStyle: 'italic' },
  { tag: tags.propertyName, color: 'var(--nvb-code-token-property, #2563eb)' },
  { tag: tags.variableName, color: 'var(--nvb-code-token-variable, #111827)' },
  { tag: tags.tagName, color: 'var(--nvb-code-token-tag, #be123c)' },
  { tag: tags.attributeName, color: 'var(--nvb-code-token-attribute, #1d4ed8)' },
  { tag: tags.attributeValue, color: 'var(--nvb-code-token-attribute-value, #15803d)' },
  { tag: tags.className, color: 'var(--nvb-code-token-class, #9333ea)' },
  { tag: [tags.unit, tags.color], color: 'var(--nvb-code-token-number, #0ea5e9)' },
  { tag: [tags.punctuation, tags.separator], color: 'var(--nvb-code-token-property, #2563eb)' },
  { tag: tags.special(tags.variableName), color: 'var(--nvb-code-token-element-ref, #d97706)' },
  { tag: tags.operator, color: 'var(--nvb-code-token-operator, #64748b)' },
]);

const templateSnippetCompletions: Completion[] = [
  snippetCompletion('<div class="${className}">\n  ${content}\n</div>', {
    label: 'div',
    detail: 'HTML block',
    type: 'keyword',
  }),
  snippetCompletion('<button type="button" class="${className}">${label}</button>', {
    label: 'button',
    detail: 'Button',
    type: 'keyword',
  }),
  snippetCompletion('@if (${condition}) {\n  ${content}\n}', {
    label: '@if',
    detail: 'Angular control flow',
    type: 'keyword',
  }),
  snippetCompletion('@for (${item} of ${items}; track $index) {\n  ${content}\n}', {
    label: '@for',
    detail: 'Angular loop',
    type: 'keyword',
  }),
  snippetCompletion('{{ ${expression} }}', {
    label: 'interpolate',
    detail: '{{ expression }}',
    type: 'keyword',
  }),
];

const cssSnippetCompletions: Completion[] = [
  snippetCompletion('.${className} {\n  ${content}\n}', {
    label: '.class',
    detail: 'Class selector',
    type: 'keyword',
  }),
  snippetCompletion('display: flex;\nalign-items: center;\njustify-content: space-between;', {
    label: 'flex row',
    detail: 'Flex layout',
    type: 'keyword',
  }),
  snippetCompletion(
    'display: grid;\ngrid-template-columns: repeat(${count}, minmax(0, 1fr));\ngap: ${gap};',
    {
      label: 'grid',
      detail: 'Grid layout',
      type: 'keyword',
    },
  ),
  snippetCompletion('color: var(--${token});', {
    label: 'var color',
    detail: 'Design token',
    type: 'keyword',
  }),
  snippetCompletion('@media (max-width: ${width}px) {\n  ${content}\n}', {
    label: '@media',
    detail: 'Responsive block',
    type: 'keyword',
  }),
];

const cssColorTokenFamilies = [
  'primary',
  'neutral',
  'risk',
  'caution',
  'warning',
  'success',
  'info',
  'text',
];

const cssColorTokenSteps = [
  '050',
  '100',
  '200',
  '300',
  '400',
  '500',
  '600',
  '700',
  '800',
  '900',
  '950',
];

const cssVariableCompletions: Completion[] = [
  ...cssColorTokenFamilies.flatMap((family) =>
    cssColorTokenSteps.map((step) => ({
      label: `--color-${family}-${step}`,
      detail: 'Design color token',
      type: 'variable',
      boost: family === 'primary' || family === 'neutral' ? 3 : 1,
    })),
  ),
  {
    label: '--nvb-color-neutral-000',
    detail: 'Design color token',
    type: 'variable',
    boost: 3,
  },
  {
    label: '--nvb-color-text-000',
    detail: 'Design color token',
    type: 'variable',
  },
  {
    label: '--nvb-color-surface-mix-target',
    detail: 'Surface mix target',
    type: 'variable',
  },
  {
    label: '--nvb-space-2',
    detail: '8px spacing token',
    type: 'variable',
  },
  {
    label: '--nvb-space-3',
    detail: '12px spacing token',
    type: 'variable',
  },
  {
    label: '--nvb-radius-md',
    detail: '4px radius token',
    type: 'variable',
  },
  {
    label: '--nvb-font-family-base',
    detail: 'Base font family',
    type: 'variable',
  },
  {
    label: '--nvb-control-height',
    detail: 'Control height',
    type: 'variable',
  },
  {
    label: '--nvb-control-radius',
    detail: 'Control radius',
    type: 'variable',
  },
  {
    label: '--nvb-control-padding-x',
    detail: 'Control horizontal padding',
    type: 'variable',
  },
  {
    label: '--nvb-control-font-size',
    detail: 'Control font size',
    type: 'variable',
  },
  {
    label: '--nvb-control-font-weight',
    detail: 'Control font weight',
    type: 'variable',
  },
];

@Component({
  selector: 'native-code-editor',
  standalone: true,
  templateUrl: './native-code-editor.html',
  styleUrl: './native-code-editor.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '[attr.data-theme]': 'theme()',
  },
})
export class NativeCodeEditor implements AfterViewInit {
  @ViewChild('editorHost', { static: true })
  editorHost!: ElementRef<HTMLDivElement>;

  value = input<string>('');

  language = input<NativeEditorLanguage>('json');

  theme = input<'light' | 'dark'>('light');

  readOnly = input<boolean>(false);

  completions = input<string[]>([]);

  /**
   * When set, the editor becomes a unified diff: this text is the old version and the
   * editor content the new one. Removed lines appear in red above the green lines that
   * replaced them, all in one column like GitHub's unified view.
   */
  mergeOriginal = input<string | null>(null);

  /** Folds long runs of unchanged lines in diff mode, leaving a few around each change. */
  mergeCollapseUnchanged = input<boolean>(false);

  /** The editor's accessible name, read out when it gets focus. */
  ariaLabel = input<string>('');

  valueChange = output<string>();

  editorBlur = output<string>();

  private destroyRef = inject(DestroyRef);

  private uiTranslationService = inject(UiTranslationService);

  private editorView: EditorView | null = null;

  private isApplyingExternalValue = false;

  private lastEditorConfigKey = '';

  constructor() {
    effect(() => {
      const externalValue = this.value() ?? '';
      if (!this.editorView) return;
      const currentValue = this.editorView.state.doc.toString();
      if (currentValue === externalValue) return;
      this.isApplyingExternalValue = true;
      this.editorView.dispatch({
        changes: { from: 0, to: currentValue.length, insert: externalValue },
      });
      this.isApplyingExternalValue = false;
    });
    effect(() => {
      this.language();
      this.theme();
      this.readOnly();
      this.completions();
      this.mergeOriginal();
      this.mergeCollapseUnchanged();
      if (!this.editorView) return;
      if (!this.hasEditorConfigChanged()) return;
      this.recreateEditor(this.editorView.state.doc.toString());
    });
  }

  ngAfterViewInit(): void {
    this.recreateEditor(this.value() ?? '');
    this.destroyRef.onDestroy(() => {
      this.editorView?.destroy();
      this.editorView = null;
    });
  }

  /** Moves to the next change in diff mode. Returns false when there is none. */
  goToNextChange(): boolean {
    return this.runChunkCommand(goToNextChunk);
  }

  /** Moves to the previous change in diff mode. Returns false when there is none. */
  goToPreviousChange(): boolean {
    return this.runChunkCommand(goToPreviousChunk);
  }

  private runChunkCommand(command: typeof goToNextChunk): boolean {
    const view = this.editorView;
    if (!view) return false;
    const moved = command({ state: view.state, dispatch: (tr) => view.dispatch(tr) });
    if (moved) {
      view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'center' }) });
      view.focus();
    }
    return moved;
  }

  private recreateEditor(content: string): void {
    this.editorView?.destroy();
    this.lastEditorConfigKey = this.resolveEditorConfigKey();
    const state = EditorState.create({
      doc: content,
      extensions: this.buildExtensions(),
    });
    this.editorView = new EditorView({
      state,
      parent: this.editorHost.nativeElement,
    });
  }

  private hasEditorConfigChanged(): boolean {
    const nextConfigKey = this.resolveEditorConfigKey();
    if (nextConfigKey === this.lastEditorConfigKey) {
      return false;
    }
    this.lastEditorConfigKey = nextConfigKey;
    return true;
  }

  private resolveEditorConfigKey(): string {
    return JSON.stringify({
      language: this.language(),
      theme: this.theme(),
      readOnly: this.readOnly(),
      completions: this.completions()
        .map((completion) => String(completion ?? ''))
        .sort(),
      mergeOriginal: this.mergeOriginal(),
      mergeCollapseUnchanged: this.mergeCollapseUnchanged(),
      ariaLabel: this.ariaLabel(),
    });
  }

  private buildExtensions(): Extension[] {
    const completions = this.completions();
    const languageExtension = this.getLanguageExtension();
    const completionSource = this.createCompletionSource(completions);
    const completionExtension = completionSource
      ? autocompletion({
          override: [completionSource],
        })
      : autocompletion();
    return [
      // Named and in the tab order on its own, so the scroll area around it needs no tab stop.
      EditorView.contentAttributes.of({
        tabindex: '0',
        'aria-label':
          this.ariaLabel() || this.uiTranslationService.translate('code.editorLabel', 'Code editor'),
      }),
      lineNumbers(),
      history(),
      highlightActiveLine(),
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (!update.docChanged) return;
        if (this.isApplyingExternalValue) return;
        this.valueChange.emit(update.state.doc.toString());
      }),
      EditorView.domEventHandlers({
        blur: () => {
          if (!this.editorView) return;
          this.editorBlur.emit(this.editorView.state.doc.toString());
        },
      }),
      completionExtension,
      syntaxHighlighting(editorHighlightStyle, { fallback: true }),
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap, ...completionKeymap]),
      ...(languageExtension ? [languageExtension] : []),
      ...this.buildMergeExtensions(),
      EditorState.readOnly.of(this.readOnly()),
    ];
  }

  private buildMergeExtensions(): Extension[] {
    const original = this.mergeOriginal();
    if (original === null) return [];
    return [
      unifiedMergeView({
        original,
        mergeControls: false,
        ...(this.mergeCollapseUnchanged() ? { collapseUnchanged: { margin: 3, minSize: 6 } } : {}),
      }),
    ];
  }

  private getLanguageExtension(): Extension | null {
    if (this.language() === 'json') {
      return json();
    }
    if (this.language() === 'javascript') {
      return javascript();
    }
    if (this.language() === 'expression') {
      return jexlLanguage;
    }
    if (this.language() === 'css') {
      return cssLanguage();
    }
    return html();
  }

  private createCompletionSource(
    tokens: string[],
  ): ((context: CompletionContext) => { from: number; options: Completion[] } | null) | null {
    const language = this.language();
    const normalizedTokens = tokens
      .map((token) => String(token ?? '').trim())
      .filter((token) => token.length > 0);
    const tokenOptions: Completion[] = normalizedTokens.map((token) => ({
      label: token,
      type: 'variable',
    }));
    const snippetOptions = this.resolveSnippetCompletions(language);
    const languageOptions = this.resolveLanguageCompletions(language);
    if (tokenOptions.length === 0 && snippetOptions.length === 0 && languageOptions.length === 0) {
      return null;
    }
    return (context: CompletionContext) => {
      const word = context.matchBefore(language === 'template' ? /[\w.\[\]-]*/ : /[\w-]*/);
      const start = word ? word.from : context.pos;
      const explicitAfterBrace =
        language === 'template' &&
        context.explicit &&
        context.pos > 0 &&
        context.state.sliceDoc(context.pos - 1, context.pos) === '{';
      const hasBracePrefix =
        language === 'template' && start > 0 && context.state.sliceDoc(start - 1, start) === '{';
      if (!context.explicit && !explicitAfterBrace && (!word || word.from === word.to)) {
        return null;
      }
      const options = [...tokenOptions, ...languageOptions].map((option) => ({
        ...option,
        apply: (view: EditorView, _completion: unknown, from: number, to: number) => {
          view.dispatch({
            changes: {
              from,
              to,
              insert: this.resolveCompletionInsert(
                option.label,
                hasBracePrefix,
                language,
                view,
                from,
              ),
            },
          });
        },
      }));
      return {
        from: start,
        options: [...options, ...snippetOptions],
      };
    };
  }

  private resolveCompletionInsert(
    token: string,
    hasBracePrefix: boolean,
    language: NativeEditorLanguage,
    view?: EditorView,
    from?: number,
  ): string {
    if (language === 'css' && token.startsWith('--')) {
      if (this.isInsideCssVarFunction(view, from)) {
        return token;
      }
      return `var(${token})`;
    }
    if (language !== 'template') {
      return token;
    }
    const isWrapped = token.startsWith('{') && token.endsWith('}');
    if (!hasBracePrefix) {
      return token;
    }
    if (isWrapped) {
      return token.slice(1);
    }
    return `${token}}`;
  }

  private isInsideCssVarFunction(view: EditorView | undefined, from: number | undefined): boolean {
    if (!view || typeof from !== 'number') {
      return false;
    }
    const prefix = view.state.sliceDoc(Math.max(0, from - 12), from);
    return /var\(\s*$/.test(prefix);
  }

  private resolveSnippetCompletions(language: NativeEditorLanguage): Completion[] {
    if (language === 'css') {
      return cssSnippetCompletions;
    }
    if (language === 'template') {
      return templateSnippetCompletions;
    }
    return [];
  }

  private resolveLanguageCompletions(language: NativeEditorLanguage): Completion[] {
    if (language === 'css') {
      return cssVariableCompletions;
    }
    return [];
  }
}
