export interface IPhoneCountryOption {
  isoCode: string;
  dialCode: string;
}

export const PHONE_COUNTRY_OPTIONS: IPhoneCountryOption[] = [
  { isoCode: 'LT', dialCode: '+370' },
  { isoCode: 'LV', dialCode: '+371' },
  { isoCode: 'EE', dialCode: '+372' },
  { isoCode: 'PL', dialCode: '+48' },
  { isoCode: 'DE', dialCode: '+49' },
  { isoCode: 'SE', dialCode: '+46' },
  { isoCode: 'NO', dialCode: '+47' },
  { isoCode: 'DK', dialCode: '+45' },
  { isoCode: 'FI', dialCode: '+358' },
  { isoCode: 'GB', dialCode: '+44' },
  { isoCode: 'IE', dialCode: '+353' },
  { isoCode: 'US', dialCode: '+1' },
];

export const PHONE_COUNTRY_PROPERTY_CHOICES = PHONE_COUNTRY_OPTIONS.map((country) => ({
  label: `${country.isoCode} (${country.dialCode})`,
  value: country.isoCode,
}));

export function resolvePhoneCountry(isoCode?: string | null): IPhoneCountryOption {
  const normalizedValue = String(isoCode ?? '').trim();
  const normalizedIsoCode = normalizedValue.toUpperCase();
  return (
    PHONE_COUNTRY_OPTIONS.find(
      (country) => country.isoCode === normalizedIsoCode || country.dialCode === normalizedValue,
    ) ?? PHONE_COUNTRY_OPTIONS[0]
  );
}

export function resolveAllowedPhoneCountries(
  rawAllowedValues?: string | null,
): IPhoneCountryOption[] {
  const normalizedCodes = String(rawAllowedValues ?? '')
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);

  if (!normalizedCodes.length) {
    return PHONE_COUNTRY_OPTIONS;
  }

  const allowed = PHONE_COUNTRY_OPTIONS.filter((country) =>
    normalizedCodes.includes(country.isoCode),
  );
  return allowed.length > 0 ? allowed : PHONE_COUNTRY_OPTIONS;
}
