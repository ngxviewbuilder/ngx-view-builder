import type { IElementRef } from '@ngxviewbuilder/runtime';
import type { IBaseElement } from '@ngxviewbuilder/runtime';
import type { RowModel } from '@ngxviewbuilder/runtime';

export interface TreeNode {
  code: string;

  label: string;

  icon?: string;

  iconSvg?: string;

  children?: TreeNode[];

  elements?: IElementRef[];
}

export interface IStoredSidebarItem {
  id: string;

  label: string;

  type: string;

  icon: string;

  iconSvg?: string;

  element: Partial<IBaseElement>;

  segmentRows?: RowModel[];

  segmentTabRows?: Record<string, RowModel[]>;

  segmentElements?: Record<string, Partial<IBaseElement>>;

  createdAt: string;
}
