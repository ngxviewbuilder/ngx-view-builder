import { Injectable, inject } from '@angular/core';
import { get, has, set } from 'lodash-es';
import { IBaseElement, ILocalization, IStructure } from '../interfaces/structure.interface';
import { TemplateEngineService } from './template-engine.service';
import { cloneValue } from '../utils/value-utils';

/**
 * Fields the builder keeps on live element models next to the saved ones: a back
 * reference to the parent, loaded data and validation state. Walking them lists the
 * parent's texts again under the child (and the child again under that), so the
 * collectors skip them.
 */
const RUNTIME_ONLY_FIELDS = new Set<string>([
  'parentElement',
  'dataService',
  'errors',
  'value',
  'defaultValue',
  'dependsOn',
]);

export interface ITranslationEntry {
  key: string;

  label: string;

  sourceValue: string;

  structurePath?: string;
}

/** One translatable text of a view, as `api.getContentTranslationKeys()` lists it. */
export interface INgxViewBuilderContentTranslationKey {
  key: string;

  label: string;

  /** The text in the view's default language. */
  source: string;

  /** What each other language has for it so far. */
  translations: Record<string, string>;

  /** The view's other languages that have no text for it yet. */
  missing: string[];
}

@Injectable({
  providedIn: 'root',
})
export class LocalizationService {
  private templateEngineService = inject(TemplateEngineService);

  /**
   * Translations the host supplies through `api.setContentTranslations`, kept apart from
   * the structure so they survive a view loaded later or replaced. Same shape and keys
   * as `localization.texts`; on a key both define, the host's text wins.
   */
  private hostTexts: Record<string, Record<string, string>> = {};

  /**
   * The language the host asked for with `api.setLanguage` (or the runtime's `language`
   * input). It beats the view's own `settings.language`, which is only the default: a view
   * that arrives after the host picked a language still renders in that language.
   */
  private activeLanguage = '';

  setActiveLanguage(language: string | null | undefined): void {
    this.activeLanguage = String(language ?? '').trim();
  }

  getActiveLanguage(): string {
    return this.activeLanguage;
  }

  setHostTexts(texts: Record<string, Record<string, string>>, merge = true): void {
    const next: Record<string, Record<string, string>> = merge ? { ...this.hostTexts } : {};
    Object.keys(texts ?? {}).forEach((language) => {
      next[language] = merge
        ? { ...(next[language] ?? {}), ...(texts[language] ?? {}) }
        : { ...(texts[language] ?? {}) };
    });
    this.hostTexts = next;
  }

  getHostTexts(): Record<string, Record<string, string>> {
    return cloneValue(this.hostTexts);
  }

  /** The structure's own texts with the host's on top, per language. */
  getEffectiveTexts(structure: IStructure | null | undefined): Record<string, Record<string, string>> {
    const own = structure?.localization?.texts ?? {};
    const result: Record<string, Record<string, string>> = {};
    new Set([...Object.keys(own), ...Object.keys(this.hostTexts)]).forEach((language) => {
      result[language] = { ...(own[language] ?? {}), ...(this.hostTexts[language] ?? {}) };
    });
    return result;
  }

  /**
   * Keeps translations on the item they belong to when a list is reordered or shortened.
   * Keys are index paths (`elements.orders.columnsConfig[2].label`), so moving the third
   * column to the front would otherwise hand its translation to whatever column landed at
   * index 2. Items match by `id`, then by position when only fields changed, then by
   * `key`, `value` or `name`. A removed item's translations are dropped.
   */
  remapListTranslations(
    structure: IStructure | null | undefined,
    listPath: string,
    previous: unknown,
    next: unknown,
  ): boolean {
    const texts = structure?.localization?.texts;
    if (!texts || !Array.isArray(previous) || !Array.isArray(next) || !listPath) {
      return false;
    }
    const indexMap = this.matchListItems(previous, next);
    if (indexMap.every((target, index) => target === index)) {
      return false;
    }
    const prefix = `${listPath}[`;
    let changed = false;
    Object.keys(texts).forEach((language) => {
      const dictionary = texts[language];
      if (!dictionary || typeof dictionary !== 'object') {
        return;
      }
      const moved: Record<string, string> = {};
      const kept: Record<string, string> = {};
      Object.entries(dictionary).forEach(([key, value]) => {
        if (!key.startsWith(prefix)) {
          kept[key] = value;
          return;
        }
        const close = key.indexOf(']', prefix.length);
        const index = Number(key.slice(prefix.length, close));
        if (close < 0 || !Number.isInteger(index)) {
          kept[key] = value;
          return;
        }
        changed = true;
        const target = indexMap[index];
        if (target === undefined || target < 0) {
          return;
        }
        moved[`${prefix}${target}${key.slice(close)}`] = value;
      });
      texts[language] = { ...kept, ...moved };
    });
    return changed;
  }

