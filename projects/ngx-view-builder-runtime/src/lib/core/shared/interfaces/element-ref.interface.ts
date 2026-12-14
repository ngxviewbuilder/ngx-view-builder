import { Type } from '@angular/core';

export interface IElementRef {
  label: string;

  icon: string;

  iconSvg?: string;

  type: string;

  groupCode: string;

  order?: number;

  component?: Type<any>;
  [key: string]: unknown;
}
