import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { NvbIcon } from '../nvb-icon/nvb-icon';
import { isInlineSvgIcon } from '../../services/icon-svg.service';

@Component({
  selector: 'element-action-button',
  imports: [NvbIcon],
  templateUrl: './element-action-button.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './element-action-button.scss',
})
export class ElementActionButton {
  icon = input<string>('check_box_outline_blank');

  text = input<string>();

  ariaLabel = input<string>('');

  testId = input<string | null>(null);

  /** The accessible name: an icon given as SVG markup has no name worth reading out. */
  name = computed(() => this.ariaLabel() || this.text() || (isInlineSvgIcon(this.icon()) ? '' : this.icon()));
}
