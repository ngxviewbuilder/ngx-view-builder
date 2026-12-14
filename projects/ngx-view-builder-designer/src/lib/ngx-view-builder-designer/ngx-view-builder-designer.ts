import { AiPreviewProbeService } from '../builder/services/ai-preview-probe.service';
import {
  AfterViewInit,
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  Renderer2,
  signal,
  untracked,
  ViewEncapsulation,
  ChangeDetectionStrategy,
  Injector,
} from '@angular/core';

import { DOCUMENT, NgComponentOutlet } from '@angular/common';

import { HeaderTabs } from '../builder/components/header-tabs/header-tabs';

import { HeaderTabEnum } from '@ngxviewbuilder/runtime';

import { headerTabs } from '../builder/datasets/header-tabs';

import { HeaderTab } from '../builder/interfaces/header-tab.interface';

import {
  INgxViewBuilderHeaderAction,
  INgxViewBuilderHeaderActionClickEvent,
} from '@ngxviewbuilder/runtime';

import { Creator } from '../builder/components/creator/creator';

import { DataService } from '@ngxviewbuilder/runtime';

import { JsonEditor } from '../builder/components/json-editor/json-editor';

import { Preview } from '../builder/components/preview/preview';

import { BuilderModel } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe, UiTranslationService } from '@ngxviewbuilder/runtime';
import { CURRENT_SCHEMA_VERSION } from '@ngxviewbuilder/runtime';
import { readSchemaVersion } from '@ngxviewbuilder/runtime';

import { RendererService } from '@ngxviewbuilder/runtime';

import { StateService } from '@ngxviewbuilder/runtime';
import { applyViewportBreakpoints } from '@ngxviewbuilder/runtime';

import {
  IRuntimeVariableDefinition,
  IStructure,
  NgxViewBuilderThemeMode,
} from '@ngxviewbuilder/runtime';

import { CreatorRendererService } from '../builder/services/creator-renderer.service';

import { DataSourceService } from '@ngxviewbuilder/runtime';

import { PreviewRendererService } from '@ngxviewbuilder/runtime';

import { MarkupSecurityService } from '@ngxviewbuilder/runtime';

import { resolveThemeVariables } from '@ngxviewbuilder/runtime';

import { TranslationsEditor } from '../builder/components/translations-editor/translations-editor';

import { IValueChangedEvent } from '@ngxviewbuilder/runtime';

import {
  INgxViewBuilderCustomThemeDefinition,
  INgxViewBuilderDataSourceTypeSettings,
  INgxViewBuilderExtensionsConfig,
  INgxViewBuilderSidebarGroupDeletedEvent,
  INgxViewBuilderSidebarGroupsLoadedEvent,
  INgxViewBuilderSidebarGroupSavedEvent,
  INgxViewBuilderTemplateDeletedEvent,
  INgxViewBuilderTemplateSavedEvent,
  INgxViewBuilderTemplatesLoadedEvent,
  NgxViewBuilderApiService,
} from '@ngxviewbuilder/runtime';

import { UiDictionaries } from '@ngxviewbuilder/runtime';

import { DomInstrumentationService } from '@ngxviewbuilder/runtime';

import { FormSettings } from '../builder/components/form-settings/form-settings';

import { ConfirmDialog } from '@ngxviewbuilder/runtime';

import { HistoryService } from '../builder/services/history.service';

import { RuntimeVariablesService } from '@ngxviewbuilder/runtime';

import { EventService } from '@ngxviewbuilder/runtime';

import { NgxViewBuilderBuilderAdapterService } from '../builder/services/ngx-view-builder-builder-adapter.service';

import {
  INgxViewBuilderBuilderSettings,
  INgxViewBuilderExternalConfig,
  INgxViewBuilderPreviewSettings,
} from '@ngxviewbuilder/runtime';

import {
  INgxViewBuilderBuilderTabDefinition,
  NgxViewBuilderBuilderTabCode,
} from '@ngxviewbuilder/runtime';

import { BuilderTabRegistryService } from '@ngxviewbuilder/runtime';
import { BuilderPluginContextService } from '../builder/services/builder-plugin-context.service';
import { INgxViewBuilderMcpSettings, NgxViewBuilderMcpBridgeService } from '../builder/services/ngx-view-builder-mcp-bridge.service';
import { NGX_VIEW_BUILDER_DESIGNER_CONFIG } from '../provide-ngx-view-builder-designer';

const LIGHT_THEME_VARIABLES: Record<string, string> = {
  '--nvb-color-primary-050': 'oklch(98.04% 0.0104 251.42)',

  '--nvb-color-primary-100': 'oklch(95.63% 0.0247 251.98)',

  '--nvb-color-primary-200': 'oklch(91.21% 0.0518 252.79)',

  '--nvb-color-primary-300': 'oklch(84.55% 0.0888 253.67)',

  '--nvb-color-primary-400': 'oklch(75.39% 0.1293 254.94)',

  '--nvb-color-primary-500': 'oklch(64.21% 0.1552 256.62)',

  '--nvb-color-primary-600': 'oklch(56.71% 0.1412 257.44)',

  '--nvb-color-primary-700': 'oklch(48.29% 0.1191 258.32)',

  '--nvb-color-primary-800': 'oklch(40.54% 0.0992 258.96)',

  '--nvb-color-primary-900': 'oklch(31.48% 0.0762 259.64)',

  '--nvb-color-primary-950': 'oklch(24.86% 0.0581 260.47)',

  '--nvb-color-neutral-000': 'oklch(100.00% 0.0001 89.88)',

  '--nvb-color-neutral-050': 'oklch(98.38% 0.0035 247.86)',

  '--nvb-color-neutral-100': 'oklch(96.76% 0.0070 247.90)',

  '--nvb-color-neutral-200': 'oklch(92.58% 0.0132 255.03)',

  '--nvb-color-neutral-300': 'oklch(86.94% 0.0199 253.37)',

  '--nvb-color-neutral-400': 'oklch(71.00% 0.0348 256.79)',

  '--nvb-color-neutral-500': 'oklch(55.64% 0.0398 256.82)',

  '--nvb-color-neutral-600': 'oklch(45.05% 0.0371 256.83)',

  '--nvb-color-neutral-700': 'oklch(37.52% 0.0394 256.85)',

  '--nvb-color-neutral-800': 'oklch(27.53% 0.0364 259.70)',

  '--nvb-color-neutral-900': 'oklch(20.64% 0.0388 265.55)',

  '--nvb-color-neutral-950': 'oklch(12.92% 0.0415 265.15)',

  '--nvb-color-risk-050': 'oklch(96.78% 0.0142 17.40)',

  '--nvb-color-risk-100': 'oklch(93.44% 0.0314 17.73)',

  '--nvb-color-risk-200': 'oklch(88.03% 0.0615 18.39)',

  '--nvb-color-risk-300': 'oklch(80.98% 0.1025 19.54)',

  '--nvb-color-risk-400': 'oklch(71.23% 0.1656 22.18)',

  '--nvb-color-risk-500': 'oklch(63.56% 0.2082 25.38)',

  '--nvb-color-risk-600': 'oklch(57.86% 0.2137 27.17)',

  '--nvb-color-risk-700': 'oklch(50.79% 0.1918 27.56)',

  '--nvb-color-risk-800': 'oklch(44.10% 0.1603 26.89)',

  '--nvb-color-risk-900': 'oklch(39.96% 0.1348 25.77)',

  '--nvb-color-risk-950': 'oklch(25.26% 0.0866 26.00)',

  '--nvb-color-caution-050': 'oklch(98.66% 0.0218 95.28)',

  '--nvb-color-caution-100': 'oklch(96.22% 0.0569 95.61)',

  '--nvb-color-caution-200': 'oklch(92.57% 0.1141 95.75)',

  '--nvb-color-caution-300': 'oklch(88.13% 0.1526 91.77)',

  '--nvb-color-caution-400': 'oklch(83.34% 0.1641 83.87)',

  '--nvb-color-caution-500': 'oklch(76.97% 0.1645 70.61)',

  '--nvb-color-caution-600': 'oklch(66.88% 0.1588 57.96)',

  '--nvb-color-caution-700': 'oklch(55.42% 0.1447 49.16)',

  '--nvb-color-caution-800': 'oklch(47.06% 0.1236 46.53)',

  '--nvb-color-caution-900': 'oklch(40.96% 0.1037 46.31)',

  '--nvb-color-caution-950': 'oklch(27.80% 0.0739 45.80)',

  '--nvb-color-warning-050': 'oklch(98.66% 0.0218 95.28)',

  '--nvb-color-warning-100': 'oklch(96.22% 0.0569 95.61)',

  '--nvb-color-warning-200': 'oklch(92.57% 0.1141 95.75)',

  '--nvb-color-warning-300': 'oklch(88.13% 0.1526 91.77)',

  '--nvb-color-warning-400': 'oklch(83.34% 0.1641 83.87)',

  '--nvb-color-warning-500': 'oklch(76.97% 0.1645 70.61)',

  '--nvb-color-warning-600': 'oklch(66.88% 0.1588 57.96)',

  '--nvb-color-warning-700': 'oklch(55.42% 0.1447 49.16)',

  '--nvb-color-warning-800': 'oklch(47.06% 0.1236 46.53)',

  '--nvb-color-warning-900': 'oklch(40.96% 0.1037 46.31)',

  '--nvb-color-warning-950': 'oklch(27.80% 0.0739 45.80)',

  '--nvb-color-success-050': 'oklch(98.36% 0.0162 155.55)',

  '--nvb-color-success-100': 'oklch(96.46% 0.0405 157.07)',

  '--nvb-color-success-200': 'oklch(92.46% 0.0811 155.98)',

  '--nvb-color-success-300': 'oklch(87.12% 0.1370 154.59)',

  '--nvb-color-success-400': 'oklch(79.99% 0.1816 151.78)',

  '--nvb-color-success-500': 'oklch(72.05% 0.1920 149.49)',

  '--nvb-color-success-600': 'oklch(62.30% 0.1688 149.18)',

  '--nvb-color-success-700': 'oklch(52.48% 0.1373 149.83)',

  '--nvb-color-success-800': 'oklch(44.61% 0.1073 151.49)',

  '--nvb-color-success-900': 'oklch(38.98% 0.0885 152.69)',

  '--nvb-color-success-950': 'oklch(26.61% 0.0625 153.04)',

  '--nvb-color-info-050': 'oklch(97.67% 0.0127 236.62)',

  '--nvb-color-info-100': 'oklch(95.35% 0.0240 236.81)',

  '--nvb-color-info-200': 'oklch(89.99% 0.0556 231.68)',

  '--nvb-color-info-300': 'oklch(82.95% 0.1004 229.56)',

  '--nvb-color-info-400': 'oklch(75.84% 0.1373 231.60)',

  '--nvb-color-info-500': 'oklch(67.76% 0.1481 238.10)',

  '--nvb-color-info-600': 'oklch(58.63% 0.1366 241.18)',

  '--nvb-color-info-700': 'oklch(49.96% 0.1179 242.21)',

  '--nvb-color-info-800': 'oklch(43.80% 0.0988 240.83)',

  '--nvb-color-info-900': 'oklch(39.20% 0.0844 240.76)',

  '--nvb-color-info-950': 'oklch(29.47% 0.0635 243.15)',

  '--nvb-color-text-000': 'oklch(100.00% 0.0001 89.88)',

  '--nvb-color-text-050': 'oklch(98.38% 0.0035 247.86)',

  '--nvb-color-text-100': 'oklch(96.76% 0.0070 247.90)',

  '--nvb-color-text-200': 'oklch(92.58% 0.0132 255.03)',

  '--nvb-color-text-300': 'oklch(86.94% 0.0199 253.37)',

  '--nvb-color-text-400': 'oklch(71.00% 0.0348 256.79)',

  '--nvb-color-text-500': 'oklch(55.64% 0.0398 256.82)',

  '--nvb-color-text-600': 'oklch(45.05% 0.0371 256.83)',

  '--nvb-color-text-700': 'oklch(37.52% 0.0394 256.85)',

  '--nvb-color-text-800': 'oklch(27.53% 0.0364 259.70)',

  '--nvb-color-text-900': 'oklch(20.64% 0.0388 265.55)',

  '--nvb-color-text-950': 'oklch(12.92% 0.0415 265.15)',

  '--nvb-radius-md': '6px',

  '--nvb-space-2': '8px',

  '--nvb-space-3': '12px',

  '--nvb-text-md': '14px',

  '--nvb-color-surface-mix-target': 'var(--nvb-color-neutral-000)',
};

