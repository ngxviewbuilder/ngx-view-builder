import type { NgxViewBuilderBuilderTabCode } from './ngx-view-builder-platform.interface';
import type { IElementActionConfig } from './element/element-action.interface';
import {
  INgxViewBuilderCustomThemeDefinition,
  INgxViewBuilderDataSourceTypeSettings,
  INgxViewBuilderExtensionsConfig,
} from '../services/ngx-view-builder-api.service';
import { UiDictionaries } from '../services/ui-translation.service';
import {
  BuilderPageDisplayMode,
  IDataSource,
  IRuntimeVariableDefinition,
  NgxViewBuilderChromePosition,
  NgxViewBuilderPageNavigationMode,
  NgxViewBuilderThemeMode,
} from './structure.interface';

export enum NgxViewBuilderPreviewModeEnum {
  Default = 'default',
  Runtime = 'runtime',
}

export type NgxViewBuilderPreviewMode = `${NgxViewBuilderPreviewModeEnum}`;

export interface INgxViewBuilderPreviewSettings {
  mode?: NgxViewBuilderPreviewMode;
  showToc?: boolean;
  navigationMode?: NgxViewBuilderPageNavigationMode;
  allowStepWithoutValidation?: boolean;
  pageNavigationPosition?: NgxViewBuilderChromePosition;
  stepperPosition?: NgxViewBuilderChromePosition;
  actionButtonsPosition?: NgxViewBuilderChromePosition;
  showValidateButton?: boolean;
  showSubmitButton?: boolean;
  showValidationIssuesModal?: boolean;
  renderAllPages?: boolean;
  headerActions?: IElementActionConfig[];
  footerActions?: IElementActionConfig[];
}

export interface INgxViewBuilderBuilderSettings {
  builderPageDisplayMode?: BuilderPageDisplayMode;
  lazyElementRendering?: boolean;
  language?: string;
  locale?: string;
  theme?: NgxViewBuilderThemeMode;
  uiDictionaries?: UiDictionaries;
  contentTranslations?: Record<string, Record<string, string>>;
  cssVariables?: Record<string, string>;
  customTheme?: INgxViewBuilderCustomThemeDefinition | null;
  templateActionMap?: Record<string, string>;
  runtimeVariables?: IRuntimeVariableDefinition[];
  runtimeVariableContext?: Record<string, unknown>;
  customCss?: string;
  customCssUrls?: string[];
  extensions?: INgxViewBuilderExtensionsConfig;
  viewportSettings?: {
    mobile?: number;
    tablet?: number;
    desktop?: number;
  };
  activeTab?: NgxViewBuilderBuilderTabCode;
  /**
   * Builder only. For the whole app, `provideNgxViewBuilderDesigner({ mcp })` from
   * `@ngxviewbuilder/designer` is simpler; this one wins for this builder, and suits settings
   * that arrive later, such as a session key from your backend.
   *
   * Where the builder reaches an MCP server, so an AI client can drive this view.
   *
   * The builder dials out when it mounts and drops the connection when it unmounts, so a
   * runtime only host never opens one. Left out, nothing connects at all.
   *
   * `false` switches AI access off entirely: nothing connects, and Settings shows no AI
   * access section, so a person cannot connect from there either (a public demo, say).
   */
  mcp?: false | {
    /** Bridge endpoint, e.g. `wss://mcp.example.com/bridge`. An http(s) URL is upgraded. */
    url: string;

    /** Key issued by the host's own backend. Left out, the builder generates one and shows
     * it, and a person gives it to their AI client when the client asks for it. */
    sessionKey?: string;

    /** App and page labels the AI client sees after pairing, to tell builder tabs apart. */
    client?: { app?: string; page?: string };
  };
  preview?: INgxViewBuilderPreviewSettings;
  dataSources?: INgxViewBuilderDataSourceTypeSettings;
  defaultDataSources?: IDataSource[];
  dataSourceDefinitions?: IDataSource[];
  propertyHints?: Record<string, string>;
  propertyTypeHints?: Record<string, string>;
}

export interface INgxViewBuilderExternalConfig {
  settings?: INgxViewBuilderBuilderSettings;
  templateActionMap?: Record<string, string>;
  customCss?: string;
  customTheme?: INgxViewBuilderCustomThemeDefinition | null;
  customCssUrls?: string[];
  extensions?: INgxViewBuilderExtensionsConfig;
  defaultDataSources?: IDataSource[];
  dataSourceDefinitions?: IDataSource[];
}
