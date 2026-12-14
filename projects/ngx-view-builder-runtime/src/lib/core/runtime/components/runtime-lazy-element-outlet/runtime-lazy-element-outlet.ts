import { Component, effect, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { ElementBaseModel } from '../../../shared/models/structure/element-base.model';
import { RuntimeLazyElementLoaderService } from '../../services/runtime-lazy-element-loader.service';

@Component({
  selector: 'runtime-lazy-element-outlet',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet],
  templateUrl: './runtime-lazy-element-outlet.html',
  styleUrl: './runtime-lazy-element-outlet.scss',
})
export class RuntimeLazyElementOutlet {
  model = input.required<ElementBaseModel>();
  protected readonly componentType = signal<any>(null);
  private readonly loader = inject(RuntimeLazyElementLoaderService);

  constructor() {
    effect(() => {
      const currentModel = this.model();
      const type = String(currentModel?.type ?? '').trim();
      if (!type) {
        this.componentType.set(null);
        return;
      }
      // A component that is already loaded is set in this very change-detection pass.
      // Awaiting it - even an immediately resolved promise - pushes it one microtask
      // out, and with one outlet per element that is exactly what makes a large form
      // paint itself row by row instead of in one frame.
      const loadedComponent = this.loader.getLoaded(type);
      if (loadedComponent) {
        this.componentType.set(loadedComponent);
        return;
      }
      void this.loadComponent(currentModel, type);
    });
  }

  /** Fallback for a type the preload did not cover (runtime-created elements). */
  private async loadComponent(requestedModel: ElementBaseModel, type: string): Promise<void> {
    const component = await this.loader.load(type);
    if (this.model() !== requestedModel) {
      return;
    }
    this.componentType.set(component);
  }
}
