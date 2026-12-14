import { ElementBaseModel } from '../models/structure/element-base.model';
import { Injectable } from '@angular/core';
import { SessionStorageService } from './session-storage.service';
import { EventService } from './event.service';
import { CreatorStructureService } from './creator-structure.service';

@Injectable({
  providedIn: 'root',
})
export class ElementFocusService {
  constructor(
    private eventService: EventService,
    private structureService: CreatorStructureService,
  ) {}

  setFocus(element: any): void {
    const focusPayload = this.resolveFocusPayload(element);
    SessionStorageService.setItem(
      'focusedElementName',
      String((focusPayload as Record<string, unknown> | null)?.['name'] ?? ''),
    );
    this.eventService.onElementFocus.fire({ payload: focusPayload });
  }

  private resolveFocusPayload(element: unknown): unknown {
    if (!element || typeof element !== 'object') {
      return element;
    }
    const propertyType = String((element as Record<string, unknown>)['propertyType'] ?? '').trim();
    if (propertyType === 'tableColumn') {
      return element;
    }
    const targetName = String((element as Record<string, unknown>)['name'] ?? '').trim();
    if (!targetName) {
      return element;
    }
    return this.structureService.refreshElementReferenceFor(element as ElementBaseModel) ?? element;
  }

}
