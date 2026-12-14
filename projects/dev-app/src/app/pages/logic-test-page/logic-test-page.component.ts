import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { LOGIC_TEST_STRUCTURE } from '../../demo/logic-test-structure';

/**
 * Renders the conditional-logic regression sheet. Open /logic-test, type a value
 * in `n1` and every row states in its own label what it has to look like.
 */
@Component({
  selector: 'app-logic-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <ngx-view-builder-runtime
      class="logic-test-page__content"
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
export class LogicTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(LOGIC_TEST_STRUCTURE);

  readonly runtimeSettings = {};

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
