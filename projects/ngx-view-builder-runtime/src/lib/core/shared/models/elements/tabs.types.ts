export interface ITabDefinition {
  id?: string;

  value?: string;

  label: string;

  visibleIf?: string;

  disabledIf?: string;

  content?: string;
}

export interface ILegacyTabsProItem {
  label?: string;

  value?: string;
}

export type TabsPosition = 'top' | 'left' | 'right';

export type TabsVariant = 'buttons' | 'header' | 'underline';
