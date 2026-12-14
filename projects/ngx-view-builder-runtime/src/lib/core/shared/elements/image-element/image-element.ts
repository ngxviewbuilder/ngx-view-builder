import { NgStyle } from '@angular/common';
import { Component, computed, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { ImageModel } from '../../models/elements/image.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { MarkupSecurityService } from '../../services/markup-security.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'image-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgStyle, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './image-element.html',
  styleUrl: './image-element.scss',
})
export class ImageElement {
  model = input.required<ImageModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-image', 'image');

  private markupSecurityService = inject(MarkupSecurityService);

  previewOpen = signal<boolean>(false);
  previewSrc = signal<string>('');

  resolveSafeLinkUrl(raw: string | null | undefined): string | null {
    const normalized = String(raw ?? '').trim();
    if (!normalized) {
      return null;
    }
    return this.markupSecurityService.sanitizeNavigationUrl(normalized);
  }

  private get resolvedLinkUrl(): string | null {
    const raw = String(this.model().linkUrl ?? '').trim();
    if (!raw) {
      return null;
    }
    return this.markupSecurityService.sanitizeNavigationUrl(raw);
  }

  imageFrameStyle = computed<Record<string, string>>(() => {
    const height = this.resolveHeight();
    const aspectRatio = this.resolveAspectRatio();
    const radius = this.normalizeSize(this.model()?.radius, '8px');
    return {
      ...(height ? { height } : {}),
      ...(aspectRatio ? { 'aspect-ratio': aspectRatio } : {}),
      'border-radius': radius,
      ...(this.model()?.borderless ? { border: '0' } : {}),
      ...(this.model()?.shadow ? { 'box-shadow': '0 12px 28px rgba(15, 23, 42, 0.14)' } : {}),
      ...(String(this.model()?.backgroundColor ?? '').trim()
        ? { background: String(this.model()?.backgroundColor ?? '').trim() }
        : {}),
    };
  });

  onImageClick(src: string, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.model().showPreview || !src || this.resolvedLinkUrl) {
      return;
    }
    this.previewSrc.set(src);
    this.previewOpen.set(true);
  }

  closePreview(event?: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
    this.previewOpen.set(false);
    this.previewSrc.set('');
  }

  resolveFit(): 'cover' | 'contain' | 'fill' | 'none' {
    const fit = String(this.model()?.fit ?? 'cover')
      .trim()
      .toLowerCase();
    if (fit === 'contain' || fit === 'fill' || fit === 'none') {
      return fit;
    }
    return 'cover';
  }

  resolveObjectPosition(): string {
    const normalized = String(this.model()?.objectPosition ?? '').trim();
    return normalized || 'center center';
  }

  resolveCaptionAlign(): 'left' | 'center' | 'right' {
    const align = String(this.model()?.captionAlign ?? 'left')
      .trim()
      .toLowerCase();
    if (align === 'center' || align === 'right') {
      return align;
    }
    return 'left';
  }

  private resolveHeight(): string | null {
    const aspectRatio = this.resolveAspectRatio();
    if (aspectRatio) {
      return null;
    }
    return this.normalizeSize(this.model()?.imageHeight, '220px');
  }

  private resolveAspectRatio(): string | null {
    const normalized = String(this.model()?.aspectRatio ?? 'auto').trim();
    if (!normalized || normalized.toLowerCase() === 'auto') {
      return null;
    }
    return normalized;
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
