import { builderTestId } from '../../../utils/builder-test-id';
import { Component, signal, input, ChangeDetectionStrategy } from '@angular/core';
import { TooltipComponent } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'attribute-input-wrapper',
  imports: [TooltipComponent, NvbIcon],
  templateUrl: './attribute-input-wrapper.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './attribute-input-wrapper.scss',
})
export class AttributeInputWrapper {
  /** Test ids: `builder-attribute-input-wrapper-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('attribute-input-wrapper');

  label = input<string>();

  tooltip = input<string>('');

  isRequired = input<boolean>(false);

  tooltipVisible = signal<boolean>(false);

  tooltipTop = signal<number | null>(null);

  tooltipLeft = signal<number | null>(null);

  setTooltipVisible(visible: boolean, event?: Event): void {
    if (!visible || !this.tooltip()) {
      this.tooltipVisible.set(false);
      return;
    }
    const target = event?.currentTarget as HTMLElement | null;
    const rect = target?.getBoundingClientRect();
    if (rect) {
      this.tooltipTop.set(Math.round(rect.top));
      this.tooltipLeft.set(Math.round(rect.left + rect.width / 2));
    }
    this.tooltipVisible.set(true);
  }
}
