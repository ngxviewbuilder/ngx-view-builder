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
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { NumberStepperModel } from '../../models/elements/number-stepper.model';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';

import { createElementTestId } from '../../utils/element-test-id';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

@Component({
  selector: 'number-stepper-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [UiTranslatePipe, ElementWrapper],

  templateUrl: './number-stepper-element.html',

  styleUrl: './number-stepper-element.scss',
})
export class NumberStepperElement implements OnInit, OnDestroy {
  model = input.required<NumberStepperModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-number-stepper', 'number-stepper');

  displayValue = signal<number>(0);

  // The model's value is not a signal, so both read displayValue to re-run whenever the
  // value moves; otherwise a stepper starting at min keeps "minus" disabled forever.
  canDecrement = computed(() => {
    this.displayValue();
    return this.model().canDecrement();
  });

  canIncrement = computed(() => {
    this.displayValue();
    return this.model().canIncrement();
  });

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
    this.syncDisplayValue();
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
        this.syncDisplayValue();
      },
      { injector: this.injector },
    );
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  onDecrement(): void {
    this.model().decrement('change');
    this.syncDisplayValue();
    this.runActions('change', this.model().value);
  }

  onIncrement(): void {
    this.model().increment('change');
    this.syncDisplayValue();
    this.runActions('change', this.model().value);
  }

  private syncDisplayValue(): void {
    this.displayValue.set(this.model().numericValue);
  }

  private runActions(trigger: ElementActionTrigger, value?: unknown): void {
    const resolvedValue = value !== undefined ? value : this.model().value;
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
}
