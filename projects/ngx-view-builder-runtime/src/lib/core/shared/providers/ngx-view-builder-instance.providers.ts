import { Provider } from '@angular/core';
import { ModelService } from '../services/model.service';
import { DataService } from '../services/data.service';
import { DataSourceService } from '../services/data-source.service';
import { ElementActionService } from '../services/element-action.service';
import { EventService } from '../services/event.service';
import { ExpressionService } from '../services/expression.service';
import { LocalizationService } from '../services/localization.service';
import { NgxViewBuilderApiService } from '../services/ngx-view-builder-api.service';
import { PreviewRendererService } from '../services/preview-renderer.service';
import { RendererService } from '../services/renderer.service';
import { RuntimeVariablesService } from '../services/runtime-variables.service';
import { StructureService } from '../services/structure.service';
import { TemplateEngineService } from '../services/template-engine.service';
import { UiTranslationService } from '../services/ui-translation.service';
import { ValidatorService } from '../services/validator.service';
import { ConfirmDialogService } from '../services/confirm-dialog.service';
import { DropdownCoordinatorService } from '../services/dropdown-coordinator.service';
import { RuntimeRenderSettingsService } from '../../runtime/services/runtime-render-settings.service';
import { LocaleFormatService } from '../services/locale-format.service';
import { ApplicationLocaleService } from '../services/application-locale.service';
import { NgxViewBuilderActionExecutorService } from '../services/ngx-view-builder-action-executor.service';
import { NgxViewBuilderProcessService } from '../services/ngx-view-builder-process.service';
import { NgxViewBuilderRulesEngineService } from '../services/ngx-view-builder-rules-engine.service';
import { NgxViewBuilderTriggerEngineService } from '../services/ngx-view-builder-trigger-engine.service';

export const NGX_VIEW_BUILDER_RUNTIME_INSTANCE_PROVIDERS: Provider[] = [
  DataService,
  StructureService,
  ModelService,
  EventService,
  UiTranslationService,
  LocalizationService,
  ExpressionService,
  ValidatorService,
  DataSourceService,
  RendererService,
  PreviewRendererService,
  TemplateEngineService,
  RuntimeVariablesService,
  RuntimeRenderSettingsService,
  ConfirmDialogService,
  ElementActionService,
  DropdownCoordinatorService,
  NgxViewBuilderApiService,
  // LocaleFormatService reads StructureService for `settings.locale`  without an instance-scoped
  // copy here it resolves the app-root singleton instead, whose structure is never populated by
  // this runtime instance's RendererService, so date/number formatting silently ignores the form's
  // configured locale and falls back to the visitor's browser locale.
  LocaleFormatService,
  ApplicationLocaleService,
  // Triggers, rules and process transitions read the view's own data and structure, so
  // they run per instance too; the root copies only ever saw the root's empty data.
  NgxViewBuilderActionExecutorService,
  NgxViewBuilderTriggerEngineService,
  NgxViewBuilderRulesEngineService,
  NgxViewBuilderProcessService,
];
