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
import { NgClass } from '@angular/common';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { DynamicTableModel } from '../../models/elements/dynamic-table.model';
import { SliderModel } from '../../models/elements/slider.model';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'slider-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass],
  templateUrl: './slider-element.html',
  styleUrl: './slider-element.scss',
})
export class SliderElement implements OnInit, OnDestroy {
  model = input.required<SliderModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-slider', 'slider');

  sliderValue = signal<number>(0);

  useCompactStyle = signal<boolean>(false);

  private elementActionService = inject(ElementActionService);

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
    this.syncFromModelValue();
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
        this.syncFromModelValue();
      },
      { injector: this.injector },
    );
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  onInput(event: Event): void {
    if (this.model().disabled || this.model().readOnly) {
      this.syncFromModelValue();
      return;
    }
    const value = this.readEventValue(event);
    if (value === null) {
      return;
    }
    this.sliderValue.set(value);
    this.model().setValueFromNumber(value, 'input');
    this.runActions('input', value);
  }

  onChange(event: Event): void {
    if (this.model().disabled || this.model().readOnly) {
      this.syncFromModelValue();
      return;
    }
    const value = this.readEventValue(event);
    if (value === null) {
      return;
    }
    this.sliderValue.set(value);
    this.model().setValueFromNumber(value, 'change');
    this.runActions('change', value);
  }

  onFocus(): void {
    this.runActions('focus', this.sliderValue());
  }

  onBlur(): void {
    this.runActions('blur', this.sliderValue());
  }

  displayValue(): string {
    return String(this.sliderValue());
  }

  private runActions(trigger: ElementActionTrigger, value?: unknown): void {
    const resolvedValue = value !== undefined ? value : this.sliderValue();
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value: resolvedValue,
      item: null,
      row: null,
    };
    if (elementName) {
      runtimeContext[elementName] = resolvedValue;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      trigger,
      runtimeContext,
    );
  }

  private readEventValue(event: Event): number | null {
    const target = event.target as HTMLInputElement | null;
    if (!target) {
      return null;
    }
    const parsed = Number(target.value);
    if (!Number.isFinite(parsed)) {
      return null;
    }
    return parsed;
  }

  private syncFromModelValue(): void {
    const minValue = this.model().resolveMin();
    const maxValue = this.model().resolveMax();
    const rawModelValue = this.model().value;
    const parsedModelValue =
      typeof rawModelValue === 'number' ? rawModelValue : Number(rawModelValue);
    const fallbackValue = Number.isFinite(parsedModelValue) ? parsedModelValue : minValue;
    const boundedValue = Math.max(minValue, Math.min(maxValue, fallbackValue));
    this.sliderValue.set(boundedValue);
  }
}
