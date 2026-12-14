import { Injectable, inject, signal } from '@angular/core';
import { EventService, IEvent } from '@ngxviewbuilder/runtime';

/**
 * Name of the element selected on the canvas, kept for panels that mount later (the
 * Layers tab) and so would otherwise miss the focus event that already happened.
 */
@Injectable({
  providedIn: 'root',
})
export class BuilderSelectionService {
  private eventService = inject(EventService);

  readonly focusedName = signal<string>('');

  constructor() {
    this.eventService.onElementFocus.add((event: IEvent) => {
      const payload = event?.payload as { name?: unknown } | null;
      this.focusedName.set(String(payload?.name ?? '').trim());
    });
  }
}
