import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

interface IDropdownCoordinatorEventPayload {
  id?: string | null;
}
const DROPDOWN_OPEN_EVENT = 'nvb:dropdown-open';
const DROPDOWN_CLOSE_EVENT = 'nvb:dropdown-close';

@Injectable({
  providedIn: 'root',
})
export class DropdownCoordinatorService {
  private activeDropdownIdSubject = new BehaviorSubject<string | null>(null);

  private onWindowOpen = (event: Event): void => {
    const customEvent = event as CustomEvent<IDropdownCoordinatorEventPayload>;
    const normalizedId = this.normalizeId(String(customEvent?.detail?.id ?? ''));
    if (!normalizedId) {
      return;
    }
    this.activeDropdownIdSubject.next(normalizedId);
  };

  private onWindowClose = (event: Event): void => {
    const customEvent = event as CustomEvent<IDropdownCoordinatorEventPayload>;
    const normalizedId = this.normalizeId(String(customEvent?.detail?.id ?? ''));
    if (!normalizedId) {
      if (this.activeDropdownIdSubject.value !== null) {
        this.activeDropdownIdSubject.next(null);
      }
      return;
    }
    if (this.activeDropdownIdSubject.value === normalizedId) {
      this.activeDropdownIdSubject.next(null);
    }
  };

  readonly activeDropdownId$ = this.activeDropdownIdSubject.asObservable();

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }
    window.addEventListener(DROPDOWN_OPEN_EVENT, this.onWindowOpen as EventListener);
    window.addEventListener(DROPDOWN_CLOSE_EVENT, this.onWindowClose as EventListener);
  }

  requestOpen(dropdownId: string): void {
    const normalizedId = this.normalizeId(dropdownId);
    if (!normalizedId || this.activeDropdownIdSubject.value === normalizedId) {
      return;
    }
    this.activeDropdownIdSubject.next(normalizedId);
    this.dispatchWindowEvent(DROPDOWN_OPEN_EVENT, { id: normalizedId });
  }

  requestClose(dropdownId?: string | null): void {
    const normalizedId = this.normalizeId(dropdownId ?? '');
    if (!normalizedId) {
      if (this.activeDropdownIdSubject.value !== null) {
        this.activeDropdownIdSubject.next(null);
      }
      this.dispatchWindowEvent(DROPDOWN_CLOSE_EVENT, { id: null });
      return;
    }
    if (this.activeDropdownIdSubject.value === normalizedId) {
      this.activeDropdownIdSubject.next(null);
    }
    this.dispatchWindowEvent(DROPDOWN_CLOSE_EVENT, { id: normalizedId });
  }

  isActive(dropdownId: string): boolean {
    const normalizedId = this.normalizeId(dropdownId);
    if (!normalizedId) {
      return false;
    }
    return this.activeDropdownIdSubject.value === normalizedId;
  }

  private normalizeId(dropdownId: string): string {
    return String(dropdownId ?? '').trim();
  }

  private dispatchWindowEvent(eventName: string, detail: IDropdownCoordinatorEventPayload): void {
    if (typeof window === 'undefined') {
      return;
    }
    window.dispatchEvent(new CustomEvent<IDropdownCoordinatorEventPayload>(eventName, { detail }));
  }
}
