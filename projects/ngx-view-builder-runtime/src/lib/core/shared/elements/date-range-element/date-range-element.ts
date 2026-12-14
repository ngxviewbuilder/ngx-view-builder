import { NgClass } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { resolveFixedViewport } from '../../utils/fixed-viewport';
import { NvbSelect } from '../../components/nvb-select/nvb-select';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { DynamicTableModel } from '../../models/elements/dynamic-table.model';
import { DateRangeModel, IDateRangeValue } from '../../models/elements/date-range.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { DataService } from '../../services/data.service';
import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { ExpressionService } from '../../services/expression.service';
import { LocaleFormatService } from '../../services/locale-format.service';
import { ValidatorService } from '../../services/validator.service';

import { createElementTestId } from '../../utils/element-test-id';
interface IDateRangeCalendarDay {
  key: string;
  date: Date;
  day: number;
  outsideMonth: boolean;
  isToday: boolean;
  isRangeStart: boolean;
  isRangeEnd: boolean;
  isInRange: boolean;
  disabled: boolean;
}

interface IDateRangeSelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'date-range-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NvbSelect, ElementWrapper, NgClass, DynamicTextPipe, UiTranslatePipe],
  templateUrl: './date-range-element.html',
  styleUrl: './date-range-element.scss',
})
export class DateRangeElement implements OnInit, OnDestroy {
  model = input.required<DateRangeModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-date-range', 'date-range');
  useCompactStyle = signal<boolean>(false);
  isOpen = signal<boolean>(false);
  panelPosition = signal<'bottom' | 'top'>('bottom');
  panelMaxHeight = signal<number>(400);
  panelLeft = signal<number>(0);
  panelTop = signal<number | null>(0);
  panelBottom = signal<number | null>(null);
  panelMinWidth = signal<number>(290);
  panelWidth = signal<number>(360);
  viewDate = signal<Date>(new Date());
  draftStartDate = signal<Date | null>(null);
  draftEndDate = signal<Date | null>(null);
  selectingRangeStart = signal<boolean>(true);

  private dataVersion = signal<number>(0);
  private elementActionService = inject(ElementActionService);
  private dataService = inject(DataService);
  private eventService = inject(EventService);
  private localeFormatService = inject(LocaleFormatService);
  private expressionService = inject(ExpressionService);
  private validatorService = inject(ValidatorService);
  private hostElement = inject(ElementRef<HTMLElement>);
  private dropdownCoordinatorService = inject(DropdownCoordinatorService);
  private dropdownId = `date-range-${Math.random().toString(36).slice(2, 11)}`;
  private dropdownCoordinatorSubscription: Subscription | null = null;
  private readonly panelDefaultHeight = 400;
  private readonly panelVerticalGap = 4;
  private readonly panelBoundaryPadding = 8;

