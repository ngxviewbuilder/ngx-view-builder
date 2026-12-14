import { Injectable, signal } from '@angular/core';

/**
 * `lazyElementRendering` is opt-in. Left on, the runtime skips the component preload and
 * every element resolves its own component, which a viewer sees as the form filling in
 * row by row. Off - the default - the component types a page declares are loaded in one
 * parallel batch before the first render, so the page appears at once; a type the preload
 * did not cover still falls back to loading on demand.
 */
@Injectable({
  providedIn: 'root',
})
export class RuntimeRenderSettingsService {
  private readonly lazyElementRendering = signal<boolean>(false);

  isLazyElementRenderingEnabled(): boolean {
    return this.lazyElementRendering();
  }

  setLazyElementRenderingEnabled(value: unknown): void {
    this.lazyElementRendering.set(value === true);
  }
}