const DARK_THEME_VARIABLES: Record<string, string> = {
  '--nvb-color-primary-050': 'oklch(24.86% 0.0581 260.47)',

  '--nvb-color-primary-100': 'oklch(31.48% 0.0762 259.64)',

  '--nvb-color-primary-200': 'oklch(40.54% 0.0992 258.96)',

  '--nvb-color-primary-300': 'oklch(48.29% 0.1191 258.32)',

  '--nvb-color-primary-400': 'oklch(56.71% 0.1412 257.44)',

  '--nvb-color-primary-500': 'oklch(64.21% 0.1552 256.62)',

  '--nvb-color-primary-600': 'oklch(75.39% 0.1293 254.94)',

  '--nvb-color-primary-700': 'oklch(84.55% 0.0888 253.67)',

  '--nvb-color-primary-800': 'oklch(91.21% 0.0518 252.79)',

  '--nvb-color-primary-900': 'oklch(95.63% 0.0247 251.98)',

  '--nvb-color-primary-950': 'oklch(98.04% 0.0104 251.42)',

  '--nvb-color-neutral-000': 'oklch(18.00% 0.0040 286.00)',

  '--nvb-color-neutral-050': 'oklch(20.50% 0.0040 286.00)',

  '--nvb-color-neutral-100': 'oklch(23.00% 0.0040 286.00)',

  '--nvb-color-neutral-200': 'oklch(27.50% 0.0050 286.00)',

  '--nvb-color-neutral-300': 'oklch(35.00% 0.0060 286.00)',

  '--nvb-color-neutral-400': 'oklch(47.00% 0.0070 286.00)',

  '--nvb-color-neutral-500': 'oklch(60.00% 0.0060 286.00)',

  '--nvb-color-neutral-600': 'oklch(71.00% 0.0050 286.00)',

  '--nvb-color-neutral-700': 'oklch(81.00% 0.0040 286.00)',

  '--nvb-color-neutral-800': 'oklch(87.00% 0.0030 286.00)',

  '--nvb-color-neutral-900': 'oklch(92.00% 0.0020 286.00)',

  '--nvb-color-neutral-950': 'oklch(96.00% 0.0015 286.00)',

  '--nvb-color-risk-050': 'oklch(25.26% 0.0866 26.00)',

  '--nvb-color-risk-100': 'oklch(39.96% 0.1348 25.77)',

  '--nvb-color-risk-200': 'oklch(44.10% 0.1603 26.89)',

  '--nvb-color-risk-300': 'oklch(50.79% 0.1918 27.56)',

  '--nvb-color-risk-400': 'oklch(57.86% 0.2137 27.17)',

  '--nvb-color-risk-500': 'oklch(63.56% 0.2082 25.38)',

  '--nvb-color-risk-600': 'oklch(71.23% 0.1656 22.18)',

  '--nvb-color-risk-700': 'oklch(80.98% 0.1025 19.54)',

  '--nvb-color-risk-800': 'oklch(88.03% 0.0615 18.39)',

  '--nvb-color-risk-900': 'oklch(93.44% 0.0314 17.73)',

  '--nvb-color-risk-950': 'oklch(96.78% 0.0142 17.40)',

  '--nvb-color-caution-050': 'oklch(27.80% 0.0739 45.80)',

  '--nvb-color-caution-100': 'oklch(40.96% 0.1037 46.31)',

  '--nvb-color-caution-200': 'oklch(47.06% 0.1236 46.53)',

  '--nvb-color-caution-300': 'oklch(55.42% 0.1447 49.16)',

  '--nvb-color-caution-400': 'oklch(66.88% 0.1588 57.96)',

  '--nvb-color-caution-500': 'oklch(76.97% 0.1645 70.61)',

  '--nvb-color-caution-600': 'oklch(83.34% 0.1641 83.87)',

  '--nvb-color-caution-700': 'oklch(88.13% 0.1526 91.77)',

  '--nvb-color-caution-800': 'oklch(92.57% 0.1141 95.75)',

  '--nvb-color-caution-900': 'oklch(96.22% 0.0569 95.61)',

  '--nvb-color-caution-950': 'oklch(98.66% 0.0218 95.28)',

  '--nvb-color-warning-050': 'oklch(27.80% 0.0739 45.80)',

  '--nvb-color-warning-100': 'oklch(40.96% 0.1037 46.31)',

  '--nvb-color-warning-200': 'oklch(47.06% 0.1236 46.53)',

  '--nvb-color-warning-300': 'oklch(55.42% 0.1447 49.16)',

  '--nvb-color-warning-400': 'oklch(66.88% 0.1588 57.96)',

  '--nvb-color-warning-500': 'oklch(76.97% 0.1645 70.61)',

  '--nvb-color-warning-600': 'oklch(83.34% 0.1641 83.87)',

  '--nvb-color-warning-700': 'oklch(88.13% 0.1526 91.77)',

  '--nvb-color-warning-800': 'oklch(92.57% 0.1141 95.75)',

  '--nvb-color-warning-900': 'oklch(96.22% 0.0569 95.61)',

  '--nvb-color-warning-950': 'oklch(98.66% 0.0218 95.28)',

  '--nvb-color-success-050': 'oklch(26.61% 0.0625 153.04)',

  '--nvb-color-success-100': 'oklch(38.98% 0.0885 152.69)',

  '--nvb-color-success-200': 'oklch(44.61% 0.1073 151.49)',

  '--nvb-color-success-300': 'oklch(52.48% 0.1373 149.83)',

  '--nvb-color-success-400': 'oklch(62.30% 0.1688 149.18)',

  '--nvb-color-success-500': 'oklch(72.05% 0.1920 149.49)',

  '--nvb-color-success-600': 'oklch(79.99% 0.1816 151.78)',

  '--nvb-color-success-700': 'oklch(87.12% 0.1370 154.59)',

  '--nvb-color-success-800': 'oklch(92.46% 0.0811 155.98)',

  '--nvb-color-success-900': 'oklch(96.46% 0.0405 157.07)',

  '--nvb-color-success-950': 'oklch(98.36% 0.0162 155.55)',

  '--nvb-color-info-050': 'oklch(29.47% 0.0635 243.15)',

  '--nvb-color-info-100': 'oklch(39.20% 0.0844 240.76)',

  '--nvb-color-info-200': 'oklch(43.80% 0.0988 240.83)',

  '--nvb-color-info-300': 'oklch(49.96% 0.1179 242.21)',

  '--nvb-color-info-400': 'oklch(58.63% 0.1366 241.18)',

  '--nvb-color-info-500': 'oklch(67.76% 0.1481 238.10)',

  '--nvb-color-info-600': 'oklch(75.84% 0.1373 231.60)',

  '--nvb-color-info-700': 'oklch(82.95% 0.1004 229.56)',

  '--nvb-color-info-800': 'oklch(89.99% 0.0556 231.68)',

  '--nvb-color-info-900': 'oklch(95.35% 0.0240 236.81)',

  '--nvb-color-info-950': 'oklch(97.67% 0.0127 236.62)',

  '--nvb-color-text-000': 'oklch(18.00% 0.0040 286.00)',

  '--nvb-color-text-050': 'oklch(20.50% 0.0040 286.00)',

  '--nvb-color-text-100': 'oklch(23.00% 0.0040 286.00)',

  '--nvb-color-text-200': 'oklch(27.50% 0.0050 286.00)',

  '--nvb-color-text-300': 'oklch(35.00% 0.0060 286.00)',

  '--nvb-color-text-400': 'oklch(47.00% 0.0070 286.00)',

  '--nvb-color-text-500': 'oklch(60.00% 0.0060 286.00)',

  '--nvb-color-text-600': 'oklch(71.00% 0.0050 286.00)',

  '--nvb-color-text-700': 'oklch(81.00% 0.0040 286.00)',

  '--nvb-color-text-800': 'oklch(87.00% 0.0030 286.00)',

  '--nvb-color-text-900': 'oklch(92.00% 0.0020 286.00)',

  '--nvb-color-text-950': 'oklch(96.00% 0.0015 286.00)',

  '--nvb-radius-md': '6px',

  '--nvb-space-2': '8px',

  '--nvb-space-3': '12px',

  '--nvb-text-md': '14px',

  '--nvb-color-surface-mix-target': 'var(--nvb-color-neutral-050)',
};

