import { Injectable, inject, signal } from '@angular/core';
import { EventEmitter } from '../events/event-emitter';
import { EN_UI_DICTIONARY } from '../i18n/en';
import { autoTranslateUiKey } from '../i18n/auto-ui-translation';
import { NGX_VIEW_BUILDER_UI_TRANSLATIONS } from '../providers/provide-ngx-view-builder-ui-translations';

export type UiDictionary = Record<string, string>;

export type UiDictionaries = Record<string, UiDictionary>;

function repairEncoding(value: string): string {
  let normalized = String(value ?? '');
  const suspiciousPattern = /[ÃÂÅÄâ�]/;

  if (!suspiciousPattern.test(normalized)) {
    return normalized;
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!suspiciousPattern.test(normalized)) {
      break;
    }

    try {
      const bytes = Uint8Array.from(
        Array.from(normalized).map((char) => char.charCodeAt(0) & 0xff),
      );
      const repaired = new TextDecoder('utf-8').decode(bytes);

      if (!repaired || repaired.includes('�') || repaired === normalized) {
        break;
      }

      normalized = repaired;
    } catch {
      break;
    }
  }

  return normalized;
}

function normalizeUiDictionaries(dictionaries: UiDictionaries): UiDictionaries {
  const normalized: UiDictionaries = {};
  Object.keys(dictionaries ?? {}).forEach((language) => {
    const entries = dictionaries[language];
    if (!entries || typeof entries !== 'object') {
      return;
    }
    normalized[language] = {};
    Object.keys(entries).forEach((key) => {
      normalized[language][key] = repairEncoding(String(entries[key] ?? ''));
    });
  });
  return normalized;
}

function buildInitialUiDictionaries(): UiDictionaries {
  return normalizeUiDictionaries({ en: EN_UI_DICTIONARY });
}

@Injectable({
  providedIn: 'root',
})
export class UiTranslationService {
  private readonly providerConfigs =
    inject(NGX_VIEW_BUILDER_UI_TRANSLATIONS, { optional: true }) ?? [];

  private language = signal<string>('en');
  private dictionaries = signal<UiDictionaries>(buildInitialUiDictionaries());

  onLanguageChanged = new EventEmitter<{ language: string }>();
  onDictionariesChanged = new EventEmitter<{ dictionaries: UiDictionaries }>();

  constructor() {
    this.initializeFromProviders();
  }

  initialize(language?: string | null, dictionaries?: UiDictionaries | null): void {
    if (dictionaries) {
      this.setDictionaries(dictionaries);
    }
    if (language) {
      this.setLanguage(language);
    }
  }

  setLanguage(language: string): void {
    const safeLanguage = String(language ?? '').trim();
    if (!safeLanguage) return;
    if (this.language() === safeLanguage) return;
    this.language.set(safeLanguage);
    this.onLanguageChanged.fire({ language: safeLanguage });
  }

  getLanguage(): string {
    return this.language();
  }

  setDictionaries(dictionaries: UiDictionaries, merge = true): void {
    if (!dictionaries || typeof dictionaries !== 'object') {
      return;
    }

    const normalized = normalizeUiDictionaries(dictionaries);
    const nextValue = merge
      ? this.mergeDictionaries(this.dictionaries(), normalized)
      : this.mergeDictionaries({}, normalized);

    this.dictionaries.set(nextValue);
    this.onDictionariesChanged.fire({ dictionaries: nextValue });
  }

  setPropertyHints(hints: Record<string, string>): void {
    if (!hints || typeof hints !== 'object') return;
    const patch: UiDictionary = {};
    Object.keys(hints).forEach((key) => {
      patch[`property.${key}.hint`] = hints[key];
    });
    this.setDictionaries({ [this.language()]: patch });
  }

  getPropertyHint(key: string): string {
    return this.translateOrEmpty(`property.${key}.hint`);
  }

  setPropertyTypeHints(hints: Record<string, string>): void {
    if (!hints || typeof hints !== 'object') return;
    const patch: UiDictionary = {};
    Object.keys(hints).forEach((type) => {
      patch[`propertyType.${type}.hint`] = hints[type];
    });
    this.setDictionaries({ [this.language()]: patch });
  }

  getPropertyTypeHint(type: string): string {
    return this.translateOrEmpty(`propertyType.${type}.hint`);
  }

  private translateOrEmpty(key: string): string {
    const result = this.translate(key);
    return result === key ? '' : result.trim();
  }

  translate(key: string, fallback?: string): string {
    const lang = this.language();
    const dict = this.dictionaries();

    // A blank entry is an untranslated one: a host dictionary exported for
    // translators carries every key, the unfinished ones empty, and those emptied
    // labels and hints in the builder instead of falling back to English.
    if (dict[lang] && Object.prototype.hasOwnProperty.call(dict[lang], key) && this.hasText(dict[lang][key])) {
      return dict[lang][key];
    }

    // Some call sites pass the key itself as the fallback; that is no fallback at all,
    // and returning it skipped English, so a language without its own dictionary showed
    // raw keys such as "tab.preview".
    if (fallback != null && fallback !== '' && fallback !== key) {
      return fallback;
    }

    const autoTranslated = autoTranslateUiKey(key, lang);
    if (autoTranslated) {
      return autoTranslated;
    }

    if (dict['en'] && Object.prototype.hasOwnProperty.call(dict['en'], key) && this.hasText(dict['en'][key])) {
      return dict['en'][key];
    }

    return key;
  }

  private hasText(value: unknown): boolean {
    return typeof value === 'string' ? value.trim().length > 0 : value != null;
  }

  private mergeDictionaries(base: UiDictionaries, patch: UiDictionaries): UiDictionaries {
    const result: UiDictionaries = {};

    Object.keys(base).forEach((language) => {
      result[language] = { ...base[language] };
    });

    Object.keys(patch).forEach((language) => {
      result[language] = {
        ...(result[language] ?? {}),
        ...patch[language],
      };
    });

    return result;
  }

  private initializeFromProviders(): void {
    let nextLanguage = '';

    this.providerConfigs.forEach((config) => {
      if (config?.dictionaries) {
        this.setDictionaries(config.dictionaries);
      }

      const language = String(config?.language ?? '').trim();
      if (language) {
        nextLanguage = language;
      }
    });

    if (nextLanguage) {
      this.setLanguage(nextLanguage);
    }
  }
}
