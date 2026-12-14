import { Injectable, Type, inject } from '@angular/core';
import { ElementsService } from '@ngxviewbuilder/runtime';
import { ModelService } from '@ngxviewbuilder/runtime';
import { PropertiesService } from './properties.service';
import { ElementGroup } from '@ngxviewbuilder/runtime';
import { IElementRef } from '@ngxviewbuilder/runtime';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { ComponentRegistryService } from '@ngxviewbuilder/runtime';
import { INgxViewBuilderBuilderAdapter } from '@ngxviewbuilder/runtime';
import { CreatorRendererService } from './creator-renderer.service';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { HistoryService } from './history.service';
import { dynamicTableColumnProperties } from '../datasets/properties/dynamic-table-column.property';
import { IStructure } from '@ngxviewbuilder/runtime';
import type {
  INgxViewBuilderAiPreviewAdapter,
  INgxViewBuilderAiPreviewOptions,
  INgxViewBuilderAiPreviewRun,
  INgxViewBuilderAiPreviewStep,
  INgxViewBuilderAiScreenshot,
  INgxViewBuilderAiScreenshotOptions,
} from './ngx-view-builder-ai-api.types';
import { AiPreviewProbeService } from './ai-preview-probe.service';

@Injectable({
  providedIn: 'root',
})
export class NgxViewBuilderBuilderAdapterService implements INgxViewBuilderBuilderAdapter, INgxViewBuilderAiPreviewAdapter {
  private readonly elementsService = inject(ElementsService);
  private readonly componentRegistryService = inject(ComponentRegistryService);
  private readonly propertiesService = inject(PropertiesService);
  private readonly modelService = inject(ModelService);
  private readonly creatorRendererService = inject(CreatorRendererService);
  private readonly creatorStructureService = inject(CreatorStructureService);
  private readonly historyService = inject(HistoryService);
  private readonly aiPreviewProbe = inject(AiPreviewProbeService);

  capturePreview(options: INgxViewBuilderAiScreenshotOptions): Promise<INgxViewBuilderAiScreenshot> {
    return this.aiPreviewProbe.capture(options);
  }

  runPreview(steps: INgxViewBuilderAiPreviewStep[], options: INgxViewBuilderAiPreviewOptions): Promise<INgxViewBuilderAiPreviewRun> {
    return this.aiPreviewProbe.run(steps, options);
  }

  initializeDefaults(): void {
    this.componentRegistryService.registerElementComponent();
    this.propertiesService.registerProperty();
  }

  syncStructure(structure: IStructure): void {
    this.creatorRendererService.toModel(structure);
  }

  getStructureModel(): unknown | null {
    return this.creatorStructureService.getStructure() ?? null;
  }

  getFlatModelMap(): Record<string, unknown> {
    return this.creatorStructureService.flatModelMap ?? {};
  }

  getElementGroupByCode(code: string): ElementGroup | null {
    return this.elementsService.getElementGroupByCode(code) ?? null;
  }

  registerElementGroup(group: ElementGroup): void {
    this.elementsService.registerElementGroup(group);
  }

  registerElement(element: IElementRef): void {
    this.elementsService.registerElement(element);
  }

  getElementComponent(type: string): Type<any> | null {
    return this.componentRegistryService.getElementComponent(type);
  }

  registerComponent(type: string, component: Type<any>): void {
    this.componentRegistryService.registerComponent(type, component);
  }

  registerModel(type: string, model: Type<any>): void {
    this.modelService.registerModel(type, model);
  }

  registerElementProperties(
    type: string,
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge = true,
  ): void {
    this.propertiesService.registerElementProperties(type, properties, merge);
  }

  registerElementPropertiesMap(
    map: Record<string, Record<string, PropertyModel | Partial<PropertyModel>>>,
    merge = true,
  ): void {
    this.propertiesService.registerElementPropertiesMap(map, merge);
  }

  registerGlobalProperties(
    properties: Record<string, PropertyModel | Partial<PropertyModel>>,
    merge = true,
  ): void {
    this.propertiesService.registerGlobalProperties(properties, merge);
  }

  getElementIcon(type: string, fallback = 'widgets'): string {
    return this.elementsService.getElementIcon(type, fallback);
  }

  getElementIconSvg(type: string, fallback = 'widgets'): string {
    return this.elementsService.getElementIconSvg(type, fallback);
  }

  getRegisteredElements(): IElementRef[] {
    return this.elementsService.getAllElements();
  }

  getElementProperties(type: string): Record<string, PropertyModel> {
    return this.propertiesService.getProperties(type);
  }

  getTableColumnProperties(): Record<string, PropertyModel> {
    return dynamicTableColumnProperties;
  }

  undo(): boolean {
    return this.historyService.undo();
  }

  redo(): boolean {
    return this.historyService.redo();
  }

  captureHistoryCheckpoint(options?: { replaceLast?: boolean }): void {
    this.historyService.syncWithCurrentState(false, options?.replaceLast === true);
  }

  historyMarker(): string | null {
    return this.historyService.marker();
  }
}
