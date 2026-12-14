import type { PropertyModel } from '@ngxviewbuilder/runtime';

export interface ITextAttributeValueChangeEvent {
  property: PropertyModel;
  ownerElement: unknown;
  ownerFocusKey: string;
}
