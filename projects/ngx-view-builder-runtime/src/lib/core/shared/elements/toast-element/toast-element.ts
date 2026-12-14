import { NgClass } from '@angular/common';
import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { StateService } from '../../services/state.service';

import { ToastModel } from '../../models/elements/toast.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { ElementActionService } from '../../services/element-action.service';

import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { UiTranslationService } from '../../services/ui-translation.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'toast-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgClass, DynamicTextPipe, NvbIcon],

  templateUrl: './toast-element.html',

  styleUrl: './toast-element.scss',
})
export class ToastElement implements OnInit, OnDestroy {
  model = input.required<ToastModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-toast', 'toast');

  visible = signal<boolean>(true);

  private elementActionService = inject(ElementActionService);
  private uiTranslationService = inject(UiTranslationService);

  private hideTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private autoHideStartedAt = 0;
  private autoHideDelayMs = 0;
  private autoHideRemainingMs = 0;

  isEditor = computed(() => StateService.isEditor());

  shellClass = computed(() => {
    const position = this.resolvePosition();

    return {
      [`nvb-toast-shell--${position}`]: true,

      'nvb-toast-shell--editor': this.isEditor(),
    };
  });

  variantClass = computed(() => `nvb-toast--${this.resolveVariant()}`);

  iconName = computed(() => {
    const configured = String(this.model()?.icon ?? '').trim();

    if (configured) {
      return configured;
    }

    switch (this.resolveVariant()) {
      case 'success':
        return 'check_circle';

      case 'warning':
        return 'warning';

      case 'error':
        return 'error';

      default:
        return 'info';
    }
  });

  showActionButton = computed(() => String(this.model()?.actionText ?? '').trim().length > 0);

  ngOnInit(): void {
    this.visible.set(Boolean(this.model()?.initiallyVisible ?? true));

    if (this.isEditor()) {
      this.visible.set(true);

      return;
    }

    this.scheduleAutoHide();
  }

  ngOnDestroy(): void {
    this.clearAutoHide();
  }

  onToastClick(event: MouseEvent): void {
    event.stopPropagation();

    void this.runActions('click');
  }

  onActionClick(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    void this.runActions('action');
  }

  onDismissClick(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.visible.set(false);

    this.clearAutoHide();

    void this.runActions('dismiss');
  }

  pauseAutoHide(): void {
    if (this.isEditor() || this.hideTimeoutId === null) {
      return;
    }

    const elapsedMs = Date.now() - this.autoHideStartedAt;
    this.autoHideRemainingMs = Math.max(1000, this.autoHideDelayMs - elapsedMs);
    this.clearAutoHide();
  }

  resumeAutoHide(): void {
    if (this.isEditor() || !this.visible() || !this.model().autoHide || this.hideTimeoutId !== null) {
      return;
    }

    this.scheduleAutoHide(this.autoHideRemainingMs || this.resolveAutoHideDelayMs());
  }

  resolvedTitle(): string {
    const configured = String(this.model()?.title ?? '').trim();
    return configured === 'Notification'
      ? this.uiTranslationService.translate('toast.titleDefault', 'Notification')
      : configured;
  }

  resolvedDescription(): string {
    const configured = String(this.model()?.descriptionText ?? '').trim();
    return configured === 'Toast message'
      ? this.uiTranslationService.translate('toast.descriptionDefault', 'Toast message')
      : configured;
  }

  dismissLabel(): string {
    return this.uiTranslationService.translate('common.dismiss', 'Dismiss');
  }

  toastAriaLive(): 'assertive' | 'polite' {
    return this.resolveVariant() === 'info' ? 'polite' : 'assertive';
  }

  toastRole(): 'alert' | 'status' {
    return this.toastAriaLive() === 'assertive' ? 'alert' : 'status';
  }

  private scheduleAutoHide(delayMs = this.resolveAutoHideDelayMs()): void {
    this.clearAutoHide();

    if (!this.visible()) {
      return;
    }

    if (!this.model().autoHide) {
      return;
    }

    this.autoHideDelayMs = delayMs;
    this.autoHideRemainingMs = delayMs;
    this.autoHideStartedAt = Date.now();

    this.hideTimeoutId = setTimeout(() => {
      this.visible.set(false);
      this.hideTimeoutId = null;

      void this.runActions('autoHide');
    }, delayMs);
  }

  private clearAutoHide(): void {
    if (this.hideTimeoutId === null) {
      return;
    }

    clearTimeout(this.hideTimeoutId);

    this.hideTimeoutId = null;
  }

  private resolveAutoHideDelayMs(): number {
    const timeoutMs = Number(this.model()?.autoHideMs);

    if (Number.isFinite(timeoutMs) && timeoutMs >= 0) {
      return Math.floor(timeoutMs);
    }

    return 7000;
  }

  private async runActions(action: string): Promise<void> {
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

    await this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      'click',

      runtimeContext,
    );
  }

  private resolveVariant(): 'error' | 'warning' | 'info' | 'success' {
    const variant = String(this.model()?.variant ?? 'info')
      .trim()

      .toLowerCase();

    if (variant === 'error' || variant === 'danger' || variant === 'risk') {
      return 'error';
    }

    if (variant === 'warning' || variant === 'warn') {
      return 'warning';
    }

    if (variant === 'success' || variant === 'ok') {
      return 'success';
    }

    if (variant === 'info' || variant === 'neutral') {
      return 'info';
    }

    return 'info';
  }

  private resolvePosition():
    | 'top-left'
    | 'top-center'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'bottom-right' {
    const position = String(this.model()?.position ?? 'top-right')
      .trim()

      .toLowerCase();

    if (
      position === 'top-left' ||
      position === 'top-center' ||
      position === 'top-right' ||
      position === 'bottom-left' ||
      position === 'bottom-center' ||
      position === 'bottom-right'
    ) {
      return position;
    }

    return 'top-right';
  }
}
