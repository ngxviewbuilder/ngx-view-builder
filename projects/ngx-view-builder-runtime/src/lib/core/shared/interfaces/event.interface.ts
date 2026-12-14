import { ElementBaseModel } from '../models/structure/element-base.model';
import { DataSourceModel } from '../models/structure/data-source.model';

export interface IEvent<TPayload = unknown> {
  payload: TPayload;
}

export interface OnElementFocusEvent {
  name: string;
}

export interface OnDragStartEvent {
  name: string;
}

export interface IBuilderElementFocusEvent extends IEvent<unknown> {}

export interface IBuilderPageFocusEvent extends IEvent<string | null> {}

export interface IBuilderDragStartEvent extends IEvent<unknown> {}

export interface IBuilderRelocateDragStartEvent extends IEvent<unknown> {}

export interface IBuilderDragEndEvent extends IEvent<unknown> {}

export interface IBuilderDropEvent extends IEvent<unknown> {}

export interface IBuilderPropertyMutationPayload {
  key?: string;

  propertyKey?: string;

  value?: unknown;

  elementName?: string | null;

  elementNameOrPath?: string | null;

  /**
   * `logic` when the view's own rules changed the property (visibleIf, disableIf, an
   * expression's setProperty), not a person or an API call. The builder's undo history
   * skips these: evaluating a rule is never an edit.
   */
  origin?: 'logic';
}

export interface IBuilderAfterPropertyChangedEvent
  extends IEvent<IBuilderPropertyMutationPayload | null> {}

export interface IBuilderSidebarSaveFocusedCopyRequestedEvent extends IEvent<null> {}

export interface IBuilderSidebarSaveFocusedGroupRequestedEvent extends IEvent<null> {}

export interface IBuilderSidebarTemplateSavedEvent extends IEvent<unknown> {}

export interface IBuilderSidebarGroupDeletedPayload {
  code: string;
}

export interface IBuilderSidebarGroupDeletedEvent
  extends IEvent<IBuilderSidebarGroupDeletedPayload> {}

export interface IBuilderSidebarGroupDeleteRequestedEvent
  extends IEvent<IBuilderSidebarGroupDeletedPayload> {}

export interface IBuilderSidebarTemplatesSetRequestedPayload {
  templates: unknown[];

  replace: boolean;
}

export interface IBuilderSidebarTemplatesSetRequestedEvent
  extends IEvent<IBuilderSidebarTemplatesSetRequestedPayload> {}

export interface IBuilderSidebarGroupsSetRequestedEvent
  extends IEvent<IBuilderSidebarTemplatesSetRequestedPayload> {}

export interface IBuilderElementContextMenuPayload {
  ownerName: string;

  model: ElementBaseModel;

  clientX: number;

  clientY: number;
}

export interface IBuilderElementContextMenuRequestedEvent
  extends IEvent<IBuilderElementContextMenuPayload> {}

export interface IBuilderSaveRequestedEvent extends IEvent<string | null> {}

/** Asked from the page's own action bar on the canvas; the builder carries it out. */
export interface IBuilderPageActionRequestedEvent
  extends IEvent<{ action: 'duplicate' | 'delete'; pageName: string }> {}

export enum ValueChangeTriggerEnum {
  Input = 'input',
  Change = 'change',
  Blur = 'blur',
  Focus = 'focus',
  Programmatic = 'programmatic',
  Load = 'load',
}

export type ValueChangeTrigger = `${ValueChangeTriggerEnum}`;

export interface IValueChangingEvent {
  dataPath: string;

  newValue: unknown;

  oldValue: unknown;

  sender: ElementBaseModel;

  trigger?: ValueChangeTrigger;
}

export interface IValueChangedEvent {
  dataPath: string;

  newValue: unknown;

  oldValue: unknown;

  sender: ElementBaseModel;

  trigger?: ValueChangeTrigger;
}

export interface IValueMutationEvent {
  dataPath: string;

  newValue: unknown;

  oldValue: unknown;

  sender?: ElementBaseModel | null;

  trigger?: ValueChangeTrigger;
}

export interface IValueClearEvent {
  dataPath: string;

  oldValue: unknown;

  sender: ElementBaseModel;

  trigger?: ValueChangeTrigger;
}

export interface IElementChangingEvent {
  schemaPath: string;

  key: unknown;

  newValue: unknown;

  oldValue: unknown;

  sender: ElementBaseModel;
}

export interface IElementChangedEvent {
  schemaPath: string;

  key: unknown;

  newValue: unknown;

  sender: ElementBaseModel;
}

export interface IDataSourceChangedEvent {
  result: unknown;

  dataSource: DataSourceModel;
}
