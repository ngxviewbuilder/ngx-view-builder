import { NGX_VIEW_BUILDER_SHARED_UI_EN, registerPluginEnglish } from '@ngxviewbuilder/plugin-shared';
import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import {
  NgxViewBuilderAiPluginRegistryService,
  NgxViewBuilderApiService,
  provideNgxViewBuilderExtensions,
} from '@ngxviewbuilder/designer';
import { createOpenApiAiPlugin } from './openapi.ai';
import { NGX_VIEW_BUILDER_OPENAPI_UI_EN } from './openapi.en';
import { OPENAPI_ICONS } from './openapi-icons';
import { OpenApiPicker } from './openapi-picker/openapi-picker';
import {
  NGX_VIEW_BUILDER_OPENAPI_CONFIG,
  NGX_VIEW_BUILDER_OPENAPI_TAB_ID,
  OpenApiState,
} from './openapi.state';
import { OpenApiTab } from './openapi-tab/openapi-tab';
import type { INgxViewBuilderOpenApiConfig } from './openapi.types';

export const NGX_VIEW_BUILDER_OPENAPI_FEATURE_PACK_ID = 'ngx-view-builder-openapi';

export const NGX_VIEW_BUILDER_OPENAPI_CAPABILITY = 'openApi';

/**
 * Adds the API tab to the designer, a Swagger-like view of the host's OpenAPI
 * descriptions, and an endpoint search to the data source editor that fills in a REST
 * source's address, method and request body.
 *
 * ```ts
 * provideNgxViewBuilderOpenApi({
 *   specs: [{ id: 'crm', url: '/api/openapi.json', baseUrl: '/api' }],
 * });
 * ```
 *
 * The data sources it makes are plain REST sources, so views keep working at runtime
 * without the plugin.
 */
export function provideNgxViewBuilderOpenApi(config: INgxViewBuilderOpenApiConfig): EnvironmentProviders {
  registerPluginEnglish(NGX_VIEW_BUILDER_OPENAPI_UI_EN);
  return makeEnvironmentProviders([
    { provide: NGX_VIEW_BUILDER_OPENAPI_CONFIG, useValue: config },
    provideNgxViewBuilderExtensions({
      featurePacks: [
        {
          id: NGX_VIEW_BUILDER_OPENAPI_FEATURE_PACK_ID,
          title: 'OpenAPI',
          capabilities: [NGX_VIEW_BUILDER_OPENAPI_CAPABILITY],
          builderTabs: [
            {
              id: NGX_VIEW_BUILDER_OPENAPI_TAB_ID,
              label: 'tab.openApi',
              component: OpenApiTab,
              order: 380,
              icon: OPENAPI_ICONS.api,
              description: 'tab.openApi.description',
            },
          ],
          dataSourceEditorExtensions: [
            {
              id: NGX_VIEW_BUILDER_OPENAPI_CAPABILITY,
              label: 'openApi.picker.row',
              component: OpenApiPicker,
              sourceTypes: ['rest'],
              order: 10,
            },
          ],
          // Every key a host can translate, in English.
          uiDictionaries: {
            en: { ...NGX_VIEW_BUILDER_SHARED_UI_EN, ...NGX_VIEW_BUILDER_OPENAPI_UI_EN },
          },
        },
      ],
    }),
    provideEnvironmentInitializer(() => {
      inject(NgxViewBuilderAiPluginRegistryService).register(
        createOpenApiAiPlugin(inject(OpenApiState), inject(NgxViewBuilderApiService)),
      );
    }),
  ]);
}
