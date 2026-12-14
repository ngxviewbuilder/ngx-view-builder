import { Injectable, inject, signal } from '@angular/core';
import { EventService } from './event.service';

type DragScrollDirection = 'up' | 'down' | null;

@Injectable({
  providedIn: 'root',
})
export class DragAutoScrollService {
  private readonly maxScrollStepPx = 22;

  private eventService = inject(EventService);

  private containerElement: HTMLElement | null = null;

  private animationFrameId: number | null = null;

  isDragging = signal<boolean>(false);

  activeDirection = signal<DragScrollDirection>(null);

  canScrollUp = signal<boolean>(false);

  canScrollDown = signal<boolean>(false);

  constructor() {
    this.eventService.onDragStart.add(() => {
      this.startDragging();
    });
    this.eventService.onDragEnd.add(() => {
      this.stopDragging();
    });
    this.eventService.onDrop.add(() => {
      this.stopDragging();
    });
  }

  registerContainer(container: HTMLElement | null): void {
    this.containerElement = container;
    this.updateScrollAvailability();
  }

  unregisterContainer(container?: HTMLElement | null): void {
    if (!container || this.containerElement === container) {
      this.containerElement = null;
      this.stopDragging();
    }
  }

  onContainerDragOver(event: DragEvent): void {
    if (!this.isDragging()) {
      return;
    }
    event.preventDefault();
    this.updateScrollAvailability();
  }

  onContainerDragLeave(event: DragEvent): void {
    if (!this.isDragging()) {
      return;
    }
    const relatedTarget = event.relatedTarget as Node | null;
    if (relatedTarget && this.containerElement?.contains(relatedTarget)) {
      return;
    }
    this.activeDirection.set(null);
  }

  onContainerDrop(): void {
    this.activeDirection.set(null);
  }

  onControlDragOver(direction: DragScrollDirection, event: DragEvent): void {
    if (!this.isDragging() || !direction) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.updateScrollAvailability();
    this.activeDirection.set(direction);
  }

  onControlDragLeave(direction: DragScrollDirection, event: DragEvent): void {
    if (!this.isDragging()) {
      return;
    }
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.activeDirection() === direction) {
      this.activeDirection.set(null);
    }
  }

  private startDragging(): void {
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }
    if (this.isDragging()) {
      return;
    }
    this.isDragging.set(true);
    this.activeDirection.set(null);
    this.startAnimationLoop();
  }

  private stopDragging(): void {
    this.isDragging.set(false);
    this.activeDirection.set(null);
    this.stopAnimationLoop();
    this.updateScrollAvailability();
  }

  private startAnimationLoop(): void {
    if (this.animationFrameId !== null || typeof window === 'undefined') {
      return;
    }
    const loop = () => {
      this.runAutoScrollStep();
      if (!this.isDragging()) {
        this.animationFrameId = null;
        return;
      }
      this.animationFrameId = window.requestAnimationFrame(loop);
    };
    this.animationFrameId = window.requestAnimationFrame(loop);
  }

  private stopAnimationLoop(): void {
    if (this.animationFrameId === null || typeof window === 'undefined') {
      return;
    }
    window.cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = null;
  }

  private runAutoScrollStep(): void {
    const container = this.containerElement;
    if (!container) {
      this.activeDirection.set(null);
      return;
    }
    this.updateScrollAvailability();
    if (!this.isDragging()) {
      this.activeDirection.set(null);
      return;
    }
    const direction = this.activeDirection();
    if (!direction) {
      this.activeDirection.set(null);
      return;
    }
    if (
      (direction === 'up' && !this.canScrollUp()) ||
      (direction === 'down' && !this.canScrollDown())
    ) {
      this.activeDirection.set(null);
      return;
    }
    container.scrollTop += direction === 'up' ? -this.maxScrollStepPx : this.maxScrollStepPx;
    this.updateScrollAvailability();
  }

  private updateScrollAvailability(): void {
    const container = this.containerElement;
    if (!container) {
      this.canScrollUp.set(false);
      this.canScrollDown.set(false);
      return;
    }
    const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
    this.canScrollUp.set(container.scrollTop > 0);
    this.canScrollDown.set(container.scrollTop < maxScrollTop);
  }
}
