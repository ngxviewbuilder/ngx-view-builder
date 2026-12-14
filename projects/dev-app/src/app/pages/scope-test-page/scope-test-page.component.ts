import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { SCOPE_TEST_STRUCTURE } from '../../demo/scope-test-structure';

/**
 * Renders the row-scoped data-source regression sheet. Needs the mock ref-code
 * API on http://localhost:4500 (scratchpad/mock-api-server.mjs).
 */
@Component({
  selector: 'app-scope-test-page',
  imports: [NgxViewBuilderRuntime],
  template: `
    <div class="scope-test-page__toolbar">
      <span>Language:</span>
      @for (code of languages; track code) {
        <button type="button" [disabled]="code === language()" (click)="language.set(code)">
          {{ code }}
        </button>
      }
    </div>
    <ngx-view-builder-runtime
      [pageJson]="pageJson()"
      [dataJson]="dataJson"
      [runtimeSettings]="runtimeSettings"
      theme="light"
      [language]="language()"
    />
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        padding: 16px;
      }

      .scope-test-page__toolbar {
        display: flex;
        gap: 8px;
        align-items: center;
        margin-bottom: 12px;
        font: 13px system-ui, sans-serif;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ScopeTestPageComponent {
  private readonly forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(SCOPE_TEST_STRUCTURE);

  readonly runtimeSettings = {};

  readonly languages = ['en', 'lt', 'ru'];

  readonly language = signal<string>('en');

  /** Two rows per repeater, each starting on a different classifier. */
  readonly dataJson: Record<string, unknown> = {
    dp: [{ el2: 'SPR_CLSF_CODE_TYPE' }, { el2: 'SPR_FORM_STATUS' }],
    dt: [{ tClf: 'SPR_CLSF_CODE_TYPE' }, { tClf: 'SPR_FORM_STATUS' }],
  };

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
