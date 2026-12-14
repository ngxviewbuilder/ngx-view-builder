import type { NgxViewBuilderBuilderTabCode } from '@ngxviewbuilder/runtime';

export interface HeaderTab {
  label: string;

  code: NgxViewBuilderBuilderTabCode;

  order?: number;

  isHidden?: boolean;

  /** A plugin tab: shown after the built-in ones, and moved into "More" when space runs out. */
  isPlugin?: boolean;

  icon?: string;

  description?: string;

  placement?: 'tabs' | 'menu';
}
