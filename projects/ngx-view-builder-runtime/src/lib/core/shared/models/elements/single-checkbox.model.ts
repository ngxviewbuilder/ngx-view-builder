import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';

export class SingleCheckboxModel extends ElementBaseModel {
  checkboxLabel = 'Selected';

  override value: boolean = false;

  @IgnoreInJson()
  dataService: DataService;

  constructor(data: Partial<SingleCheckboxModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService as DataService;
    this.checkboxLabel = String(this.checkboxLabel ?? 'Selected').trim() || 'Selected';
    this.value = this.parseBoolean(this.value);
  }

  @IgnoreInJson()
  isChecked(): boolean {
    return this.parseBoolean(this.value);
  }

  @IgnoreInJson()
  setValue(value: unknown, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const nextValue = this.parseBoolean(value);
    this.dataService?.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: nextValue,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = nextValue;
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
}