  private matchListItems(previous: unknown[], next: unknown[]): number[] {
    const identity = (item: unknown, field: string): string => {
      const value =
        item && typeof item === 'object' ? (item as Record<string, unknown>)[field] : undefined;
      return value === undefined || value === null ? '' : String(value);
    };
    const used = new Set<number>();
    const targets = previous.map((item) => {
      for (const field of ['id', 'key', 'value', 'name']) {
        const wanted = identity(item, field);
        if (!wanted) {
          continue;
        }
        const hits = next
          .map((candidate, index) => (identity(candidate, field) === wanted ? index : -1))
          .filter((index) => index >= 0);
        if (hits.length === 1 && !used.has(hits[0])) {
          used.add(hits[0]);
          return hits[0];
        }
      }
      return -1;
    });
    // Same length and no identity to go on (or the key itself was edited): the item
    // stayed where it was and only its fields changed.
    if (previous.length === next.length) {
      targets.forEach((target, index) => {
        if (target < 0 && !used.has(index)) {
          used.add(index);
          targets[index] = index;
        }
      });
    }
    return targets;
  }

  ensureLocalization(structure: IStructure | null | undefined): ILocalization {
    const fallbackLanguage = String(structure?.settings?.language ?? 'en').trim() || 'en';
    if (!structure) {
      return {
        defaultLanguage: fallbackLanguage,
        languages: [fallbackLanguage],
        texts: {},
      };
    }
    if (!structure.localization) {
      structure.localization = {
        defaultLanguage: fallbackLanguage,
        languages: [fallbackLanguage],
        texts: {},
      };
    }
    const localization = structure.localization;
    if (!localization.defaultLanguage || !String(localization.defaultLanguage).trim()) {
      localization.defaultLanguage = fallbackLanguage;
    } else {
      localization.defaultLanguage = String(localization.defaultLanguage).trim();
    }
    const normalizedLanguages = Array.isArray(localization.languages)
      ? localization.languages
          .map((language) => String(language ?? '').trim())
          .filter((language) => language.length > 0)
      : [];
    if (normalizedLanguages.length === 0) {
      normalizedLanguages.push(localization.defaultLanguage);
    }
    if (!normalizedLanguages.includes(localization.defaultLanguage)) {
      normalizedLanguages.unshift(localization.defaultLanguage);
    }
    localization.languages = Array.from(new Set(normalizedLanguages));
    if (!localization.texts || typeof localization.texts !== 'object') {
      localization.texts = {};
    }
    localization.languages.forEach((language) => {
      if (!localization.texts[language] || typeof localization.texts[language] !== 'object') {
        localization.texts[language] = {};
      }
    });
    if (structure.settings && !structure.settings.language) {
      structure.settings.language = localization.defaultLanguage;
    }
    return localization;
  }

