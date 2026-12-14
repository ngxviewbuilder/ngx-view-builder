import { EnvironmentProviders } from '@angular/core';
import {
  HeaderTabEnum,
  NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY,
  NGX_VIEW_BUILDER_TEMPLATES_FEATURE_PACK_ID,
  provideNgxViewBuilderExtensions,
} from '@ngxviewbuilder/designer';
import { TemplatesEditor } from './templates-editor/templates-editor';

export { NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY, NGX_VIEW_BUILDER_TEMPLATES_FEATURE_PACK_ID };

export function provideNgxViewBuilderTemplates(): EnvironmentProviders {
  return provideNgxViewBuilderExtensions({
    featurePacks: [
      {
        id: NGX_VIEW_BUILDER_TEMPLATES_FEATURE_PACK_ID,
        title: 'Templates',
        capabilities: [NGX_VIEW_BUILDER_TEMPLATES_CAPABILITY],
        builderTabs: [
          {
            id: HeaderTabEnum.TEMPLATES,
            label: 'tab.templates',
            component: TemplatesEditor,
            order: 350,
            icon: 'auto_awesome_mosaic',
            description: 'tab.templates.description',
          },
        ],
        uiDictionaries: {
          en: { 'tab.templates.description': 'Reusable card, row and option markup' },
        },
      },
    ],
  });
}
