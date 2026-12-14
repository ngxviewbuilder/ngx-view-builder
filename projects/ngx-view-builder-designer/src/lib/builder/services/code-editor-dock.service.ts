import { Injectable, signal } from '@angular/core';
import type {
  CodeEditorMode,
  ICodeEditorDraftSession,
  ICodeEditorSession,
} from './code-editor-dock.types';

export type {
  CodeEditorMode,
  ICodeEditorDraftSession,
  ICodeEditorSession,
} from './code-editor-dock.types';

@Injectable({
  providedIn: 'root',
})
export class CodeEditorDockService {
  session = signal<ICodeEditorDraftSession | null>(null);

  open(session: ICodeEditorSession): void {
    this.session.set({
      ...session,
      draft: session.value ?? '',
      activeMode: session.mode ?? 'code',
    });
  }

  setDraft(value: string): void {
    this.session.update((current) => {
      if (!current) return current;
      return {
        ...current,
        draft: value,
      };
    });
  }

  setMode(mode: CodeEditorMode): void {
    this.session.update((current) => {
      if (!current) return current;
      return {
        ...current,
        activeMode: mode,
      };
    });
  }

  save(): void {
    const current = this.session();
    if (!current) return;
    current.onSave(current.draft);
  }

  close(): void {
    this.session.set(null);
  }
}
