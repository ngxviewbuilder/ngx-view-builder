import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { LocaleFormatService } from '../../services/locale-format.service';

export class NumberInputModel extends ElementBaseModel {
  valueStorageType?: 'number' | 'string' = 'number';

  @IgnoreInJson()
  dataService: DataService;

  @IgnoreInJson()
  localeFormatService?: LocaleFormatService;

  constructor(
    data: Partial<NumberInputModel>,
    dataService?: DataService,
    localeFormatService?: LocaleFormatService,
  ) {
    super();
    if (data) Object.assign(this, data);
    this.valueStorageType = this.resolveStorageType();
    this.dataService = dataService;
    this.localeFormatService = localeFormatService;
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
    const numericValue =
      el.type === 'number' && !Number.isNaN(el.valueAsNumber)
        ? el.valueAsNumber
        : this.parseRawNumber(el.value);
    this.setValueFromNumber(numericValue, trigger);
  }

  @IgnoreInJson()
  setValueFromNumber(
    value: number | null | undefined,
    trigger: ValueChangeTrigger = 'change',
  ): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    if (value === null || value === undefined) {
      const oldValue = this.value;
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
      return;
    }
    const numericValue = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numericValue)) {
      const oldValue = this.value;
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
      return;
    }
    const normalizedNumericValue = this.applyConfiguredFractionDigits(numericValue);
    const nextValue = this.toStoredValue(normalizedNumericValue);
    this.dataService.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: nextValue,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = nextValue;
  }

  private parseRawNumber(rawValue: unknown): number | null {
    const normalized = String(rawValue ?? '').trim();
    if (!normalized) {
      return null;
    }
    const sanitized = normalized.replace(/\s+/g, '').replace(/,/g, '.');
    const parsed = Number(sanitized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private toStoredValue(value: number): number | string {
    if (this.resolveStorageType() === 'string') {
      return this.formatValueForStringStorage(value);
    }
    return value;
  }

  private resolveStorageType(): 'number' | 'string' {
    const rawType = String((this as Record<string, unknown>)['valueStorageType'] ?? 'number')
      .trim()
      .toLowerCase();
    return rawType === 'string' ? 'string' : 'number';
  }

  private stringifyNumericValue(value: number): string {
    if (!Number.isFinite(value)) {
      return '';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    const rounded = Number(value.toFixed(12));
    return String(rounded)
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '');
  }

  private formatValueForStringStorage(value: number): string {
    if (!Boolean((this as Record<string, unknown>)['visualFormatEnabled'])) {
      return this.stringifyNumericValue(value);
    }
    const locale = this.resolveLocale();
    const useGrouping = this.resolveUseGrouping();
    const minimumFractionDigits = this.resolveMinFractionDigits();
    const maximumFractionDigits = this.resolveMaxFractionDigits();
    if (this.localeFormatService) {
      return this.localeFormatService.formatNumber(value, {
        locale,
        useGrouping,
        minimumFractionDigits: minimumFractionDigits ?? undefined,
        maximumFractionDigits: maximumFractionDigits ?? undefined,
      });
    }
    return new Intl.NumberFormat(locale, {
      useGrouping,
      minimumFractionDigits: minimumFractionDigits ?? undefined,
      maximumFractionDigits: maximumFractionDigits ?? undefined,
    }).format(value);
  }

  private applyConfiguredFractionDigits(value: number): number {
    const maxFractionDigits = this.resolveMaxFractionDigits();
    if (maxFractionDigits === null) {
      return value;
    }
    return Number(value.toFixed(maxFractionDigits));
  }

  private resolveMaxFractionDigits(): number | null {
    if (!Boolean((this as Record<string, unknown>)['visualFormatEnabled'])) {
      return null;
    }
    const rawMaxDigits = (this as Record<string, unknown>)['visualFormatMaxFractionDigits'];
    const parsedMaxDigits = Number(rawMaxDigits);
    if (!Number.isFinite(parsedMaxDigits)) {
      return null;
    }
    return Math.max(0, Math.min(20, Math.floor(parsedMaxDigits)));
  }

  private resolveMinFractionDigits(): number | null {
    if (!Boolean((this as Record<string, unknown>)['visualFormatEnabled'])) {
      return null;
    }
    const rawMinDigits = (this as Record<string, unknown>)['visualFormatMinFractionDigits'];
    const parsedMinDigits = Number(rawMinDigits);
    if (!Number.isFinite(parsedMinDigits)) {
      return null;
    }
    const normalizedMinDigits = Math.max(0, Math.min(20, Math.floor(parsedMinDigits)));
    const maxFractionDigits = this.resolveMaxFractionDigits();
    if (maxFractionDigits === null) {
      return normalizedMinDigits;
    }
    return Math.min(normalizedMinDigits, maxFractionDigits);
  }

  private resolveLocale(): string {
    const configuredLocale = String(
      (this as Record<string, unknown>)['visualFormatLocale'] ?? '',
    ).trim();
    if (this.localeFormatService) {
      return this.localeFormatService.resolveLocale(configuredLocale);
    }
    return configuredLocale || 'lt-LT';
  }

  private resolveUseGrouping(): boolean {
    const rawGrouping = (this as Record<string, unknown>)['visualFormatUseGrouping'];
    return rawGrouping === undefined || rawGrouping === null ? true : Boolean(rawGrouping);
  }
}
