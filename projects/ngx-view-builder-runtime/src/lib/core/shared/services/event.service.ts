import { Injectable } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import {
  IBuilderAfterPropertyChangedEvent,
  IBuilderDragEndEvent,
  IBuilderDragStartEvent,
  IBuilderDropEvent,
  IBuilderElementContextMenuRequestedEvent,
  IBuilderElementFocusEvent,
  IBuilderPageFocusEvent,
  IBuilderRelocateDragStartEvent,
  IBuilderSaveRequestedEvent,
  IBuilderPageActionRequestedEvent,
  IBuilderSidebarSaveFocusedCopyRequestedEvent,
  IBuilderSidebarSaveFocusedGroupRequestedEvent,
  IBuilderSidebarGroupDeletedEvent,
  IBuilderSidebarGroupDeleteRequestedEvent,
  IBuilderSidebarGroupsSetRequestedEvent,
  IBuilderSidebarTemplateSavedEvent,
  IBuilderSidebarTemplatesSetRequestedEvent,
} from '../interfaces/event.interface';
import {} from '../interfaces/drag-and-drop.interface';

@Injectable({
  providedIn: 'root',
})
export class EventService {
  onElementFocus = new EventEmitter<IBuilderElementFocusEvent>();

  onPageFocus = new EventEmitter<IBuilderPageFocusEvent>();

  onDragStart = new EventEmitter<IBuilderDragStartEvent>();

  onRelocateDragStart = new EventEmitter<IBuilderRelocateDragStartEvent>();

  onDragEnd = new EventEmitter<IBuilderDragEndEvent>();

  onDrop = new EventEmitter<IBuilderDropEvent>();

  afterPropertyChanged = new EventEmitter<IBuilderAfterPropertyChangedEvent>();

  onSidebarSaveFocusedCopyRequested =
    new EventEmitter<IBuilderSidebarSaveFocusedCopyRequestedEvent>();

  onSidebarSaveFocusedGroupRequested =
    new EventEmitter<IBuilderSidebarSaveFocusedGroupRequestedEvent>();

  onSidebarTemplateSaved = new EventEmitter<IBuilderSidebarTemplateSavedEvent>();

  onSidebarGroupDeleted = new EventEmitter<IBuilderSidebarGroupDeletedEvent>();

  onSidebarGroupDeleteRequested = new EventEmitter<IBuilderSidebarGroupDeleteRequestedEvent>();

  onSidebarTemplatesSetRequested = new EventEmitter<IBuilderSidebarTemplatesSetRequestedEvent>();

  onSidebarGroupsSetRequested = new EventEmitter<IBuilderSidebarGroupsSetRequestedEvent>();

  onElementContextMenuRequested = new EventEmitter<IBuilderElementContextMenuRequestedEvent>();

  onBuilderSaveRequested = new EventEmitter<IBuilderSaveRequestedEvent>();

  onPageActionRequested = new EventEmitter<IBuilderPageActionRequestedEvent>();
}
