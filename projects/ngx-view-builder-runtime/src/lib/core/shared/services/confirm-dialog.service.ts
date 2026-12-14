import { Injectable, signal } from '@angular/core';

export interface IConfirmDialogOptions {
  title?: string;

  message?: string;

  confirmLabel?: string;

  cancelLabel?: string;
}

export interface IConfirmDialogState extends IConfirmDialogOptions {
  isVisible: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class ConfirmDialogService {
  state = signal<IConfirmDialogState | null>(null);

  private resolveFn: ((result: boolean) => void) | null = null;

  open(options: IConfirmDialogOptions): Promise<boolean> {
    this.close(false);
    const nextState: IConfirmDialogState = {
      isVisible: true,
      title: String(options?.title ?? '').trim(),
      message: String(options?.message ?? '').trim(),
      confirmLabel: String(options?.confirmLabel ?? '').trim(),
      cancelLabel: String(options?.cancelLabel ?? '').trim(),
    };
    this.state.set(nextState);
    return new Promise<boolean>((resolve) => {
      this.resolveFn = resolve;
    });
  }

  confirm(): void {
    this.close(true);
  }

  cancel(): void {
    this.close(false);
  }

  close(result: boolean): void {
    const resolve = this.resolveFn;
    this.resolveFn = null;
    this.state.set(null);
    resolve?.(result);
  }
}
