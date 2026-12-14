import { NgClass } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { resolveFixedViewport } from '../../utils/fixed-viewport';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';

import { DynamicTableModel } from '../../models/elements/dynamic-table.model';

import { DatePickerModel } from '../../models/elements/datepicker.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DataService } from '../../services/data.service';

import { ElementActionService } from '../../services/element-action.service';

import { ExpressionService } from '../../services/expression.service';

import { EventService } from '../../services/event.service';

import { LocaleFormatService } from '../../services/locale-format.service';

import { NvbSelect } from '../../components/nvb-select/nvb-select';

import { DropdownCoordinatorService } from '../../services/dropdown-coordinator.service';

import { ValidatorService } from '../../services/validator.service';

import { Subscription } from 'rxjs';

import { createElementTestId } from '../../utils/element-test-id';
interface ICalendarDay {
  key: string;

  date: Date;

  day: number;

  outsideMonth: boolean;

  isToday: boolean;

  isSelected: boolean;

  disabled: boolean;
}

interface IDatepickerSelectOption {
  value: string;

  label: string;
}

@Component({
  selector: 'datepicker-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbSelect, ElementWrapper, NgClass, DynamicTextPipe, UiTranslatePipe],

  templateUrl: './datepicker-element.html',

  styleUrl: './datepicker-element.scss',
})
export class DatepickerElement implements OnInit, OnDestroy {
  model = input.required<DatePickerModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-datepicker', 'datepicker');

  useCompactStyle = signal<boolean>(false);

  private dataVersion = signal<number>(0);

  isOpen = signal<boolean>(false);

  panelPosition = signal<'bottom' | 'top'>('bottom');
  panelMaxHeight = signal<number>(380);
  panelLeft = signal<number>(0);
  panelTop = signal<number | null>(0);
  panelBottom = signal<number | null>(null);
  panelMinWidth = signal<number>(290);
  panelWidth = signal<number>(330);

  viewDate = signal<Date>(new Date());

  draftDate = signal<Date | null>(null);