  monthOptions = computed<IDateRangeSelectOption[]>(() => {
    const formatter = new Intl.DateTimeFormat(this.resolveLocale(), { month: 'long' });
    return Array.from({ length: 12 }, (_, index) => ({
      value: String(index),
      label: formatter.format(new Date(2024, index, 1)),
    }));
  });
  yearOptions = computed<IDateRangeSelectOption[]>(() => {
    const { minYear, maxYear } = this.resolveYearBounds();
    const options: IDateRangeSelectOption[] = [];
    for (let year = maxYear; year >= minYear; year -= 1) {
      options.push({
        value: String(year),
        label: String(year),
      });
    }
    return options;
  });
  selectedMonth = computed(() => String(this.viewDate().getMonth()));
  selectedYear = computed(() => String(this.viewDate().getFullYear()));
  weekDays = computed(() => this.buildWeekDayLabels());
  calendarDays = computed<IDateRangeCalendarDay[]>(() => {
    const view = this.viewDate();
    const year = view.getFullYear();
    const month = view.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const mondayOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - mondayOffset);
    const range = this.resolveDraftRange();
    const today = new Date();
    const result: IDateRangeCalendarDay[] = [];
    for (let index = 0; index < 42; index++) {
      const cellDate = new Date(gridStart);
      cellDate.setDate(gridStart.getDate() + index);
      const candidate = this.normalizeDate(cellDate);
      const isRangeStart = range.start ? this.isSameDate(candidate, range.start) : false;
      const isRangeEnd = range.end ? this.isSameDate(candidate, range.end) : false;
      const isInRange =
        range.start && range.end
          ? candidate.getTime() >= range.start.getTime() &&
            candidate.getTime() <= range.end.getTime()
          : false;
      result.push({
        key: `${cellDate.getFullYear()}-${cellDate.getMonth()}-${cellDate.getDate()}`,
        date: cellDate,
        day: cellDate.getDate(),
        outsideMonth: cellDate.getMonth() !== month,
        isToday: this.isSameDate(cellDate, today),
        isRangeStart,
        isRangeEnd,
        isInRange,
        disabled: !this.model().isWithinRange(candidate),
      });
    }
    return result;
  });
  displayValue = computed(() => {
    this.dataVersion();
    return this.resolveDisplayValue(this.model()?.value);
  });
  minLabel = computed(() => {
    this.dataVersion();
    return this.resolveSingleDisplayValue(this.model()?.minValue);
  });
  maxLabel = computed(() => {
    this.dataVersion();
    return this.resolveSingleDisplayValue(this.model()?.maxValue);
  });
  canApply = computed(() => {
    const range = this.resolveDraftRange();
    if (!range.start || !range.end) {
      return false;
    }
    return this.model().isWithinRange(range.start) && this.model().isWithinRange(range.end);
  });

  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);
    if (!this.isOpen()) {
      this.syncDraftFromModel();
    }
  };

  ngOnInit(): void {
    this.model().boundExpressionEvaluator = (expression) =>
      this.expressionService.evaluateInlineExpression(expression, this.model());
    this.model().pickerMode = 'date';
    this.model().includeSeconds = false;
    if (this.model()?.parentElement && this.model()?.parentElement instanceof DynamicTableModel) {
      this.useCompactStyle.set(this.model()?.parentElement['useCompactStyle']);
    }
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onDataValueChangedHandler);
    this.syncDraftFromModel();
    this.dropdownCoordinatorSubscription =
      this.dropdownCoordinatorService.activeDropdownId$.subscribe((activeId) => {
        if (!this.isOpen()) {
          return;
        }
        if (!activeId) {
          return;
        }
        if (activeId === this.dropdownId) {
          return;
        }
        if (this.isNestedDropdownInteraction()) {
          return;
        }
        this.closePanel(true);
      });
  }

  ngOnDestroy(): void {
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.onDataValueChangedHandler);
    this.dropdownCoordinatorSubscription?.unsubscribe();
    this.dropdownCoordinatorSubscription = null;
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
  }

  @HostListener('document:mousedown', ['$event'])
  onDocumentMouseDown(event: MouseEvent): void {
    if (!this.isOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (!target) {
      return;
    }
    if (!this.hostElement.nativeElement.contains(target)) {
      this.closePanel(true);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapePressed(): void {
    if (!this.isOpen()) {
      return;
    }
    this.closePanel(true);
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (!this.isOpen()) {
      return;
    }
    this.calculatePanelPosition();
  }

  @HostListener('document:scroll')
  onDocumentScroll(): void {
    if (!this.isOpen()) {
      return;
    }
    this.calculatePanelPosition();
  }

  togglePanel(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.model().disabled || this.model().readOnly) {
      return;
    }
    if (this.isOpen()) {
      this.closePanel(true);
      return;
    }
    this.openPanel();
  }

  previousMonth(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const next = new Date(this.viewDate());
    next.setMonth(next.getMonth() - 1);
    this.viewDate.set(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  nextMonth(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const next = new Date(this.viewDate());
    next.setMonth(next.getMonth() + 1);
    this.viewDate.set(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  onMonthPickerChange(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    const month = Number(select?.value ?? '');
    if (!Number.isFinite(month)) {
      return;
    }
    this.updateCalendarView(this.viewDate().getFullYear(), this.clampValue(month, 0, 11));
  }

  onYearPickerChange(event: Event): void {
    const select = event.target as HTMLSelectElement | null;
    const year = Number(select?.value ?? '');
    if (!Number.isFinite(year)) {
      return;
    }
    this.updateCalendarView(Math.floor(year), this.viewDate().getMonth());
  }

  selectDay(day: IDateRangeCalendarDay, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (day.disabled) {
      return;
    }
    const selectedDate = this.normalizeDate(day.date);
    const currentStart = this.draftStartDate();
    const currentEnd = this.draftEndDate();
    if (this.selectingRangeStart() || !currentStart || currentEnd) {
      this.draftStartDate.set(selectedDate);
      this.draftEndDate.set(null);
      this.selectingRangeStart.set(false);
      this.viewDate.set(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
      this.runActions('input', this.buildDraftValue());
      return;
    }
    let nextStart = this.normalizeDate(currentStart);
    let nextEnd = selectedDate;
    if (nextEnd.getTime() < nextStart.getTime()) {
      [nextStart, nextEnd] = [nextEnd, nextStart];
    }
    this.draftStartDate.set(nextStart);
    this.draftEndDate.set(nextEnd);
    this.selectingRangeStart.set(true);
    this.runActions('input', this.buildDraftValue());
    this.applySelection();
  }

  clearSelection(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.draftStartDate.set(null);
    this.draftEndDate.set(null);
    this.selectingRangeStart.set(true);
    this.model().setRangeValue(null, 'change');
    void this.validatorService.handleElementBlur(this.model());
    this.dataVersion.update((value) => value + 1);
    this.runActions('input', null);
    this.runActions('change', null);
    this.closePanel(true);
  }

  applySelection(event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    const range = this.resolveDraftRange();
    if (!range.start || !range.end) {
      return;
    }
    if (!this.model().isWithinRange(range.start) || !this.model().isWithinRange(range.end)) {
      return;
    }
    this.model().setRangeValueFromDates(range.start, range.end, 'change');
    this.dataVersion.update((value) => value + 1);
    this.runActions('change', this.model().value);
    this.closePanel(true);
  }

  private openPanel(): void {
    this.syncDraftFromModel();
    this.calculatePanelPosition();
    this.dropdownCoordinatorService.requestClose();
    this.dropdownCoordinatorService.requestOpen(this.dropdownId);
    this.isOpen.set(true);
    this.runActions('focus', this.model().value);
  }

  private closePanel(triggerBlur: boolean): void {
    if (!this.isOpen()) {
      return;
    }
    this.isOpen.set(false);
    this.dropdownCoordinatorService.requestClose(this.dropdownId);
    if (triggerBlur) {
      void this.validatorService.handleElementBlur(this.model());
      this.runActions('blur', this.model().value);
    }
  }

  private isNestedDropdownInteraction(): boolean {
    const activeElement = this.resolveActiveElement();
    return Boolean(activeElement && this.hostElement.nativeElement.contains(activeElement));
  }

  private resolveActiveElement(): Element | null {
    const rootNode = this.hostElement.nativeElement.getRootNode();
    if (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot) {
      return rootNode.activeElement as Element | null;
    }
    if (rootNode instanceof Document) {
      return rootNode.activeElement;
    }
    if (typeof document !== 'undefined') {
      return document.activeElement;
    }
    return null;
  }

  private calculatePanelPosition(): void {
    const panelHeight = this.panelDefaultHeight;
    const trigger = this.hostElement.nativeElement.querySelector(
      '.nvb-date-range__trigger',
    ) as HTMLElement | null;
    if (!trigger) {
      this.panelPosition.set('bottom');
      this.panelMaxHeight.set(panelHeight);
      this.panelLeft.set(0);
      this.panelTop.set(0);
      this.panelBottom.set(null);
      this.panelMinWidth.set(290);
      this.panelWidth.set(360);
      return;
    }
    const triggerRect = trigger.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth ?? 0, 0);
    const viewportHeight = Math.max(window.innerHeight ?? 0, 0);
    const preferredWidth = 360;
    const panelWidth = Math.min(
      preferredWidth,
      Math.max(260, viewportWidth - this.panelBoundaryPadding * 2),
    );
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
    const shouldOpenTop = spaceBelow < Math.min(panelHeight, 260) && spaceAbove > spaceBelow;
    const availableSpace = shouldOpenTop ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(panelHeight, Math.max(180, availableSpace));
    // The fit arithmetic above stays in viewport coordinates. Only what the fixed panel
    // receives is rebased, so a transform on any host ancestor cannot displace it.
    const fixedViewport = resolveFixedViewport(trigger);
    this.panelPosition.set(shouldOpenTop ? 'top' : 'bottom');
    this.panelMaxHeight.set(maxHeight);
    this.panelLeft.set(left - fixedViewport.left);
    if (shouldOpenTop) {
      this.panelTop.set(null);
      this.panelBottom.set(fixedViewport.bottom - triggerRect.top + this.panelVerticalGap);
    } else {
      this.panelTop.set(triggerRect.bottom + this.panelVerticalGap - fixedViewport.top);
      this.panelBottom.set(null);
    }
    this.panelMinWidth.set(panelWidth);
    this.panelWidth.set(panelWidth);
  }

  private syncDraftFromModel(): void {
    const parsedRange = this.model().parseRangeValue(this.model()?.value);
    const start = parsedRange.dateFrom;
    const end = parsedRange.dateTo;
    this.draftStartDate.set(start ? this.normalizeDate(start) : null);
    this.draftEndDate.set(end ? this.normalizeDate(end) : null);
    this.selectingRangeStart.set(!start || Boolean(end));
    const fallbackViewDate =
      start ?? end ?? this.model().resolveBoundDate(this.model()?.minValue) ?? new Date();
    this.viewDate.set(new Date(fallbackViewDate.getFullYear(), fallbackViewDate.getMonth(), 1));
  }

  private resolveDraftRange(): { start: Date | null; end: Date | null } {
    const start = this.draftStartDate() ? this.normalizeDate(this.draftStartDate() as Date) : null;
    const end = this.draftEndDate() ? this.normalizeDate(this.draftEndDate() as Date) : null;
    if (start && end && end.getTime() < start.getTime()) {
      return { start: end, end: start };
    }
    return { start, end };
  }

  private resolveYearBounds(): { minYear: number; maxYear: number } {
    const minDate = this.model().resolveBoundDate(this.model()?.minValue);
    const maxDate = this.model().resolveBoundDate(this.model()?.maxValue);
    const currentYear = new Date().getFullYear();
    const viewYear = this.viewDate().getFullYear();
    let minYear = minDate?.getFullYear() ?? Math.min(currentYear, viewYear) - 120;
    let maxYear = maxDate?.getFullYear() ?? Math.max(currentYear, viewYear) + 20;
    if (minYear > maxYear) {
      [minYear, maxYear] = [maxYear, minYear];
    }
    return { minYear, maxYear };
  }

  private updateCalendarView(year: number, month: number): void {
    const next = new Date(year, month, 1);
    if (Number.isNaN(next.getTime())) {
      return;
    }
    this.viewDate.set(next);
  }

  private buildWeekDayLabels(): string[] {
    const formatter = new Intl.DateTimeFormat(this.resolveLocale(), { weekday: 'short' });
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(monday);
      day.setDate(monday.getDate() + index);
      return formatter.format(day);
    });
  }

  private resolveDisplayValue(value: unknown): string {
    const range = this.model().normalizeRangeValue(value);
    if (!range) {
      return '';
    }
    const startDate = this.model().parseValue(range.dateFrom);
    const endDate = this.model().parseValue(range.dateTo);
    if (startDate && endDate) {
      return `${this.formatDisplayDate(startDate)} - ${this.formatDisplayDate(endDate)}`;
    }
    if (startDate) {
      return this.formatDisplayDate(startDate);
    }
    if (endDate) {
      return this.formatDisplayDate(endDate);
    }
    return '';
  }

  private resolveSingleDisplayValue(value: unknown): string {
    const parsedDate = this.model().resolveBoundDate(value);
    if (!parsedDate) {
      return '';
    }
    return this.formatDisplayDate(parsedDate);
  }

  private formatDisplayDate(date: Date): string {
    if (this.model().hasOutputFormatOverride()) {
      return this.model().toDisplayValue(
        this.model().formatDateForOutput(this.normalizeDate(date)),
      );
    }
    return this.localeFormatService.formatDateTimeValue(
      this.normalizeDate(date),
      'date',
      false,
      this.resolveLocale(),
    );
  }

  private buildDraftValue(): IDateRangeValue | null {
    const range = this.resolveDraftRange();
    if (!range.start && !range.end) {
      return null;
    }
    return {
      dateFrom: range.start ? this.model().formatDateForOutput(range.start) : '',
      dateTo: range.end ? this.model().formatDateForOutput(range.end) : '',
    };
  }

  /**
   * What a screen reader says for a day: the full date in the view's language. The cell
   * key counts months from 0 and read "2026-9-15" for 15 October.
   */
  dayLabel(date: Date): string {
    const locale = this.resolveLocale();
    if (this.dayLabelFormat?.locale !== locale) {
      this.dayLabelFormat = {
        locale,
        format: new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' }),
      };
    }
    return this.dayLabelFormat.format.format(date);
  }

  private dayLabelFormat: { locale: string; format: Intl.DateTimeFormat } | null = null;

  private resolveLocale(): string {
    return this.localeFormatService.resolveLocale();
  }

  private runActions(trigger: ElementActionTrigger, explicitValue?: unknown): void {
    const inputValue = explicitValue !== undefined ? explicitValue : this.model().value;
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value: inputValue,
      item: null,
      row: null,
    };
    if (elementName) {
      runtimeContext[elementName] = inputValue;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      trigger,
      runtimeContext,
    );
  }

  private normalizeDate(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);
    return normalized;
  }

  private clampValue(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, Math.floor(value)));
  }

  private isSameDate(left: Date, right: Date): boolean {
    return (
      left.getFullYear() === right.getFullYear() &&
      left.getMonth() === right.getMonth() &&
      left.getDate() === right.getDate()
    );
  }
}
