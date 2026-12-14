import { inject, Injectable } from '@angular/core';
import { IconSvgService } from './icon-svg.service';

const GENERATED_LABEL_ATTR = 'data-nvb-generated-label';

@Injectable({
  providedIn: 'root',
})
export class DomInstrumentationService {
  private iconSvgService = inject(IconSvgService);

  instrument(root: HTMLElement | ShadowRoot): void {
    this.instrumentInteractiveElements(root);
    this.ensureUniqueDataTestIds(root);
    this.instrumentImages(root);
    this.instrumentInputs(root);
    this.iconSvgService.applyLegacyMaterialIcons(root);
    this.iconSvgService.applyIconSlots(root);
  }

  private instrumentInteractiveElements(root: HTMLElement | ShadowRoot): void {
    const selector =
      'button, a[href], input:not([type="hidden"]), select, option, textarea, [role="button"], [tabindex]';
    const nodes = root.querySelectorAll<HTMLElement>(selector);
    const usedIds = new Set<string>();
    nodes.forEach((node, index) => {
      // A helper hidden from assistive tech (the native select behind a custom dropdown,
      // its options) is not something a test or a screen reader should ever reach.
      if (node.closest('[aria-hidden="true"]')) {
        return;
      }
      const existingId = String(node.id ?? '').trim();
      let resolvedId = existingId;
      if (!resolvedId || usedIds.has(resolvedId)) {
        const oldId = resolvedId;
        resolvedId = this.buildDomId(node, index, usedIds);
        node.id = resolvedId;
        if (oldId && oldId !== resolvedId) {
          this.rebindLabelFor(node, oldId, resolvedId);
        }
      }
      usedIds.add(resolvedId);
      if (node.getAttribute('data-nvb-dom-id') !== resolvedId) {
        node.setAttribute('data-nvb-dom-id', resolvedId);
      }
      if (!node.getAttribute('data-testid')) {
        node.setAttribute('data-testid', this.buildTestId(node, index));
      }
      // A label this service generated is worked out again on every pass: the row a
      // control sits in changes when a row above it is deleted, and a label fixed at
      // first render kept naming the old row.
      const generated = node.hasAttribute(GENERATED_LABEL_ATTR);
      if (
        (generated || !node.getAttribute('aria-label')) &&
        !node.getAttribute('aria-labelledby') &&
        this.needsAccessibleName(node)
      ) {
        if (generated) {
          node.removeAttribute('aria-label');
        }
        const label = this.resolveAriaLabel(node);
        if (label) {
          node.setAttribute('aria-label', label);
          node.setAttribute(GENERATED_LABEL_ATTR, '');
        } else {
          node.removeAttribute(GENERATED_LABEL_ATTR);
        }
      }
    });
  }

  private ensureUniqueDataTestIds(root: HTMLElement | ShadowRoot): void {
    const nodes = root.querySelectorAll<HTMLElement>('[data-testid]');
    const usedTestIds = new Set<string>();
    nodes.forEach((node, index) => {
      const rawId = String(node.getAttribute('data-testid') ?? '').trim();
      if (!rawId) {
        return;
      }
      let resolvedId = rawId;
      if (usedTestIds.has(resolvedId)) {
        const baseId = this.slugify(rawId) || `node-${index + 1}`;
        resolvedId = baseId;
        let suffix = 2;
        while (usedTestIds.has(resolvedId)) {
          resolvedId = `${baseId}-${suffix}`;
          suffix++;
        }
      }
      usedTestIds.add(resolvedId);
      if (resolvedId !== rawId) {
        node.setAttribute('data-testid', resolvedId);
      }
    });
  }

  private instrumentImages(root: HTMLElement | ShadowRoot): void {
    const images = root.querySelectorAll<HTMLImageElement>('img');
    images.forEach((image) => {
      if (!image.getAttribute('alt')) {
        image.setAttribute('alt', '');
      }
    });
  }

  private instrumentInputs(root: HTMLElement | ShadowRoot): void {
    const inputs = root.querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >('input, textarea, select');
    inputs.forEach((input) => {
      if (!input.getAttribute('autocomplete')) {
        input.setAttribute('autocomplete', 'off');
      }
    });
  }

