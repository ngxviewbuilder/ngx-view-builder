import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { resolveFixedViewport } from '../../utils/fixed-viewport';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { TimePickerModel } from '../../models/elements/time-picker.model';
import { DataService } from '../../services/data.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { LocaleFormatService } from '../../services/locale-format.service';
import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';

import { createElementTestId } from '../../utils/element-test-id';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

@Component({
  selector: 'time-picker-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DynamicTextPipe, UiTranslatePipe, ElementWrapper],
  templateUrl: './time-picker-element.html',
  styleUrl: './time-picker-element.scss',
})
export class TimePickerElement implements OnInit, OnDestroy {
  model = input.required<TimePickerModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-time-picker', 'time-picker');

  isOpen = signal<boolean>(false);

  panelLeft = signal<number>(0);

  panelTop = signal<number | null>(0);

  panelBottom = signal<number | null>(null);

  selectedH24 = signal<number>(0);

  selectedMinute = signal<number>(0);

  hasValue = signal<boolean>(false);

  format = computed<'24h' | '12h'>(() => {
    const configuredFormat = String(this.model()?.format ?? '')
      .trim()
      .toLowerCase();

    if (configuredFormat === '12h') {
      return '12h';
    }

    if (configuredFormat === '24h') {
      return '24h';
    }

    return this.localeUses12HourClock() ? '12h' : '24h';
  });

  selectedH12 = computed<number>(() => {
    const h = this.selectedH24() % 12;
    return h === 0 ? 12 : h;
  });

  ampm = computed<'AM' | 'PM'>(() => (this.selectedH24() < 12 ? 'AM' : 'PM'));

  displayTime = computed<string>(() => {
    if (!this.hasValue()) return '';
    const h = this.selectedH24();
    const m = this.selectedMinute();
    if (this.format() === '12h') {
      return `${this.pad(this.selectedH12())}:${this.pad(m)} ${this.ampm()}`;
    }
    return `${this.pad(h)}:${this.pad(m)}`;
  });

  hourOptions = computed<number[]>(() => {
    if (this.format() === '12h') {
      return [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    }
    return Array.from({ length: 24 }, (_, i) => i);
  });

  minuteOptions = computed<number[]>(() => {
    const raw = Number(this.model()?.minuteStep ?? 1);
    const step = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 1;
    const safe = step <= 30 ? step : 1;
    const result: number[] = [];
    for (let i = 0; i < 60; i += safe) result.push(i);
    return result;
  });

  private readonly injector = inject(Injector);

  private readonly dataService = inject(DataService);

  private readonly elementActionService = inject(ElementActionService);

  private readonly localeFormatService = inject(LocaleFormatService);

  private readonly eventService = inject(EventService);

  private readonly cdr = inject(ChangeDetectorRef);

  private readonly hostElement = inject(ElementRef<HTMLElement>);

  private readonly dropdownCoordinatorService = inject(DropdownCoordinatorService);

  private readonly dropdownId = `time-picker-${Math.random().toString(36).slice(2, 11)}`;

  private dropdownCoordinatorSubscription: Subscription | null = null;

  private readonly panelVerticalGap = 4;

  private readonly panelBoundaryPadding = 8;

  private readonly estimatedPanelHeight = 232;

  private readonly onPropertyChangedHandler = (event: any): void => {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    this.syncFromValue(String(this.model()?.value ?? ''));
    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();
        if (!dataPath) return;
        const latest = this.dataService.getValue(dataPath);
        if (!Object.is(this.model().value, latest)) {
          this.model().value = latest as string;
        }
        this.syncFromValue(String(this.model()?.value ?? ''));
      },
      { injector: this.injector },
    );
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
    this.dropdownCoordinatorSubscription =
      this.dropdownCoordinatorService.activeDropdownId$.subscribe((activeId) => {
        if (!this.isOpen() || !activeId || activeId === this.dropdownId) {
          return;
        }
        this.closePanel();
      });
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    this.dropdownCoordinatorSubscription?.unsubscribe();
    this.dropdownCoordinatorSubscription = null;
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentMouseDown(event: MouseEvent): void {
    if (!this.isOpen()) return;
    const target = event.target as Node | null;
    if (!target) return;
    if (!this.hostElement.nativeElement.contains(target)) {
      this.closePanel();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (!this.isOpen()) return;
    this.closePanel();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isOpen()) return;
    this.calculatePanelPosition();
  }

  @HostListener('document:scroll')
  onDocumentScroll(): void {
    if (!this.isOpen()) return;
    this.calculatePanelPosition();
  }

  toggle(event: Event): void {
    event.stopPropagation();
    if (this.isLocked()) return;
    if (this.isOpen()) {
      this.closePanel();
    } else {
      this.openPanel();
    }
  }

