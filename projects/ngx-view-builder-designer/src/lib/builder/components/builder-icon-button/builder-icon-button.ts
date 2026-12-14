import { NgClass } from '@angular/common';
import {
  Component,
  ElementRef,
  inject,
  input,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NvbIcon } from '@ngxviewbuilder/runtime';

type BuilderIconButtonIconSet = 'material' | 'nvb';
type BuilderIconButtonSize = 'lg' | 'ms' | 'sm' | 'sx' | 'xs';
type BuilderIconButtonTone = 'neutral' | 'danger';

@Component({
  selector: 'builder-icon-button',
  imports: [NgClass, NvbIcon],
  templateUrl: './builder-icon-button.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './builder-icon-button.scss',
})
export class BuilderIconButton {
  private readonly hostElement = inject(ElementRef<HTMLElement>);

  icon = input<string>('');
  ariaLabel = input<string>('');
  title = input<string>('');
  testId = input<string>('');
  iconSet = input<BuilderIconButtonIconSet>('material');
  size = input<BuilderIconButtonSize>('ms');
  tone = input<BuilderIconButtonTone>('neutral');
  ghost = input<boolean>(false);
  dragHandle = input<boolean>(false);
  active = input<boolean>(false);
  disabled = input<boolean>(false);
  className = input<string>('');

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
          this.size() === 'lg' ? 'nvb-icon-button--lg' : '',
          this.size() === 'sm' ? 'nvb-icon-button--sm' : '',
          this.size() === 'sx' || this.size() === 'xs' ? 'nvb-icon-button--sx' : '',
          this.tone() === 'danger' ? 'nvb-icon-button--danger' : '',
          this.ghost() ? 'nvb-icon-button--ghost' : '',
          this.dragHandle() ? 'nvb-icon-button--drag' : '',
          this.active() ? 'nvb-builder-icon-button--active' : '',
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