  getTranslationEntries(structure: IStructure | null | undefined): ITranslationEntry[] {
    if (!structure) {
      return [];
    }
    const entries: ITranslationEntry[] = [];
    const keys = new Set<string>();
    // Stored templates go first so their rows carry the template's own name rather than
    // the generic "Settings > templates 1" the nested walk below would give them.
    this.collectStoredTemplateEntries(structure, entries, keys);
    this.pushStringEntry(structure, 'settings.dialogTitle', 'Dialog title', entries, keys);
    this.pushStringEntry(
      structure,
      'settings.dialogDescription',
      'Dialog description',
      entries,
      keys,
    );
    this.collectNestedLocalizableEntries(
      structure,
      'settings',
      'Settings',
      structure.settings,
      entries,
      keys,
    );
    this.pushStringEntry(structure, 'header.label', 'Header label', entries, keys);
    this.pushStringEntry(structure, 'header.description', 'Header description', entries, keys);
    this.collectNestedLocalizableEntries(
      structure,
      'header',
      'Header',
      structure.header,
      entries,
      keys,
    );
    Object.keys(structure.elements ?? {}).forEach((elementKey) => {
      this.collectElementEntries(
        structure,
        `elements.${elementKey}`,
        `Element ${elementKey}`,
        entries,
        keys,
      );
    });
    this.collectTemplateDictionaryEntries(structure, entries, keys);
    return entries;
  }

  applyTranslations(structure: IStructure): IStructure {
    const clonedStructure = cloneValue(structure);
    const localization = this.ensureLocalization(clonedStructure);
    const selectedLanguage =
      this.activeLanguage ||
      String(clonedStructure?.settings?.language ?? localization.defaultLanguage).trim() ||
      localization.defaultLanguage;
    if (this.activeLanguage && clonedStructure.settings) {
      clonedStructure.settings.language = this.activeLanguage;
    }
    const dictionary = this.resolveDictionary(localization, selectedLanguage);
    const entries = this.getTranslationEntries(clonedStructure);
    entries.forEach((entry) => {
      const translatedValue = dictionary[entry.key];
      if (typeof translatedValue !== 'string') {
        return;
      }
      const value = translatedValue.trim();
      if (!value.length) {
        return;
      }
      const structurePath = String(entry.structurePath ?? '').trim();
      if (!structurePath) {
        return;
      }
      set(clonedStructure as unknown as Record<string, unknown>, structurePath, translatedValue);
    });
    return clonedStructure;
  }

  /**
   * Texts an element only has as a default of its model (the two tabs a new tabs element
   * starts with, a table's empty message) are not in the saved JSON, so `applyTranslations`
   * had nothing to write their translation into. The translations editor lists them from
   * the live models, so they are translated here, on the models, once those exist.
   * `structure` is the one `applyTranslations` returned.
   */
  applyTranslationsToModels(
    structure: IStructure,
    models: Record<string, unknown> | null | undefined,
  ): void {
    if (!structure?.localization || !models) {
      return;
    }
    const language =
      this.activeLanguage ||
      String(structure.settings?.language ?? structure.localization.defaultLanguage).trim();
    const dictionary = this.resolveDictionary(structure.localization, language);
    Object.entries(dictionary).forEach(([key, text]) => {
      if (typeof text !== 'string' || !text.trim()) {
        return;
      }
      const match = key.match(/^elements\.([^.[\]]+)\.(.+)$/);
      if (!match) {
        return;
      }
      const [, elementName, fieldPath] = match;
      const savedElement = structure.elements?.[elementName];
      if (!savedElement || has(savedElement, fieldPath)) {
        // Translated in the JSON already, or the element is gone.
        return;
      }
      const model = models[elementName];
      if (!model || typeof model !== 'object' || typeof get(model, fieldPath) !== 'string') {
        return;
      }
      set(model as Record<string, unknown>, fieldPath, text);
    });
  }

  private resolveDictionary(
    localization: ILocalization,
    language: string,
  ): Record<string, string> {
    return {
      ...(localization.texts?.[language] ?? {}),
      ...(this.hostTexts[language] ?? {}),
    };
  }

