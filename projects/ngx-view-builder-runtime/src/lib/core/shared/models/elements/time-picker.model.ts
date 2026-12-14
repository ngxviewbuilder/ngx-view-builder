import { ElementBaseModel } from '../structure/element-base.model';
import { TimePickerFormat } from './time-picker.types';

export type { TimePickerFormat } from './time-picker.types';

export class TimePickerModel extends ElementBaseModel {
  format: TimePickerFormat = 'locale';

  minuteStep = 1;

  min: string | null = null;

  max: string | null = null;

  override placeholder = '';

  constructor(data?: Partial<TimePickerModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    const fmt = String(this.format ?? '')
      .trim()
      .toLowerCase();
    this.format = fmt === '12h' || fmt === '24h' ? fmt : 'locale';
    const step = Number(this.minuteStep ?? 1);
    this.minuteStep = Number.isFinite(step) && step > 0 ? Math.floor(step) : 1;
  }
}
