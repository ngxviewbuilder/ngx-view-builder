import { NgClass } from '@angular/common';
import { Component, computed, inject, input, ChangeDetectionStrategy } from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';

import { StatsCardModel } from '../../models/elements/stats-card.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { ExpressionService } from '../../services/expression.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'stats-card-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgClass, DynamicTextPipe, NvbIcon],

  templateUrl: './stats-card-element.html',

  styleUrl: './stats-card-element.scss',
})
export class StatsCardElement {
  private readonly expressionService = inject(ExpressionService);

  model = input.required<StatsCardModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-stats-card', 'stats-card');

  resolvedVariant = computed(() => this.resolveVariant());

  cardClass = computed(() => ({
    [`nvb-stats-card--${this.resolvedVariant()}`]: true,
  }));

  trendClass = computed(() => ({
    [`nvb-stats-card__trend--${this.resolveTrendDirection()}`]: true,
  }));

  iconName = computed(() => {
    const configured =
      this.resolveExpressionValue(this.model()?.iconExpression) ||
      String(this.model()?.icon ?? '').trim();

    return configured || 'monitoring';
  });

  trendIcon = computed(() => {
    switch (this.resolveTrendDirection()) {
      case 'up':
        return 'north_east';

      case 'down':
        return 'south_east';

      default:
        return 'remove';
    }
  });

  /** 0 to 100 when the card has a goal, null when it shows no bar. */
  progressPercent(): number | null {
    if (!String(this.model()?.progressValue ?? '').trim()) {
      return null;
    }
    const value = this.resolveNumber(this.model()?.progressValue);
    const max = this.resolveNumber(this.model()?.progressMax) ?? 100;
    if (value === null || max <= 0) {
      return 0;
    }
    return Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  }

  private resolveNumber(source: unknown): number | null {
    const text = String(source ?? '').trim();
    if (!text) {
      return null;
    }
    const direct = Number(text);
    const resolved = Number.isFinite(direct)
      ? direct
      : Number(this.expressionService.evaluateInlineExpression(text, this.model()));
    return Number.isFinite(resolved) ? resolved : null;
  }

  private resolveVariant(): 'neutral' | 'success' | 'warn' | 'risk' | 'info' | 'primary' {
    const variant =
      this.resolveConditionalVariant() ||
      this.resolveExpressionValue(this.model()?.variantExpression) ||
      String(this.model()?.variant ?? 'neutral');
    const normalizedVariant = String(variant).trim().toLowerCase();

    if (normalizedVariant === 'success') {
      return 'success';
    }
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
    if (normalizedVariant === 'info') {
      return 'info';
    }
    if (normalizedVariant === 'primary') {
      return 'primary';
    }

    return 'neutral';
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

  private resolveTrendDirection(): 'up' | 'down' | 'neutral' {
    const direction =
      this.resolveExpressionValue(this.model()?.trendDirectionExpression) ||
      String(this.model()?.trendDirection ?? 'neutral');
    const normalizedDirection = String(direction).trim().toLowerCase();

    if (normalizedDirection === 'up' || normalizedDirection === 'down') {
      return normalizedDirection;
    }

    return 'neutral';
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
