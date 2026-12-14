export interface INgxViewBuilderHeaderAction {
  id: string;

  label: string;

  title?: string;

  icon?: string;

  className?: string;

  tone?: 'subtle' | 'neutral' | 'primary';

  size?: 'lg' | 'ms' | 'md' | 'sm' | 'sx';

  disabled?: boolean;

  onClick?: (event: INgxViewBuilderHeaderActionClickEvent) => void;
}

export interface INgxViewBuilderHeaderActionClickEvent {
  id: string;

  action: INgxViewBuilderHeaderAction;
}
