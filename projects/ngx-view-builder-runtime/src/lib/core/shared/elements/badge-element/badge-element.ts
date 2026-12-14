import { NgClass } from '@angular/common';
import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { BadgeModel } from '../../models/elements/badge.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { ExpressionService } from '../../services/expression.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'badge-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, DynamicTextPipe, NvbIcon],
  templateUrl: './badge-element.html',
  styleUrl: './badge-element.scss',
})
export class BadgeElement {
  private readonly expressionService = inject(ExpressionService);

  model = input.required<BadgeModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-badge', 'badge');

  resolvedVariant = computed(() => this.resolveVariant());

  badgeClass = computed(() => {
    const variant = this.resolvedVariant();

    const size = this.resolveSize();

    return {
      [`nvb-badge--${variant}`]: true,

      [`nvb-badge--${size}`]: true,

      'nvb-badge--square': !Boolean(this.model()?.pill),
    };
  });

  iconName = computed(() => {
    const configured = String(this.model()?.icon ?? '').trim();
    if (configured) {
      return configured;
    }
    switch (this.resolvedVariant()) {
      case 'success':
        return 'check_circle';
      case 'warn':
        return 'warning';
      case 'risk':
        return 'error';
      case 'primary':
        return 'bolt';
      case 'neutral':
        return 'radio_button_checked';

      default:
        return 'info';
    }
  });

  private resolveVariant(): 'neutral' | 'success' | 'warn' | 'risk' | 'info' | 'primary' {
    const variant =
      this.resolveConditionalVariant() ||
      this.resolveExpressionValue(this.model()?.variantExpression) ||
      this.model()?.variant;
    const normalizedVariant = String(variant ?? 'info')
      .trim()
      .toLowerCase();

    if (normalizedVariant === 'warn' || normalizedVariant === 'warning') {
      return 'warn';
    }
    if (
      normalizedVariant === 'risk' ||
      normalizedVariant === 'danger' ||
      normalizedVariant === 'error'
    ) {
      return 'risk';
    }
    if (
      normalizedVariant === 'success' ||
      normalizedVariant === 'succes' ||
      normalizedVariant === 'completed'
    ) {
      return 'success';
    }
    if (normalizedVariant === 'neutral' || normalizedVariant === 'archived') {
      return 'neutral';
    }
    if (normalizedVariant === 'primary' || normalizedVariant === 'new') {
      return 'primary';
    }
    if (
      normalizedVariant === 'info' ||
      normalizedVariant === 'inprogress' ||
      normalizedVariant === 'in_progress' ||
      normalizedVariant === 'in-progress' ||
      normalizedVariant === 'blocked'
    ) {
      return 'info';
    }
    return 'info';
  }

  private resolveConditionalVariant(): string {
    if (
      String(this.model()?.variantMode ?? 'static')
        .trim()
        .toLowerCase() !== 'conditional'
    ) {
      return '';
    }
    const rules = Array.isArray(this.model()?.variantRules) ? this.model()!.variantRules : [];
    for (const rule of rules) {
      const condition = String(rule?.condition ?? '').trim();
      if (!condition) {
        continue;
      }
      if (Boolean(this.expressionService.evaluateInlineExpression(condition, this.model()))) {
        return String(rule?.variant ?? '').trim();
      }
    }
    return '';
  }

  resolveText(): string {
    const text = String(this.model()?.text ?? '').trim();
    if (text) {
      return text;
    }
    const fallbackLabel = String(this.model()?.label ?? '').trim();
    if (fallbackLabel) {
      return fallbackLabel;
    }
    return 'Badge';
  }

  private resolveSize(): 'sm' | 'md' | 'lg' {
    const size = String(this.model()?.size ?? 'md')
      .trim()

      .toLowerCase();

    if (size === 'sm' || size === 'lg') {
      return size;
    }

    return 'md';
  }

  private resolveExpressionValue(expression: unknown): string {
    const normalizedExpression = String(expression ?? '').trim();
    if (!normalizedExpression) {
      return '';
    }
    const evaluated = this.expressionService.evaluateInlineExpression(
      normalizedExpression,
      this.model(),
    );
    return String(evaluated ?? '').trim();
  }
}
