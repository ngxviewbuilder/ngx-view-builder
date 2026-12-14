export interface ILocaleChoice {
  label: string;
  value: string;
}

export const APPLICATION_LOCALE_VALUE = '';

export const LOCALE_CHOICES: ILocaleChoice[] = [
  { label: 'Application locale', value: APPLICATION_LOCALE_VALUE },
  { label: 'English (United States) - en-US', value: 'en-US' },
  { label: 'English (United Kingdom) - en-GB', value: 'en-GB' },
  { label: 'German (Germany) - de-DE', value: 'de-DE' },
  { label: 'French (France) - fr-FR', value: 'fr-FR' },
  { label: 'Spanish (Spain) - es-ES', value: 'es-ES' },
  { label: 'Italian (Italy) - it-IT', value: 'it-IT' },
  { label: 'Polish (Poland) - pl-PL', value: 'pl-PL' },
  { label: 'Lithuanian (Lithuania) - lt-LT', value: 'lt-LT' },
  { label: 'Latvian (Latvia) - lv-LV', value: 'lv-LV' },
  { label: 'Estonian (Estonia) - et-EE', value: 'et-EE' },
  { label: 'Dutch (Netherlands) - nl-NL', value: 'nl-NL' },
  { label: 'Swedish (Sweden) - sv-SE', value: 'sv-SE' },
  { label: 'Norwegian Bokmal (Norway) - nb-NO', value: 'nb-NO' },
  { label: 'Danish (Denmark) - da-DK', value: 'da-DK' },
  { label: 'Finnish (Finland) - fi-FI', value: 'fi-FI' },
  { label: 'Portuguese (Portugal) - pt-PT', value: 'pt-PT' },
  { label: 'Portuguese (Brazil) - pt-BR', value: 'pt-BR' },
  { label: 'Czech (Czechia) - cs-CZ', value: 'cs-CZ' },
  { label: 'Slovak (Slovakia) - sk-SK', value: 'sk-SK' },
  { label: 'Ukrainian (Ukraine) - uk-UA', value: 'uk-UA' },
  { label: 'Russian (Russia) - ru-RU', value: 'ru-RU' },
  { label: 'Chinese (China) - zh-CN', value: 'zh-CN' },
  { label: 'Japanese (Japan) - ja-JP', value: 'ja-JP' },
];
