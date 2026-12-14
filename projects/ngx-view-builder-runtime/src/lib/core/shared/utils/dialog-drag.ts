/**
 * Pointer dragging for a dialog that is centred by its flex shell.
 *
 * The offset is kept as a translation on top of that centred position, so the dialog keeps
 * its configured width/max-height and stays centred again whenever the setting is turned
 * off. Both preview shells (builder and runtime) share this controller.
 */
export class DialogDragController {
  private offsetX = 0;

  private offsetY = 0;

  private startX = 0;

  private startY = 0;

  private dragging = false;

  private moveHandler: ((event: PointerEvent) => void) | null = null;

  private upHandler: ((event: PointerEvent) => void) | null = null;

  constructor(private readonly onChange: () => void) {}

  isDragging(): boolean {
    return this.dragging;
  }

  /** `null` while the dialog sits where the shell centred it, so no transform is written. */
  transform(): string | null {
    if (this.offsetX === 0 && this.offsetY === 0) {
      return null;
    }
    return `translate(${this.offsetX}px, ${this.offsetY}px)`;
  }

  reset(): void {
    if (this.offsetX === 0 && this.offsetY === 0) {
      return;
    }
    this.offsetX = 0;
    this.offsetY = 0;
    this.onChange();
  }

  /**
   * Buttons inside the header (close, actions) must keep working, so a press that starts on
   * an interactive control is ignored.
   */
  start(event: PointerEvent): void {
    if (event.button !== 0 || this.dragging) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [contenteditable="true"]')) {
      return;
    }
    event.preventDefault();
    this.dragging = true;
    this.startX = event.clientX - this.offsetX;
    this.startY = event.clientY - this.offsetY;

    this.moveHandler = (moveEvent: PointerEvent) => {
      this.offsetX = moveEvent.clientX - this.startX;
      this.offsetY = moveEvent.clientY - this.startY;
      this.onChange();
    };
    this.upHandler = () => this.stop();

    document.addEventListener('pointermove', this.moveHandler);
    document.addEventListener('pointerup', this.upHandler);
    document.addEventListener('pointercancel', this.upHandler);
    this.onChange();
  }

  stop(): void {
    if (this.moveHandler) {
      document.removeEventListener('pointermove', this.moveHandler);
      this.moveHandler = null;
    }
    if (this.upHandler) {
      document.removeEventListener('pointerup', this.upHandler);
      document.removeEventListener('pointercancel', this.upHandler);
      this.upHandler = null;
    }
    if (!this.dragging) {
      return;
    }
    this.dragging = false;
    this.onChange();
  }
}
