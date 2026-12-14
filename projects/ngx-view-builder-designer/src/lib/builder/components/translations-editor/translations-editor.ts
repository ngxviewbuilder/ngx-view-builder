import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CreatorStructureService, pruneElementTranslations } from '@ngxviewbuilder/runtime';
import {
  ITranslationEntry,
  LocalizationService,
} from '@ngxviewbuilder/runtime';
import { NvbIcon, NvbSelect, UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NgxViewBuilderApiService } from '@ngxviewbuilder/runtime';
import { UiTranslationService } from '@ngxviewbuilder/runtime';
import {
  COMMON_LANGUAGE_CODES,
  languageName,
  resolveLanguageCode,
} from '../../utils/language-names';

@Component({
  selector: 'translations-editor',
  imports: [FormsModule, UiTranslatePipe, NvbIcon, NvbSelect],
  templateUrl: './translations-editor.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './translations-editor.scss',
})
export class TranslationsEditor implements OnInit {
  private creatorStructureService = inject(CreatorStructureService);

  private localizationService = inject(LocalizationService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private uiTranslationService = inject(UiTranslationService);

  entries = signal<ITranslationEntry[]>([]);

  languages = signal<string[]>([]);

  selectedLanguage = signal<string>('');

  defaultLanguage = signal<string>('');

  newLanguage = '';

  /** The add-language picker; cleared by hand because its bound value never changes. */
  @ViewChild('addLanguageSelect') private addLanguageSelect?: NvbSelect;

  private resetAddLanguageSelect(): void {
    queueMicrotask(() => this.addLanguageSelect?.writeValue(''));
  }

  query = signal<string>('');

  statusFilter = signal<'all' | 'missing' | 'done'>('all');

  /**
   * Keys matching the filters, taken when a filter changes rather than on every keystroke
   * in a translation cell. Otherwise a row filtered as "missing" would vanish the moment
   * its first letter was typed.
   */
  private matchedKeys = signal<Set<string> | null>(null);

  visibleEntries = computed<ITranslationEntry[]>(() => {
    const keys = this.matchedKeys();
    return keys ? this.entries().filter((entry) => keys.has(entry.key)) : this.entries();
  });

  /** The source language has nothing to translate; its rows only take optional overrides. */
  isSourceLanguage = computed<boolean>(() => this.selectedLanguage() === this.defaultLanguage());

  /** Common languages the view does not have yet, for the "Add language" suggestions. */
  languageSuggestions = computed<{ code: string; name: string }[]>(() => {
    const existing = new Set(this.languages());
    return COMMON_LANGUAGE_CODES.filter((code) => !existing.has(code)).map((code) => ({
      code,
      name: this.languageName(code),
    }));
  });

  languageName(code: string): string {
    return languageName(code, this.uiTranslationService.getLanguage());
  }

  hasActiveFilter = computed<boolean>(
    () => this.query().trim().length > 0 || this.statusFilter() !== 'all',
  );

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      this.entries.set([]);
      this.languages.set([]);
      this.selectedLanguage.set('');
      this.defaultLanguage.set('');
      return;
    }
    const localization = this.localizationService.ensureLocalization(structure);
    // A view saved before deletes cleaned up after themselves can still carry the
    // translations of elements it no longer has.
    pruneElementTranslations(localization, structure.elements);
    const activeLanguage =
      String(structure.settings?.language ?? localization.defaultLanguage).trim() ||
      localization.defaultLanguage;
    if (structure.settings) {
      structure.settings.language = activeLanguage;
    }
    this.languages.set([...localization.languages]);
    this.selectedLanguage.set(activeLanguage);
    this.defaultLanguage.set(localization.defaultLanguage);
    this.entries.set(this.localizationService.getTranslationEntries(structure));
    this.applyFilters();
  }

  onQueryChange(value: string): void {
    this.query.set(String(value ?? ''));
    this.applyFilters();
  }

  setStatusFilter(status: 'all' | 'missing' | 'done'): void {
    this.statusFilter.set(status);
    this.applyFilters();
  }

  clearFilters(): void {
    this.query.set('');
    this.statusFilter.set('all');
    this.applyFilters();
  }

  missingCount(): number {
    return this.entries().length - this.translatedCount();
  }

  private applyFilters(): void {
    const terms = this.normalizeSearch(this.query()).split(/\s+/).filter(Boolean);
    const status = this.statusFilter();
    if (!terms.length && status === 'all') {
      this.matchedKeys.set(null);
      return;
    }
    const keys = new Set<string>();
    this.entries().forEach((entry) => {
      const translation = this.getTranslationValue(entry.key);
      const isTranslated = translation.trim().length > 0;
      if ((status === 'missing' && isTranslated) || (status === 'done' && !isTranslated)) {
        return;
      }
      const haystack = this.normalizeSearch(
        `${entry.label} ${entry.key} ${entry.sourceValue} ${translation}`,
      );
      if (terms.every((term) => haystack.includes(term))) {
        keys.add(entry.key);
      }
    });
    this.matchedKeys.set(keys);
  }

  /** Lower case without diacritics, so "zinute" finds "Žinutė". */
  private normalizeSearch(value: string): string {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  onLanguageChange(language: string): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return;
    const localization = this.localizationService.ensureLocalization(structure);
    if (!localization.languages.includes(language)) return;
    this.selectedLanguage.set(language);
    if (structure.settings) {
      structure.settings.language = language;
    }
    // A language picked earlier in the preview would otherwise win over this one there.
    if (this.localizationService.getActiveLanguage()) {
      this.localizationService.setActiveLanguage(language);
    }
    this.applyFilters();
    this.ngxViewBuilderApiService.notifyStructureChanged();
  }

  onDefaultLanguageChange(language: string): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return;
    const localization = this.localizationService.ensureLocalization(structure);
    if (!localization.languages.includes(language)) return;
    localization.defaultLanguage = language;
    this.defaultLanguage.set(language);
    this.ngxViewBuilderApiService.notifyStructureChanged();
  }

  addLanguage(): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return;
    this.resetAddLanguageSelect();
    const language = resolveLanguageCode(this.newLanguage, this.uiTranslationService.getLanguage());
    if (!language) {
      this.newLanguage = '';
      return;
    }
    const localization = this.localizationService.ensureLocalization(structure);
    if (localization.languages.includes(language)) {
      this.newLanguage = '';
      return;
    }
    localization.languages.push(language);
    localization.texts[language] = localization.texts[language] ?? {};
    this.languages.set([...localization.languages]);
    this.onLanguageChange(language);
    this.newLanguage = '';
  }

  removeLanguage(language: string): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return;
    const localization = this.localizationService.ensureLocalization(structure);
    if (localization.languages.length <= 1) return;
    if (language === localization.defaultLanguage) return;
    localization.languages = localization.languages.filter((item) => item !== language);
    if (localization.texts[language]) {
      delete localization.texts[language];
    }
    const fallbackLanguage = localization.defaultLanguage;
    const nextLanguage = localization.languages.includes(this.selectedLanguage())
      ? this.selectedLanguage()
      : fallbackLanguage;
    this.languages.set([...localization.languages]);
    this.onLanguageChange(nextLanguage);
  }

  translatedCount(): number {
    return this.entries().filter((entry) => this.getTranslationValue(entry.key).trim().length > 0)
      .length;
  }

  fieldName(label: string): string {
    const separatorIndex = label.indexOf(' - ');
    return separatorIndex === -1 ? label : label.slice(0, separatorIndex);
  }

  fieldProperty(label: string): string {
    const separatorIndex = label.indexOf(' - ');
    return separatorIndex === -1 ? '' : label.slice(separatorIndex + 3);
  }

  /** HTML, a multi-line text or a long message gets a box that shows all of it. */
  isLongText(entry: ITranslationEntry): boolean {
    const source = String(entry?.sourceValue ?? '');
    const translation = this.getTranslationValue(entry.key);
    return [source, translation].some(
      (text) => text.length > 80 || text.includes('\n') || /<[a-z][^>]*>/i.test(text),
    );
  }

  /**
   * Copies the source text, e.g. an HTML template to translate elsewhere. An empty
   * translation starts from it too, so markup only needs its words changed.
   */
  copySourceToTranslation(entry: ITranslationEntry): void {
    void navigator.clipboard?.writeText(entry.sourceValue).catch((): void => undefined);
    if (!this.getTranslationValue(entry.key).trim()) {
      this.onTranslationChange(entry.key, entry.sourceValue);
    }
  }

  getTranslationValue(key: string): string {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return '';
    const localization = this.localizationService.ensureLocalization(structure);
    const language = this.selectedLanguage();
    return localization.texts?.[language]?.[key] ?? '';
  }

  onTranslationChange(key: string, value: string): void {
    const structure = this.creatorStructureService.getStructure();
    if (!structure) return;
    const localization = this.localizationService.ensureLocalization(structure);
    const language = this.selectedLanguage();
    if (!localization.texts[language]) {
      localization.texts[language] = {};
    }
    if (typeof value !== 'string' || !value.trim().length) {
      delete localization.texts[language][key];
      this.ngxViewBuilderApiService.notifyStructureChanged();
      return;
    }
    localization.texts[language][key] = value;
    this.ngxViewBuilderApiService.notifyStructureChanged();
  }
}
