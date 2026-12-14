import { Injectable, inject, signal } from '@angular/core';
import { EventService } from './event.service';
import { ElementsService } from './elements.service';
import { UiTranslationService } from './ui-translation.service';
import { buildFocusKey } from '../utils/focus-key';

/**
 * What a drag is about to do, for the builder's drop preview: the name of the thing being
 * dragged (shown on the insertion line) and the container it would land in (outlined, with
 * an "Into: Personal details" tag). Rows and columns report where the pointer is; the
 * container's own box reads the target back.
 */
@Injectable({
  providedIn: 'root',
})
export class DropIndicatorService {
  private eventService = inject(EventService);
  private elementsService = inject(ElementsService);
  private uiTranslationService = inject(UiTranslationService);

  readonly draggedLabel = signal<string>('');

  /** Focus key of the container the drop would go into; null for the page itself. */
  readonly targetKey = signal<string | null>(null);

  private owner: unknown = null;

  private clearTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.eventService.onDragStart.add((event: { payload?: unknown }) => {
      this.draggedLabel.set(this.resolveLabel(event?.payload));
    });
    const reset = (): void => {
      this.cancelClear();
      this.draggedLabel.set('');
      this.owner = null;
      this.targetKey.set(null);
    };
    this.eventService.onDragEnd.add(reset);
    this.eventService.onDrop.add(reset);
  }

  setTarget(owner: unknown, container: { type?: unknown } | null | undefined): void {
    this.cancelClear();
    this.owner = owner;
    const isPage = String(container?.type ?? '').trim() === 'page';
    this.targetKey.set(container && !isPage ? buildFocusKey(container) || null : null);
  }

  /**
   * Crossing from one drop zone to the next fires "leave" before the next "over"; clearing
   * at once made the container outline blink. It goes only if no zone claims it shortly.
   */
  clearTarget(owner: unknown): void {
    if (this.owner !== owner) {
      return;
    }
    this.cancelClear();
    this.clearTimer = setTimeout(() => {
      this.clearTimer = null;
      if (this.owner === owner) {
        this.owner = null;
        this.targetKey.set(null);
      }
    }, 120);
  }

  private cancelClear(): void {
    if (this.clearTimer) {
      clearTimeout(this.clearTimer);
      this.clearTimer = null;
    }
  }

  private resolveLabel(payload: unknown): string {
    const record = (payload ?? {}) as Record<string, unknown>;
    const type = String(record['type'] ?? '').trim();
    // An element already on the canvas goes by its own label; a library item by its type.
    if (record['name'] && typeof record['label'] === 'string' && record['label'].trim()) {
      return record['label'].trim();
    }
    if (!type) {
      return '';
    }
    const fallback = String(this.elementsService.getElementByType(type)?.label ?? type);
    return this.uiTranslationService.translate(`element.${type}`, fallback);
  }
}
