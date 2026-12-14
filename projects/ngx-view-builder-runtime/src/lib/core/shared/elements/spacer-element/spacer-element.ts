import { NgStyle } from '@angular/common';
import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { SpacerModel } from '../../models/elements/spacer.model';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'spacer-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgStyle],
  templateUrl: './spacer-element.html',
  styleUrl: './spacer-element.scss',
})
export class SpacerElement {
  model = input.required<SpacerModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-spacer', 'spacer');

  spacerStyle = computed<Record<string, string>>(() => {
    const axis = String(this.model()?.axis ?? 'vertical')
      .trim()
      .toLowerCase();
    const size = this.normalizeSize(this.model()?.size, '20px');
    if (axis === 'horizontal') {
      return {
        width: size,
        height: '1px',
        'min-height': '1px',
      };
    }
    return {
      width: '100%',
      height: size,
      'min-height': size,
    };
  });

  private normalizeSize(value: unknown, fallback: string): string {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return fallback;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }
    return normalized;
  }
}
