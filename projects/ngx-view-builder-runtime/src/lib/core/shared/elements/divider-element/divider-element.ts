import { NgStyle } from '@angular/common';
import { Component, computed, input, ChangeDetectionStrategy } from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { DividerModel } from '../../models/elements/divider.model';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'divider-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgStyle],

  templateUrl: './divider-element.html',

  styleUrl: './divider-element.scss',
})
export class DividerElement {
  model = input.required<DividerModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-divider', 'divider');

  wrapperStyle = computed<Record<string, string>>(() => {
    const spacing = this.normalizeSize(this.model()?.spacing, '8px');

    if (this.isVertical()) {
      return {
        margin: `0 ${spacing}`,
        height: '100%',
        'justify-content': 'center',
        'align-items': 'center',
      };
    }

    return {
      margin: `${spacing} 0`,
      'justify-content': 'center',
    };
  });

  dividerStyle = computed<Record<string, string>>(() => {
    const thickness = this.normalizeSize(this.model()?.thickness, '1px');

    const color = String(this.model()?.color ?? '').trim() || 'var(--nvb-color-neutral-300)';

    const styleType = this.resolveStyle();

    if (this.isVertical()) {
      return {
        height: '100%',

        'min-height': '36px',

        width: thickness,

        'border-left-width': thickness,

        'border-left-style': styleType,

        'border-left-color': color,
      };
    }

    return {
      width: '100%',

      'min-width': '24px',

      height: thickness,

      'border-top-width': thickness,

      'border-top-style': styleType,

      'border-top-color': color,
    };
  });

  private isVertical(): boolean {
    return (
      String(this.model()?.orientation ?? 'horizontal')
        .trim()

        .toLowerCase() === 'vertical'
    );
  }

  private resolveStyle(): 'solid' | 'dashed' | 'dotted' {
    const styleType = String(this.model()?.styleType ?? 'solid')
      .trim()

      .toLowerCase();

    if (styleType === 'dashed' || styleType === 'dotted') {
      return styleType;
    }

    return 'solid';
  }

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
