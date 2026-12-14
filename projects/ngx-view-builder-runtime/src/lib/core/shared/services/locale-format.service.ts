import { Injectable, inject } from '@angular/core';
import { StructureService } from './structure.service';
import { ApplicationLocaleService } from './application-locale.service';

export interface INumberFormatOptions {
  locale?: string;

  useGrouping?: boolean;

  minimumFractionDigits?: number;

  maximumFractionDigits?: number;
}

@Injectable({
  providedIn: 'root',
})
export class LocaleFormatService {
  private structureService = inject(StructureService);

  private applicationLocaleService = inject(ApplicationLocaleService);

  /**
   * Deliberately does NOT fall back to `structure.settings.language`: that field is the runtime
   * UI-translation language (mutated by `api.setLanguage()`), and switching it must never change
   * date/number formatting. Formatting locale only ever comes from an explicit `settings.locale`
   * (set once by the form author), a host-provided `ApplicationLocaleService.setLocale(...)`, or
   * absent both  the visitor's browser locale. None of those three are touched by `setLanguage()`.
   */
  resolveLocale(preferredLocale?: unknown): string {
    const preferred = String(preferredLocale ?? '').trim();
    if (preferred) {
      return this.normalizeLocale(preferred);
    }
    const structure =
      this.structureService.getStructure?.() ?? this.structureService.getPreviewStructure?.();
    const configuredLocale = String(structure?.settings?.['locale'] ?? '').trim();
    if (configuredLocale) {
      return this.normalizeLocale(configuredLocale);
    }
    const applicationLocale = String(this.applicationLocaleService.getLocale() ?? '').trim();
    if (applicationLocale) {
      return this.normalizeLocale(applicationLocale);
    }
    return this.defaultLocale();
  }

  /** Nothing configured anywhere  fall back to the visitor's own browser locale, then English. */
  private defaultLocale(): string {
    const browserLocale =
      typeof navigator !== 'undefined' ? String(navigator.language ?? '').trim() : '';
    return browserLocale ? this.normalizeLocale(browserLocale) : 'en-US';
  }

  formatNumber(value: number, options?: INumberFormatOptions): string {
    if (!Number.isFinite(value)) {
      return '';
    }
    const locale = this.resolveLocale(options?.locale);
    const minimumFractionDigits = this.normalizeFractionDigits(
      options?.minimumFractionDigits,
      0,
      20,
      0,
    );
    const maximumFractionDigits = this.normalizeFractionDigits(
      options?.maximumFractionDigits,
      minimumFractionDigits,
      20,
      Math.max(minimumFractionDigits, 6),
    );
    return new Intl.NumberFormat(locale, {
      useGrouping: options?.useGrouping ?? true,
      minimumFractionDigits,
      maximumFractionDigits,
    }).format(value);
  }

  parseNumber(rawValue: unknown, preferredLocale?: unknown): number | null {
    if (typeof rawValue === 'number') {
      return Number.isFinite(rawValue) ? rawValue : null;
    }
    const rawText = String(rawValue ?? '').trim();
    if (!rawText) {
      return null;
    }
    const locale = this.resolveLocale(preferredLocale);
    const separators = this.getNumberSeparators(locale);
    let normalized = rawText
      .replace(/\u00A0/g, ' ')
      .replace(/\u202F/g, ' ')
      .replace(/\u2009/g, ' ')
      .trim();
    if (!normalized) {
      return null;
    }
    if (separators.group) {
      normalized = normalized.split(separators.group).join('');
    }
    normalized = normalized.replace(/\s+/g, '');
    if (separators.decimal && separators.decimal !== '.') {
      normalized = normalized.replace(new RegExp(this.escapeRegExp(separators.decimal), 'g'), '.');
    }
    normalized = normalized.replace(/,/g, '.');
    normalized = normalized.replace(/[^0-9.\-]/g, '');
    const firstMinusIndex = normalized.indexOf('-');
    if (firstMinusIndex > 0) {
      normalized = normalized.replace(/-/g, '');
    } else if (firstMinusIndex === 0) {
      normalized = `-${normalized.slice(1).replace(/-/g, '')}`;
    }
    if ((normalized.match(/\./g) || []).length > 1) {
      const parts = normalized.split('.');
      normalized = `${parts.shift()}.${parts.join('')}`;
    }
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  resolveDateTimeFormatOptions(
    mode: 'date' | 'datetime' | 'time',
    includeSeconds: boolean,
  ): Intl.DateTimeFormatOptions {
    if (mode === 'time') {
      return includeSeconds
        ? { hour: '2-digit', minute: '2-digit', second: '2-digit' }
        : { hour: '2-digit', minute: '2-digit' };
    }
    if (mode === 'datetime') {
      return includeSeconds
        ? {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }
        : {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          };
    }
    return {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    };
  }

  formatDateTimeValue(
    value: Date,
    mode: 'date' | 'datetime' | 'time',
    includeSeconds: boolean,
    preferredLocale?: unknown,
  ): string {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      return '';
    }
    const locale = this.resolveLocale(preferredLocale);
    return new Intl.DateTimeFormat(
      locale,
      this.resolveDateTimeFormatOptions(mode, includeSeconds),
    ).format(value);
  }

  private getNumberSeparators(locale: string): {
    group: string;

    decimal: string;
  } {
    const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
    const groupSeparator = parts.find((part) => part.type === 'group')?.value ?? ',';
    const decimalSeparator = parts.find((part) => part.type === 'decimal')?.value ?? '.';
    return {
      group: groupSeparator,
      decimal: decimalSeparator,
    };
  }

  private normalizeLocale(locale: string): string {
    const normalized = String(locale ?? '').trim();
    if (!normalized) {
      return this.defaultLocale();
    }
    if (normalized === 'lt') {
      return 'lt-LT';
    }
    if (normalized === 'en') {
      return 'en-US';
    }
    return normalized;
  }

  private normalizeFractionDigits(
    value: unknown,
    min: number,
    max: number,
    fallback: number,
  ): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.max(min, Math.min(max, Math.floor(parsed)));
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
