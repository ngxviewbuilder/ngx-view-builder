import { Injectable, computed, signal } from '@angular/core';

export type AiBuildRevealState = 'pending' | 'revealing' | null;

export interface IAiBuildRevealProgress {
  done: number;
  total: number;
}

/**
 * Plays an AI batch onto the canvas one element at a time.
 *
 * A batch is committed whole (one draft, one undo step), so without this a form of
 * twenty fields would appear in a single frame after a long wait. Here the new elements
 * start hidden and come in top to bottom, a short beat apart, so the person watches the
 * view being put together. Only the look is staggered: the structure is already final,
 * and a person who clicks away or a reduced motion setting gets everything at once.
 */
@Injectable({
  providedIn: 'root',
})
export class AiBuildRevealService {
  /** Total length of one reveal, whatever the size of the batch. */
  private static readonly TARGET_DURATION_MS = 2600;

  private static readonly MIN_STEP_MS = 70;

  private static readonly MAX_STEP_MS = 180;

  /** How long an element keeps its entrance highlight. */
  private static readonly HIGHLIGHT_MS = 1100;

  private readonly pendingSignal = signal<ReadonlySet<string>>(new Set());

  private readonly revealingSignal = signal<ReadonlySet<string>>(new Set());

  private readonly progressSignal = signal<IAiBuildRevealProgress | null>(null);

  private queue: string[] = [];

  private timer: ReturnType<typeof setTimeout> | null = null;

  private stepMs = AiBuildRevealService.MAX_STEP_MS;

  /** How far the current reveal has come, or null when nothing plays. */
  readonly progress = this.progressSignal.asReadonly();

  readonly playing = computed(() => this.progressSignal() !== null);

  stateOf(name: string | null | undefined): AiBuildRevealState {
    const key = String(name ?? '');

    if (!key) {
      return null;
    }

    if (this.pendingSignal().has(key)) {
      return 'pending';
    }

    return this.revealingSignal().has(key) ? 'revealing' : null;
  }

  /** Queues the elements a batch added, in reading order. */
  play(names: string[]): void {
    const fresh = names.filter((name) => !!name && !this.pendingSignal().has(name));

    if (fresh.length === 0 || this.prefersReducedMotion()) {
      return;
    }

    this.queue.push(...fresh);
    this.pendingSignal.set(new Set([...this.pendingSignal(), ...fresh]));

    const current = this.progressSignal();

    this.progressSignal.set({
      done: current?.done ?? 0,
      total: (current?.total ?? 0) + fresh.length,
    });

    this.stepMs = Math.min(
      AiBuildRevealService.MAX_STEP_MS,
      Math.max(AiBuildRevealService.MIN_STEP_MS, AiBuildRevealService.TARGET_DURATION_MS / this.queue.length),
    );

    if (!this.timer) {
      this.scheduleNext(0);
    }
  }

  /** Shows everything still waiting at once, e.g. when the person starts editing. */
  finish(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    this.queue = [];
    this.pendingSignal.set(new Set());
    this.progressSignal.set(null);
  }

  private scheduleNext(delayMs: number): void {
    this.timer = setTimeout(() => {
      this.timer = null;
      this.revealNext();
    }, delayMs);
  }

  private revealNext(): void {
    const name = this.queue.shift();

    if (name === undefined) {
      // Kept on screen a moment, so the last element's entrance and the count finish together.
      this.timer = setTimeout(() => {
        this.timer = null;

        if (this.queue.length === 0) {
          this.progressSignal.set(null);
        }
      }, AiBuildRevealService.HIGHLIGHT_MS / 2);

      return;
    }

    const pending = new Set(this.pendingSignal());

    pending.delete(name);
    this.pendingSignal.set(pending);
    this.revealingSignal.set(new Set([...this.revealingSignal(), name]));

    const progress = this.progressSignal();

    if (progress) {
      this.progressSignal.set({ ...progress, done: progress.done + 1 });
    }

    setTimeout(() => {
      const revealing = new Set(this.revealingSignal());

      revealing.delete(name);
      this.revealingSignal.set(revealing);
    }, AiBuildRevealService.HIGHLIGHT_MS);

    this.scheduleNext(this.stepMs);
  }

  private prefersReducedMotion(): boolean {
    try {
      return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  }
}
