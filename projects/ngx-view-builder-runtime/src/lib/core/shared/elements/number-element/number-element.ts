import {
  ChangeDetectorRef,
  Component,
  effect,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { NumberInputModel } from '../../models/elements/number-input.model';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { DynamicTableModel } from '../../models/elements/dynamic-table.model';

import { NgClass } from '@angular/common';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { ElementActionService } from '../../services/element-action.service';

import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';

import { DataService } from '../../services/data.service';

import { LocaleFormatService } from '../../services/locale-format.service';

import { ValueChangeTrigger } from '../../interfaces/event.interface';

import { EventService } from '../../services/event.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'lib-number-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [ElementWrapper, NgClass, DynamicTextPipe],

  templateUrl: './number-element.html',

  styleUrl: './number-element.scss',
})
export class NumberElement implements OnInit, OnDestroy {
  model = input.required<NumberInputModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-number', 'number');

  useCompactStyle = signal<boolean>(false);

  displayValue = signal<string>('');

  isEditing = signal<boolean>(false);

  private elementActionService = inject(ElementActionService);

  private dataService = inject(DataService);

  private localeFormatService = inject(LocaleFormatService);

  private eventService = inject(EventService);

  private cdr = inject(ChangeDetectorRef);

  private injector = inject(Injector);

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
    if (this.model()?.parentElement && this.model()?.parentElement instanceof DynamicTableModel) {
      this.useCompactStyle.set(this.model()?.parentElement['useCompactStyle']);
    }

    this.refreshDisplayValue();

    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();

        if (!dataPath) {
          return;
        }

        const latestValue = this.dataService.getValue(dataPath);

        if (!Object.is(this.model().value, latestValue)) {
          this.model().value = latestValue as unknown;
        }

