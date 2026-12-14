import { ElementBaseModel } from '../structure/element-base.model';
import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ValueChangeTrigger } from '../../interfaces/event.interface';

export class TextAreaModel extends ElementBaseModel {
  rows: number = 3;
  showMaxLengthCounter = true;

  @IgnoreInJson()
  dataService: DataService;

  constructor(data: Partial<TextAreaModel>, dataService?: DataService) {
    super();
    if (data) Object.assign(this, data);
    this.dataService = dataService;
  }

  @IgnoreInJson()
  setValue(event: Event, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const el = event.target as HTMLInputElement;
    if (!el.value) {
      const oldValue = this.value;
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
    } else {
      this.dataService.onValueChanging.fire({
        dataPath: this.dataPath,
        newValue: el.value,
        oldValue: this.value,
        sender: this,
        trigger,
      });
      this.value = el.value;
    }
  }
}