@Component({
  // `ngx-view-builder-builder` is the pre-0.5.1 name, kept so templates written
  // against the old `ngx-view-builder` package keep working. Use the first one.
  selector: 'ngx-view-builder-designer, ngx-view-builder-builder',

  imports: [
    NgComponentOutlet,

    UiTranslatePipe,

    HeaderTabs,

    JsonEditor,

    Preview,

    Creator,

    TranslationsEditor,

    FormSettings,

    ConfirmDialog,
  ],

  templateUrl: './ngx-view-builder-designer.html',

  styleUrl: './ngx-view-builder-designer.scss',

  changeDetection: ChangeDetectionStrategy.Eager,
  encapsulation: ViewEncapsulation.ShadowDom,
})
export class NgxViewBuilderDesigner implements OnInit, AfterViewInit, OnDestroy {
  model = input<BuilderModel>();

  language = input<string | null>(null);

  theme = input<NgxViewBuilderThemeMode | null>(null);

  uiDictionaries = input<UiDictionaries | null>(null);

  contentTranslations = input<Record<string, Record<string, string>> | null>(null);

  cssVariables = input<Record<string, string> | null>(null);

  externalConfig = input<INgxViewBuilderExternalConfig | null>(null);

  externalConfigUrl = input<string | null>(null);

  viewportSettings = input<{
    mobile?: number;

    tablet?: number;

    desktop?: number;
  } | null>(null);

  activeTab = input<NgxViewBuilderBuilderTabCode | null>(null);

  hideHeaderTabs = input<boolean>(false);

  hideSaveAction = input<boolean>(false);

  headerActions = input<INgxViewBuilderHeaderAction[] | null>(null);

  runtimeSettings = input<INgxViewBuilderBuilderSettings | null>(null);

  valueChanged = output<IValueChangedEvent>();

  structureChanged = output<IStructure>();

  tabChanged = output<NgxViewBuilderBuilderTabCode>();

  languageChanged = output<string>();

  saveRequested = output<void>();

  templateSaved = output<INgxViewBuilderTemplateSavedEvent>();

  templateDeleted = output<INgxViewBuilderTemplateDeletedEvent>();

  templatesLoaded = output<INgxViewBuilderTemplatesLoadedEvent>();

  sidebarGroupSaved = output<INgxViewBuilderSidebarGroupSavedEvent>();

  sidebarGroupDeleted = output<INgxViewBuilderSidebarGroupDeletedEvent>();

  sidebarGroupsLoaded = output<INgxViewBuilderSidebarGroupsLoadedEvent>();

  headerActionRequested = output<INgxViewBuilderHeaderActionClickEvent>();

  headerTabEnum = HeaderTabEnum;

  selectedTab = signal<NgxViewBuilderBuilderTabCode>(HeaderTabEnum.EDITOR);


  visibleHeaderTabs = computed<HeaderTab[]>(() => {
    const builtInTabs = headerTabs.map((tab) => ({
      label: tab.label,
      code: tab.code,
      order: tab.order,
      isHidden: tab.isHidden,
    }));

    const pluginTabs = this.builderTabRegistry
      .tabs()
      .filter((tab) => tab.visible !== false)
      .map((tab) => ({
        label: tab.label,
        code: tab.id,
        order: tab.order,
        isPlugin: true,
        icon: tab.icon,
        description: tab.description,
        placement: tab.placement,
      }));

    return [...builtInTabs, ...pluginTabs].sort(
      (left, right) => (left.order ?? 1000) - (right.order ?? 1000),
    );
  });

  rendererService = inject(RendererService);

  previewRendererService = inject(PreviewRendererService);

  creatorRendererService = inject(CreatorRendererService);

  dataSourceService = inject(DataSourceService);

  ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  builderTabRegistry = inject(BuilderTabRegistryService);

  builderPluginContext = inject(BuilderPluginContextService);

  private ngxViewBuilderBuilderAdapterService = inject(NgxViewBuilderBuilderAdapterService);

  /** App wide MCP settings from provideNgxViewBuilderDesigner(); runtimeSettings win. */
  private readonly designerConfig = inject(NGX_VIEW_BUILDER_DESIGNER_CONFIG, { optional: true });

  readonly mcpBridge = inject(NgxViewBuilderMcpBridgeService);

  private readonly aiPreviewProbe = inject(AiPreviewProbeService);

  /** Last MCP settings applied, so a settings change that does not touch them is not a
   * reason to drop a live connection. */
  private appliedMcpUrl: string | null = null;

  private appliedMcpSessionKey: string | null = null;

  private hostElement = inject(ElementRef<HTMLElement>);

  private documentRef = inject(DOCUMENT);

  private renderer = inject(Renderer2);

  private domInstrumentationService = inject(DomInstrumentationService);

  historyService = inject(HistoryService);

  private runtimeVariablesService = inject(RuntimeVariablesService);

  private eventService = inject(EventService);

  private readonly onBuilderSaveRequestedHandler = (): void => {
    this.onSaveRequested();
  };

  dataService = inject(DataService);

  isLoaded = signal<boolean>(false);

  /** The model and its revision the canvas shows, to notice one loaded after start. */
  private loadedModel: BuilderModel | null = null;

  private loadedModelRevision = 0;

  private mutationObserver: MutationObserver | null = null;

  private inheritedThemeObserver: MutationObserver | null = null;

  private appliedCssVariableKeys = new Set<string>();

  private appliedCssVariablesSnapshot: Record<string, string> = {};

  private isInstrumentingDom = false;

  private activeThemeMode: NgxViewBuilderThemeMode = 'dark';

  private lastAppliedThemePreset: NgxViewBuilderThemeMode | null = null;

  private customThemeDefinition: INgxViewBuilderCustomThemeDefinition | null = null;

  private themeSwitchRafHandle: number | null = null;

  private customCssStyleElement: HTMLStyleElement | null = null;

  /** Set once the start-up settings are applied; view loads after that re-apply the look. */
  private viewLookReady = false;

  /** Which parts of the look came from the loaded view, so the next view can take them back. */
  private readonly viewLookApplied = { customCss: false, customCssUrls: false };

  /**
   * The loaded view's own theme (settings.customTheme and settings.theme). It colours the
   * canvas and the Preview only; the builder around them keeps the host's theme.
   */
  private viewTheme: {
    definition: INgxViewBuilderCustomThemeDefinition | null;
    mode: NgxViewBuilderThemeMode | null;
  } = { definition: null, mode: null };

  private viewThemeStyleElement: HTMLStyleElement | null = null;

  private cssVariablesStyleElement: HTMLStyleElement | null = null;

  private customCssLinkElements = new Map<string, HTMLLinkElement>();

  private markupSecurityService = inject(MarkupSecurityService);

  private externalConfigRequestId = 0;

  activeTheme = signal<NgxViewBuilderThemeMode>('dark');

  private readonly apiValueChangedHandler = (event: IValueChangedEvent): void => {
    this.valueChanged.emit(event);
  };

  private readonly apiStructureChangedHandler = (event: { structure: IStructure }): void => {
    this.structureChanged.emit(event.structure);
  };

  private readonly apiLanguageChangedHandler = (event: { language: string }): void => {
    this.languageChanged.emit(event.language);
  };

  private readonly apiTabChangedHandler = (event: { tab: NgxViewBuilderBuilderTabCode }): void => {
    this.tabChanged.emit(event.tab);
  };

  private readonly apiTabChangeRequestedHandler = (event: {
    tab: NgxViewBuilderBuilderTabCode;
  }): void => {
    this.selectTab(event.tab);
  };

  private readonly apiCssVariablesChangedHandler = (event: {
    cssVariables: Record<string, string>;
  }): void => {
    this.applyCssVariables(event.cssVariables);
  };

  private readonly apiCustomCssChangedHandler = (event: { cssText: string }): void => {
    this.applyCustomCss(event.cssText);
  };

  private readonly apiCustomCssUrlsChangedHandler = (event: { urls: string[] }): void => {
    this.applyCustomCssUrls(event.urls);
  };

  private readonly apiThemeModeChangedHandler = (event: {
    theme: NgxViewBuilderThemeMode;
  }): void => {
    this.applyThemePreset(event.theme);
  };

  private readonly apiCustomThemeChangedHandler = (event: {
    theme: INgxViewBuilderCustomThemeDefinition | null;
  }): void => {
    this.customThemeDefinition = event.theme;

    this.applyThemePreset(this.activeThemeMode, true);

    this.reapplyHostCssVariables();
  };

