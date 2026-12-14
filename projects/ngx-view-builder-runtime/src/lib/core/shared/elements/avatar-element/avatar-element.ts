import { NgStyle } from '@angular/common';
import { Component, computed, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { AvatarModel } from '../../models/elements/avatar.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { ElementActionService } from '../../services/element-action.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'avatar-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgStyle, DynamicTextPipe],

  templateUrl: './avatar-element.html',

  styleUrl: './avatar-element.scss',
})
export class AvatarElement {
  model = input.required<AvatarModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-avatar', 'avatar');

  previewOpen = signal<boolean>(false);

  previewSrc = signal<string>('');

  private elementActionService = inject(ElementActionService);

  avatarStyle = computed<Record<string, string>>(() => {
    const sizeRaw = Number(this.model()?.size);

    const size = Number.isFinite(sizeRaw) && sizeRaw > 0 ? Math.floor(sizeRaw) : 48;

    const shape = String(this.model()?.shape ?? 'circle')
      .trim()

      .toLowerCase();

    return {
      width: `${size}px`,

      height: `${size}px`,

      'border-radius': shape === 'square' ? '10px' : '999px',

      'background-color': String(this.model()?.backgroundColor ?? '#dfe6ff').trim() || '#dfe6ff',

      color: String(this.model()?.textColor ?? '#1b2d6b').trim() || '#1b2d6b',

      border: this.model().showBorder ? '1px solid var(--nvb-color-neutral-300)' : 'none',
    };
  });

  initials = computed(() => {
    const value = String(this.model()?.nameText ?? '').trim();

    if (!value) {
      return 'U';
    }

    const parts = value

      .split(/\s+/)

      .map((part) => part.trim())

      .filter((part) => part.length > 0);

    if (!parts.length) {
      return 'U';
    }

    return parts

      .slice(0, 2)

      .map((part) => part[0].toUpperCase())

      .join('');
  });

  onAvatarClick(src: string, event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    const runtimeContext: Record<string, unknown> = {
      value: src || this.initials(),

      item: null,

      row: null,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = runtimeContext['value'];
    }

    void this.elementActionService.runActions(
      this.model(),

      this.model().events ?? [],

      'click',

      runtimeContext,
    );

    if (!this.model().showPreview || !src) {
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
}