  private elementActionService = inject(ElementActionService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private localeFormatService = inject(LocaleFormatService);

  private expressionService = inject(ExpressionService);

  private validatorService = inject(ValidatorService);

  private hostElement = inject(ElementRef<HTMLElement>);

  private dropdownCoordinatorService = inject(DropdownCoordinatorService);

  private dropdownId = `datepicker-${Math.random().toString(36).slice(2, 11)}`;

  private dropdownCoordinatorSubscription: Subscription | null = null;
  private readonly panelVerticalGap = 4;
  private readonly panelBoundaryPadding = 8;
  private readonly panelPadding = 8;
  private readonly timeColumnWidth = 62;

  readonly hours: number[] = Array.from({ length: 24 }, (_, index) => index);

  readonly minutes: number[] = Array.from({ length: 60 }, (_, index) => index);

  readonly seconds: number[] = Array.from({ length: 60 }, (_, index) => index);

  mode = computed(() => this.model().normalizeMode(this.model()?.pickerMode));

  showCalendar = computed(() => this.mode() !== 'time');

  showTime = computed(() => this.mode() !== 'date');

  includeSeconds = computed(() => Boolean(this.model()?.includeSeconds));

  displayValue = computed(() => {
    this.dataVersion();

    return this.resolveDisplayValue(this.model()?.value);
  });

  monthLabel = computed(() => {
    if (this.mode() === 'time') {
      return '';
    }

    return new Intl.DateTimeFormat(this.resolveLocale(), {
      month: 'long',

      year: 'numeric',
    }).format(this.viewDate());
  });

  monthOptions = computed<IDatepickerSelectOption[]>(() => {
    if (!this.showCalendar()) {
      return [];
    }

    const formatter = new Intl.DateTimeFormat(this.resolveLocale(), { month: 'long' });

    return Array.from({ length: 12 }, (_, index) => ({
      value: String(index),

      label: formatter.format(new Date(2024, index, 1)),
    }));
  });

  yearOptions = computed<IDatepickerSelectOption[]>(() => {
    if (!this.showCalendar()) {
      return [];
    }

    const { minYear, maxYear } = this.resolveYearBounds();

    const options: IDatepickerSelectOption[] = [];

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

  calendarDays = computed<ICalendarDay[]>(() => {
    if (!this.showCalendar()) {
      return [];
    }

    const view = this.viewDate();

    const year = view.getFullYear();

    const month = view.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);

    const mondayOffset = (firstDayOfMonth.getDay() + 6) % 7;

    const gridStart = new Date(year, month, 1 - mondayOffset);

    const selected = this.draftDate();

    const today = new Date();

    const result: ICalendarDay[] = [];

    for (let index = 0; index < 42; index++) {
      const cellDate = new Date(gridStart);

      cellDate.setDate(gridStart.getDate() + index);

      const candidateValue = this.buildCandidateDate(cellDate);

      result.push({
        key: `${cellDate.getFullYear()}-${cellDate.getMonth()}-${cellDate.getDate()}`,

        date: cellDate,

        day: cellDate.getDate(),

        outsideMonth: cellDate.getMonth() !== month,

        isToday: this.isSameDate(cellDate, today),

        isSelected: selected ? this.isSameDate(cellDate, selected) : false,

        disabled: !this.model().isWithinRange(candidateValue),
      });
    }

    return result;
  });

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

  selectedHour = computed(() => this.padValue(this.draftDate()?.getHours() ?? 0));

  selectedMinute = computed(() => this.padValue(this.draftDate()?.getMinutes() ?? 0));

  selectedSecond = computed(() => this.padValue(this.draftDate()?.getSeconds() ?? 0));

  minLabel = computed(() => {
    this.dataVersion();

    return this.resolveBoundDisplayValue(this.model()?.minValue);
  });

  maxLabel = computed(() => {
    this.dataVersion();

    return this.resolveBoundDisplayValue(this.model()?.maxValue);
  });

  canApply = computed(() => {
    const draft = this.draftDate();
    if (!draft) {
      return false;
    }
    return this.model().isWithinRange(draft);
  });

  canSelectToday = computed(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return this.model().isWithinRange(today);
  });
  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);
  };

  ngOnInit(): void {
    this.model().boundExpressionEvaluator = (expression) =>
      this.expressionService.evaluateInlineExpression(expression, this.model());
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

    if (!this.showCalendar()) {
      return;
    }

    const next = new Date(this.viewDate());

    next.setMonth(next.getMonth() - 1);

    this.viewDate.set(new Date(next.getFullYear(), next.getMonth(), 1));
  }

  nextMonth(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    if (!this.showCalendar()) {
      return;
    }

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

  selectDay(day: ICalendarDay, event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    if (day.disabled) {
      return;
    }

    const current = this.getDraftDateOrNow();

    current.setFullYear(day.date.getFullYear(), day.date.getMonth(), day.date.getDate());

    if (this.mode() === 'date') {
      current.setHours(0, 0, 0, 0);
    } else if (!this.includeSeconds()) {
      current.setSeconds(0, 0);
    }

    this.draftDate.set(current);

    this.viewDate.set(new Date(day.date.getFullYear(), day.date.getMonth(), 1));

    this.runActions('input', this.model().formatDateForOutput(current));

    if (this.mode() === 'date') {
      this.applySelection();
    }
  }

  selectHour(hour: number, event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.updateDraftTimePart(hour, 'hour');
  }

  selectMinute(minute: number, event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.updateDraftTimePart(minute, 'minute');
  }

  selectSecond(second: number, event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.updateDraftTimePart(second, 'second');
  }

  isHourSelected(hour: number): boolean {
    return this.selectedHour() === this.padValue(hour);
  }

  isMinuteSelected(minute: number): boolean {
    return this.selectedMinute() === this.padValue(minute);
  }

  isSecondSelected(second: number): boolean {
    return this.selectedSecond() === this.padValue(second);
  }

  clearSelection(event: MouseEvent): void {
    event.preventDefault();

    event.stopPropagation();

    this.draftDate.set(null);

    this.model().setValueFromDate(null, 'change');

    void this.validatorService.handleElementBlur(this.model());

    this.dataVersion.update((value) => value + 1);

    this.runActions('input', null);

    this.runActions('change', null);

    this.closePanel(true);
  }

  selectToday(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();

    const today = new Date();
    const current = this.getDraftDateOrNow();
    current.setFullYear(today.getFullYear(), today.getMonth(), today.getDate());

    if (this.mode() === 'date') {
      current.setHours(0, 0, 0, 0);
    } else if (!this.includeSeconds()) {
      current.setSeconds(0, 0);
    }

    this.draftDate.set(current);
    this.viewDate.set(new Date(today.getFullYear(), today.getMonth(), 1));
    this.runActions('input', this.model().formatDateForOutput(current));

    if (this.mode() === 'date') {
      this.applySelection();
    }
  }

  applySelection(event?: MouseEvent): void {
    event?.preventDefault();

    event?.stopPropagation();

    const draft = this.draftDate();

    if (!draft) {
      return;
    }

    const next = new Date(draft);

    if (this.mode() === 'date') {
      next.setHours(0, 0, 0, 0);
    }

    if (!this.includeSeconds()) {
      next.setSeconds(0, 0);
    }

    if (!this.model().isWithinRange(next)) {
      return;
    }

    this.model().setValueFromDate(next, 'change');

    this.dataVersion.update((value) => value + 1);

    this.runActions('change', this.model().value);

    this.closePanel(true);
  }

  padValue(value: number): string {
    return String(Math.max(0, Math.min(99, Math.floor(value)))).padStart(2, '0');
  }

  private openPanel(): void {
    this.syncDraftFromModel();

    this.calculatePanelPosition();

    this.dropdownCoordinatorService.requestClose();

    this.dropdownCoordinatorService.requestOpen(this.dropdownId);

    this.isOpen.set(true);

    this.scrollSelectedTimeOptionsIntoView();

    this.runActions('focus', this.model().value);
  }

  // The hour/minute columns are long lists; bring the current selection into
  // view once the panel has been rendered so the user does not start at 00.
  private scrollSelectedTimeOptionsIntoView(): void {
    if (!this.showTime() || typeof window === 'undefined') {
      return;
    }

    window.setTimeout(() => {
      if (!this.isOpen()) {
        return;
      }

      const lists = this.hostElement.nativeElement.querySelectorAll(
        '.nvb-datepicker__time-list',
      ) as NodeListOf<HTMLElement>;

      lists.forEach((list: HTMLElement) => {
        const selected = list.querySelector(
          '.nvb-datepicker__time-option--selected',
        ) as HTMLElement | null;

        if (!selected) {
          return;
        }

        list.scrollTop = Math.max(
          0,
          selected.offsetTop - list.clientHeight / 2 + selected.offsetHeight / 2,
        );
      });
    });
  }

  private calculatePanelPosition(): void {
    const panelHeight = this.resolveEstimatedPanelHeight();
    const preferredWidth = this.resolvePreferredPanelWidth();
    const trigger = this.hostElement.nativeElement.querySelector(
      '.nvb-datepicker__trigger',
    ) as HTMLElement | null;
    if (!trigger) {
      this.panelPosition.set('bottom');
      this.panelMaxHeight.set(panelHeight);
      this.panelLeft.set(0);
      this.panelTop.set(0);
      this.panelBottom.set(null);
      this.panelMinWidth.set(preferredWidth);
      this.panelWidth.set(preferredWidth);
      return;
    }
    const triggerRect = trigger.getBoundingClientRect();
    const viewportWidth = Math.max(window.innerWidth ?? 0, 0);
    const viewportHeight = Math.max(window.innerHeight ?? 0, 0);
    const panelWidth = Math.min(
      preferredWidth,
      Math.max(
        Math.min(preferredWidth, 260),
        viewportWidth - this.panelBoundaryPadding * 2,
      ),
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
    // receives is rebased, so a transform on any host ancestor cannot displace it. With no
    // containing block in the way the rectangle is the viewport and nothing changes.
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

  // Calendar and time columns sit side by side, so the panel only grows wider
  // when the time part is shown - never taller.
  private resolvePreferredPanelWidth(): number {
    const calendarWidth = this.showCalendar() ? 314 : 0;
    const timeWidth = this.showTime() ? this.resolveTimeColumnsWidth() : 0;
    const bodyGap = calendarWidth && timeWidth ? 8 : 0;
    return calendarWidth + bodyGap + timeWidth + this.panelPadding * 2;
  }

  private resolveTimeColumnsWidth(): number {
    const columns = this.includeSeconds() ? 3 : 2;
    return columns * this.timeColumnWidth + (columns - 1) * 4;
  }

  private resolveEstimatedPanelHeight(): number {
    if (this.showCalendar()) {
      return 380;
    }
    return 340;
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

  private syncDraftFromModel(): void {
    const parsed =
      this.model().parseValue(this.model()?.value) ??
      this.model().resolveBoundDate(this.model()?.minValue) ??
      new Date();

    const next = new Date(parsed);

    if (this.mode() === 'date') {
      next.setHours(0, 0, 0, 0);
    }

    if (!this.includeSeconds()) {
      next.setSeconds(0, 0);
    }

    this.draftDate.set(next);

    if (this.showCalendar()) {
      this.viewDate.set(new Date(next.getFullYear(), next.getMonth(), 1));
    }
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
    if (!this.showCalendar()) {
      return;
    }

    const next = new Date(year, month, 1);

    if (Number.isNaN(next.getTime())) {
      return;
    }

    this.viewDate.set(next);
  }

  private updateDraftTimePart(value: number, part: 'hour' | 'minute' | 'second'): void {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return;
    }

    const draft = this.getDraftDateOrNow();

    if (part === 'hour') {
      draft.setHours(this.clampValue(parsed, 0, 23));
    } else if (part === 'minute') {
      draft.setMinutes(this.clampValue(parsed, 0, 59));
    } else {
      draft.setSeconds(this.clampValue(parsed, 0, 59));
    }

    if (!this.includeSeconds()) {
      draft.setSeconds(0, 0);
    }

    this.draftDate.set(draft);

    this.runActions('input', this.model().formatDateForOutput(draft));
  }

  private buildCandidateDate(dayDate: Date): Date {
    const candidate = new Date(dayDate);

    if (this.mode() === 'date') {
      candidate.setHours(0, 0, 0, 0);

      return candidate;
    }

    const timeSource = this.draftDate() ?? this.getDraftDateOrNow();

    candidate.setHours(
      timeSource.getHours(),

      timeSource.getMinutes(),

      this.includeSeconds() ? timeSource.getSeconds() : 0,

      0,
    );

    return candidate;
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

  private getDraftDateOrNow(): Date {
    const draft = this.draftDate();

    if (draft) {
      return new Date(draft);
    }

    const parsed = this.model().parseValue(this.model()?.value);

    if (parsed) {
      return new Date(parsed);
    }

    return new Date();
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

  // Min/Max labels: the raw value may be an expression (today(), {field})
  // resolve it to a date first, then format like any other display value.
  private resolveBoundDisplayValue(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return '';
    }
    const resolved = this.model().resolveBoundDate(raw);
    if (resolved) {
      return this.resolveDisplayValue(this.model().formatDateForOutput(resolved));
    }
    return this.resolveDisplayValue(value);
  }

  private resolveDisplayValue(value: unknown): string {
    if (this.model().hasOutputFormatOverride()) {
      return this.model().toDisplayValue(value);
    }

    const parsedDate = this.model().parseValue(value);

    if (!parsedDate) {
      return this.model().toDisplayValue(value);
    }

    return this.localeFormatService.formatDateTimeValue(
      parsedDate,

      this.mode(),

      this.includeSeconds(),

      this.resolveLocale(),
    );
  }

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
}
