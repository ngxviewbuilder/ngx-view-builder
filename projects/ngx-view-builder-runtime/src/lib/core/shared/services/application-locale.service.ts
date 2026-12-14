import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ApplicationLocaleService {
  // Empty until a host app explicitly calls setApplicationLocale(); until then,
  // LocaleFormatService falls through to the structure's configured `language`.
  private locale = '';

  setLocale(locale: unknown): boolean {
    const normalized = this.normalizeLocale(locale);
    if (this.locale === normalized) {
      return false;
    }
    this.locale = normalized;
    return true;
  }

  getLocale(): string {
    return this.locale;
  }

  private normalizeLocale(locale: unknown): string {
    const normalized = String(locale ?? '')
      .trim()
      .replace(/_/g, '-');

    if (!normalized) {
      return '';
    }

    const segments = normalized
      .split('-')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 0);

    if (segments.length === 0) {
      return '';
    }

    const [language, ...rest] = segments;
    return [
      language.toLowerCase(),
      ...rest.map((segment) => (segment.length === 2 ? segment.toUpperCase() : segment)),
    ].join('-');
  }
}
