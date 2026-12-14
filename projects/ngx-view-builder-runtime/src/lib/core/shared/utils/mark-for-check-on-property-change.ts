import { ChangeDetectorRef, DestroyRef, inject } from '@angular/core';
import { EventService } from '../services/event.service';

interface IPropertyOwner {
  dataPath?: unknown;
  name?: unknown;
}

/**
 * Element views are OnPush over a model that is mutated in place, so a property written
 * from the API, an expression or the builder leaves them showing the old value. Call this
 * in an injection context (a field initializer); the view is marked for check whenever a
 * property of its own element changes, or when a change names no element at all.
 */
export function markForCheckOnPropertyChange(model: () => IPropertyOwner | null | undefined): void {
  const eventService = inject(EventService);
  const changeDetectorRef = inject(ChangeDetectorRef);
  const handler = (event: {
    payload?: { elementNameOrPath?: unknown; elementName?: unknown };
  }): void => {
    const owner = model();
    if (!owner) {
      return;
    }
    const changed = String(
      event?.payload?.elementNameOrPath ?? event?.payload?.elementName ?? '',
    ).trim();
    if (
      changed &&
      changed !== String(owner.dataPath ?? '').trim() &&
      changed !== String(owner.name ?? '').trim()
    ) {
      return;
    }
    changeDetectorRef.markForCheck();
  };
  eventService.afterPropertyChanged.add(handler);
  inject(DestroyRef).onDestroy(() => eventService.afterPropertyChanged.remove(handler));
}
