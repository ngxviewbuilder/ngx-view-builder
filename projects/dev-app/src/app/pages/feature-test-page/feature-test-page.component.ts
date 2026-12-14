import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { JsonPipe } from '@angular/common';
import {
  ForgeInitializerService,
  IStructure,
  NgxViewBuilderApiService,
  NgxViewBuilderRuntime,
} from '@ngxviewbuilder/runtime';
import { FEATURE_TEST_STRUCTURE } from '../../demo/feature-test-structure';

/** Renders the feature regression sheet with its live data next to it. */
@Component({
  selector: 'app-feature-test-page',
  imports: [NgxViewBuilderRuntime, JsonPipe],
  template: `
    <ngx-view-builder-runtime
      [pageJson]="pageJson()"
      [dataJson]="dataJson"
      [runtimeSettings]="runtimeSettings"
      theme="light"
      (valueChanged)="refreshData()"
    />
    <pre class="feature-test-page__data" data-testid="feature-test-data">{{ data() | json }}</pre>
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        padding: 16px;
      }

      .feature-test-page__data {
        margin: 16px auto;
        max-width: 1182px;
        padding: 12px;
        border: 1px solid #ccc;
        font: 12px ui-monospace, monospace;
        white-space: pre-wrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeatureTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  private readonly api = inject(NgxViewBuilderApiService);

  readonly pageJson = signal<IStructure>(FEATURE_TEST_STRUCTURE);

  readonly runtimeSettings = {};

  readonly data = signal<Record<string, unknown>>({});

  /** Initial data for the object panel, to check that nested values load back in. */
  readonly dataJson: Record<string, unknown> = {
    address: { street: 'Gedimino pr. 1', geo: { lat: 54.68 } },
  };

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }

  refreshData(): void {
    // After the value has landed: valueChanged fires while the change is still in flight.
    setTimeout(() => this.data.set({ ...this.api.getData() }));
  }
}