  private collectElementEntries(
    structure: IStructure,
    path: string,
    labelPrefix: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const element = get(structure as unknown as Record<string, unknown>, path) as IBaseElement;
    if (!element || typeof element !== 'object') {
      return;
    }
    this.pushStringEntry(structure, `${path}.label`, `${labelPrefix} - label`, entries, keys);
    this.pushStringEntry(
      structure,
      `${path}.description`,
      `${labelPrefix} - description`,
      entries,
      keys,
    );
    this.pushStringEntry(
      structure,
      `${path}.placeholder`,
      `${labelPrefix} - placeholder`,
      entries,
      keys,
    );
    this.pushStringEntry(
      structure,
      `${path}.labelTooltip`,
      `${labelPrefix} - field help tooltip`,
      entries,
      keys,
    );
    this.pushStringEntry(structure, `${path}.text`, `${labelPrefix} - text`, entries, keys);
    if (Boolean((element as Record<string, unknown>)['useTotals'])) {
      this.pushStringEntryWithFallback(
        structure,
        `${path}.totalTemplate`,
        `${labelPrefix} - total template`,
        this.resolveTotalTemplateFallback(),
        entries,
        keys,
      );
    }
    if (String((element as Record<string, unknown>)['type'] ?? '').trim() === 'pageTitle') {
      this.pushStringEntry(structure, `${path}.title`, `${labelPrefix} - title`, entries, keys);
      this.pushStringEntry(
        structure,
        `${path}.subtitle`,
        `${labelPrefix} - subtitle`,
        entries,
        keys,
      );
    }
    if (String((element as Record<string, unknown>)['type'] ?? '').trim() === 'customHtml') {
      this.pushStringEntry(
        structure,
        `${path}.htmlTemplate`,
        `${labelPrefix} - HTML template`,
        entries,
        keys,
      );
    }
    if (String((element as Record<string, unknown>)['type'] ?? '').trim() === 'table') {
      this.pushStringEntry(
        structure,
        `${path}.emptyMessage`,
        `${labelPrefix} - empty message`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}.headerMenuPlaceholder`,
        `${labelPrefix} - header dropdown placeholder`,
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.actionsLabel`,
        `${labelPrefix} - actions label`,
        'Actions',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.prevLabel`,
        `${labelPrefix} - prev label`,
        'Prev',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.nextLabel`,
        `${labelPrefix} - next label`,
        'Next',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.loadingLabel`,
        `${labelPrefix} - loading label`,
        'Loading...',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.selectAllLabel`,
        `${labelPrefix} - select all label`,
        'Select all',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.selectLabel`,
        `${labelPrefix} - select label`,
        'Select',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.selectRowLabel`,
        `${labelPrefix} - select row label`,
        'Select row',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.expandLabel`,
        `${labelPrefix} - expand label`,
        'Expand',
        entries,
        keys,
      );
      this.pushStringEntryWithFallback(
        structure,
        `${path}.collapseLabel`,
        `${labelPrefix} - collapse label`,
        'Collapse',
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}.expandedTemplate`,
        `${labelPrefix} - expanded template`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}.expandedEmptyMessage`,
        `${labelPrefix} - expanded empty message`,
        entries,
        keys,
      );
    }
    const options = (element as Record<string, unknown>)['options'];
    if (Array.isArray(options)) {
      options.forEach((_, optionIndex) => {
        this.pushStringEntry(
          structure,
          `${path}.options[${optionIndex}].label`,
          `${labelPrefix} - option ${optionIndex + 1}`,
          entries,
          keys,
        );
      });
    }
    this.collectManualListEntries(structure, path, labelPrefix, element, entries, keys);
    const validators = (element as Record<string, unknown>)['validators'];
    if (Array.isArray(validators)) {
      validators.forEach((_, validatorIndex) => {
        this.pushStringEntry(
          structure,
          `${path}.validators[${validatorIndex}].message`,
          `${labelPrefix} - validator ${validatorIndex + 1}`,
          entries,
          keys,
        );
      });
    }
    const rowActions = (element as Record<string, unknown>)['rowActions'];
    if (Array.isArray(rowActions)) {
      this.collectActionEntries(
        structure,
        `${path}.rowActions`,
        `${labelPrefix} - action`,
        entries,
        keys,
      );
    }
    const headerActions = (element as Record<string, unknown>)['headerActions'];
    if (Array.isArray(headerActions)) {
      this.collectActionEntries(
        structure,
        `${path}.headerActions`,
        `${labelPrefix} - header action`,
        entries,
        keys,
      );
    }
    const headerMenuActions = (element as Record<string, unknown>)['headerMenuActions'];
    if (Array.isArray(headerMenuActions)) {
      this.collectActionEntries(
        structure,
        `${path}.headerMenuActions`,
        `${labelPrefix} - header dropdown action`,
        entries,
        keys,
      );
    }
    const selectionActions = (element as Record<string, unknown>)['selectionActions'];
    if (Array.isArray(selectionActions)) {
      this.collectActionEntries(
        structure,
        `${path}.selectionActions`,
        `${labelPrefix} - selection action`,
        entries,
        keys,
      );
    }
    const expandedRowActions = (element as Record<string, unknown>)['expandedRowActions'];
    if (Array.isArray(expandedRowActions)) {
      this.collectActionEntries(
        structure,
        `${path}.expandedRowActions`,
        `${labelPrefix} - expanded action`,
        entries,
        keys,
      );
    }
    const events = (element as Record<string, unknown>)['events'];
    if (Array.isArray(events)) {
      this.collectActionEntries(
        structure,
        `${path}.events`,
        `${labelPrefix} - event action`,
        entries,
        keys,
      );
    }
    const columnsConfig = (element as Record<string, unknown>)['columnsConfig'];
    if (Array.isArray(columnsConfig)) {
      this.collectTableColumnEntries(
        structure,
        `${path}.columnsConfig`,
        `${labelPrefix} - column`,
        entries,
        keys,
      );
    }
    const expandedColumnsConfig = (element as Record<string, unknown>)['expandedColumnsConfig'];
    if (Array.isArray(expandedColumnsConfig)) {
      this.collectTableColumnEntries(
        structure,
        `${path}.expandedColumnsConfig`,
        `${labelPrefix} - expanded column`,
        entries,
        keys,
      );
    }
    if (element.template && typeof element.template === 'object') {
      Object.keys(element.template).forEach((templateKey) => {
        this.collectElementEntries(
          structure,
          `${path}.template.${templateKey}`,
          `${labelPrefix} > ${templateKey}`,
          entries,
          keys,
        );
      });
    }
    if (Array.isArray(element.columns)) {
      element.columns.forEach((_, columnIndex) => {
        this.collectElementEntries(
          structure,
          `${path}.columns[${columnIndex}]`,
          `${labelPrefix} > column ${columnIndex + 1}`,
          entries,
          keys,
        );
      });
    }
    this.collectNestedLocalizableEntries(structure, path, labelPrefix, element, entries, keys);
  }

  private collectManualListEntries(
    structure: IStructure,
    path: string,
    labelPrefix: string,
    element: IBaseElement,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const elementType = String((element as Record<string, unknown>)['type'] ?? '').trim();
    const genericItemFields = ['label', 'title', 'description', 'content', 'text'];
    const visibleValueItemTypes = new Set(['accordion', 'progressFlow', 'tabsPro']);
    const itemFields = visibleValueItemTypes.has(elementType)
      ? [...genericItemFields, 'value']
      : genericItemFields;
    const configs: Array<{ key: string; itemLabel: string; fields: string[] }> = [
      { key: 'selectButtonOptions', itemLabel: 'select button option', fields: ['label', 'badge'] },
      { key: 'tabs', itemLabel: 'tab', fields: ['label', 'title', 'description', 'content'] },
      { key: 'items', itemLabel: 'item', fields: itemFields },
      { key: 'steps', itemLabel: 'step', fields: [...genericItemFields, 'value'] },
      { key: 'panels', itemLabel: 'panel', fields: genericItemFields },
      { key: 'buttons', itemLabel: 'button', fields: ['label', 'title', 'text'] },
      { key: 'choices', itemLabel: 'choice', fields: ['label', 'title', 'text'] },
    ];
    configs.forEach((config) => {
      const listPath = `${path}.${config.key}`;
      const list = get(structure as unknown as Record<string, unknown>, listPath);
      if (!Array.isArray(list)) {
        return;
      }
      list.forEach((_, index) => {
        config.fields.forEach((fieldName) => {
          this.pushStringEntry(
            structure,
            `${listPath}[${index}].${fieldName}`,
            `${labelPrefix} - ${config.itemLabel} ${index + 1} ${fieldName}`,
            entries,
            keys,
          );
        });
      });
    });
  }

  private collectActionEntries(
    structure: IStructure,
    path: string,
    labelPrefix: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const list = get(structure as unknown as Record<string, unknown>, path);
    if (!Array.isArray(list)) {
      return;
    }
    list.forEach((_, index) => {
      this.pushStringEntry(
        structure,
        `${path}[${index}].label`,
        `${labelPrefix} ${index + 1} - label`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].confirmTitle`,
        `${labelPrefix} ${index + 1} - confirm title`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].confirmMessage`,
        `${labelPrefix} ${index + 1} - confirm message`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].confirmConfirmLabel`,
        `${labelPrefix} ${index + 1} - confirm button label`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].confirmCancelLabel`,
        `${labelPrefix} ${index + 1} - cancel button label`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].toastTitle`,
        `${labelPrefix} ${index + 1} - toast title`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].toastMessage`,
        `${labelPrefix} ${index + 1} - toast message`,
        entries,
        keys,
      );
    });
  }

  private collectTableColumnEntries(
    structure: IStructure,
    path: string,
    labelPrefix: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const list = get(structure as unknown as Record<string, unknown>, path);
    if (!Array.isArray(list)) {
      return;
    }
    list.forEach((column, index) => {
      // A column without a label shows its key as the header, so the key is the text a
      // translator sees. Without this the header stayed in the source language.
      this.pushStringEntryWithFallback(
        structure,
        `${path}[${index}].label`,
        `${labelPrefix} ${index + 1} - label`,
        String((column as Record<string, unknown> | null)?.['key'] ?? ''),
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].mobileLabel`,
        `${labelPrefix} ${index + 1} - mobile label`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `${path}[${index}].template`,
        `${labelPrefix} ${index + 1} - template`,
        entries,
        keys,
      );
      const statusRulesPath = `${path}[${index}].statusRules`;
      const statusRules = get(structure as unknown as Record<string, unknown>, statusRulesPath);
      if (!Array.isArray(statusRules)) {
        return;
      }
      statusRules.forEach((_, ruleIndex) => {
        this.pushStringEntry(
          structure,
          `${statusRulesPath}[${ruleIndex}].label`,
          `${labelPrefix} ${index + 1} - status rule ${ruleIndex + 1} label`,
          entries,
          keys,
        );
      });
    });
  }

  private collectTemplateDictionaryEntries(
    structure: IStructure,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    this.collectTemplateTokensFromUnknown(structure.header, 'Header template', entries, keys);
    Object.keys(structure.elements ?? {}).forEach((elementKey) => {
      this.collectTemplateTokensFromUnknown(
        structure.elements?.[elementKey],
        `Element ${elementKey} template`,
        entries,
        keys,
      );
    });
    const templates = this.templateEngineService.getTemplates(structure);
    templates.forEach((template, index) => {
      const templateName =
        String(template?.title ?? template?.name ?? '').trim() || `Template ${index + 1}`;
      this.collectTemplateTokensFromUnknown(template, `${templateName} template`, entries, keys);
    });
  }

  private collectStoredTemplateEntries(
    structure: IStructure,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const templates = Array.isArray(structure.settings?.templates) ? structure.settings.templates : [];
    templates.forEach((template, index) => {
      const templateLabel =
        String(template?.title ?? template?.name ?? '').trim() || `Template ${index + 1}`;
      this.pushStringEntry(
        structure,
        `settings.templates[${index}].title`,
        `${templateLabel} - title`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `settings.templates[${index}].description`,
        `${templateLabel} - description`,
        entries,
        keys,
      );
      this.pushStringEntry(
        structure,
        `settings.templates[${index}].content`,
        `${templateLabel} - content`,
        entries,
        keys,
      );
    });
  }

  private collectNestedLocalizableEntries(
    structure: IStructure,
    path: string,
    labelPrefix: string,
    value: unknown,
    entries: ITranslationEntry[],
    keys: Set<string>,
    visited: WeakSet<object> = new WeakSet<object>(),
  ): void {
    if (value === null || value === undefined) {
      return;
    }
    if (typeof value === 'string') {
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        this.collectNestedLocalizableEntries(
          structure,
          `${path}[${index}]`,
          `${labelPrefix} ${index + 1}`,
          item,
          entries,
          keys,
          visited,
        );
      });
      return;
    }
    if (typeof value !== 'object') {
      return;
    }
    if (visited.has(value)) {
      return;
    }
    visited.add(value);
    Object.entries(value as Record<string, unknown>).forEach(([fieldName, fieldValue]) => {
      if (
        !fieldName ||
        fieldName === 'localization' ||
        fieldName.startsWith('__') ||
        RUNTIME_ONLY_FIELDS.has(fieldName)
      ) {
        return;
      }
      const nextPath = `${path}.${fieldName}`;
      if (typeof fieldValue === 'string' && this.isLocalizableFieldName(fieldName)) {
        this.pushStringEntry(
          structure,
          nextPath,
          `${labelPrefix} - ${this.humanizeFieldName(fieldName)}`,
          entries,
          keys,
        );
      }
      if (fieldValue && typeof fieldValue === 'object') {
        this.collectNestedLocalizableEntries(
          structure,
          nextPath,
          `${labelPrefix} > ${fieldName}`,
          fieldValue,
          entries,
          keys,
          visited,
        );
      }
    });
  }

  private collectTemplateTokensFromUnknown(
    value: unknown,
    labelPrefix: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
    visited: WeakSet<object> = new WeakSet<object>(),
  ): void {
    if (typeof value === 'string') {
      this.pushTemplateTranslationEntries(value, labelPrefix, entries, keys);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        this.collectTemplateTokensFromUnknown(
          item,
          `${labelPrefix} ${index + 1}`,
          entries,
          keys,
          visited,
        );
      });
      return;
    }
    if (!value || typeof value !== 'object') {
      return;
    }
    if (visited.has(value)) {
      return;
    }
    visited.add(value);
    Object.entries(value as Record<string, unknown>).forEach(([propertyName, propertyValue]) => {
      if (propertyName === 'localization' || RUNTIME_ONLY_FIELDS.has(propertyName)) {
        return;
      }
      this.collectTemplateTokensFromUnknown(
        propertyValue,
        `${labelPrefix} > ${propertyName}`,
        entries,
        keys,
        visited,
      );
    });
  }

  private pushTemplateTranslationEntries(
    source: string,
    labelPrefix: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const normalizedSource = String(source ?? '');
    if (
      !normalizedSource.includes('tr(') &&
      !normalizedSource.includes('t(') &&
      !normalizedSource.includes('[[')
    ) {
      return;
    }
    const translationCallPattern =
      /\{\{\s*t(?:r)?\(\s*(['"`])([\s\S]*?)\1(?:\s*,\s*(['"`])([\s\S]*?)\3)?\s*\)\s*\}\}/g;
    let callMatch: RegExpExecArray | null = null;
    while ((callMatch = translationCallPattern.exec(normalizedSource)) !== null) {
      const key = String(callMatch[2] ?? '').trim();
      const fallback = String(callMatch[4] ?? '').trim() || key;
      this.pushDictionaryEntry(key, `${labelPrefix} - template key`, fallback, entries, keys);
    }
    const tokenPattern = /\[\[\s*([^[\]|]+?)\s*(?:\|\s*([^[\]]+?)\s*)?\]\]/g;
    let tokenMatch: RegExpExecArray | null = null;
    while ((tokenMatch = tokenPattern.exec(normalizedSource)) !== null) {
      const rawKey = String(tokenMatch[1] ?? '').trim();
      if (!/^[a-zA-Z0-9_.-]+$/.test(rawKey)) {
        continue;
      }
      const fallback = String(tokenMatch[2] ?? '').trim() || rawKey;
      this.pushDictionaryEntry(rawKey, `${labelPrefix} - template key`, fallback, entries, keys);
    }
  }

  private pushDictionaryEntry(
    key: string,
    label: string,
    sourceValue: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    const normalizedKey = String(key ?? '').trim();
    const normalizedSourceValue = String(sourceValue ?? '').trim();
    if (!normalizedKey || keys.has(normalizedKey)) {
      return;
    }
    keys.add(normalizedKey);
    entries.push({
      key: normalizedKey,
      label: `${label} (${normalizedKey})`,
      sourceValue: normalizedSourceValue || normalizedKey,
    });
  }

  private isLocalizableFieldName(fieldName: string): boolean {
    const normalized = String(fieldName ?? '').trim();
    if (!normalized) {
      return false;
    }
    const localizableFields = new Set<string>([
      'actionText',
      'actionsLabel',
      'alt',
      'caption',
      'collapseLabel',
      'confirmCancelLabel',
      'confirmConfirmLabel',
      'confirmMessage',
      'confirmTitle',
      'content',
      'description',
      'descriptionText',
      'detailLabel',
      'dialogDescription',
      'dialogTitle',
      'emptyMessage',
      'expandLabel',
      'expandedEmptyMessage',
      'expandedTemplate',
      'falseLabel',
      'headerMenuPlaceholder',
      'homeLabel',
      'htmlTemplate',
      'loadingLabel',
      'mobileLabel',
      'nextLabel',
      'placeholder',
      'prevLabel',
      'primaryButtonText',
      'quickSearchPlaceholder',
      'requiredMessage',
      'secondaryButtonText',
      'selectAllLabel',
      'selectLabel',
      'selectRowLabel',
      'subtitle',
      'totalTemplate',
      'template',
      'text',
      'title',
      'toastMessage',
      'toastTitle',
      'triggerText',
      'trueLabel',
    ]);
    if (localizableFields.has(normalized)) {
      return true;
    }
    return /(?:label|title|description|placeholder|message|tooltip|caption|subtitle|content|text)$/i.test(
      normalized,
    );
  }

  private humanizeFieldName(fieldName: string): string {
    const normalized = String(fieldName ?? '').trim();
    if (!normalized) {
      return 'text';
    }
    return normalized
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .toLowerCase();
  }

  /**
   * The built-in strings ship in English only. A view that wants another language
   * supplies it through its own localization entries, so there is nothing to branch on
   * here.
   */
  private resolveTotalTemplateFallback(): string {
    return 'Total: {total}';
  }

  private pushStringEntry(
    target: unknown,
    key: string,
    label: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    if (!target || keys.has(key)) {
      return;
    }
    const sourceValue = get(target as Record<string, unknown>, key);
    if (typeof sourceValue !== 'string' || !sourceValue.trim().length) {
      return;
    }
    keys.add(key);
    entries.push({
      key,
      label,
      sourceValue,
      structurePath: key,
    });
  }

  private pushStringEntryWithFallback(
    target: unknown,
    key: string,
    label: string,
    fallbackValue: string,
    entries: ITranslationEntry[],
    keys: Set<string>,
  ): void {
    if (!target || keys.has(key)) {
      return;
    }
    const sourceValue = get(target as Record<string, unknown>, key);
    if (typeof sourceValue === 'string' && sourceValue.trim().length) {
      this.pushStringEntry(target, key, label, entries, keys);
      return;
    }
    const fallback = String(fallbackValue ?? '').trim();
    if (!fallback) {
      return;
    }
    keys.add(key);
    entries.push({
      key,
      label,
      sourceValue: fallback,
      structurePath: key,
    });
  }

}
