import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { SelectInputModel } from './select-input.model';

export class MultiSelectInputModel extends SelectInputModel {
  override value: unknown[] = [];

  constructor(data: Partial<MultiSelectInputModel>, dataService?: DataService) {
    super(data, dataService);
    if (!Array.isArray(this.value)) {
      this.value = [];
    }
  }

  @IgnoreInJson()
  override setValue(value: unknown, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const nextValue = Array.isArray(value) ? [...value] : [];
    if (nextValue.length === 0) {
      const oldValue = this.value;
      this.value = [];
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
      return;
    }
    this.dataService.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: nextValue,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = nextValue;
  }
}
