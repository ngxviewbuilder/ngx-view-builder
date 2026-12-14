import { DOCUMENT } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  OnDestroy,
  Renderer2,
  ChangeDetectionStrategy,
} from '@angular/core';

@Component({
  selector: 'nvb-style-outlet',
  templateUrl: './nvb-style-outlet.html',
  styleUrl: './nvb-style-outlet.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    style: 'display:none',
  },
})
export class NvbStyleOutlet implements AfterViewInit, OnDestroy {
  private static styleRegistry = new WeakMap<
    Node,
    Map<string, { element: HTMLStyleElement; refs: number }>
  >();

  cssText = input<string>('');
  renderInPlace = input<boolean>(false);
  styleKey = input<string>('');

  private readonly documentRef = inject(DOCUMENT);
  private readonly hostElement = inject(ElementRef<HTMLElement>);
  private readonly renderer = inject(Renderer2);
  private styleElement: HTMLStyleElement | null = null;
  private activeRegistryTarget: Node | null = null;
  private activeRegistryKey = '';

  constructor() {
    effect(() => {
      this.applyCssText(this.cssText());
    });
  }

  ngAfterViewInit(): void {
    this.applyCssText(this.cssText());
  }

  ngOnDestroy(): void {
    this.detachStyleElement();
  }

  private applyCssText(value: string): void {
    const cssText = String(value ?? '').trim();
    const target = this.resolveTarget();
    const normalizedStyleKey = String(this.styleKey() ?? '').trim();
    if (!target || !cssText) {
      this.detachStyleElement();
      return;
    }
    if (normalizedStyleKey) {
      this.bindRegistryStyleElement(target, normalizedStyleKey);
    } else {
      this.bindOwnedStyleElement(target);
    }
    if (!this.styleElement) {
      return;
    }
    this.styleElement.textContent = cssText;
  }

  private bindOwnedStyleElement(target: ShadowRoot | HTMLElement): void {
    if (this.activeRegistryTarget && this.activeRegistryKey) {
      this.detachStyleElement();
    }
    if (!this.styleElement) {
      this.styleElement = this.renderer.createElement('style') as HTMLStyleElement;
      this.styleElement.setAttribute('data-nvb-style-outlet', 'true');
    }
    if (this.styleElement.parentNode !== target) {
      target.appendChild(this.styleElement);
    }
  }

  private bindRegistryStyleElement(target: ShadowRoot | HTMLElement, styleKey: string): void {
    if (
      this.activeRegistryTarget === target &&
      this.activeRegistryKey === styleKey &&
      this.styleElement
    ) {
      if (this.styleElement.parentNode !== target) {
        target.appendChild(this.styleElement);
      }
      return;
    }
    this.detachStyleElement();
    const entry = this.acquireRegistryEntry(target, styleKey);
    this.styleElement = entry.element;
    this.activeRegistryTarget = target;
    this.activeRegistryKey = styleKey;
    if (this.styleElement.parentNode !== target) {
      target.appendChild(this.styleElement);
    }
  }

  private acquireRegistryEntry(
    target: ShadowRoot | HTMLElement,
    styleKey: string,
  ): { element: HTMLStyleElement; refs: number } {
    let targetRegistry = NvbStyleOutlet.styleRegistry.get(target);
    if (!targetRegistry) {
      targetRegistry = new Map<string, { element: HTMLStyleElement; refs: number }>();
      NvbStyleOutlet.styleRegistry.set(target, targetRegistry);
    }
    const existingEntry = targetRegistry.get(styleKey);
    if (existingEntry) {
      existingEntry.refs += 1;
      return existingEntry;
    }
    const nextStyleElement = this.renderer.createElement('style') as HTMLStyleElement;
    nextStyleElement.setAttribute('data-nvb-style-outlet', 'true');
    nextStyleElement.setAttribute('data-nvb-style-key', styleKey);
    const nextEntry = {
      element: nextStyleElement,
      refs: 1,
    };
    targetRegistry.set(styleKey, nextEntry);
    return nextEntry;
  }

  private detachStyleElement(): void {
    if (this.activeRegistryTarget && this.activeRegistryKey) {
      const targetRegistry = NvbStyleOutlet.styleRegistry.get(this.activeRegistryTarget);
      const entry = targetRegistry?.get(this.activeRegistryKey);
      if (entry) {
        entry.refs -= 1;
        if (entry.refs <= 0) {
          entry.element.remove();
          targetRegistry?.delete(this.activeRegistryKey);
        }
      }
      if (targetRegistry && targetRegistry.size === 0) {
        NvbStyleOutlet.styleRegistry.delete(this.activeRegistryTarget);
      }
      this.activeRegistryTarget = null;
      this.activeRegistryKey = '';
      this.styleElement = null;
      return;
    }
    this.styleElement?.remove();
    this.styleElement = null;
  }

  private resolveTarget(): ShadowRoot | HTMLElement | null {
    const host = this.hostElement.nativeElement;
    const rootNode = host?.getRootNode?.();
    if (rootNode instanceof ShadowRoot) {
      return rootNode;
    }
    if (this.renderInPlace()) {
      return host?.parentElement ?? host ?? null;
    }
    return this.documentRef.head ?? null;
  }
}
