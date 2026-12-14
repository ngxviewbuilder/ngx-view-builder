import {
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import type {
  INgxViewBuilderBuilderSettings,
  INgxViewBuilderExternalConfig,
} from '../core/shared/interfaces/ngx-view-builder-settings.interface';
import { NgxViewBuilderRenderer } from '../ngx-view-builder-renderer/ngx-view-builder-renderer';
import type {
  INgxViewBuilderHeaderAction,
  INgxViewBuilderHeaderActionClickEvent,
} from '../core/shared/interfaces/header-action.interface';
import { BuilderModel } from '../core/shared/models/structure/builder.model';
import { IValueChangedEvent } from '../core/shared/interfaces/event.interface';
import { IStructure, NgxViewBuilderThemeMode } from '../core/shared/interfaces/structure.interface';
import { HeaderTabEnum } from '../core/shared/enums/header-tabs.enum';
import type { UiDictionaries } from '../core/shared/services/ui-translation.service';
import type { NgxViewBuilderBuilderTabCode } from '../core/shared/interfaces/ngx-view-builder-platform.interface';
import type {
  INgxViewBuilderTableColumnSetting,
  INgxViewBuilderTableFiltersAppliedEvent,
  INgxViewBuilderTableFiltersEvent,
  INgxViewBuilderTableSavedFilter,
  INgxViewBuilderTableSavedFilterSaveRequestedEvent,
  INgxViewBuilderTableSavedFiltersEvent,
  INgxViewBuilderTableSavedFiltersRequestEvent,
  INgxViewBuilderTableSettingsAppliedEvent,
  INgxViewBuilderTableSettingsEvent,
  INgxViewBuilderTableSettingsSaveRequestedEvent,
  INgxViewBuilderTableSettingsRequestEvent,
  NgxViewBuilderApiService,
} from '../core/shared/services/ngx-view-builder-api.service';

@Component({
  selector: 'ngx-view-builder',
  exportAs: 'nvbView',
  imports: [NgxViewBuilderRenderer],
  templateUrl: './ngx-view-builder.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ngx-view-builder.scss',
})
export class NgxViewBuilder {
  model = input<BuilderModel | null>(null);

  pageJson = input<IStructure | string | null>(null);

  dataJson = input<Record<string, unknown> | string | null>(null);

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

  hideHeaderTabs = input<boolean>(true);

  headerActions = input<INgxViewBuilderHeaderAction[] | null>(null);

  runtimeSettings = input<INgxViewBuilderBuilderSettings | null>(null);

  valueChanged = output<IValueChangedEvent>();

  structureChanged = output<IStructure>();

  tabChanged = output<NgxViewBuilderBuilderTabCode>();

  languageChanged = output<string>();

  saveRequested = output<void>();

  headerActionRequested = output<INgxViewBuilderHeaderActionClickEvent>();

  tableSettingsChanged = output<INgxViewBuilderTableSettingsEvent>();

  tableSettingsApplied = output<INgxViewBuilderTableSettingsAppliedEvent>();

  tableSettingsRequested = output<INgxViewBuilderTableSettingsRequestEvent>();

  tableSettingsSaveRequested = output<INgxViewBuilderTableSettingsSaveRequestedEvent>();

  tableFiltersChanged = output<INgxViewBuilderTableFiltersEvent>();

  tableFiltersApplied = output<INgxViewBuilderTableFiltersAppliedEvent>();

  tableSavedFiltersChanged = output<INgxViewBuilderTableSavedFiltersEvent>();

  tableSavedFiltersRequested = output<INgxViewBuilderTableSavedFiltersRequestEvent>();

  tableSavedFilterSaveRequested = output<INgxViewBuilderTableSavedFilterSaveRequestedEvent>();

  @ViewChild(NgxViewBuilderRenderer)
  private rendererComponent?: NgxViewBuilderRenderer;

  /** This view's own API, see {@link NgxViewBuilderRenderer.api}. Undefined until the view has initialised. */
  get api(): NgxViewBuilderApiService | undefined {
    return this.rendererComponent?.api;
  }

  private runtimeModel = signal<BuilderModel>(new BuilderModel());

  private readonly internalModel = new BuilderModel();

  private boundModel: BuilderModel | null = null;

  private lastStructureJson: string | null = null;

  private lastDataJson: string | null = null;

  private readonly lockedTab = HeaderTabEnum.PREVIEW;

  resolvedActiveTab = computed<NgxViewBuilderBuilderTabCode>(() => {
    return this.activeTab() === HeaderTabEnum.PREVIEW ? HeaderTabEnum.PREVIEW : this.lockedTab;
  });

  constructor() {
    effect(() => {
      const incomingModel = this.model();
      const nextModel = incomingModel ?? this.internalModel;
      if (this.boundModel !== nextModel) {
        this.boundModel = nextModel;
        this.lastStructureJson = null;
        this.lastDataJson = null;
      }

      const structureJson = this.normalizeStructureJsonInput(this.pageJson());
      if (structureJson && structureJson !== this.lastStructureJson) {
        nextModel.setJson(structureJson);
        this.lastStructureJson = structureJson;
      }
      const dataJson = this.normalizeDataJsonInput(this.dataJson());
      if (dataJson && dataJson !== this.lastDataJson) {
        nextModel.setDataJson(dataJson);
        this.lastDataJson = dataJson;
      }

      if (this.runtimeModel() !== nextModel) {
        this.runtimeModel.set(nextModel);
      }
    });
  }

  builderModel(): BuilderModel {
    return this.runtimeModel();
  }

  onValueChanged(event: IValueChangedEvent): void {
    this.valueChanged.emit(event);
  }

  onStructureChanged(structure: IStructure): void {
    this.structureChanged.emit(structure);
  }

  onTabChanged(tab: NgxViewBuilderBuilderTabCode): void {
    this.tabChanged.emit(tab);
  }

  onLanguageChanged(language: string): void {
    this.languageChanged.emit(language);
  }

  onSaveRequested(): void {
    this.saveRequested.emit();
  }

  onHeaderActionRequested(event: INgxViewBuilderHeaderActionClickEvent): void {
    this.headerActionRequested.emit(event);
  }

  onTableSettingsChanged(event: INgxViewBuilderTableSettingsEvent): void {
    this.tableSettingsChanged.emit(event);
    this.tableSettingsApplied.emit(event);
  }

  onTableSettingsRequested(event: INgxViewBuilderTableSettingsRequestEvent): void {
    this.tableSettingsRequested.emit(event);
  }

  onTableSettingsSaveRequested(event: INgxViewBuilderTableSettingsSaveRequestedEvent): void {
    this.tableSettingsSaveRequested.emit(event);
  }

  onTableFiltersChanged(event: INgxViewBuilderTableFiltersEvent): void {
    this.tableFiltersChanged.emit(event);
    this.tableFiltersApplied.emit(event);
  }

  onTableSavedFiltersChanged(event: INgxViewBuilderTableSavedFiltersEvent): void {
    this.tableSavedFiltersChanged.emit(event);
  }

  onTableSavedFiltersRequested(event: INgxViewBuilderTableSavedFiltersRequestEvent): void {
    this.tableSavedFiltersRequested.emit(event);
  }

  onTableSavedFilterSaveRequested(event: INgxViewBuilderTableSavedFilterSaveRequestedEvent): void {
    this.tableSavedFilterSaveRequested.emit(event);
  }

  setTableSettings(
    identifier: string,
    settings: INgxViewBuilderTableColumnSetting[],
    options?: {
      tableName?: string | null;
      elementName?: string | null;
      source?: 'host' | 'localStorage' | 'dataSource' | 'user';
    },
  ): void {
    this.rendererComponent?.setTableSettings(identifier, settings, options);
  }

  getTableSettings(identifier: string): INgxViewBuilderTableColumnSetting[] | null {
    return this.rendererComponent?.getTableSettings(identifier) ?? null;
  }

  setLanguage(language: string): void {
    this.rendererComponent?.setLanguage(language);
  }

  getLanguage(): string {
    return this.rendererComponent?.getLanguage() ?? '';
  }

  setTableFilters(
    identifier: string,
    filters: unknown[],
    options?: {
      tableName?: string | null;
      elementName?: string | null;
      source?: 'host' | 'user' | 'savedFilter';
      savedFilter?: INgxViewBuilderTableSavedFilter | null;
    },
  ): void {
    this.rendererComponent?.setTableFilters(identifier, filters, options);
  }

  getTableFilters(identifier: string): unknown[] | null {
    return this.rendererComponent?.getTableFilters(identifier) ?? null;
  }

  setTableSavedFilters(
    identifier: string,
    filters: INgxViewBuilderTableSavedFilter[],
    options?: {
      tableName?: string | null;
      elementName?: string | null;
      source?: 'host' | 'localStorage' | 'dataSource' | 'user';
    },
  ): void {
    this.rendererComponent?.setTableSavedFilters(identifier, filters, options);
  }

  getTableSavedFilters(identifier: string): INgxViewBuilderTableSavedFilter[] | null {
    return this.rendererComponent?.getTableSavedFilters(identifier) ?? null;
  }

  private normalizeStructureInput(value: IStructure | string | null): IStructure | null {
    if (!value) {
      return null;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as IStructure;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (error) {
        console.warn('[NgxViewBuilder] Failed to parse pageJson.', {
          error: error instanceof Error ? error.message : error,
        });
        return null;
      }
    }
    return value;
  }

  private normalizeStructureJsonInput(value: IStructure | string | null): string | null {
    const normalized = this.normalizeStructureInput(value);
    if (!normalized) {
      return null;
    }
    try {
      return JSON.stringify(normalized);
    } catch (error) {
      console.warn('[NgxViewBuilder] Failed to serialize pageJson.', {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }

  private normalizeDataInput(
    value: Record<string, unknown> | string | null,
  ): Record<string, unknown> | null {
    if (!value) {
      return null;
    }
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as Record<string, unknown>;
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (error) {
        console.warn('[NgxViewBuilder] Failed to parse dataJson.', {
          error: error instanceof Error ? error.message : error,
        });
        return null;
      }
    }
    return value;
  }

  private normalizeDataJsonInput(value: Record<string, unknown> | string | null): string | null {
    const normalized = this.normalizeDataInput(value);
    if (!normalized) {
      return null;
    }
    try {
      return JSON.stringify(normalized);
    } catch (error) {
      console.warn('[NgxViewBuilder] Failed to serialize dataJson.', {
        error: error instanceof Error ? error.message : error,
      });
      return null;
    }
  }
}