        // A focused field keeps what the person is typing; one they cannot type into
        // (read only, disabled, calculated) always shows the current value.
        if (!this.isEditing() || this.isValueComputedOrLocked()) {
          this.refreshDisplayValue();
        }
      },

      { injector: this.injector },
    );

    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  private isValueComputedOrLocked(): boolean {
    const model = this.model();
    return (
      Boolean(model?.readOnly) ||
      Boolean(model?.disabled) ||
      String(model?.expression ?? '').trim().length > 0
    );
  }

  onInput(event: Event): void {
    this.syncDisplayValueFromTarget(event);

    if (this.shouldCommitForTrigger('input')) {
      this.applyTypedInputValue(event, 'input');
    }

    this.runActions('input', event);
  }

  onChange(event: Event): void {
    this.syncDisplayValueFromTarget(event);

    if (this.shouldCommitForTrigger('change')) {
      this.applyTypedInputValue(event, 'change');
    }

    this.runActions('change', event);
  }

  onBlur(event: Event): void {
    this.applyTypedInputValue(event, 'blur');

    this.isEditing.set(false);

    this.refreshDisplayValue();

    this.runActions('blur', event);
  }

  onFocus(event: Event): void {
    this.isEditing.set(true);

    this.runActions('focus', event);
  }

  private shouldCommitForTrigger(trigger: 'input' | 'change'): boolean {
    const normalizedTrigger = trigger === 'input' ? 'oninput' : 'onchange';

    const logicMode = this.normalizeExecutionMode(this.model().logicExecutionMode);

    const validationMode = this.normalizeExecutionMode(this.model().validationExecutionMode);

    if (logicMode === normalizedTrigger || validationMode === normalizedTrigger) {
      return true;
    }

    return (this.model().events ?? []).some(
      (action) =>
        String(action?.trigger ?? '')
          .trim()

          .toLowerCase() === trigger,
    );
  }

  private normalizeExecutionMode(mode: unknown): 'oninput' | 'onchange' | 'onblur' {
    const normalized = String(mode ?? '')
      .trim()

      .toLowerCase();

    if (normalized === 'oninput') {
      return 'oninput';
    }

    if (normalized === 'onchange') {
      return 'onchange';
    }

    return 'onblur';
  }

  onKeyDown(event: KeyboardEvent): void {
    if (this.model().disabled || this.model().readOnly) {
      return;
    }

    if (this.isControlShortcut(event) || this.isNavigationKey(event.key)) {
      return;
    }

    const key = String(event.key ?? '');

    if (!/^[0-9.,\-\s]$/.test(key)) {
      event.preventDefault();

      return;
    }

    const input = event.target as HTMLInputElement | null;

    if (!input) {
      return;
    }

    const candidate = this.buildCandidateValue(input, key);

    if (!this.isCandidateNumberInput(candidate)) {
      event.preventDefault();
    }
  }

  onPaste(event: ClipboardEvent): void {
    if (this.model().disabled || this.model().readOnly) {
      return;
    }

    const pastedText = event.clipboardData?.getData('text') ?? '';

    if (!pastedText) {
      return;
    }

    if (!/^[0-9.,\-\s]+$/.test(pastedText)) {
      event.preventDefault();

      return;
    }

    const input = event.target as HTMLInputElement | null;

    if (!input) {
      return;
    }

    const candidate = this.buildCandidateValue(input, pastedText);

    if (!this.isCandidateNumberInput(candidate)) {
      event.preventDefault();
    }
  }

  private runActions(trigger: ElementActionTrigger, event?: Event): void {
    const inputValue = this.resolveInputValue(event);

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

  private resolveInputValue(event?: Event): number | null {
    if (this.isVisualFormatEnabled()) {
      const target = event?.target as HTMLInputElement | null;

      const parsed = this.localeFormatService.parseNumber(
        target?.value ?? this.displayValue(),

        this.resolveVisualLocale(),
      );

      return parsed;
    }

    const target = event?.target as HTMLInputElement | null;

    if (!target) {
      const current = Number(this.model().value);

      return Number.isNaN(current) ? null : current;
    }

    return this.localeFormatService.parseNumber(target.value, this.resolveVisualLocale());
  }

  getInputType(): 'text' | 'number' {
    return this.model()?.['visualFormatEnabled'] ? 'text' : 'number';
  }

  getInputMode(): 'decimal' | 'numeric' {
    const configuredInputMode = String(this.model()?.['inputMode'] ?? '')
      .trim()

      .toLowerCase();

    return configuredInputMode === 'numeric' ? 'numeric' : 'decimal';
  }

  getInputValue(): string | number {
    return this.displayValue();
  }

  resolveInputTextAlign(): 'left' | 'right' {
    const configuredAlign = String(this.model()?.['numberInputAlign'] ?? '')
      .trim()

      .toLowerCase();

    return configuredAlign === 'right' ? 'right' : 'left';
  }

  private isVisualFormatEnabled(): boolean {
    return Boolean(this.model()?.['visualFormatEnabled']);
  }

  private resolveVisualLocale(): string {
    const configuredLocale = String(this.model()?.['visualFormatLocale'] ?? '').trim();

    return this.localeFormatService.resolveLocale(configuredLocale);
  }

  private applyTypedInputValue(event: Event, trigger: ValueChangeTrigger): void {
    const target = event.target as HTMLInputElement | null;

    if (!target) {
      return;
    }

    this.displayValue.set(target.value ?? '');

    const parsedValue = this.localeFormatService.parseNumber(
      target.value,

      this.resolveVisualLocale(),
    );

    if (parsedValue !== null) {
      this.model().setValueFromNumber(parsedValue, trigger);

      return;
    }

    if (!String(target.value ?? '').trim()) {
      this.model().setValueFromNumber(null, trigger);
    }
  }

  private syncDisplayValueFromTarget(event: Event): void {
    const target = event.target as HTMLInputElement | null;

    this.displayValue.set(target?.value ?? '');
  }

  private refreshDisplayValue(): void {
    if (!this.isVisualFormatEnabled()) {
      this.displayValue.set(String(this.model().value ?? ''));

      return;
    }

    const sourceValue = this.model().value;

    const numericValue =
      typeof sourceValue === 'number'
        ? sourceValue
        : this.localeFormatService.parseNumber(sourceValue, this.resolveVisualLocale());

    if (numericValue === null || !Number.isFinite(numericValue)) {
      this.displayValue.set('');

      return;
    }

    const useGrouping = this.model()?.['visualFormatUseGrouping'];

    const minimumFractionDigits = this.model()?.['visualFormatMinFractionDigits'];

    const maximumFractionDigits = this.model()?.['visualFormatMaxFractionDigits'];

    this.displayValue.set(
      this.localeFormatService.formatNumber(numericValue, {
        locale: this.resolveVisualLocale(),

        useGrouping:
          useGrouping === undefined || useGrouping === null ? true : Boolean(useGrouping),

        minimumFractionDigits:
          minimumFractionDigits === null || minimumFractionDigits === undefined
            ? undefined
            : Number(minimumFractionDigits),

        maximumFractionDigits:
          maximumFractionDigits === null || maximumFractionDigits === undefined
            ? undefined
            : Number(maximumFractionDigits),
      }),
    );
  }

  private isControlShortcut(event: KeyboardEvent): boolean {
    const key = String(event.key ?? '').toLowerCase();

    if (!(event.ctrlKey || event.metaKey)) {
      return false;
    }

    return ['a', 'c', 'v', 'x', 'z', 'y'].includes(key);
  }

  private isNavigationKey(key: string): boolean {
    return [
      'Backspace',

      'Delete',

      'ArrowLeft',

      'ArrowRight',

      'ArrowUp',

      'ArrowDown',

      'Home',

      'End',

      'Tab',

      'Enter',

      'Escape',
    ].includes(key);
  }

  private buildCandidateValue(input: HTMLInputElement, fragment: string): string {
    const start = input.selectionStart ?? input.value.length;

    const end = input.selectionEnd ?? start;

    return `${input.value.slice(0, start)}${fragment}${input.value.slice(end)}`;
  }

  private isCandidateNumberInput(candidate: string): boolean {
    const normalized = String(candidate ?? '')
      .replace(/\s+/g, '')

      .trim();

    if (!normalized) {
      return true;
    }

    if (!/^[0-9.,\-]+$/.test(normalized)) {
      return false;
    }

    const minusCount = (normalized.match(/-/g) || []).length;

    if (minusCount > 1) {
      return false;
    }

    if (minusCount === 1 && !normalized.startsWith('-')) {
      return false;
    }

    const separatorCount = (normalized.match(/[.,]/g) || []).length;

    if (separatorCount > 1) {
      return false;
    }

    const maxFractionDigits = this.resolveConfiguredMaxFractionDigits();

    if (maxFractionDigits !== null) {
      const separatorIndex = Math.max(normalized.lastIndexOf(','), normalized.lastIndexOf('.'));

      if (separatorIndex >= 0) {
        const fractionPart = normalized.slice(separatorIndex + 1).replace(/[^0-9]/g, '');

        if (fractionPart.length > maxFractionDigits) {
          return false;
        }
      }
    }

    return true;
  }

  private resolveConfiguredMaxFractionDigits(): number | null {
    if (!this.isVisualFormatEnabled()) {
      return null;
    }

    const rawValue = this.model()?.['visualFormatMaxFractionDigits'];

    const parsedValue = Number(rawValue);

    if (!Number.isFinite(parsedValue)) {
      return null;
    }

    return Math.max(0, Math.min(20, Math.floor(parsedValue)));
  }
}
