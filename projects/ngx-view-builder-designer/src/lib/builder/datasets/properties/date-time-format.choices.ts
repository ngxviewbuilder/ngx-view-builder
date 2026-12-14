import { ChoiceModel } from '@ngxviewbuilder/runtime';
import { PropertyModel } from '@ngxviewbuilder/runtime';

const CUSTOM_FORMAT_CHOICE: ChoiceModel = {
  label: 'Custom',
  value: 'custom',
};

export const TIME_PICKER_FORMAT_CHOICES: ChoiceModel[] = [
  { label: 'Application locale', value: 'locale' },
  { label: '24h', value: '24h' },
  { label: '12h (AM/PM)', value: '12h' },
];

export const DATE_OUTPUT_FORMAT_CHOICES: ChoiceModel[] = [
  { label: 'Locale/default', value: '' },
  { label: 'YYYY-MM-DD', value: 'YYYY-MM-DD' },
  { label: 'DD/MM/YYYY', value: 'DD/MM/YYYY' },
  { label: 'MM/DD/YYYY', value: 'MM/DD/YYYY' },
  { label: 'DD.MM.YYYY', value: 'DD.MM.YYYY' },
  { label: 'YYYY/MM/DD', value: 'YYYY/MM/DD' },
  CUSTOM_FORMAT_CHOICE,
];

const TIME_OUTPUT_FORMAT_CHOICES: ChoiceModel[] = [
  { label: 'Locale/default', value: '' },
  { label: 'HH:mm', value: 'HH:mm' },
  { label: 'HH:mm:ss', value: 'HH:mm:ss' },
  CUSTOM_FORMAT_CHOICE,
];

const DATETIME_OUTPUT_FORMAT_CHOICES: ChoiceModel[] = [
  { label: 'Locale/default', value: '' },
  { label: 'YYYY-MM-DDTHH:mm', value: 'YYYY-MM-DDTHH:mm' },
  { label: 'YYYY-MM-DD HH:mm', value: 'YYYY-MM-DD HH:mm' },
  { label: 'DD/MM/YYYY HH:mm', value: 'DD/MM/YYYY HH:mm' },
  { label: 'MM/DD/YYYY HH:mm', value: 'MM/DD/YYYY HH:mm' },
  { label: 'DD.MM.YYYY HH:mm', value: 'DD.MM.YYYY HH:mm' },
  CUSTOM_FORMAT_CHOICE,
];

const DATETIME_WITH_SECONDS_OUTPUT_FORMAT_CHOICES: ChoiceModel[] = [
  { label: 'Locale/default', value: '' },
  { label: 'YYYY-MM-DDTHH:mm:ss', value: 'YYYY-MM-DDTHH:mm:ss' },
  { label: 'YYYY-MM-DD HH:mm:ss', value: 'YYYY-MM-DD HH:mm:ss' },
  { label: 'DD/MM/YYYY HH:mm:ss', value: 'DD/MM/YYYY HH:mm:ss' },
  { label: 'MM/DD/YYYY HH:mm:ss', value: 'MM/DD/YYYY HH:mm:ss' },
  { label: 'DD.MM.YYYY HH:mm:ss', value: 'DD.MM.YYYY HH:mm:ss' },
  CUSTOM_FORMAT_CHOICE,
];

export function resolveDatePickerOutputFormatChoices(
  properties: Record<string, PropertyModel>,
): ChoiceModel[] {
  const mode = String(properties?.['pickerMode']?.value ?? 'date')
    .trim()
    .toLowerCase();
  const includeSeconds = Boolean(properties?.['includeSeconds']?.value);

  if (mode === 'time') {
    return TIME_OUTPUT_FORMAT_CHOICES;
  }

  if (mode === 'datetime') {
    return includeSeconds
      ? DATETIME_WITH_SECONDS_OUTPUT_FORMAT_CHOICES
      : DATETIME_OUTPUT_FORMAT_CHOICES;
  }

  return DATE_OUTPUT_FORMAT_CHOICES;
}
