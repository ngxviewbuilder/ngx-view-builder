import {
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideEnvironmentInitializer,
} from '@angular/core';
import {
  NgxViewBuilderAiPluginRegistryService,
  provideNgxViewBuilderExtensions,
} from '@ngxviewbuilder/designer';
import { NGX_VIEW_BUILDER_SHARED_UI_EN, registerPluginEnglish } from '@ngxviewbuilder/plugin-shared';
import { DocsPanel } from './docs-panel/docs-panel';
import { DocsTab } from './docs-tab/docs-tab';
import { NGX_VIEW_BUILDER_DOCS_TAB_ID, NgxViewBuilderDocsService } from './docs.service';
import { createDocsAiPlugin } from './docs.ai';
import { INgxViewBuilderDocsConfig, NGX_VIEW_BUILDER_DOCS_CONFIG } from './docs.types';
import { NGX_VIEW_BUILDER_DOCS_UI_EN } from './docs.en';

export const NGX_VIEW_BUILDER_DOCS_FEATURE_PACK_ID = 'ngx-view-builder-docs';

export const NGX_VIEW_BUILDER_DOCS_CAPABILITY = 'documentation';

/**
 * Adds field documentation to the designer: a Documentation section in the Properties
 * panel of every element, and a Documentation tab with the generated field reference
 * table, ready to paste into Confluence. The text is stored apart from the view JSON,
 * through `config.storage`.
 */
export function provideNgxViewBuilderDocs(config: INgxViewBuilderDocsConfig = {}): EnvironmentProviders {
  registerPluginEnglish(NGX_VIEW_BUILDER_DOCS_UI_EN);
  return makeEnvironmentProviders([
    { provide: NGX_VIEW_BUILDER_DOCS_CONFIG, useValue: config },
    provideNgxViewBuilderExtensions({
      featurePacks: [
        {
          id: NGX_VIEW_BUILDER_DOCS_FEATURE_PACK_ID,
          title: 'Documentation',
          capabilities: [NGX_VIEW_BUILDER_DOCS_CAPABILITY],
          builderTabs: [
            {
              id: NGX_VIEW_BUILDER_DOCS_TAB_ID,
              label: 'tab.documentation',
              component: DocsTab,
              order: 370,
              icon: 'description',
              description: 'tab.documentation.description',
            },
          ],
          propertyPanels: [
            {
              id: NGX_VIEW_BUILDER_DOCS_CAPABILITY,
              label: 'propertyCategory.documentation',
              icon: 'description',
              component: DocsPanel,
            },
          ],
          // Every key a host can translate, in English.
          uiDictionaries: {
            en: { ...NGX_VIEW_BUILDER_SHARED_UI_EN, ...NGX_VIEW_BUILDER_DOCS_UI_EN },
          },
        },
      ],
    }),
    provideEnvironmentInitializer(() => {
      inject(NgxViewBuilderAiPluginRegistryService).register(
        createDocsAiPlugin(inject(NgxViewBuilderDocsService)),
      );
    }),
  ]);
}
