import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * Width at which the builder switches to its compact layout: the canvas fills the screen
 * and the panels open as sheets from a bar at the bottom. Phones and tablets held
 * upright land here; three columns no longer leave the canvas room below it.
 * Keep it in step with the `max-width: 900px` media queries of the creator.
 */
export const BUILDER_COMPACT_QUERY = '(max-width: 900px)';

@Injectable({
  providedIn: 'root',
})
export class BuilderViewportService {
  /** True while the compact (phone and tablet portrait) layout is on. */
  readonly compact = signal<boolean>(false);

  constructor() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia(BUILDER_COMPACT_QUERY);
    this.compact.set(query.matches);
    const onChange = (event: MediaQueryListEvent) => this.compact.set(event.matches);
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }
}
