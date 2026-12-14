import { IElementRef } from './element-ref.interface';

export interface IDragStartEvent {
  event: DragEvent;

  elementRef: IElementRef;
}
