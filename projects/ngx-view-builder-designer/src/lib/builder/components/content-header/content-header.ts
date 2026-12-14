import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { HeaderModel } from '@ngxviewbuilder/runtime';
import { NgClass } from '@angular/common';
import { DynamicTextPipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'content-header',
  imports: [NgClass, DynamicTextPipe],
  templateUrl: './content-header.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './content-header.scss',
})
export class ContentHeader {
  model = input<HeaderModel>(null);

  headerIsEmpty = input<boolean>(false);

  hasRenderableContent(): boolean {
    return this.showLogo() || this.showTitle() || this.showDescription();
  }

  showTitle(): boolean {
    const model = this.model();
    return this.resolveVisibility(model?.showTitle, model?.label);
  }

  showDescription(): boolean {
    const model = this.model();
    return this.resolveVisibility(model?.showDescription, model?.description);
  }

  showLogo(): boolean {
    const model = this.model();
    return this.resolveVisibility(model?.showLogo, model?.logo);
  }

  logoAlign(): 'left' | 'right' {
    return String(this.model()?.logoAlign ?? '')
      .trim()
      .toLowerCase() === 'right'
      ? 'right'
      : 'left';
  }

  private resolveVisibility(flag: unknown, value: unknown): boolean {
    if (typeof flag === 'boolean') {
      return flag;
    }
    return String(value ?? '').trim().length > 0;
  }
}
