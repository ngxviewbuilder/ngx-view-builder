import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { RadioInputModel } from './radio-input.model';

export class SelectButtonModel extends RadioInputModel {
  multiple = false;

  allowEmpty = false;

  showSelectedIcon = false;

  size: 'small' | 'normal' | 'large' = 'normal';

  variant: 'buttons' | 'segmented' = 'buttons';

  orientation: 'horizontal' | 'vertical' = 'horizontal';

  tone: 'primary' | 'neutral' | 'success' | 'info' | 'warning' | 'risk' = 'primary';

  color?: string;

  textColor?: string;

  constructor(data: Partial<SelectButtonModel>, dataService?: DataService) {
    super(data, dataService);
    if (data) {
      this.multiple = data.multiple ?? this.multiple;
      this.allowEmpty = data.allowEmpty ?? this.allowEmpty;
      this.showSelectedIcon = data.showSelectedIcon ?? this.showSelectedIcon;
      this.size = data.size ?? this.size;
      this.variant = data.variant ?? this.variant;
      this.orientation = data.orientation ?? this.orientation;
      this.tone = data.tone ?? this.tone;
      this.color = data.color ?? this.color;
      this.textColor = data.textColor ?? this.textColor;
    }
    this.showInline = true;
    this.multiple = this.normalizeBooleanFlag(this.multiple);
    this.allowEmpty = this.normalizeBooleanFlag(this.allowEmpty);
    this.showSelectedIcon = this.normalizeBooleanFlag(this.showSelectedIcon);
    const normalizedSize = String(this.size ?? 'normal')
      .trim()
      .toLowerCase();
    this.size =
      normalizedSize === 'small' || normalizedSize === 'large' ? normalizedSize : 'normal';
    const normalizedVariant = String(this.variant ?? 'buttons')
      .trim()
      .toLowerCase();
    this.variant = normalizedVariant === 'segmented' ? 'segmented' : 'buttons';
    const normalizedOrientation = String(this.orientation ?? 'horizontal')
      .trim()
      .toLowerCase();
    this.orientation = normalizedOrientation === 'vertical' ? 'vertical' : 'horizontal';
    const normalizedTone = String(this.tone ?? 'primary')
      .trim()
      .toLowerCase();
    this.tone =
      normalizedTone === 'neutral' ||
      normalizedTone === 'success' ||
      normalizedTone === 'info' ||
      normalizedTone === 'warning' ||
      normalizedTone === 'risk' ||
      normalizedTone === 'danger'
        ? normalizedTone === 'danger'
          ? 'risk'
          : normalizedTone
        : 'primary';
    this.color = String(this.color ?? '').trim();
    this.textColor = String(this.textColor ?? '').trim();
    if (this.multiple) {
      this.value = Array.isArray(this.value) ? [...this.value] : [];
      return;
    }
    if (Array.isArray(this.value)) {
      this.value = this.value.length > 0 ? this.value[0] : null;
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
    if (!this.multiple) {
      const nextValue = Array.isArray(value) ? (value.length > 0 ? value[0] : null) : value;
      super.setValue(nextValue, trigger);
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

  private normalizeBooleanFlag(value: unknown): boolean {
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (!normalized) {
        return false;
      }
      return (
        normalized !== 'false' && normalized !== '0' && normalized !== 'off' && normalized !== 'no'
      );
    }
    return Boolean(value);
  }
}
