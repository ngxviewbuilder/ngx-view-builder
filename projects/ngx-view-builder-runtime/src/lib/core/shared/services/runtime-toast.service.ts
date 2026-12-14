import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { IconSvgService } from './icon-svg.service';
import { promoteToTopLayer } from '../utils/top-layer';

type ToastPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface IRuntimeToastPayload {
  title?: string;

  message?: string;

  variant?: 'error' | 'warning' | 'info' | 'success';

  position?: ToastPosition;

  autoHide?: boolean;

  autoHideMs?: number;

  showIcon?: boolean;

  icon?: string;
}

@Injectable({
  providedIn: 'root',
})
export class RuntimeToastService {
  private readonly styleId = 'nvb-runtime-toast-style';

  private readonly themeVariableKeys = [
    '--nvb-color-neutral-000',
    '--nvb-color-neutral-300',
    '--nvb-color-neutral-500',
    '--nvb-color-neutral-600',
    '--nvb-color-neutral-700',
    '--nvb-color-primary-500',
    '--nvb-color-primary-700',
    '--nvb-color-success-500',
    '--nvb-color-success-700',
    '--nvb-color-warning-500',
    '--nvb-color-warning-700',
    '--nvb-color-risk-500',
    '--nvb-color-risk-700',
    '--nvb-color-surface-mix-target',
  ] as const;

  private documentRef = inject(DOCUMENT);

  private iconSvgService = inject(IconSvgService);

  private containerMap = new Map<string, HTMLElement>();

  private styleHost: HTMLElement | null = null;

  setStyleHost(host: HTMLElement | ShadowRoot | null): void {
    if (host instanceof HTMLElement) {
      this.styleHost = host;
      return;
    }

    if (typeof ShadowRoot !== 'undefined' && host instanceof ShadowRoot) {
      this.styleHost = host.host instanceof HTMLElement ? host.host : null;
      return;
    }

    this.styleHost = null;
  }

