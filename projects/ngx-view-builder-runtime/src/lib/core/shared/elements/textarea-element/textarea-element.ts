import {
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DynamicTableModel } from '../../models/elements/dynamic-table.model';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NgClass } from '@angular/common';
import { TextAreaModel } from '../../models/elements/textarea.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { InputMaskService } from '../../services/input-mask.service';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'textarea-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, DynamicTextPipe],
  templateUrl: './textarea-element.html',
  styleUrl: './textarea-element.scss',
})
export class TextAreaElement implements OnInit, OnDestroy {
  model = input.required<TextAreaModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-textarea', 'textarea');

  useCompactStyle = signal<boolean>(false);

  displayValue = signal<string>('');

  isEditing = signal<boolean>(false);

  maxLength = computed<number>(() => {
    const rawValue = Number(this.model()?.['maxlength']);
    if (!Number.isFinite(rawValue) || rawValue <= 0) {
      return 0;
    }
    return Math.floor(rawValue);
  });

  showMaxLengthCounter = computed<boolean>(() => {
    if (this.maxLength() <= 0) {
      return false;
    }
    const configured = this.model()?.['showMaxLengthCounter'];
    if (configured === undefined || configured === null) {
      return true;
    }
    return Boolean(configured);
  });

  currentLength = computed<number>(() => String(this.displayValue() ?? '').length);

  private elementActionService = inject(ElementActionService);

  private inputMaskService = inject(InputMaskService);

  private dataService = inject(DataService);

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

  private isValueComputedOrLocked(): boolean {
    const model = this.model();
    return (
      Boolean(model?.readOnly) ||
      Boolean(model?.disabled) ||
      String(model?.expression ?? '').trim().length > 0
    );
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  onInput(event: Event): void {
    this.applyMask(event);
    this.syncDisplayValue(event);
    if (this.shouldCommitForTrigger('input')) {
      this.model().setValue(event, 'input');
    }
    this.runActions('input', event);
  }

  onChange(event: Event): void {
    this.applyMask(event);
    this.syncDisplayValue(event);
    if (this.shouldCommitForTrigger('change')) {
      this.model().setValue(event, 'change');
    }
    this.runActions('change', event);
  }

  onBlur(event: Event): void {
    this.isEditing.set(false);
    this.model().setValue(event, 'blur');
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

  private resolveInputValue(event?: Event): string {
    const target = event?.target as HTMLTextAreaElement | null;
    if (!target) {
      return this.displayValue();
    }
    return target.value ?? '';
  }

  private syncDisplayValue(event: Event): void {
    const target = event?.target as HTMLTextAreaElement | null;
    this.displayValue.set(target?.value ?? '');
  }

  private refreshDisplayValue(): void {
    this.displayValue.set(String(this.model().value ?? ''));
  }

  private applyMask(event: Event): void {
    const target = event?.target as HTMLTextAreaElement | null;
    if (!target) {
      return;
    }
    const maskType = this.model()?.['maskType'] ?? 'none';
    const maskPattern = this.model()?.['maskPattern'] ?? '';
    const maskedValue = this.inputMaskService.applyMask(target.value ?? '', maskType, maskPattern);
    if (maskedValue !== target.value) {
      target.value = maskedValue;
    }
    this.displayValue.set(target.value ?? '');
  }
}
