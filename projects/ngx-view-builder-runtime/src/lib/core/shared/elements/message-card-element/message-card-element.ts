import { NgClass } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { MessageCardModel } from '../../models/elements/message-card.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { ElementActionService } from '../../services/element-action.service';
import { ExpressionService } from '../../services/expression.service';

import { StateService } from '../../services/state.service';
import { UiTranslationService } from '../../services/ui-translation.service';
import { IElementActionConfig } from '../../interfaces/element/element-action.interface';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
@Component({
  selector: 'message-card-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgClass, DynamicTextPipe, NvbIcon],

  templateUrl: './message-card-element.html',

  styleUrl: './message-card-element.scss',
})
export class MessageCardElement implements OnInit {
  model = input.required<MessageCardModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-message-card', 'message-card');

  visible = signal<boolean>(true);

  private elementActionService = inject(ElementActionService);
  private expressionService = inject(ExpressionService);
  private uiTranslationService = inject(UiTranslationService);

  variantClass = computed(() => `nvb-message-card--${this.resolveVariant()}`);

  cardClasses = computed(() => {
    const appearance = String(this.model()?.appearance ?? 'soft');
    return {
      [this.variantClass()]: true,
      [`nvb-message-card--appearance-${appearance === 'card' || appearance === 'accent' ? appearance : 'soft'}`]:
        true,
      'nvb-message-card--actions-inline': this.model()?.actionsLayout === 'inline',
      'nvb-message-card--dismissible': Boolean(this.model()?.dismissible),
      'nvb-message-card--no-icon': !this.model()?.showIcon,
    };
  });

  iconName = computed(() => {
    const configured = String(this.model()?.icon ?? '').trim();

    if (configured) {
      return configured;
    }

    switch (this.resolveVariant()) {
      case 'primary':
        return 'bolt';

      case 'success':
        return 'check_circle';

      case 'warn':
        return 'warning';

      case 'risk':
        return 'error';

      case 'neutral':
        return 'info_outline';

      default:
        return 'info';
    }
  });

  buttonActions = computed(() =>
    (Array.isArray(this.model()?.events) ? this.model().events : [])
      .filter(
        (action) =>
          String(action?.trigger ?? 'click')
            .trim()
            .toLowerCase() === 'click' && String(action?.label ?? '').trim().length > 0,
      )
      .map((action, index) => this.normalizeButtonAction(action, index)),
  );

  ngOnInit(): void {
    this.visible.set(Boolean(this.model()?.initiallyVisible ?? true));

    if (StateService.isEditor()) {
      this.visible.set(true);
    }
  }

  onActionClick(event: MouseEvent, action: IElementActionConfig): void {
    event.preventDefault();

    event.stopPropagation();

    const runtimeContext = this.buildRuntimeContext('click');
    void this.elementActionService.runAction(this.model(), action, runtimeContext);
  }

  onDismiss(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    if (this.model().dismissible) {
      this.visible.set(false);
    }

    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'click',
      this.buildRuntimeContext('dismiss'),
    );
  }

  resolvedTitle(): string {
    const configured = String(this.model()?.title ?? '').trim();
    return configured === 'Information'
      ? this.uiTranslationService.translate('messageCard.titleDefault', 'Information')
      : configured;
  }

  resolvedDescription(): string {
    const configured = String(this.model()?.descriptionText ?? '').trim();
    return configured === 'Message details'
      ? this.uiTranslationService.translate('messageCard.descriptionDefault', 'Message details')
      : configured;
  }

  dismissLabel(): string {
    return this.uiTranslationService.translate('common.dismiss', 'Dismiss');
  }

  messageAriaLive(): 'assertive' | 'polite' {
    const variant = this.resolveVariant();
    return variant === 'risk' || variant === 'warn' ? 'assertive' : 'polite';
  }

  messageRole(): 'alert' | 'status' {
    return this.messageAriaLive() === 'assertive' ? 'alert' : 'status';
  }

  resolveActionButtonClass(action: IElementActionConfig, _index = 0): Record<string, boolean> {
    const variant = this.normalizeActionButtonVariant(action?.buttonVariant);
    const tone = String(action?.buttonTone ?? 'accent');
    return {
      'nvb-message-card__button--accent': tone === 'accent',
      'nvb-message-card__button--filled': variant === 'filled',
      'nvb-message-card__button--outlined': variant === 'outlined',
      'nvb-message-card__button--text': variant === 'text',
      'nvb-message-card__button--primary': tone === 'primary',
      'nvb-message-card__button--risk': tone === 'risk',
      'nvb-message-card__button--neutral': tone === 'neutral',
    };
  }

  private buildRuntimeContext(action: string): Record<string, unknown> {
    const runtimeContext: Record<string, unknown> = {
      action,

      value: this.model().value,

      item: null,

      row: null,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = this.model().value;
    }

    return runtimeContext;
  }

  private resolveVariant(): 'neutral' | 'risk' | 'warn' | 'info' | 'success' | 'primary' {
    const variant =
      this.resolveConditionalVariant() ||
      this.resolveExpressionValue(this.model()?.variantExpression) ||
      String(this.model()?.variant ?? 'info');
    const normalizedVariant = String(variant).trim().toLowerCase();

    if (normalizedVariant === 'neutral') {
      return 'neutral';
    }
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
    if (normalizedVariant === 'primary') {
      return 'primary';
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

  /**
   * Without explicit styling the first button is the primary action, filled in the
   * message's own colour, and the rest are quiet outlined buttons: one clear next step,
   * as design systems such as Primer recommend for banners.
   */
  private normalizeButtonAction(action: IElementActionConfig, index: number): IElementActionConfig {
    const hasVariant = String(action?.buttonVariant ?? '').trim().length > 0;
    const hasTone = String(action?.buttonTone ?? '').trim().length > 0;
    return {
      ...action,
      label: String(action?.label ?? '').trim(),
      trigger: 'click',
      buttonVariant: hasVariant
        ? this.normalizeActionButtonVariant(action?.buttonVariant)
        : index === 0
          ? 'filled'
          : 'outlined',
      buttonTone: (hasTone
        ? this.normalizeActionButtonTone(action?.buttonTone)
        : index === 0
          ? 'accent'
          : 'neutral') as IElementActionConfig['buttonTone'],
    };
  }

  private normalizeActionButtonVariant(value: unknown): 'filled' | 'outlined' | 'text' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();

    if (normalized === 'filled' || normalized === 'solid') {
      return 'filled';
    }

    if (normalized === 'text') {
      return 'text';
    }

    return 'outlined';
  }

  private normalizeActionButtonTone(value: unknown): 'primary' | 'risk' | 'neutral' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();

    if (normalized === 'primary') {
      return 'primary';
    }

    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }

    return 'neutral';
  }
}
