import { NgClass, NgStyle } from '@angular/common';
import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { IconModel } from '../../models/elements/icon.model';
import { ElementActionService } from '../../services/element-action.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'icon-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, NgStyle, NvbIcon],
  templateUrl: './icon-element.html',

  styleUrl: './icon-element.scss',
})
export class IconElement {
  model = input.required<IconModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-icon', 'icon');

  private elementActionService = inject(ElementActionService);

  iconName = computed(() => {
    const value = String(this.model()?.iconName ?? '').trim();

    return value || 'star';
  });

  iconStyle = computed<Record<string, string>>(() => {
    const size = this.resolveSize(this.model()?.iconSize, 24);

    const color = String(this.model()?.iconColor ?? '').trim();

    return {
      width: `${size + 18}px`,

      height: `${size + 18}px`,

      color: color || 'var(--nvb-color-neutral-700)',

      'font-size': `${size}px`,
    };
  });

  previewStyle = computed<Record<string, string>>(() => {
    const size = this.resolveSize(this.model()?.previewSize, 64);

    const color = String(this.model()?.iconColor ?? '').trim();

    return {
      width: `${size + 20}px`,

      height: `${size + 20}px`,

      color: color || 'var(--nvb-color-neutral-700)',

      'font-size': `${size}px`,
    };
  });

  onIconClick(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    const runtimeContext: Record<string, unknown> = {
      value: this.iconName(),

      item: null,

      row: null,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = this.iconName();
    }

    void this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      'click',

      runtimeContext,
    );
  }

  private resolveSize(value: unknown, fallback: number): number {
    const parsed = Number(value);

    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fallback;
    }

    return Math.floor(parsed);
  }
}
