import { NgClass } from '@angular/common';
import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import type {
  BuilderActionButtonAlign,
  BuilderActionButtonSize,
  BuilderActionButtonTone,
} from './builder-action-button.types';

@Component({
  selector: 'builder-action-button',
  imports: [NgClass],
  templateUrl: './builder-action-button.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './builder-action-button.scss',
})
export class BuilderActionButton {
  private readonly hostElement = inject(ElementRef<HTMLElement>);

  label = input<string>('');

  ariaLabel = input<string>('');

  testId = input<string>('');

  title = input<string>('');

  icon = input<string>('');

  className = input<string>('');

  tone = input<BuilderActionButtonTone>('neutral');

  size = input<BuilderActionButtonSize>('sm');

  align = input<BuilderActionButtonAlign>('center');

  active = input<boolean>(false);

  fullWidth = input<boolean>(false);

  disabled = input<boolean>(false);

  clicked = output<MouseEvent>();

  resolveClasses(): string[] {
    const hostClasses = this.hostElement.nativeElement.className
      .split(/\s+/)
      .filter((className: string) => className && !className.startsWith('ng-'));
    const explicitClasses = String(this.className() ?? '')
      .split(/\s+/)
      .filter(Boolean);

    return Array.from(
      new Set(
        [
          ...hostClasses,
          ...explicitClasses,
          this.tone() === 'subtle' ? 'nvb-button--subtle' : '',
          this.tone() === 'neutral' ? 'nvb-button--neutral' : '',
          this.tone() === 'primary' ? 'nvb-button--primary' : '',
          this.tone() === 'risk' ? 'nvb-button--danger' : '',
          this.active() ? 'nvb-button--active' : '',
          this.fullWidth() ? 'nvb-button--full' : '',
          this.size() === 'lg' ? 'nvb-button--lg' : '',
          this.size() === 'ms' || this.size() === 'md' ? 'nvb-button--ms' : '',
          this.size() === 'sm' ? 'nvb-button--sm' : '',
          this.size() === 'sx' ? 'nvb-button--sx' : '',
          this.align() === 'left' ? 'nvb-button--left' : '',
        ].filter(Boolean),
      ),
    );
  }

  onClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    this.clicked.emit(event);
  }
}
