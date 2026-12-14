export interface IProgressFlowItem {
  id?: string;

  label: string;

  value: string;

  visibleIf?: string;

  disabledIf?: string;

  activeIf?: string;

  completedIf?: string;
}

export type ProgressFlowMode = 'stepper' | 'timeline';

export type ProgressFlowVariant = 'default' | 'soft' | 'underline' | 'plain' | 'accordion' | 'side';
