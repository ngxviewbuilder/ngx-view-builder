import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';

export type { NumberStepperOrientation } from './number-stepper.types';

export class NumberStepperModel extends ElementBaseModel {
  min: number | null = null;

  max: number | null = null;

  step = 1;

  @IgnoreInJson()
  dataService: DataService;

  constructor(data: Partial<NumberStepperModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService as DataService;
    const parsedStep = Number(this.step ?? 1);
    this.step = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 1;
    if (this.value === undefined || this.value === null) {
      this.value = 0;
    }
    this.value = this.clamp(Number(this.value ?? 0));
  }

  @IgnoreInJson()
  get numericValue(): number {
    const n = Number(this.value ?? 0);
    return Number.isFinite(n) ? n : 0;
  }

  @IgnoreInJson()
  canDecrement(): boolean {
    if (this.min !== null && this.min !== undefined) {
      return this.numericValue > Number(this.min);
    }
    return true;
  }

  @IgnoreInJson()
  canIncrement(): boolean {
    if (this.max !== null && this.max !== undefined) {
      return this.numericValue < Number(this.max);
    }
    return true;
  }

  @IgnoreInJson()
  increment(trigger: ValueChangeTrigger = 'change'): void {
    if (this.isLocked() || !this.canIncrement()) {
      return;
    }
    this.applyValue(this.clamp(this.numericValue + this.step), trigger);
  }

  @IgnoreInJson()
  decrement(trigger: ValueChangeTrigger = 'change'): void {
    if (this.isLocked() || !this.canDecrement()) {
      return;
    }
    this.applyValue(this.clamp(this.numericValue - this.step), trigger);
  }

  @IgnoreInJson()
  private applyValue(next: number, trigger: ValueChangeTrigger): void {
    this.dataService?.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: next,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = next;
  }

  @IgnoreInJson()
  private clamp(n: number): number {
    let result = Number.isFinite(n) ? n : 0;
    if (this.min !== null && this.min !== undefined) {
      result = Math.max(result, Number(this.min));
    }
    if (this.max !== null && this.max !== undefined) {
      result = Math.min(result, Number(this.max));
    }
    return result;
  }

  @IgnoreInJson()
  private isLocked(): boolean {
    return (
      Boolean(this.disabled) ||
      Boolean(this.readOnly) ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    );
  }
}