  close(): void {
    this.closePanel();
  }

  selectHour(h: number, event: Event): void {
    event.stopPropagation();
    if (this.format() === '12h') {
      this.selectedH24.set(this.h12ToH24(h, this.ampm()));
    } else {
      this.selectedH24.set(h);
    }
    this.hasValue.set(true);
    this.commitCurrent();
  }

  selectMinute(m: number, event: Event): void {
    event.stopPropagation();
    this.selectedMinute.set(m);
    this.hasValue.set(true);
    this.commitCurrent();
  }

  selectAmPm(ap: 'AM' | 'PM', event: Event): void {
    event.stopPropagation();
    this.selectedH24.set(this.h12ToH24(this.selectedH12(), ap));
    this.hasValue.set(true);
    this.commitCurrent();
  }

  isHourSelected(h: number): boolean {
    return this.format() === '12h' ? this.selectedH12() === h : this.selectedH24() === h;
  }

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  isLocked(): boolean {
    const m = this.model();
    return (
      Boolean(m?.disabled) ||
      Boolean(m?.readOnly) ||
      Boolean((m as Record<string, unknown>)['__pfInteractionLocked'])
    );
  }

  private openPanel(): void {
    this.calculatePanelPosition();
    this.dropdownCoordinatorService.requestClose();
    this.dropdownCoordinatorService.requestOpen(this.dropdownId);
    this.isOpen.set(true);
  }

  private closePanel(): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  private calculatePanelPosition(): void {
    const trigger = this.hostElement.nativeElement.querySelector(
      '.nvb-time-picker__trigger',
    ) as HTMLElement | null;
    if (!trigger) {
      this.panelLeft.set(0);
      this.panelTop.set(0);
      this.panelBottom.set(null);
      return;
    }
    const triggerRect = trigger.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth ?? 0, 0);
    const viewportHeight = Math.max(window.innerHeight ?? 0, 0);
    const panelWidth = this.format() === '12h' ? 224 : 168;
    const minLeft = this.panelBoundaryPadding;
    const maxLeft = Math.max(minLeft, viewportWidth - panelWidth - this.panelBoundaryPadding);
    const left = Math.min(Math.max(triggerRect.left, minLeft), maxLeft);
    const spaceBelow = Math.max(
      0,
      viewportHeight - triggerRect.bottom - this.panelBoundaryPadding - this.panelVerticalGap,
    );
    const spaceAbove = Math.max(
      0,
      triggerRect.top - this.panelBoundaryPadding - this.panelVerticalGap,
    );
    const shouldOpenTop =
      spaceBelow < Math.min(this.estimatedPanelHeight, 220) && spaceAbove > spaceBelow;
    // The fit arithmetic above stays in viewport coordinates. Only what the fixed panel
    // receives is rebased, so a transform on any host ancestor cannot displace it.
    const fixedViewport = resolveFixedViewport(trigger);
    this.panelLeft.set(left - fixedViewport.left);
    if (shouldOpenTop) {
      this.panelTop.set(null);
      this.panelBottom.set(fixedViewport.bottom - triggerRect.top + this.panelVerticalGap);
    } else {
      this.panelTop.set(triggerRect.bottom + this.panelVerticalGap - fixedViewport.top);
      this.panelBottom.set(null);
    }
  }

  private commitCurrent(): void {
    const val = `${this.pad(this.selectedH24())}:${this.pad(this.selectedMinute())}`;
    this.model().value = val;
    const dataPath = String(this.model().dataPath ?? '').trim();
    if (dataPath) {
      void this.dataService.setValue(dataPath, val);
    }
    const name = String(this.model().name ?? '').trim();
    const ctx: Record<string, unknown> = { value: val, item: null, row: null };
    if (name) ctx[name] = val;
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'change' as ElementActionTrigger,
      ctx,
    );
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      'input' as ElementActionTrigger,
      ctx,
    );
  }

  private syncFromValue(raw: string): void {
    const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
    if (!m) {
      this.hasValue.set(false);
      return;
    }
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 23 || min < 0 || min > 59) {
      this.hasValue.set(false);
      return;
    }
    this.selectedH24.set(h);
    this.selectedMinute.set(min);
    this.hasValue.set(true);
  }

  private h12ToH24(h12: number, ap: 'AM' | 'PM'): number {
    if (ap === 'AM') return h12 === 12 ? 0 : h12;
    return h12 === 12 ? 12 : h12 + 12;
  }

  private localeUses12HourClock(): boolean {
    try {
      const resolved = new Intl.DateTimeFormat(this.localeFormatService.resolveLocale(), {
        hour: 'numeric',
      }).resolvedOptions();

      return resolved.hour12 === true;
    } catch {
      return false;
    }
  }
}
