import { Injectable, signal } from '@angular/core';

/**
 * Remembers, for a moment, the elements just placed on the builder canvas (dropped from the
 * library or moved), so their column can show where they landed. A large form shifts
 * enough on a drop that the new element is otherwise easy to lose.
 */
@Injectable({
  providedIn: 'root',
})
export class ElementPlacementService {
  /** Long enough for the entrance and the fading ring. */
  private static readonly HIGHLIGHT_MS = 700;

  private readonly placedSignal = signal<ReadonlySet<string>>(new Set());

  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  isPlaced(name: string | null | undefined): boolean {
    const key = String(name ?? '');
    return !!key && this.placedSignal().has(key);
  }

  mark(name: string | null | undefined): void {
    const key = String(name ?? '').trim();
    if (!key) {
      return;
    }
    clearTimeout(this.timers.get(key));
    this.placedSignal.set(new Set([...this.placedSignal(), key]));
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key);
        const next = new Set(this.placedSignal());
        next.delete(key);
        this.placedSignal.set(next);
      }, ElementPlacementService.HIGHLIGHT_MS),
    );
  }
}
