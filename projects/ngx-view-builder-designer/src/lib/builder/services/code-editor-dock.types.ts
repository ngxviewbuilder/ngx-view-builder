export type CodeEditorMode = 'code' | 'builder';

export interface ICodeEditorSession {
  title: string;

  value: string;

  language: 'javascript' | 'json' | 'template' | 'expression';

  completions: string[];

  onSave: (value: string) => void;

  propertyKey?: string;

  mode?: CodeEditorMode;

  ownerFocusKey?: string;

  /** The element the expression belongs to, so an AI asked about it knows where it is. */
  element?: { name: string; path?: string; type?: string; label?: string } | null;

  /** Open with the AI panel showing (the AI button next to Edit code). */
  openAi?: boolean;
}

export interface ICodeEditorDraftSession extends ICodeEditorSession {
  draft: string;

  activeMode: CodeEditorMode;
}