  private readonly apiTemplateSavedHandler = (event: INgxViewBuilderTemplateSavedEvent): void => {
    this.templateSaved.emit(event);
  };

  private readonly apiTemplateDeletedHandler = (
    event: INgxViewBuilderTemplateDeletedEvent,
  ): void => {
    this.templateDeleted.emit(event);
  };

  private readonly apiTemplatesLoadedHandler = (
    event: INgxViewBuilderTemplatesLoadedEvent,
  ): void => {
    this.templatesLoaded.emit(event);
  };

  private readonly apiSidebarGroupSavedHandler = (
    event: INgxViewBuilderSidebarGroupSavedEvent,
  ): void => {
    this.sidebarGroupSaved.emit(event);
  };

  private readonly apiSidebarGroupDeletedHandler = (
    event: INgxViewBuilderSidebarGroupDeletedEvent,
  ): void => {
    this.sidebarGroupDeleted.emit(event);
  };

  private readonly apiSidebarGroupsLoadedHandler = (
    event: INgxViewBuilderSidebarGroupsLoadedEvent,
  ): void => {
    this.sidebarGroupsLoaded.emit(event);
  };

  constructor() {
    this.ngxViewBuilderApiService.attachBuilderAdapter(this.ngxViewBuilderBuilderAdapterService);

    // The AI command API lives and dies with the builder, so a runtime only host never
    // opens one. The connection itself comes from settings.mcp, applied below.

    this.ngxViewBuilderApiService.onValueChanged.add(this.apiValueChangedHandler);

    this.ngxViewBuilderApiService.onStructureChanged.add(this.apiStructureChangedHandler);

    this.ngxViewBuilderApiService.onLanguageChanged.add(this.apiLanguageChangedHandler);

    this.ngxViewBuilderApiService.onTabChanged.add(this.apiTabChangedHandler);

    this.ngxViewBuilderApiService.onTabChangeRequested.add(this.apiTabChangeRequestedHandler);

    this.ngxViewBuilderApiService.onCssVariablesChanged.add(this.apiCssVariablesChangedHandler);

    this.ngxViewBuilderApiService.onCustomCssChanged.add(this.apiCustomCssChangedHandler);

    this.ngxViewBuilderApiService.onCustomCssUrlsChanged.add(this.apiCustomCssUrlsChangedHandler);

    this.ngxViewBuilderApiService.onThemeModeChanged.add(this.apiThemeModeChangedHandler);

    this.ngxViewBuilderApiService.onCustomThemeChanged.add(this.apiCustomThemeChangedHandler);

    this.ngxViewBuilderApiService.onTemplateSaved.add(this.apiTemplateSavedHandler);

    this.ngxViewBuilderApiService.onTemplateDeleted.add(this.apiTemplateDeletedHandler);

    this.ngxViewBuilderApiService.onTemplatesLoaded.add(this.apiTemplatesLoadedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupSaved.add(this.apiSidebarGroupSavedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupDeleted.add(this.apiSidebarGroupDeletedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupsLoaded.add(this.apiSidebarGroupsLoadedHandler);

    const existingCssVariables = this.ngxViewBuilderApiService.getCssVariables();

    if (Object.keys(existingCssVariables).length > 0) {
      this.applyCssVariables(existingCssVariables);
    }

    this.applyCustomCss(this.ngxViewBuilderApiService.getCustomCss());

    this.applyCustomCssUrls(this.ngxViewBuilderApiService.getCustomCssUrls());

    this.customThemeDefinition = this.ngxViewBuilderApiService.getCustomTheme();

    const existingThemeMode = this.ngxViewBuilderApiService.getThemeMode();

    if (existingThemeMode) {
      this.applyThemePreset(existingThemeMode);
    }

    effect(() => {
      const dictionaries = this.uiDictionaries();

      if (dictionaries) {
        this.ngxViewBuilderApiService.setUiDictionaries(dictionaries);
      }
    });

    effect(() => {
      const translations = this.contentTranslations();

      if (!translations) {
        return;
      }

      this.ngxViewBuilderApiService.setContentTranslations(translations);

      if (this.isLoaded()) {
        this.onTabSelected(this.selectedTab());
      }
    });

    effect(() => {
      const model = this.model();
      const revision = model?.revision?.() ?? 0;
      untracked(() => this.reloadModelIfReplaced(model, revision));
    });

    effect(() => {
      const cssVariables = this.cssVariables();

      if (!cssVariables) return;

      this.ngxViewBuilderApiService.setCssVariables(cssVariables);
    });

    effect(() => {
      const language = this.language();

      if (!language) return;

      if (!this.isLoaded()) return;

      // setLanguage reads the current UI language. Tracked, that read made this effect run
      // again whenever the preview's language picker changed it, and switch it straight back.
      untracked(() => this.ngxViewBuilderApiService.setLanguage(language));
    });

    effect(() => {
      const explicitTheme = this.theme();

      if (explicitTheme) {
        this.applyThemePreset(explicitTheme);

        this.reapplyHostCssVariables();

        return;
      }

      this.syncThemeFromHostIfNeeded();

      this.reapplyHostCssVariables();
    });

    effect(() => {
      const settings = this.runtimeSettings();

      if (!settings) return;

      // The appliers touch service signals (theme, page display mode, language...).
      // Without untracked those reads become effect dependencies, so unrelated
      // builder activity re-applies the host settings and clobbers in-builder
      // choices - e.g. the preview language selector snapping back.
      untracked(() => this.applyBuilderSettings(settings));
    });

    effect(() => {
      const config = this.externalConfig();

      if (!config) return;

      untracked(() => this.applyExternalConfig(config));
    });

    effect(() => {
      const configUrl = String(this.externalConfigUrl() ?? '').trim();

      if (!configUrl) {
        return;
      }

      void this.loadExternalConfig(configUrl);
    });

    effect(() => {
      const tab = this.activeTab();

      if (!tab || tab === this.selectedTab()) return;

      untracked(() => this.selectTab(tab));
    });

    effect(() => {
      this.builderPluginContext.setActivePluginTab(this.activePluginTabDefinition());
    });

    // A whole view loaded after start (the JSON Editor, a host swapping the model, undo)
    // brings its own look; edits change the loaded structure in place and do not get here.
    effect(() => {
      const structure = this.creatorRendererService.creatorStructureService.structure;
      if (!this.viewLookReady) {
        return;
      }
      untracked(() => this.applyViewLookSettings(structure?.settings));
    });
  }

  ngOnInit(): void {
    this.aiPreviewProbe.attachDesigner({
      currentTab: () => this.selectedTab(),
      selectTab: (tab) => this.selectTab(tab),
    });

    this.historyService.beginTracking();

    this.eventService.onBuilderSaveRequested.add(this.onBuilderSaveRequestedHandler);

    this.applyDefaultCssVariables(this.activeThemeMode);

    this.renderer.setAttribute(this.hostElement.nativeElement, 'data-theme', this.activeThemeMode);

    this.setupInheritedThemeSync();

    queueMicrotask(() => {
      const runtimeSettings = this.runtimeSettings();

      const hasExplicitTheme = Boolean(this.theme() || runtimeSettings?.theme);

      const hasExplicitCssVariables = Boolean(this.cssVariables() || runtimeSettings?.cssVariables);

      this.onTabSelected(this.selectedTab());

      // A host that binds just [model] never sends settings: apply the provider's MCP
      // settings here. Settings arriving later still win.
      if (!runtimeSettings && this.designerConfig) {
        this.applyMcpSetting(this.resolveMcpSetting(null));
      }

      if (!this.uiDictionaries()) {
        const dictionaries = this.model()?.getJson?.()?.settings?.['uiDictionaries'] as
          | UiDictionaries
          | undefined;

        if (dictionaries) {
          this.ngxViewBuilderApiService.setUiDictionaries(dictionaries);
        }
      }

      if (!hasExplicitCssVariables && !hasExplicitTheme) {
        const themeVariables = this.model()?.getJson?.()?.settings?.['themeVariables'] as
          | Record<string, string>
          | undefined;

        if (themeVariables) {
          this.ngxViewBuilderApiService.setCssVariables(themeVariables);
        }
      }

      if (!this.language()) {
        const language = this.model()?.getJson?.()?.settings?.language;

        if (language) {
          this.ngxViewBuilderApiService.applyViewDefaultLanguage(language);
        }
      }

      if (!this.runtimeSettings()?.templateActionMap) {
        const templateActionMap = this.model()?.getJson?.()?.settings?.['templateActionMap'] as
          | Record<string, string>
          | undefined;

        if (templateActionMap) {
          this.ngxViewBuilderApiService.setTemplateActionMap(templateActionMap);
        }
      }

      this.applyViewLookSettings(this.model()?.getJson?.()?.settings);

      this.viewLookReady = true;

      if (!this.runtimeSettings()?.extensions) {
        const extensions = this.model()?.getJson?.()?.settings?.['extensions'] as
          | INgxViewBuilderExtensionsConfig
          | undefined;

        if (extensions) {
          this.ngxViewBuilderApiService.registerExtensions(extensions);
        }
      }
    });
  }

  ngAfterViewInit(): void {
    this.reapplyRuntimeThemeArtifacts();

    this.setupDomInstrumentation();
  }

  ngOnDestroy(): void {
    this.aiPreviewProbe.attachDesigner(null);

    this.mcpBridge.disconnect();

    StateService.isPreview.set(false);

    StateService.allowRuntimeVariableDataSources.set(false);

    this.ngxViewBuilderApiService.onValueChanged.remove(this.apiValueChangedHandler);

    this.ngxViewBuilderApiService.onStructureChanged.remove(this.apiStructureChangedHandler);

    this.ngxViewBuilderApiService.onLanguageChanged.remove(this.apiLanguageChangedHandler);

    this.ngxViewBuilderApiService.onTabChanged.remove(this.apiTabChangedHandler);

    this.ngxViewBuilderApiService.onTabChangeRequested.remove(this.apiTabChangeRequestedHandler);

    this.ngxViewBuilderApiService.onCssVariablesChanged.remove(this.apiCssVariablesChangedHandler);

    this.ngxViewBuilderApiService.onCustomCssChanged.remove(this.apiCustomCssChangedHandler);

    this.ngxViewBuilderApiService.onCustomCssUrlsChanged.remove(
      this.apiCustomCssUrlsChangedHandler,
    );

    this.ngxViewBuilderApiService.onThemeModeChanged.remove(this.apiThemeModeChangedHandler);

    this.ngxViewBuilderApiService.onCustomThemeChanged.remove(this.apiCustomThemeChangedHandler);

    this.ngxViewBuilderApiService.onTemplateSaved.remove(this.apiTemplateSavedHandler);

    this.ngxViewBuilderApiService.onTemplateDeleted.remove(this.apiTemplateDeletedHandler);

    this.ngxViewBuilderApiService.onTemplatesLoaded.remove(this.apiTemplatesLoadedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupSaved.remove(this.apiSidebarGroupSavedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupDeleted.remove(this.apiSidebarGroupDeletedHandler);

    this.ngxViewBuilderApiService.onSidebarGroupsLoaded.remove(this.apiSidebarGroupsLoadedHandler);

    this.eventService.onBuilderSaveRequested.remove(this.onBuilderSaveRequestedHandler);

    this.historyService.stopTracking();

    this.runtimeVariablesService.stopSync();

    this.mutationObserver?.disconnect();

    this.mutationObserver = null;

    this.inheritedThemeObserver?.disconnect();

    this.inheritedThemeObserver = null;

    this.customCssStyleElement?.remove();

    this.customCssStyleElement = null;

    this.cssVariablesStyleElement?.remove();

    this.cssVariablesStyleElement = null;

    this.viewThemeStyleElement?.remove();

    this.viewThemeStyleElement = null;

    this.customCssLinkElements.forEach((link) => link.remove());

    this.customCssLinkElements.clear();

    if (this.themeSwitchRafHandle !== null) {
      cancelAnimationFrame(this.themeSwitchRafHandle);

      this.themeSwitchRafHandle = null;
    }

    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-switching');
  }

  get creatorStructure(): IStructure {
    return this.creatorRendererService.toObject(
      this.creatorRendererService.creatorStructureService.structure,
    ) as IStructure;
  }

  /**
   * Views at least this big take long enough to build for the Preview (models, rules,
   * then drawing a whole page) that the builder would just look frozen; they get a
   * loading overlay first. Below it the Preview opens as it always did.
   */
  private static readonly HEAVY_PREVIEW_ELEMENT_COUNT = 400;

  private readonly injector = inject(Injector);

  /** Element count of the view being prepared for the Preview, while the overlay shows. */
  readonly previewPreparing = signal<number | null>(null);

  private readonly uiTranslation = inject(UiTranslationService);

  /** "5,281 elements", in the builder's language. */
  readonly previewPreparingMeta = computed(() => {
    const count = this.previewPreparing();
    if (count === null) {
      return '';
    }
    return this.uiTranslation
      .translate('preview.preparingCount', '{count} elements')
      .replace('{count}', count.toLocaleString());
  });

  /**
   * A tab change from the header or the API. A large view on its way to the Preview shows
   * the overlay and lets the browser paint it before the synchronous build starts; the
   * spinner turns on the compositor, so it keeps moving while the build holds the page.
   */
  selectTab(selectedTab: NgxViewBuilderBuilderTabCode): void {
    const resolvedTab = this.resolveAllowedTab(selectedTab);
    if (this.previewPreparing() !== null) {
      return;
    }
    const elementCount =
      resolvedTab === HeaderTabEnum.PREVIEW && resolvedTab !== this.selectedTab()
        ? this.countBuilderElements()
        : 0;
    if (elementCount < NgxViewBuilderDesigner.HEAVY_PREVIEW_ELEMENT_COUNT) {
      this.onTabSelected(selectedTab);
      return;
    }
    this.previewPreparing.set(elementCount);
    let started = false;
    const build = (): void => {
      if (started) {
        return;
      }
      started = true;
      try {
        this.onTabSelected(selectedTab);
      } finally {
        afterNextRender(() => this.previewPreparing.set(null), { injector: this.injector });
      }
    };
    // Two frames: the first lays out the overlay, the second puts it on screen. A hidden
    // tab runs no frames at all, so a timer starts the build there instead of never.
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(build, 0)));
    setTimeout(build, 150);
  }

  /**
   * The view the builder holds now, which is not always the model's JSON: a structure
   * loaded through the API or the JSON editor lives only in the builder's models.
   */
  private countBuilderElements(): number {
    const creatorStructure = this.creatorRendererService.creatorStructureService;
    const flat = Object.keys(creatorStructure.flatModelMap ?? {}).length;
    return flat || countViewElements(creatorStructure.structure ?? this.model()?.getJson?.());
  }

  onTabSelected(selectedTab: NgxViewBuilderBuilderTabCode): void {
    const resolvedTab = this.resolveAllowedTab(selectedTab);

    const model = this.model();

    if (!model) {
      return;
    }

    const wasLoaded = this.isLoaded();

    const isInitialLoad = !wasLoaded;

    const initialData = this.deepCloneData(model.getDataJson?.() ?? {});

    const isBuilderEditorTab = resolvedTab === HeaderTabEnum.EDITOR;

    const isBuilderPreviewTab = resolvedTab === HeaderTabEnum.PREVIEW;

    if (!isBuilderPreviewTab) {
      this.previewRendererService.stopPreviewDataSources();
    }

    const shouldBootstrapRuntime = isBuilderPreviewTab;

    if (shouldBootstrapRuntime) {
      this.runtimeVariablesService.startSync();
      this.ngxViewBuilderApiService.notifyBeforeRender(resolvedTab);
    } else {
      // Leaving the runtime throws its data away below, and the variables have to go
      // with it - a total collected with sumValue is session state, not something the
      // editor should still be holding.
      this.runtimeVariablesService.stopSync();
      this.runtimeVariablesService.resetState();
      this.previewRendererService.clearSessionValues();
    }

    applyViewportBreakpoints(model.getJson?.()?.settings as Record<string, unknown>);

    StateService.isEditor.set(isBuilderEditorTab);

    StateService.isPreview.set(isBuilderPreviewTab);

    StateService.allowRuntimeVariableDataSources.set(isBuilderPreviewTab);

    switch (resolvedTab) {
      case HeaderTabEnum.EDITOR:
        if (isInitialLoad) {
          this.creatorRendererService.toModel(model.getJson());
        }

        this.dataSourceService.resetObservableCache();

        break;

      case HeaderTabEnum.PREVIEW:
        if (isInitialLoad) {
          this.creatorRendererService.toModel(model.getJson());
        }

        this.dataSourceService.resetObservableCache();

        break;

      case HeaderTabEnum.JSON_EDITOR:
        this.dataSourceService.resetObservableCache();

        break;

      case HeaderTabEnum.FORM_SETTINGS:
        break;

      case HeaderTabEnum.TRANSLATIONS:
        break;

      case HeaderTabEnum.DOCUMENTATION:
        if (isInitialLoad) {
          this.creatorRendererService.toModel(model.getJson());
        }

        break;

      default:
        break;
    }

    this.syncRuntimeVariableMappings();

    this.dataService.setData(
      shouldBootstrapRuntime
        ? ({ ...(initialData as Record<string, unknown>) } as Record<string, unknown>)
        : {},
    );

    if (shouldBootstrapRuntime) {
      this.runtimeVariablesService.refresh();
    }

    if (isInitialLoad) {
      this.loadedModel = model;
      this.loadedModelRevision = model.revision?.() ?? 0;
    }

    this.isLoaded.set(true);

    this.selectedTab.set(resolvedTab);

    this.ngxViewBuilderApiService.notifyTabChanged(resolvedTab);

    if (shouldBootstrapRuntime) {
      this.ngxViewBuilderApiService.notifyRender(resolvedTab);
    }

    this.instrumentDomSoon(resolvedTab);

    this.historyService.syncWithCurrentState(!wasLoaded);
  }

  /**
   * A host that fetches the view after the builder is up calls `setJson` on the model it
   * already passed, or hands in a new `BuilderModel`. Either way the canvas loads it, and
   * undo starts over from it.
   */
  private reloadModelIfReplaced(model: BuilderModel | undefined, revision: number): void {
    if (!model || !this.isLoaded()) {
      return;
    }
    if (model === this.loadedModel && revision === this.loadedModelRevision) {
      return;
    }
    this.loadedModel = model;
    this.loadedModelRevision = revision;
    this.ngxViewBuilderApiService.setStructure(model.getJson());
    this.historyService.syncWithCurrentState(true);
  }

  onUndoRequested(): void {
    if (!this.historyService.undo()) {
      return;
    }

    this.instrumentDomSoon(this.selectedTab());
  }

  onRedoRequested(): void {
    if (!this.historyService.redo()) {
      return;
    }

    this.instrumentDomSoon(this.selectedTab());
  }

  onSaveRequested(): void {
    this.ngxViewBuilderApiService.notifySaveRequested('header');

    this.saveRequested.emit();
  }

  /** Schema version of the loaded view, used to offer the upgrade action. */
  protected readonly structureSchemaVersion = computed(() => {
    const structure = this.model()?.getJson();
    return structure ? readSchemaVersion(structure) : null;
  });

  protected readonly runtimeSchemaVersion = CURRENT_SCHEMA_VERSION;

  /**
   * The upgrade is already applied in memory - the view could not render otherwise.
   * This just persists it, so it goes through the ordinary save path.
   */
  onSchemaUpgradeRequested(): void {
    this.onSaveRequested();
  }

  onCustomHeaderActionSelected(action: INgxViewBuilderHeaderAction): void {
    if (!action) {
      return;
    }

    const event: INgxViewBuilderHeaderActionClickEvent = {
      id: String(action.id ?? '').trim(),

      action,
    };

    this.headerActionRequested.emit(event);

    try {
      action.onClick?.(event);
    } catch (error) {
      console.error('[NgxViewBuilder] header action onClick failed.', error);
    }
  }

  resolvedViewportSettings(): {
    mobile?: number;

    tablet?: number;

    desktop?: number;
  } | null {
    return this.viewportSettings() ?? this.runtimeSettings()?.viewportSettings ?? null;
  }

  resolvedPreviewSettings(): INgxViewBuilderPreviewSettings | null {
    const runtimePreviewSettings = this.runtimeSettings()?.preview ?? null;

    if (!this.hideHeaderTabs()) {
      return runtimePreviewSettings;
    }

    const configuredMode = String(runtimePreviewSettings?.mode ?? '')
      .trim()

      .toLowerCase();

    if (configuredMode === 'default' || configuredMode === 'runtime') {
      return runtimePreviewSettings;
    }

    return {
      ...(runtimePreviewSettings ?? {}),

      mode: 'runtime',
    };
  }

  private applyBuilderSettings(settings: INgxViewBuilderBuilderSettings): void {
    this.applyBuilderPageDisplayModeSetting(settings.builderPageDisplayMode);

    if (settings.uiDictionaries) {
      this.ngxViewBuilderApiService.setUiDictionaries(settings.uiDictionaries);
    }

    if (settings.contentTranslations) {
      this.ngxViewBuilderApiService.setContentTranslations(settings.contentTranslations);

      if (this.isLoaded()) {
        this.onTabSelected(this.selectedTab());
      }
    }

    const hasDirectThemeInput = Boolean(this.theme());

    if (!hasDirectThemeInput) {
      if (settings.theme) {
        this.applyThemePreset(settings.theme);
      } else {
        this.syncThemeFromHostIfNeeded();
      }
    }

    if (settings.cssVariables) {
      this.ngxViewBuilderApiService.setCssVariables(settings.cssVariables);
    }

    if (settings.customTheme !== undefined) {
      this.ngxViewBuilderApiService.setCustomTheme(settings.customTheme);
    }

    if (settings.templateActionMap) {
      this.ngxViewBuilderApiService.setTemplateActionMap(settings.templateActionMap);
    }

    if (Array.isArray(settings.runtimeVariables)) {
      this.ngxViewBuilderApiService.setRuntimeVariableDefinitions(settings.runtimeVariables, true);
    }

    if (settings.runtimeVariableContext && typeof settings.runtimeVariableContext === 'object') {
      this.ngxViewBuilderApiService.setRuntimeVariableContext(
        settings.runtimeVariableContext,
        true,
      );
    }

    if (settings.extensions) {
      this.ngxViewBuilderApiService.registerExtensions(settings.extensions);
    }

    if (settings.dataSources !== undefined) {
      this.ngxViewBuilderApiService.setDataSourceTypeSettings(settings.dataSources);
    }

    const defaultDataSources = settings.defaultDataSources ?? settings.dataSourceDefinitions;
    if (Array.isArray(defaultDataSources)) {
      this.ngxViewBuilderApiService.setDefaultDataSources(defaultDataSources);
    }

    if (settings.customCss !== undefined) {
      this.ngxViewBuilderApiService.setCustomCss(settings.customCss);
    }

    if (settings.customCssUrls !== undefined) {
      this.ngxViewBuilderApiService.setCustomCssUrls(settings.customCssUrls);
    }

    if (settings.language) {
      this.ngxViewBuilderApiService.setLanguage(settings.language);
    }

    if (settings.locale) {
      this.ngxViewBuilderApiService.setApplicationLocale(settings.locale);
    }

    if (settings.propertyHints) {
      this.ngxViewBuilderApiService.setPropertyHints(settings.propertyHints);
    }

    if (settings.propertyTypeHints) {
      this.ngxViewBuilderApiService.setPropertyTypeHints(settings.propertyTypeHints);
    }

    if (settings.activeTab && settings.activeTab !== this.selectedTab()) {
      this.onTabSelected(this.resolveAllowedTab(settings.activeTab));
    }

    this.applyMcpSetting(this.resolveMcpSetting(settings));

    this.reapplyHostCssVariables();
  }

  /** The builder's own runtimeSettings first, then provideNgxViewBuilderDesigner(). */
  private resolveMcpSetting(
    settings: INgxViewBuilderBuilderSettings | null,
  ): INgxViewBuilderMcpSettings | false | undefined {
    return settings?.mcp !== undefined ? settings.mcp : this.designerConfig?.mcp;
  }

  /**
   * Opens or closes the MCP bridge from settings.
   *
   * Reconnecting on every settings write would drop a live session each time a host
   * touched an unrelated field, so this only acts when the endpoint or the host issued
   * session key changed. A new key needs a new `hello`, and only a fresh socket sends one.
   */
  private applyMcpSetting(mcp: INgxViewBuilderMcpSettings | false | undefined): void {
    // `mcp: false` turns AI access off; setDisabledByHost closes a running connection too.
    this.mcpBridge.setDisabledByHost(mcp === false);

    if (mcp === false) {
      this.appliedMcpUrl = null;
      this.appliedMcpSessionKey = null;

      return;
    }

    const url = String(mcp?.url ?? '').trim();
    const sessionKey = String(mcp?.sessionKey ?? '').trim();

    if (url === (this.appliedMcpUrl ?? '') && sessionKey === (this.appliedMcpSessionKey ?? '')) {
      return;
    }

    this.appliedMcpUrl = url || null;
    this.appliedMcpSessionKey = sessionKey || null;

    if (!url) {
      // A connection the person opened from settings keeps running without host config.
      if (!this.mcpBridge.startedFromSettings()) {
        this.mcpBridge.disconnect();
      }

      return;
    }

    this.mcpBridge.connect(mcp as INgxViewBuilderMcpSettings);
  }

  private applyBuilderPageDisplayModeSetting(value: 'all' | 'single' | undefined): void {
    const normalizedValue = value === 'all' ? 'all' : 'single';

    const changed = this.builderPluginContext.setBuilderPageDisplayMode(normalizedValue);
    if (!changed) {
      return;
    }
    this.eventService.afterPropertyChanged.fire({ payload: null });
  }

  private resolveAllowedTab(
    requestedTab: NgxViewBuilderBuilderTabCode,
  ): NgxViewBuilderBuilderTabCode {
    const normalized = String(requestedTab ?? '').trim();

    if (!normalized) {
      return HeaderTabEnum.EDITOR;
    }

    if (this.builderTabRegistry.getTab(normalized)) {
      return normalized;
    }

    if (this.isBuiltInTab(normalized)) {
      return normalized as HeaderTabEnum;
    }

    return HeaderTabEnum.EDITOR;
  }

  private applyExternalConfig(config: INgxViewBuilderExternalConfig): void {
    const settings = config.settings ?? (config as unknown as INgxViewBuilderBuilderSettings);

    this.applyBuilderSettings(settings);

    if (config.templateActionMap) {
      this.ngxViewBuilderApiService.setTemplateActionMap(config.templateActionMap);
    }

    if (config.customCss !== undefined) {
      this.ngxViewBuilderApiService.setCustomCss(config.customCss);
    }

    if (config.customTheme !== undefined) {
      this.ngxViewBuilderApiService.setCustomTheme(config.customTheme);
    }

    if (config.customCssUrls !== undefined) {
      this.ngxViewBuilderApiService.setCustomCssUrls(config.customCssUrls);
    }

    if (config.extensions) {
      this.ngxViewBuilderApiService.registerExtensions(config.extensions);
    }
  }

  private async loadExternalConfig(configUrl: string): Promise<void> {
    const requestId = ++this.externalConfigRequestId;

    try {
      const response = await fetch(configUrl, { cache: 'no-store' });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const parsed = (await response.json()) as
        | INgxViewBuilderExternalConfig
        | INgxViewBuilderBuilderSettings;

      if (requestId !== this.externalConfigRequestId) {
        return;
      }

      if (!parsed || typeof parsed !== 'object') {
        return;
      }

      const hasExternalShape =
        Object.prototype.hasOwnProperty.call(parsed, 'settings') ||
        Object.prototype.hasOwnProperty.call(parsed, 'templateActionMap') ||
        Object.prototype.hasOwnProperty.call(parsed, 'customCss') ||
        Object.prototype.hasOwnProperty.call(parsed, 'customCssUrls') ||
        Object.prototype.hasOwnProperty.call(parsed, 'extensions');

      if (hasExternalShape) {
        this.applyExternalConfig(parsed as INgxViewBuilderExternalConfig);

        return;
      }

      this.applyBuilderSettings(parsed as INgxViewBuilderBuilderSettings);
    } catch (error) {
      console.warn('[NgxViewBuilderDesigner] Failed to load external config.', {
        configUrl,

        error: error instanceof Error ? error.message : error,
      });
    }
  }

  /**
   * The view's own look: its CSS, custom theme, stylesheet links and theme mode. What the
   * host sets (runtimeSettings, the theme or cssVariables inputs) still wins. A part the
   * previous view set and the new one leaves out is cleared, so one view's styling never
   * stays on the next. The theme goes to the canvas and the Preview, not the builder.
   */
  private applyViewLookSettings(settings: Record<string, unknown> | null | undefined): void {
    const runtimeSettings = this.runtimeSettings();

    const viewSettings = settings ?? {};

    if (!runtimeSettings?.customCss) {
      const customCss = viewSettings['customCss'] as string | undefined;

      if (customCss !== undefined || this.viewLookApplied.customCss) {
        this.ngxViewBuilderApiService.setCustomCss(customCss ?? '');
      }

      this.viewLookApplied.customCss = customCss !== undefined;
    }

    if (!runtimeSettings?.customCssUrls) {
      const customCssUrls = viewSettings['customCssUrls'];

      const hasUrls = Array.isArray(customCssUrls);

      if (hasUrls || this.viewLookApplied.customCssUrls) {
        this.ngxViewBuilderApiService.setCustomCssUrls(hasUrls ? (customCssUrls as string[]) : []);
      }

      this.viewLookApplied.customCssUrls = hasUrls;
    }

    // The same precedence as the runtime: a custom theme or theme mode from the host wins
    // over the view's. What is left draws on the view's surfaces only.
    this.viewTheme = {
      definition: runtimeSettings?.customTheme
        ? null
        : ((viewSettings['customTheme'] as INgxViewBuilderCustomThemeDefinition | undefined) ?? null),
      mode:
        this.theme() || runtimeSettings?.theme
          ? null
          : ((viewSettings['theme'] as NgxViewBuilderThemeMode | undefined) ?? null),
    };

    this.applyViewThemeStyle();
  }

  /**
   * Writes the view's theme as variables on the canvas and the Preview frame (both marked
   * `.nvb-theme-scope`, which also re-declares the derived tokens there), the two places the
   * view is drawn. A view in the other mode than the builder gets that mode's palette
   * there; the builder's own bars, sidebars and dialogs keep the builder's.
   */
  private applyViewThemeStyle(): void {
    const root = this.getStyleRoot();

    if (!root) {
      return;
    }

    const variables = this.resolveViewThemeVariables();

    const declarations = Object.entries(variables)
      .filter(([name]) => /^--[\w-]+$/.test(name))
      .map(([name, value]) => `  ${name}: ${String(value).replace(/[;{}<>]/g, '')};`);

    if (declarations.length === 0) {
      this.viewThemeStyleElement?.remove();

      this.viewThemeStyleElement = null;

      return;
    }

    const mode = this.viewTheme.mode;

    if (mode) {
      declarations.push(`  color-scheme: ${mode};`);
    }

    if (!this.viewThemeStyleElement) {
      this.viewThemeStyleElement = this.documentRef.createElement('style');

      this.viewThemeStyleElement.setAttribute('data-ngx-view-builder-view-theme', 'true');
    }

    if (this.viewThemeStyleElement.parentNode !== root) {
      root.appendChild(this.viewThemeStyleElement);
    }

    this.viewThemeStyleElement.textContent = `.nvb-theme-scope {\n${declarations.join('\n')}\n}`;
  }

  private resolveViewThemeVariables(): Record<string, string> {
    const { definition, mode } = this.viewTheme;

    if (!definition && !mode) {
      return {};
    }

    const effectiveMode = mode ?? this.activeThemeMode;

    const preset = resolveThemeVariables(effectiveMode);

    // Theme tokens written in other tokens (`--nvb-input-bg: var(--nvb-color-neutral-000)`)
    // resolve where they are declared. The builder declares them on its host, so without this
    // they would reach the canvas already worked out from the builder's palette.
    const derived = Object.fromEntries(
      Object.entries(preset).filter(([, value]) => String(value).includes('var(')),
    );

    const variables: Record<string, string> = {
      ...derived,
      ...(mode && mode !== this.activeThemeMode ? preset : {}),
      ...(definition?.shared ?? {}),
      ...((effectiveMode === 'dark' ? definition?.dark : definition?.light) ?? {}),
    };

    // Variables the host passes stay the host's, as they do when the view runs.
    const hostVariables = this.cssVariables() ?? this.runtimeSettings()?.cssVariables ?? {};

    Object.keys(hostVariables).forEach((name) => delete variables[name]);

    return variables;
  }

  private applyCustomCss(cssText: string | undefined): void {
    const normalized = this.markupSecurityService.sanitizeCssText(String(cssText ?? ''));

    const root = this.getStyleRoot();

    if (!root) {
      return;
    }

    if (!normalized.trim()) {
      if (this.customCssStyleElement) {
        this.customCssStyleElement.remove();

        this.customCssStyleElement = null;
      }

      return;
    }

    if (!this.customCssStyleElement) {
      this.customCssStyleElement = this.documentRef.createElement('style');

      this.customCssStyleElement.setAttribute('data-ngx-view-builder-custom-css', 'true');
    }

    if (this.customCssStyleElement.parentNode !== root) {
      root.appendChild(this.customCssStyleElement);
    }

    this.customCssStyleElement.textContent = normalized;
  }

  private applyCustomCssUrls(urls: string[] | undefined): void {
    const root = this.getStyleRoot();

    if (!root) {
      return;
    }

    const normalizedUrls = Array.from(
      new Set(
        (urls ?? [])

          .map((url) => this.markupSecurityService.sanitizeIframeUrl(String(url ?? '').trim()))

          .filter((url): url is string => Boolean(url)),
      ),
    );

    const nextSet = new Set(normalizedUrls);

    Array.from(this.customCssLinkElements.keys()).forEach((existingUrl) => {
      if (nextSet.has(existingUrl)) {
        return;
      }

      this.customCssLinkElements.get(existingUrl)?.remove();

      this.customCssLinkElements.delete(existingUrl);
    });

    normalizedUrls.forEach((url) => {
      if (this.customCssLinkElements.has(url)) {
        const existingLink = this.customCssLinkElements.get(url) ?? null;

        if (existingLink && existingLink.parentNode !== root) {
          root.appendChild(existingLink);
        }

        return;
      }

      const link = this.documentRef.createElement('link');

      link.rel = 'stylesheet';

      link.href = url;

      link.setAttribute('data-ngx-view-builder-custom-css-url', url);

      root.appendChild(link);

      this.customCssLinkElements.set(url, link);
    });
  }

  private applyCssVariables(cssVariables: Record<string, string>): void {
    if (!cssVariables || typeof cssVariables !== 'object') {
      return;
    }

    this.syncThemeArtifactsRoot();

    const keys = Object.keys(cssVariables);

    const nextSnapshot: Record<string, string> = {};

    keys.forEach((key) => {
      nextSnapshot[key] = String(cssVariables[key]);
    });

    const currentKeys = Object.keys(this.appliedCssVariablesSnapshot);

    const isSameSnapshot =
      currentKeys.length === keys.length &&
      keys.every((key) => this.appliedCssVariablesSnapshot[key] === nextSnapshot[key]);

    if (isSameSnapshot) {
      return;
    }

    this.applyCssVariablesToElement(
      this.hostElement.nativeElement,
      nextSnapshot,
      this.appliedCssVariableKeys,
    );

    const shadowRoot = this.hostElement.nativeElement.shadowRoot;

    const rootElement = shadowRoot?.querySelector('.nvb-root') as HTMLElement | null;

    this.applyCssVariablesToElement(rootElement, nextSnapshot, this.appliedCssVariableKeys);

    this.updateCssVariableStyleElement(nextSnapshot);

    this.appliedCssVariableKeys = new Set(keys);

    this.appliedCssVariablesSnapshot = nextSnapshot;
  }

  private applyDefaultCssVariables(mode: NgxViewBuilderThemeMode): void {
    const defaults = this.resolveThemePresetVariables(mode);

    Object.keys(defaults).forEach((key) => {
      const existing = this.hostElement.nativeElement.style.getPropertyValue(key);

      if (existing && String(existing).trim().length > 0) {
        return;
      }

      this.renderer.setStyle(this.hostElement.nativeElement, key, defaults[key]);
    });
  }

  private applyThemePreset(mode: NgxViewBuilderThemeMode, force = false): void {
    const themeMode = this.normalizeThemeMode(mode);

    if (!force && this.lastAppliedThemePreset === themeMode) {
      return;
    }

    this.activeThemeMode = themeMode;

    this.activeTheme.set(themeMode);

    this.renderer.setAttribute(this.hostElement.nativeElement, 'data-theme', themeMode);

    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-light');

    this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-dark');

    this.renderer.addClass(this.hostElement.nativeElement, `nvb-theme-${themeMode}`);

    this.scheduleThemeSwitchUnlock();

    const themeVariables = this.resolveThemePresetVariables(themeMode);

    this.lastAppliedThemePreset = themeMode;

    this.applyCssVariables(themeVariables);

    this.ngxViewBuilderApiService.setThemeMode(themeMode);

    this.ngxViewBuilderApiService.setCssVariables(themeVariables);

    // A view in the other mode keeps its palette when the builder switches.
    this.applyViewThemeStyle();
  }

  private reapplyHostCssVariables(): void {
    const cssVariables = this.cssVariables() ?? this.runtimeSettings()?.cssVariables ?? null;

    if (!cssVariables || typeof cssVariables !== 'object') {
      return;
    }

    this.ngxViewBuilderApiService.setCssVariables(cssVariables);
  }

  private reapplyRuntimeThemeArtifacts(): void {
    this.syncThemeArtifactsRoot();

    this.applyCustomCss(this.ngxViewBuilderApiService.getCustomCss());

    this.applyCustomCssUrls(this.ngxViewBuilderApiService.getCustomCssUrls());

    this.updateCssVariableStyleElement(this.appliedCssVariablesSnapshot);
  }

  private getStyleRoot(): HTMLElement | ShadowRoot | null {
    return this.hostElement.nativeElement.shadowRoot ?? this.hostElement.nativeElement;
  }

  private syncThemeArtifactsRoot(): void {
    const root = this.getStyleRoot();

    if (!root) {
      return;
    }

    if (this.customCssStyleElement && this.customCssStyleElement.parentNode !== root) {
      root.appendChild(this.customCssStyleElement);
    }

    if (this.cssVariablesStyleElement && this.cssVariablesStyleElement.parentNode !== root) {
      root.appendChild(this.cssVariablesStyleElement);
    }

    if (this.viewThemeStyleElement && this.viewThemeStyleElement.parentNode !== root) {
      root.appendChild(this.viewThemeStyleElement);
    }

    this.customCssLinkElements.forEach((link) => {
      if (link.parentNode !== root) {
        root.appendChild(link);
      }
    });
  }

  private applyCssVariablesToElement(
    element: HTMLElement | null,

    cssVariables: Record<string, string>,

    previousKeys: Set<string>,
  ): void {
    if (!element) {
      return;
    }

    Object.keys(cssVariables).forEach((key) => {
      this.renderer.setStyle(element, key, cssVariables[key]);
    });

    previousKeys.forEach((oldKey) => {
      if (!Object.prototype.hasOwnProperty.call(cssVariables, oldKey)) {
        this.renderer.removeStyle(element, oldKey);
      }
    });
  }

  private updateCssVariableStyleElement(cssVariables: Record<string, string>): void {
    const root = this.getStyleRoot();

    if (!root) {
      return;
    }

    const keys = Object.keys(cssVariables);

    if (keys.length === 0) {
      this.cssVariablesStyleElement?.remove();

      this.cssVariablesStyleElement = null;

      return;
    }

    if (!this.cssVariablesStyleElement) {
      this.cssVariablesStyleElement = this.documentRef.createElement('style');

      this.cssVariablesStyleElement.setAttribute('data-ngx-view-builder-css-variables', 'true');
    }

    if (this.cssVariablesStyleElement.parentNode !== root) {
      root.appendChild(this.cssVariablesStyleElement);
    }

    const declarations = keys.map((key) => `${key}: ${cssVariables[key]};`).join(' ');

    this.cssVariablesStyleElement.textContent = `:host { ${declarations} } .nvb-root { ${declarations} }`;
  }

  private resolveThemePresetVariables(mode: NgxViewBuilderThemeMode): Record<string, string> {
    const defaults = mode === 'dark' ? DARK_THEME_VARIABLES : LIGHT_THEME_VARIABLES;

    const customTheme = this.customThemeDefinition;

    if (!customTheme) {
      return defaults;
    }

    const shared = { ...(customTheme.shared ?? {}) };

    const scoped =
      mode === 'dark' ? { ...(customTheme.dark ?? {}) } : { ...(customTheme.light ?? {}) };

    if (Object.keys(shared).length === 0 && Object.keys(scoped).length === 0) {
      return defaults;
    }

    if (customTheme.mergeWithDefaults === false) {
      return {
        ...shared,

        ...scoped,
      };
    }

    return {
      ...defaults,

      ...shared,

      ...scoped,
    };
  }

  private scheduleThemeSwitchUnlock(): void {
    this.renderer.addClass(this.hostElement.nativeElement, 'nvb-theme-switching');

    if (this.themeSwitchRafHandle !== null) {
      cancelAnimationFrame(this.themeSwitchRafHandle);

      this.themeSwitchRafHandle = null;
    }

    this.themeSwitchRafHandle = requestAnimationFrame(() => {
      this.themeSwitchRafHandle = requestAnimationFrame(() => {
        this.renderer.removeClass(this.hostElement.nativeElement, 'nvb-theme-switching');

        this.themeSwitchRafHandle = null;
      });
    });
  }

  private setupInheritedThemeSync(): void {
    const root = this.documentRef?.documentElement;

    if (!root) {
      return;
    }

    this.syncThemeFromHostIfNeeded();

    this.inheritedThemeObserver?.disconnect();

    this.inheritedThemeObserver = new MutationObserver(() => {
      this.syncThemeFromHostIfNeeded();
    });

    this.inheritedThemeObserver.observe(root, {
      attributes: true,

      attributeFilter: ['data-theme'],
    });
  }

  private syncThemeFromHostIfNeeded(): void {
    if (this.hasExplicitThemeOverride()) {
      return;
    }

    const inheritedTheme = this.resolveInheritedThemeMode();

    this.applyThemePreset(inheritedTheme);
  }

  private resolveInheritedThemeMode(): NgxViewBuilderThemeMode {
    const fromRoot = this.documentRef?.documentElement?.getAttribute('data-theme');

    if (!String(fromRoot ?? '').trim()) {
      return this.activeThemeMode;
    }

    return this.normalizeThemeMode(fromRoot);
  }

  private hasExplicitThemeOverride(): boolean {
    const directTheme = this.theme();

    if (directTheme) {
      return true;
    }

    const runtimeTheme = this.runtimeSettings()?.theme;

    if (runtimeTheme) {
      return true;
    }

    return false;
  }

  private normalizeThemeMode(value: unknown): NgxViewBuilderThemeMode {
    return String(value ?? '')
      .trim()

      .toLowerCase() === 'dark'
      ? 'dark'
      : 'light';
  }

  private setupDomInstrumentation(): void {
    const root = this.getInstrumentationRoot();

    if (!root) return;

    this.ngxViewBuilderApiService.registerRenderRoot(root);

    this.mutationObserver = new MutationObserver(() => {
      this.instrumentDomSafely(root);
    });

    this.mutationObserver.observe(root, {
      subtree: true,

      childList: true,

      attributes: true,
    });

    this.instrumentDomSafely(root);
  }

  private instrumentDomSoon(tab?: NgxViewBuilderBuilderTabCode): void {
    queueMicrotask(() => {
      const root = this.getInstrumentationRoot();

      if (!root) return;

      this.instrumentDomSafely(root);

      this.ngxViewBuilderApiService.registerRenderRoot(root);

      if (tab) {
        this.ngxViewBuilderApiService.notifyAfterRender(tab);
      }
    });
  }

  private instrumentDomSafely(root: HTMLElement | ShadowRoot): void {
    if (this.isInstrumentingDom) {
      return;
    }

    this.isInstrumentingDom = true;

    this.mutationObserver?.disconnect();

    try {
      this.domInstrumentationService.instrument(root);
    } finally {
      this.mutationObserver?.observe(root, {
        subtree: true,

        childList: true,

        attributes: true,
      });

      this.isInstrumentingDom = false;
    }
  }

  private getInstrumentationRoot(): HTMLElement | ShadowRoot | null {
    return this.hostElement.nativeElement.shadowRoot ?? this.hostElement.nativeElement;
  }

  private syncRuntimeVariableMappings(): void {
    const structure = this.creatorRendererService.creatorStructureService.getStructure();

    const mappings = Array.isArray(structure?.settings?.['variables'])
      ? (structure?.settings?.['variables'] as IRuntimeVariableDefinition[])
      : [];

    this.runtimeVariablesService.setMappings(mappings, false);
  }

  private isBuiltInTab(tab: string | null | undefined): boolean {
    const normalized = String(tab ?? '').trim();

    if (!normalized) {
      return false;
    }

    return headerTabs.some((tab) => tab.code === normalized);
  }

  resolveHeaderTabId(tabCode: NgxViewBuilderBuilderTabCode): string {
    return `ngx-view-builder-builder-tab-${this.normalizeDomId(tabCode)}`;
  }

  resolveHeaderPanelId(tabCode: NgxViewBuilderBuilderTabCode): string {
    return `ngx-view-builder-builder-panel-${this.normalizeDomId(tabCode)}`;
  }

  private normalizeDomId(value: unknown): string {
    const normalized = String(value ?? '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase();

    return normalized || 'tab';
  }

  activePluginTabDefinition = computed<INgxViewBuilderBuilderTabDefinition | null>(() => {
    const selected = String(this.selectedTab() ?? '').trim();

    if (!selected) {
      return null;
    }

    const registeredTab = this.builderTabRegistry.getTab(selected);

    if (registeredTab) {
      return registeredTab;
    }

    if (this.isBuiltInTab(selected)) {
      return null;
    }

    return null;
  });

  activeBuilderPluginTabDefinition = computed<INgxViewBuilderBuilderTabDefinition | null>(() => {
    const tab = this.activePluginTabDefinition();

    return tab?.renderMode === 'builder' ? tab : null;
  });

  private deepCloneData(data: unknown): Record<string, unknown> {
    if (!data || typeof data !== 'object') {
      return {};
    }

    try {
      if (typeof structuredClone === 'function') {
        return structuredClone(data) as Record<string, unknown>;
      }
    } catch {}

    try {
      return JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
    } catch {
      return { ...(data as Record<string, unknown>) };
    }
  }
}

/**
 * @deprecated Renamed to `NgxViewBuilderDesigner` in 0.5.1, so the class matches the
 * package it lives in. This alias and the `ngx-view-builder-builder` selector both
 * still work; they will be removed in a future major.
 */
export { NgxViewBuilderDesigner as NgxViewBuilderBuilder };

/** Elements of a view, panel and table templates included, without serializing it. */
function countViewElements(structure: unknown): number {
  const elements = (structure as { elements?: Record<string, unknown> } | null)?.elements;
  let count = 0;
  const walk = (map: unknown, depth: number): void => {
    if (!map || typeof map !== 'object' || depth > 6) {
      return;
    }
    for (const element of Object.values(map as Record<string, unknown>)) {
      count += 1;
      const template = (element as { template?: unknown } | null)?.template;
      if (template && typeof template === 'object' && !Array.isArray(template)) {
        walk(template, depth + 1);
      }
    }
  };
  walk(elements, 0);
  return count;
}
