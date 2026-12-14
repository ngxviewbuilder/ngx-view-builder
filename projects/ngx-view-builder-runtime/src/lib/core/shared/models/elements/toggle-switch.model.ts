import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';
import { ToggleSwitchMode, ToggleSwitchShape } from './toggle-switch.types';

export type { ToggleSwitchMode, ToggleSwitchShape } from './toggle-switch.types';

export class ToggleSwitchModel extends ElementBaseModel {
  toggleMode: ToggleSwitchMode = 'checkbox';

  shape: ToggleSwitchShape = 'round';

  trueValue: unknown = true;

  falseValue: unknown = false;

  hideLabel: boolean = false;

  trueLabel = 'On';

  falseLabel = 'Off';

  @IgnoreInJson()
  dataService: DataService;

  constructor(data: Partial<ToggleSwitchModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService as DataService;
    this.toggleMode = this.resolveMode(this.toggleMode);
    this.shape =
      String(this.shape ?? '')
        .trim()
        .toLowerCase() === 'square'
        ? 'square'
        : 'round';
    this.trueLabel = String(this.trueLabel ?? 'On').trim() || 'On';
    this.falseLabel = String(this.falseLabel ?? 'Off').trim() || 'Off';
    if (this.value === undefined) {
      this.value = this.resolveFalseValue();
    } else if (this.toggleMode === 'checkbox') {
      this.value = this.parseBoolean(this.value);
    }
  }

  @IgnoreInJson()
  isChecked(): boolean {
    if (this.toggleMode === 'checkbox') {
      return this.parseBoolean(this.value);
    }
    return this.areValuesEqual(this.value, this.resolveTrueValue());
  }

  @IgnoreInJson()
  toggle(trigger: ValueChangeTrigger = 'change'): void {
    this.setChecked(!this.isChecked(), trigger);
  }

  @IgnoreInJson()
  setChecked(checked: boolean, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const nextValue = checked ? this.resolveTrueValue() : this.resolveFalseValue();
    this.dataService?.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: nextValue,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = nextValue;
  }

  @IgnoreInJson()
  resolveTrueValue(): unknown {
    if (this.toggleMode === 'checkbox') {
      return true;
    }
    return this.parseCustomValue(this.trueValue);
  }

  @IgnoreInJson()
  resolveFalseValue(): unknown {
    if (this.toggleMode === 'checkbox') {
      return false;
    }
    return this.parseCustomValue(this.falseValue);
  }

  private resolveMode(value: unknown): ToggleSwitchMode {
    return String(value ?? '')
      .trim()
      .toLowerCase() === 'toggle'
      ? 'toggle'
      : 'checkbox';
  }

  private parseBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') {
      return value;
    }
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (!normalized) {
      return false;
    }
    if (
      normalized === 'true' ||
      normalized === '1' ||
      normalized === 'yes' ||
      normalized === 'on'
    ) {
      return true;
    }
    if (
      normalized === 'false' ||
      normalized === '0' ||
      normalized === 'no' ||
      normalized === 'off'
    ) {
      return false;
    }
    return Boolean(value);
  }

  private parseCustomValue(rawValue: unknown): unknown {
    if (rawValue === null || rawValue === undefined) {
      return rawValue;
    }
    if (typeof rawValue !== 'string') {
      return rawValue;
    }
    const normalized = rawValue.trim();
    if (!normalized) {
      return '';
    }
    if (normalized === 'true') {
      return true;
    }
    if (normalized === 'false') {
      return false;
    }
    if (normalized === 'null') {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      const parsedNumber = Number(normalized);
      if (Number.isFinite(parsedNumber)) {
        return parsedNumber;
      }
    }
    if (
      (normalized.startsWith('{') && normalized.endsWith('}')) ||
      (normalized.startsWith('[') && normalized.endsWith(']')) ||
      (normalized.startsWith('"') && normalized.endsWith('"'))
    ) {
      try {
        return JSON.parse(normalized) as unknown;
      } catch {
        return normalized;
      }
    }
    return normalized;
  }

  private areValuesEqual(left: unknown, right: unknown): boolean {
    if (Object.is(left, right)) {
      return true;
    }
    return this.toComparable(left) === this.toComparable(right);
  }

  private toComparable(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  }
}
