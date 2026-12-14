import {
  Component,
  HostBinding,
  HostListener,
  input,
  output,
  ChangeDetectionStrategy,
} from '@angular/core';

@Component({
  selector: 'app-tooltip',
  imports: [],
  templateUrl: './tooltip.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tooltip.component.scss',
})
export class TooltipComponent {
  text = input<string>();

  metaText = input<string>('');

  top = input<number | null>(null);

  left = input<number | null>(null);

  interactive = input<boolean>(false);

  mouseEntered = output<void>();

  mouseLeft = output<void>();

  @HostBinding('style.top.px')
  get hostTop(): number | null {
    return this.top();
  }

  @HostBinding('style.left.px')
  get hostLeft(): number | null {
    return this.left();
  }

  @HostBinding('class.nvb-tooltip--interactive')
  get hostInteractiveClass(): boolean {
    return this.interactive();
  }

  @HostListener('mouseenter')
  onMouseEnter(): void {
    if (this.interactive()) {
      this.mouseEntered.emit();
    }
  }

  @HostListener('mouseleave')
  onMouseLeave(): void {
    if (this.interactive()) {
      this.mouseLeft.emit();
    }
  }
}
