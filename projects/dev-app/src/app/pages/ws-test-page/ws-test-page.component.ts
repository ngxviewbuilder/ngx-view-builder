import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { WS_TEST_STRUCTURE } from '../../demo/ws-test-structure';

/**
 * Renders the WebSocket data source sheet against the demo backend
 * (`./run-dev.ps1` in the ngxvb repo, /api/ws/demo). Open /ws-test in two windows:
 * both move on their own every ~3s, and the button in one moves the other at once.
 */
@Component({
  selector: 'app-ws-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <ngx-view-builder-runtime
      class="ws-test-page__content"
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
export class WsTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(WS_TEST_STRUCTURE);

  readonly runtimeSettings = {};

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
