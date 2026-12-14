import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { LIVE_TEST_STRUCTURE } from '../../demo/live-test-structure';

/**
 * Live data sources against the demo API: an event stream and a WebSocket. Needs the
 * demo API running (launch config "demo-api" in ngx-view-builder-site, proxied at /api).
 */
@Component({
  selector: 'app-live-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <ngx-view-builder-runtime
      class="live-test-page__content"
      [pageJson]="pageJson()"
      [runtimeSettings]="runtimeSettings"
      theme="light"
      language="en"
    />
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        padding: 16px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class LiveTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(LIVE_TEST_STRUCTURE);

  readonly runtimeSettings = {};

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
