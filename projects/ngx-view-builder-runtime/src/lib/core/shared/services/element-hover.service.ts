import { Injectable, signal } from '@angular/core';
import { buildFocusKey } from '../utils/focus-key';

@Injectable({
  providedIn: 'root',
})
export class ElementHoverService {
  readonly hoveredElementKey = signal<string | null>(null);

  setHover(target: unknown): void {
    const key = this.resolveKey(target);
    if (this.hoveredElementKey() === key) {
      return;
    }
    this.hoveredElementKey.set(key);
  }

  clearHover(target: unknown): void {
    const key = this.resolveKey(target);
    if (!key || this.hoveredElementKey() !== key) {
      return;
    }
    this.hoveredElementKey.set(null);
  }

  private resolveKey(target: unknown): string | null {
    const key = buildFocusKey(target);
    return key ? key : null;
  }
}
