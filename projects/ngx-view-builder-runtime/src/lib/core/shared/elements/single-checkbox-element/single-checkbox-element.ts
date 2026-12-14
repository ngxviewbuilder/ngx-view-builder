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
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { SingleCheckboxModel } from '../../models/elements/single-checkbox.model';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { DataService } from '../../services/data.service';
import { EventService } from '../../services/event.service';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { createElementTestId } from '../../utils/element-test-id';

@Component({
  selector: 'single-checkbox-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, DynamicTextPipe],
  templateUrl: './single-checkbox-element.html',
  styleUrl: './single-checkbox-element.scss',
})
export class SingleCheckboxElement implements OnInit, OnDestroy {
  model = input.required<SingleCheckboxModel>();

  protected readonly tid = createElementTestId(this.model, 'nvb-single-checkbox', 'single-checkbox');

  checked = signal<boolean>(false);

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
    this.syncCheckedState();
    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();
        if (!dataPath) {
          return;
        }
        const latestValue = this.dataService.getValue(dataPath);
        if (!Object.is(this.model().value, latestValue)) {
          this.model().value = latestValue as unknown as boolean;
        }
        this.syncCheckedState();
      },
      { injector: this.injector },
    );
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  onToggle(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (!target || this.isInteractionLocked()) {
      return;
    }
    this.model().setValue(Boolean(target.checked), 'change');
    this.syncCheckedState();
    this.runActions('input', this.model().value);
    this.runActions('change', this.model().value);
  }

  onFocus(): void {
    this.runActions('focus', this.model().value);
  }

  onBlur(): void {
    this.runActions('blur', this.model().value);
  }

  checkboxLabel(): string {
    const explicitLabel = String(this.model().checkboxLabel ?? '').trim();
    if (explicitLabel) {
      return explicitLabel;
    }
    const fallbackLabel = String(this.model().label ?? '').trim();
    return fallbackLabel || 'Selected';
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

  private syncCheckedState(): void {
    this.checked.set(this.model().isChecked());
  }

  private isInteractionLocked(): boolean {
    const model = this.model();
    if (!model) {
      return false;
    }
    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }
    return Boolean(model.disabled) || Boolean(model.readOnly);
  }
}
