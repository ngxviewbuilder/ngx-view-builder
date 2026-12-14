import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import {
  EXPRESSION_TEST_DATA,
  EXPRESSION_TEST_STRUCTURE,
} from '../../demo/expression-test-structure';

/**
 * Renders the expression regression sheet. Open /expression-test and read the
 * verdict field at the top: every expression function under test has to be
 * correct for it to say "ALL EXPRESSIONS OK".
 */
@Component({
  selector: 'app-expression-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <ngx-view-builder-runtime
      class="expression-test-page__content"
      [pageJson]="pageJson()"
      [dataJson]="dataInput()"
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
export class ExpressionTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(EXPRESSION_TEST_STRUCTURE);

  readonly dataInput = signal<Record<string, unknown>>({ ...EXPRESSION_TEST_DATA });

  readonly runtimeSettings = {};

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
