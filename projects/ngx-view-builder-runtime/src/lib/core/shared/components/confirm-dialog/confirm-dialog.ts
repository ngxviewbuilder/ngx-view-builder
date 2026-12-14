import {
  Component,
  effect,
  ElementRef,
  HostListener,
  inject,
  OnDestroy,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { ConfirmDialogService, IConfirmDialogState } from '../../services/confirm-dialog.service';
import { promoteToTopLayer } from '../../utils/top-layer';

@Component({
  selector: 'confirm-dialog',
  imports: [UiTranslatePipe],
  templateUrl: './confirm-dialog.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './confirm-dialog.scss',
})
export class ConfirmDialog implements OnDestroy {
  private confirmDialogService = inject(ConfirmDialogService);

  private readonly closeAnimationDurationMs = 160;

  private closeTimeoutId: ReturnType<typeof setTimeout> | null = null;

  private cachedState = signal<IConfirmDialogState | null>(null);

  isClosing = signal<boolean>(false);

  state = this.cachedState.asReadonly();

  private readonly backdropRef = viewChild<ElementRef<HTMLElement>>('confirmBackdrop');

  /**
   * A confirmation always has to sit above whatever asked for it, including a dialog-mode
   * page that is itself in the top layer, so it is promoted the same way. Promoting it later
   * than the dialog is what puts it on top.
   */
  private readonly topLayerEffect = effect(() => {
    promoteToTopLayer(this.backdropRef()?.nativeElement);
  });

  constructor() {
    effect(() => {
      const next = this.confirmDialogService.state();
      if (next?.isVisible) {
        if (this.closeTimeoutId !== null) {
          clearTimeout(this.closeTimeoutId);
          this.closeTimeoutId = null;
        }
        this.cachedState.set(next);
        this.isClosing.set(false);
        return;
      }
      if (!this.cachedState()) {
        return;
      }
      this.isClosing.set(true);
      this.closeTimeoutId = setTimeout(() => {
        this.cachedState.set(null);
        this.isClosing.set(false);
        this.closeTimeoutId = null;
      }, this.closeAnimationDurationMs);
    });
  }

  ngOnDestroy(): void {
    if (this.closeTimeoutId !== null) {
      clearTimeout(this.closeTimeoutId);
      this.closeTimeoutId = null;
    }
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (!this.state()?.isVisible) {
      return;
    }
    this.confirmDialogService.cancel();
  }

  onBackdropClick(): void {
    this.confirmDialogService.cancel();
  }

  onCancelClick(): void {
    this.confirmDialogService.cancel();
  }

  onConfirmClick(): void {
    this.confirmDialogService.confirm();
  }
}
