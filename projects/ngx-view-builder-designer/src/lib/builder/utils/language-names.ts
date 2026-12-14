/**
 * Languages offered when a view gets a new translation. Any other BCP 47 code can still be
 * typed; these are the ones people pick most, so they come with a name to search by.
 */
export const COMMON_LANGUAGE_CODES = [
  'en', 'lt', 'lv', 'et', 'pl', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'sv', 'da', 'fi', 'nb',
  'cs', 'sk', 'sl', 'hr', 'sr', 'hu', 'ro', 'bg', 'el', 'uk', 'ru', 'tr', 'ar', 'he', 'hi',
  'ja', 'ko', 'zh',
];

const displayNamesCache = new Map<string, Intl.DisplayNames | null>();

function displayNames(locale: string): Intl.DisplayNames | null {
  if (!displayNamesCache.has(locale)) {
    try {
      displayNamesCache.set(locale, new Intl.DisplayNames([locale, 'en'], { type: 'language' }));
    } catch {
      displayNamesCache.set(locale, null);
    }
  }
  return displayNamesCache.get(locale) ?? null;
}

/** "Lithuanian" for "lt", in the builder's own UI language; the code itself when unknown. */
export function languageName(code: string, uiLocale = 'en'): string {
  const normalized = String(code ?? '').trim();
  if (!normalized) {
    return '';
  }
  try {
    const name = displayNames(uiLocale || 'en')?.of(normalized);
    return name && name.toLowerCase() !== normalized.toLowerCase() ? name : normalized;
  } catch {
    return normalized;
  }
}

/** Normalises what a person typed ("LT", " lt ", "Lithuanian") to a language code, or ''. */
export function resolveLanguageCode(input: string, uiLocale = 'en'): string {
  const value = String(input ?? '').trim();
  if (!value) {
    return '';
  }
  const lower = value.toLowerCase();
  const exact = COMMON_LANGUAGE_CODES.find(
    (code) => code === lower || languageName(code, uiLocale).toLowerCase() === lower,
  );
  if (exact) {
    return exact;
  }
  // "Lith" in the filter box and Enter means Lithuanian, the way the menu narrowed it.
  if (lower.length >= 3) {
    const byPrefix = COMMON_LANGUAGE_CODES.find((code) =>
      languageName(code, uiLocale).toLowerCase().startsWith(lower),
    );
    if (byPrefix) {
      return byPrefix;
    }
  }
  try {
    return Intl.getCanonicalLocales(value)[0] ?? '';
  } catch {
    return '';
  }
}
