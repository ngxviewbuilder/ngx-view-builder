import { DataService } from '../../services/data.service';
import { LocaleFormatService } from '../../services/locale-format.service';
import { NumberInputModel } from './number-input.model';

export class SliderModel extends NumberInputModel {
  min = 0;

  max = 100;

  step = 1;

  showValueLabel = true;

  constructor(
    data: Partial<SliderModel>,
    dataService?: DataService,
    localeFormatService?: LocaleFormatService,
  ) {
    super(data, dataService, localeFormatService);
    this.min = this.normalizeNumber(data?.min, 0);
    this.max = this.normalizeNumber(data?.max, 100);
    this.step = this.normalizeStep(data?.step);
    this.showValueLabel = data?.showValueLabel !== false;
    if (this.max < this.min) {
      const nextMax = this.min;
      this.min = this.max;
      this.max = nextMax;
    }
  }

  resolveMin(): number {
    return this.min;
  }

  resolveMax(): number {
    return this.max;
  }

  resolveStep(): number {
    return this.step;
  }

  private normalizeNumber(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return parsed;
  }

  private normalizeStep(value: unknown): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return 1;
    }
    return parsed;
  }
}