  /**
   * Only a control that has no name of its own gets a generated aria-label. An aria-label
   * replaces the name a screen reader would read, so text inside a button, a <label> tied
   * to an input or a hidden helper element must be left alone, and a container that only
   * takes programmatic focus (tabindex="-1") is not a control at all.
   */
  private needsAccessibleName(node: HTMLElement): boolean {
    if (node.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    const tag = node.tagName.toLowerCase();
    const nativeControl = ['button', 'a', 'input', 'select', 'textarea', 'option'].includes(tag);
    if (!nativeControl && !node.getAttribute('role') && node.getAttribute('tabindex') === '-1') {
      return false;
    }
    if (tag === 'option') {
      return false;
    }
    const labels = (node as HTMLInputElement).labels;
    if (labels && labels.length > 0) {
      return false;
    }
    if ((tag === 'button' || tag === 'a' || node.getAttribute('role')) && this.readableText(node)) {
      return false;
    }
    return true;
  }

  /** Text a screen reader would read from the node: aria-hidden parts left out. */
  private readableText(node: HTMLElement): string {
    return Array.from(node.childNodes)
      .filter((child) => !(child instanceof HTMLElement && child.getAttribute('aria-hidden') === 'true'))
      .map((child) => child.textContent ?? '')
      .join('')
      .trim();
  }

  private resolveAriaLabel(node: HTMLElement): string | null {
    const explicit = node.getAttribute('title');
    if (explicit && explicit.trim()) {
      return explicit.trim();
    }
    const textContent = this.readableText(node);
    if (textContent) {
      return textContent;
    }
    // A host can name the field a control belongs to with data-nvb-label on a wrapper,
    // e.g. the builder's property rows; that reads far better than a placeholder.
    const contextLabel = node.closest('[data-nvb-label]')?.getAttribute('data-nvb-label')?.trim();
    if (contextLabel) {
      return contextLabel;
    }
    if (node instanceof HTMLInputElement) {
      const placeholder = node.getAttribute('placeholder');
      if (placeholder && placeholder.trim()) {
        return placeholder.trim();
      }
      if (node.name) {
        return node.name;
      }
    }
    const testId = String(node.getAttribute('data-testid') ?? '').trim();
    if (testId) {
      return this.toReadableLabel(testId);
    }
    const id = node.id || node.getAttribute('name');
    if (id && id.trim()) {
      return id.trim();
    }
    return null;
  }

  private buildTestId(node: HTMLElement, index: number): string {
    const tag = node.tagName.toLowerCase();
    const contextElementName = this.resolveContextElementName(node);
    const roleToken = this.resolveRoleToken(node);
    const identityToken = this.resolveIdentityToken(node, index);
    const base = [contextElementName, roleToken || tag, identityToken]
      .filter((part) => String(part ?? '').trim().length > 0)
      .join('-');
    const slug = this.slugify(base);
    if (!slug) {
      return `nvb-${tag}-${index + 1}`;
    }
    return `nvb-${slug}`;
  }

  private buildDomId(node: HTMLElement, index: number, usedIds: Set<string>): string {
    const baseCandidate =
      node.getAttribute('data-testid') ||
      node.getAttribute('name') ||
      node.id ||
      `${node.tagName.toLowerCase()}-${index + 1}`;
    const base = `nvb-node-${this.slugify(baseCandidate || 'node') || index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix++;
    }
    return candidate;
  }

  private rebindLabelFor(node: HTMLElement, oldId: string, newId: string): void {
    const escapedOldId = this.escapeSelector(oldId);
    const localLabel = node.parentElement?.querySelector(`label[for="${escapedOldId}"]`);
    if (localLabel) {
      localLabel.setAttribute('for', newId);
      return;
    }
    const root = node.getRootNode() as ParentNode;
    const labels = root.querySelectorAll?.(`label[for="${escapedOldId}"]`);
    if (labels && labels.length === 1) {
      labels[0].setAttribute('for', newId);
    }
  }

  private escapeSelector(value: string): string {
    return value.replace(/["\\]/g, '\\$&');
  }

  private slugify(value: string): string {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '')
      .slice(0, 50);
  }

  private toReadableLabel(value: string): string {
    return String(value ?? '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private resolveContextElementName(node: HTMLElement): string {
    const host = node.closest('[data-nvb-element-name]');
    const contextName = String(host?.getAttribute('data-nvb-element-name') ?? '').trim();
    return contextName ? this.slugify(contextName) : '';
  }

  private resolveRoleToken(node: HTMLElement): string {
    if (node instanceof HTMLInputElement) {
      const inputType = String(node.type ?? 'input')
        .trim()
        .toLowerCase();
      return inputType ? `input-${inputType}` : 'input';
    }
    const role = String(node.getAttribute('role') ?? '')
      .trim()
      .toLowerCase();
    if (role) {
      return role;
    }
    return node.tagName.toLowerCase();
  }

  private resolveIdentityToken(node: HTMLElement, index: number): string {
    const id = String(node.id ?? '').trim();
    if (id) {
      return this.slugify(id);
    }
    const name = String(node.getAttribute('name') ?? '').trim();
    if (name) {
      return this.slugify(name);
    }
    const valueAttr = String(node.getAttribute('value') ?? '').trim();
    if (valueAttr) {
      return this.slugify(valueAttr);
    }
    const dataValue = String(node.getAttribute('data-value') ?? '').trim();
    if (dataValue) {
      return this.slugify(dataValue);
    }
    const placeholder = String(node.getAttribute('placeholder') ?? '').trim();
    if (placeholder) {
      return this.slugify(placeholder);
    }
    const text = String(node.textContent ?? '').trim();
    if (text) {
      return this.slugify(text);
    }
    return String(index + 1);
  }
}
