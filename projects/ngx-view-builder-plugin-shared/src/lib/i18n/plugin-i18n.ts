import { inject, Injectable, Pipe, PipeTransform } from '@angular/core';
import { UiTranslationService } from '@ngxviewbuilder/designer';
import { NGX_VIEW_BUILDER_SHARED_UI_EN } from './shared.en';

/** Values put into a text where it has `{name}` placeholders. */
export type NvbTranslateParams = Record<string, string | number | boolean | null | undefined>;

/**
 * Gives the text for a key in the language the builder is in. `{name}` placeholders take
 * `params`; `fallback` is used when no dictionary knows the key (a data source type, say).
 */
export type NvbTranslate = (key: string, params?: NvbTranslateParams, fallback?: string) => string;

/**
 * Every plugin's English texts, by key. They are the last word for a key no host
 * dictionary has, so a plugin never shows a raw key, whatever the host translated.
 */
const ENGLISH: Record<string, string> = { ...NGX_VIEW_BUILDER_SHARED_UI_EN };

/** A plugin hands its English dictionary over once, when it is provided. */
export function registerPluginEnglish(dictionary: Record<string, string>): void {
  Object.assign(ENGLISH, dictionary);
}

export function interpolate(text: string, params?: NvbTranslateParams): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name] ?? '') : match,
  );
}

/** English only: for code that runs without the builder, such as a test or a script. */
export const englishTranslate: NvbTranslate = (key, params, fallback) =>
  interpolate(ENGLISH[key] ?? fallback ?? key, params);

/**
 * The host's text for the key when it has one, English otherwise. It reads the builder's
 * language signal, so anything computed with it follows a language switch.
 */
export function createPluginTranslate(ui: UiTranslationService): NvbTranslate {
  return (key, params, fallback) =>
    interpolate(ui.translate(key, ENGLISH[key] ?? fallback ?? key), params);
}

/** The plugins' translator, for components and services. */
@Injectable({ providedIn: 'root' })
export class NvbPluginI18n {
  readonly t: NvbTranslate = createPluginTranslate(inject(UiTranslationService));
}

/**
 * `{{ 'docs.counter' | nvbT: { documented: 3, total: 12 } }}`: the plugin text for the key
 * in the builder's language, with its placeholders filled in.
 */
@Pipe({ name: 'nvbT', pure: false })
export class NvbTranslatePipe implements PipeTransform {
  private readonly i18n = inject(NvbPluginI18n);

  transform(key: string, params?: NvbTranslateParams | null): string {
    return this.i18n.t(key, params ?? undefined);
  }
}
