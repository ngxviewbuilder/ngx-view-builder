import {
  NGX_VIEW_BUILDER_SHARED_UI_EN,
  NVB_PLUGIN_ICONS,
  registerPluginEnglish,
} from '@ngxviewbuilder/plugin-shared';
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
import { LogicMap } from './logic-map/logic-map';
import { LogicMapState, NGX_VIEW_BUILDER_LOGIC_MAP_TAB_ID } from './logic-map.state';
import { createLogicMapAiPlugin } from './logic-map.ai';
import { NGX_VIEW_BUILDER_LOGIC_MAP_UI_EN } from './logic-map.en';

export const NGX_VIEW_BUILDER_LOGIC_MAP_FEATURE_PACK_ID = 'ngx-view-builder-logic-map';

export const NGX_VIEW_BUILDER_LOGIC_MAP_CAPABILITY = 'logicMap';

/**
 * Adds the Logic map tab to the designer: every condition, calculation, event and data
 * source of the open view on one canvas.
 */
export function provideNgxViewBuilderLogicMap(): EnvironmentProviders {
  registerPluginEnglish(NGX_VIEW_BUILDER_LOGIC_MAP_UI_EN);
  return makeEnvironmentProviders([
    provideNgxViewBuilderExtensions({
      featurePacks: [
        {
          id: NGX_VIEW_BUILDER_LOGIC_MAP_FEATURE_PACK_ID,
          title: 'Logic map',
          capabilities: [NGX_VIEW_BUILDER_LOGIC_MAP_CAPABILITY],
          builderTabs: [
            {
              id: NGX_VIEW_BUILDER_LOGIC_MAP_TAB_ID,
              label: 'tab.logicMap',
              component: LogicMap,
              order: 360,
              icon: NVB_PLUGIN_ICONS.account_tree,
              description: 'tab.logicMap.description',
            },
          ],
          // Every key a host can translate, in English.
          uiDictionaries: {
            en: { ...NGX_VIEW_BUILDER_SHARED_UI_EN, ...NGX_VIEW_BUILDER_LOGIC_MAP_UI_EN },
          },
        },
      ],
    }),
    provideEnvironmentInitializer(() => {
      inject(NgxViewBuilderAiPluginRegistryService).register(
        createLogicMapAiPlugin(inject(LogicMapState)),
      );
    }),
  ]);
}
