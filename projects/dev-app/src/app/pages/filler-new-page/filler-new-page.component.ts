import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ForgeInitializerService, IStructure, NgxViewBuilderRuntime } from '@ngxviewbuilder/runtime';
import { cloneFillerJson, FILLER_NEW_STRUCTURE } from '../../demo/filler-demo-config';

// Activated inside the parent FillerPageComponent's routerOutlet element
// (route: /filler/new). Renders its own ngx-view-builder-runtime whose
// structure has settings.renderMode: 'dialog', so it appears as a modal
// over the filler list instead of as a page.
@Component({
  selector: 'app-filler-new-page',
  imports: [NgxViewBuilderRuntime],
  templateUrl: './filler-new-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './filler-new-page.component.scss',
})
export class FillerNewPageComponent {
  private forgeInitializer = inject(ForgeInitializerService);

  readonly pageJson = signal<IStructure>(cloneFillerJson(FILLER_NEW_STRUCTURE));
  readonly theme = signal<'light' | 'dark'>('light');
  readonly language = signal<string>('en');

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
}
