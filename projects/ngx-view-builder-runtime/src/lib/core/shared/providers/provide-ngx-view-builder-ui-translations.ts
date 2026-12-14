import { EnvironmentProviders, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import type { UiDictionaries } from '../services/ui-translation.service';

export interface INgxViewBuilderUiTranslationsProviderConfig {
  dictionaries: UiDictionaries;
  language?: string | null;
}

export interface INgxViewBuilderUiTranslationsProviderOptions {
  language?: string | null;
}

export const NGX_VIEW_BUILDER_UI_TRANSLATIONS = new InjectionToken<
  ReadonlyArray<INgxViewBuilderUiTranslationsProviderConfig>
>('NGX_VIEW_BUILDER_UI_TRANSLATIONS');

export function provideNgxViewBuilderUiTranslations(
  dictionaries: UiDictionaries,
  options?: INgxViewBuilderUiTranslationsProviderOptions,
): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: NGX_VIEW_BUILDER_UI_TRANSLATIONS,
      multi: true,
      useValue: {
        dictionaries,
        language: options?.language ?? null,
      } satisfies INgxViewBuilderUiTranslationsProviderConfig,
    },
  ]);
}
