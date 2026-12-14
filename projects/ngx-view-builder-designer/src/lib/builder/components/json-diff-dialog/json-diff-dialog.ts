import { builderTestId } from '../../utils/builder-test-id';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Chunk } from '@codemirror/merge';
import { Text } from '@codemirror/state';
import { NvbIcon, UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { FloatingDialogDirective } from '../../directives/floating-dialog.directive';
import { NativeCodeEditor } from '../native-code-editor/native-code-editor';

type JsonDiffStage = 'paste' | 'diff';

interface IJsonDiffSummary {
  changes: number;
  added: number;
  removed: number;
}

/**
 * Compares the JSON in the editor with a pasted version. Step one takes the pasted
 * text, step two shows both as one unified diff in the same dialog: lines only in the
 * editor JSON in red, lines only in the pasted JSON in green.
 *
 * Both sides are parsed and re-indented first, so whitespace and formatting never show
 * up as changes.
 */
@Component({
  selector: 'nvb-json-diff-dialog',
  imports: [FloatingDialogDirective, NativeCodeEditor, NvbIcon, UiTranslatePipe],
  templateUrl: './json-diff-dialog.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './json-diff-dialog.scss',
})
export class NvbJsonDiffDialog {
  /** Test ids: `builder-json-diff-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('json-diff');

  open = input<boolean>(false);
  currentJson = input<string>('');
  theme = input<'light' | 'dark'>('light');

  closed = output<void>();

  private readonly editor = viewChild(NativeCodeEditor);

  stage = signal<JsonDiffStage>('paste');
  pastedText = signal<string>('');
  error = signal<string>('');
  /** false: editor JSON is the old side, pasted the new one. */
  swapped = signal<boolean>(false);
  onlyChanges = signal<boolean>(false);

  private formattedCurrent = signal<string>('');
  private formattedPasted = signal<string>('');

  readonly original = computed(() =>
    this.swapped() ? this.formattedPasted() : this.formattedCurrent(),
  );
  readonly changed = computed(() =>
    this.swapped() ? this.formattedCurrent() : this.formattedPasted(),
  );

  readonly summary = computed<IJsonDiffSummary>(() => {
    const a = Text.of(this.original().split('\n'));
    const b = Text.of(this.changed().split('\n'));
    const chunks = Chunk.build(a, b, { scanLimit: 500 });
    let added = 0;
    let removed = 0;
    for (const chunk of chunks) {
      if (chunk.toA > chunk.fromA) {
        removed += a.lineAt(chunk.endA).number - a.lineAt(chunk.fromA).number + 1;
      }
      if (chunk.toB > chunk.fromB) {
        added += b.lineAt(chunk.endB).number - b.lineAt(chunk.fromB).number + 1;
      }
    }
    return { changes: chunks.length, added, removed };
  });

  constructor() {
    let wasOpen = false;
    effect(() => {
      const isOpen = this.open();
      if (isOpen && !wasOpen) {
        this.stage.set('paste');
        this.error.set('');
      }
      wasOpen = isOpen;
    });
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (this.open()) this.close();
  }

  /** Ctrl/Cmd+Enter compares from the paste step. */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open() || this.stage() !== 'paste') return;
    if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    this.compare();
  }

  onPastedInput(value: string): void {
    this.pastedText.set(value);
    this.error.set('');
  }

  compare(): void {
    const current = this.format(this.currentJson());
    if (current === null) {
      this.error.set('json.diff.currentInvalid');
      return;
    }
    const pasted = this.format(this.pastedText());
    if (pasted === null) {
      this.error.set('json.diff.pastedInvalid');
      return;
    }
    this.formattedCurrent.set(current);
    this.formattedPasted.set(pasted);
    this.error.set('');
    this.stage.set('diff');
  }

  backToPaste(): void {
    this.stage.set('paste');
  }

  toggleSwap(): void {
    this.swapped.update((value) => !value);
  }

  toggleOnlyChanges(): void {
    this.onlyChanges.update((value) => !value);
  }

  nextChange(): void {
    this.editor()?.goToNextChange();
  }

  previousChange(): void {
    this.editor()?.goToPreviousChange();
  }

  close(): void {
    this.closed.emit();
  }

  private format(raw: string): string | null {
    const text = String(raw ?? '').trim();
    if (!text) return null;
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return null;
    }
  }
}