  show(payload: IRuntimeToastPayload): void {
    if (!this.documentRef?.body) {
      return;
    }
    this.ensureStyles();
    const position = this.resolvePosition(payload.position);
    const container = this.ensureContainer(position);
    const toastNode = this.createToastNode({
      ...payload,
      position,
    });
    container.appendChild(toastNode);
    // Re-promoted on every toast so it also lands above dialogs that entered the top layer
    // after the container was created.
    promoteToTopLayer(container);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        toastNode.classList.add('nvb-runtime-toast--visible');
      });
    } else {
      toastNode.classList.add('nvb-runtime-toast--visible');
    }
    const autoHide = payload.autoHide !== false;
    const timeoutMs = Number(payload.autoHideMs);
    const safeTimeoutMs =
      Number.isFinite(timeoutMs) && timeoutMs >= 0 ? Math.floor(timeoutMs) : 7000;
    if (!autoHide) {
      return;
    }
    setTimeout(() => {
      this.removeToastNode(toastNode);
    }, safeTimeoutMs);
  }

  private ensureStyles(): void {
    if (!this.documentRef?.head) {
      return;
    }
    if (this.documentRef.getElementById(this.styleId)) {
      return;
    }
    const style = this.documentRef.createElement('style');
    style.id = this.styleId;
    style.textContent = `
      /* The offsets below are the only insets that may apply: the container is promoted to
         the top layer, and the user-agent styles for a popover would otherwise stretch it
         across the viewport and paint a border and a canvas background over it. */
      .nvb-runtime-toast-container {
        position: fixed;
        inset: auto;
        z-index: 2147483602;
        display: grid;
        gap: 16px;
        width: min(360px, calc(100vw - 32px));
        height: auto;
        max-width: none;
        max-height: none;
        margin: 0;
        border: 0;
        padding: 0;
        color: inherit;
        background: transparent;
        overflow: visible;
        pointer-events: none;
      }
      .nvb-runtime-toast-container--top-left { top: 16px; left: 16px; }
      .nvb-runtime-toast-container--top-center { top: 16px; left: 50%; transform: translateX(-50%); }
      .nvb-runtime-toast-container--top-right { top: 16px; right: 16px; }
      .nvb-runtime-toast-container--bottom-left { bottom: 16px; left: 16px; }
      .nvb-runtime-toast-container--bottom-center { bottom: 16px; left: 50%; transform: translateX(-50%); }
      .nvb-runtime-toast-container--bottom-right { bottom: 16px; right: 16px; }
      .nvb-runtime-toast {
        pointer-events: auto;
        position: relative;
        border-radius: 4px;
        border: 1px solid var(--nvb-color-neutral-300, #d1d5db);
        background: var(--nvb-color-neutral-000, #ffffff);
        color: var(--nvb-color-neutral-700, #1f2937);
        box-shadow: 0 8px 16px rgba(0, 0, 0, 0.14), 0 0 2px rgba(0, 0, 0, 0.12);
        padding: 12px;
        display: grid;
        grid-template-columns: 20px minmax(0, 1fr) 24px;
        gap: 4px 12px;
        align-items: start;
        opacity: 0;
        transform: translateY(8px);
        transition: opacity .18s ease, transform .18s ease;
        overflow: hidden;
      }
      .nvb-runtime-toast--visible {
        opacity: 1;
        transform: translateY(0);
      }
      .nvb-runtime-toast--hidden {
        opacity: 0;
        transform: translateY(8px);
      }
      .nvb-runtime-toast__icon {
        grid-column: 1;
        grid-row: 1 / span 2;
        display: inline-flex;
        width: 20px;
        height: 20px;
        margin-top: 1px;
        align-items: center;
        justify-content: center;
        flex: 0 0 auto;
      }
      .nvb-runtime-toast__icon svg,
      .nvb-runtime-toast__close svg {
        width: 20px;
        height: 20px;
        display: block;
        fill: currentColor;
      }
      .nvb-runtime-toast__content {
        grid-column: 2;
        min-width: 0;
        display: grid;
        gap: 2px;
      }
      .nvb-runtime-toast--no-icon .nvb-runtime-toast__content {
        grid-column: 1 / 3;
      }
      .nvb-runtime-toast__title {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
        line-height: 20px;
        color: var(--nvb-color-neutral-700, #1f2937);
      }
      .nvb-runtime-toast__message {
        margin: 0;
        font-size: 13px;
        line-height: 18px;
        color: var(--nvb-color-neutral-600, #475569);
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }
      .nvb-runtime-toast__close {
        grid-column: 3;
        grid-row: 1;
        width: 24px;
        height: 24px;
        margin: -2px -2px 0 0;
        border-radius: 4px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--nvb-color-neutral-600, #475569);
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: background-color .16s ease, color .16s ease;
      }
      .nvb-runtime-toast__close:hover {
        background: color-mix(in oklab, var(--nvb-color-neutral-300, #d1d5db) 44%, transparent);
        color: var(--nvb-color-neutral-700, #1f2937);
      }
      .nvb-runtime-toast--info {
        color: var(--nvb-color-primary-700, #1d4ed8);
      }
      .nvb-runtime-toast--success {
        color: var(--nvb-color-success-700, #15803d);
      }
      .nvb-runtime-toast--warning {
        color: var(--nvb-color-warning-700, #b45309);
      }
      .nvb-runtime-toast--error {
        color: var(--nvb-color-risk-700, #b91c1c);
      }
    `;
    this.documentRef.head.appendChild(style);
  }

  private ensureContainer(position: ToastPosition): HTMLElement {
    const existing = this.containerMap.get(position);
    if (existing && this.documentRef.body.contains(existing)) {
      this.applyThemeVariables(existing);
      return existing;
    }
    const container = this.documentRef.createElement('section');
    container.className = `nvb-runtime-toast-container nvb-runtime-toast-container--${position}`;
    this.applyThemeVariables(container);
    this.documentRef.body.appendChild(container);
    this.containerMap.set(position, container);
    return container;
  }

  private createToastNode(
    payload: IRuntimeToastPayload & {
      position: ToastPosition;
    },
  ): HTMLElement {
    const variant = this.resolveVariant(payload.variant);
    const node = this.documentRef.createElement('article');
    node.className = `nvb-runtime-toast nvb-runtime-toast--${variant}`;
    node.setAttribute('role', variant === 'info' ? 'status' : 'alert');
    node.setAttribute('aria-live', variant === 'info' ? 'polite' : 'assertive');
    this.applyThemeVariables(node);
    if (payload.showIcon === false) {
      node.classList.add('nvb-runtime-toast--no-icon');
    } else {
      const icon = this.documentRef.createElement('span');
      icon.className = 'nvb-runtime-toast__icon';
      // An action with its icon field left empty passes '', which must fall back like a missing one.
      icon.innerHTML = this.iconSvgService.getSvg(payload.icon?.trim() || this.resolveVariantIcon(variant));
      node.appendChild(icon);
    }
    const content = this.documentRef.createElement('div');
    content.className = 'nvb-runtime-toast__content';
    const title = this.documentRef.createElement('h4');
    title.className = 'nvb-runtime-toast__title';
    title.textContent = String(payload.title ?? '').trim() || this.resolveDefaultTitle(variant);
    content.appendChild(title);
    const messageText = String(payload.message ?? '').trim();
    if (messageText) {
      const message = this.documentRef.createElement('p');
      message.className = 'nvb-runtime-toast__message';
      message.textContent = messageText;
      content.appendChild(message);
    }
    node.appendChild(content);
    const closeButton = this.documentRef.createElement('button');
    closeButton.type = 'button';
    closeButton.className = 'nvb-runtime-toast__close';
    closeButton.setAttribute('aria-label', 'Dismiss');
    closeButton.innerHTML = this.iconSvgService.getSvg('close');
    closeButton.addEventListener('click', () => this.removeToastNode(node));
    node.appendChild(closeButton);
    return node;
  }

  private removeToastNode(node: HTMLElement): void {
    if (!node?.parentElement) {
      return;
    }
    node.classList.add('nvb-runtime-toast--hidden');
    setTimeout(() => {
      node.remove();
    }, 170);
  }

  private resolveVariant(value: unknown): 'error' | 'warning' | 'info' | 'success' {
    const variant = String(value ?? '')
      .trim()
      .toLowerCase();
    if (variant === 'error' || variant === 'risk' || variant === 'danger') {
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

  private resolvePosition(value: unknown): ToastPosition {
    const position = String(value ?? '')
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

  private resolveDefaultTitle(variant: 'error' | 'warning' | 'info' | 'success'): string {
    switch (variant) {
      case 'success':
        return 'Success';
      case 'warning':
        return 'Warning';
      case 'error':
        return 'Error';
      default:
        return 'Info';
    }
  }

  private resolveVariantIcon(variant: 'error' | 'warning' | 'info' | 'success'): string {
    switch (variant) {
      case 'success':
        return 'check';
      case 'warning':
        return 'notification_important';
      case 'error':
        return 'error';
      default:
        return 'info';
    }
  }

  private applyThemeVariables(target: HTMLElement): void {
    const host = this.styleHost;

    if (!host || !target) {
      return;
    }

    const computedStyle = getComputedStyle(host);

    this.themeVariableKeys.forEach((variableName) => {
      const value = computedStyle.getPropertyValue(variableName).trim();

      if (!value) {
        return;
      }

      target.style.setProperty(variableName, value);
    });
  }
}
