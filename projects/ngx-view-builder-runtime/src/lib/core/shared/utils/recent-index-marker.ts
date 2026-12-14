import { Signal, signal } from '@angular/core';

export interface IRecentIndexMarker {
  /** The index marked last, until its moment is over; null otherwise. */
  readonly index: Signal<number | null>;
  mark(index: number): void;
}

/**
 * Remembers one index for a moment: the row a person just added to a table or a panel,
 * so its template can let it fade in. Rows that were already there never animate.
 */
export function createRecentIndexMarker(durationMs = 600): IRecentIndexMarker {
  const index = signal<number | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  return {
    index: index.asReadonly(),
    mark(value: number): void {
      if (timer) {
        clearTimeout(timer);
      }
      index.set(value);
      timer = setTimeout(() => {
        timer = null;
        index.set(null);
      }, durationMs);
    },
  };
}
