import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { ElementBaseModel } from '../structure/element-base.model';
import { resolvePhoneCountry } from '../../datasets/phone-country-options.dataset';
import { IPhoneInputValue } from './phone-input.types';

export type { IPhoneInputValue } from './phone-input.types';

export class PhoneInputModel extends ElementBaseModel {
  defaultCountryCode = 'LT';
  allowedCountryCodes = '';
  autocomplete = 'tel';

  @IgnoreInJson()
  dataService: DataService;

  constructor(data: Partial<PhoneInputModel>, dataService?: DataService) {
    super();
    if (data) Object.assign(this, data);
    this.dataService = dataService as DataService;
    this.defaultCountryCode =
      String(this.defaultCountryCode ?? 'LT')
        .trim()
        .toUpperCase() || 'LT';
    this.allowedCountryCodes = String(this.allowedCountryCodes ?? '').trim();
    this.autocomplete = String(this.autocomplete ?? 'tel').trim() || 'tel';
    this.value = this.normalizeValue(this.value);
  }

  @IgnoreInJson()
  setValueFromParts(
    countryIso: string,
    numberValue: string | null | undefined,
    trigger: ValueChangeTrigger = 'change',
  ): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }

    const normalizedNumber = String(numberValue ?? '').trim();
    if (!normalizedNumber) {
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

    const country = resolvePhoneCountry(countryIso || this.defaultCountryCode);
    const nextValue: IPhoneInputValue = {
      countryIso: country.isoCode,
      countryCode: country.dialCode,
      number: normalizedNumber,
    };

    this.dataService.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: nextValue,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = nextValue;
  }

  private normalizeValue(value: unknown): IPhoneInputValue | null {
    if (!value || typeof value !== 'object') {
      return null;
    }
    const rawValue = value as Record<string, unknown>;
    const normalizedNumber = String(rawValue['number'] ?? '').trim();
    if (!normalizedNumber) {
      return null;
    }
    const country = resolvePhoneCountry(
      String(rawValue['countryIso'] ?? rawValue['countryCode'] ?? this.defaultCountryCode),
    );
    return {
      countryIso: country.isoCode,
      countryCode: country.dialCode,
      number: normalizedNumber,
    };
  }
}
