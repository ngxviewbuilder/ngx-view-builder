import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgClass } from '@angular/common';
import { HeaderModel } from '../../../shared/models/structure/header.model';
import { DynamicTextPipe } from '../../../shared/pipes/dynamic-text.pipe';

@Component({
  selector: 'runtime-content-header',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgClass, DynamicTextPipe],
  templateUrl: './runtime-content-header.html',
  styleUrl: './runtime-content-header.scss',
})
export class RuntimeContentHeader {
  model = input<HeaderModel | null>(null);

  showTitle = computed<boolean>(() => {
    const model = this.model();
    return this.resolveVisibility(model?.showTitle, model?.label);
  });

  showDescription = computed<boolean>(() => {
    const model = this.model();
    return this.resolveVisibility(model?.showDescription, model?.description);
  });

  showLogo = computed<boolean>(() => {
    const model = this.model();
    return this.resolveVisibility(model?.showLogo, model?.logo);
  });

  hasRenderableContent = computed<boolean>(
    () => this.showLogo() || this.showTitle() || this.showDescription(),
  );

  logoAlign = computed<'left' | 'right'>(() =>
    String(this.model()?.logoAlign ?? '')
      .trim()
      .toLowerCase() === 'right'
      ? 'right'
      : 'left',
  );

  private resolveVisibility(flag: unknown, value: unknown): boolean {
    if (typeof flag === 'boolean') {
      return flag;
    }
    return String(value ?? '').trim().length > 0;
  }
}
