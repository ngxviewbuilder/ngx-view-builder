import { Injectable, inject } from '@angular/core';
import {
  IStructure,
  IBaseElement,
  IElementDataSource,
} from '@ngxviewbuilder/runtime';
import { ElementBaseModel } from '@ngxviewbuilder/runtime';
import { HeaderModel } from '@ngxviewbuilder/runtime';
import { SettingsModel } from '@ngxviewbuilder/runtime';
import { StructureModel } from '@ngxviewbuilder/runtime';
import { RendererService } from '@ngxviewbuilder/runtime';
import { CURRENT_SCHEMA_VERSION } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import {
  emptyTemplateContainerValue,
  isTemplateContainerType,
  templateRowPath,
} from '@ngxviewbuilder/runtime';

@Injectable({
  providedIn: 'root',
})
export class CreatorRendererService extends RendererService {
  creatorStructureService = inject(CreatorStructureService);

  override toModel(structureJson: IStructure): void {
    const resolvedStructure = this.resolveIncomingStructure(structureJson);
    if (!resolvedStructure) {
      return;
    }
    this.creatorStructureService.flatModelMap = {};
    const dataSources = this.mapDataSourceModel(resolvedStructure.dataSources);
    const pages = this.mapLayoutModel(resolvedStructure);
    const elementModels = this.mapToModel(resolvedStructure.elements, resolvedStructure.pages);
    const sructureModel = new StructureModel({
      schemaVersion: resolvedStructure.schemaVersion ?? CURRENT_SCHEMA_VERSION,
      header: resolvedStructure.header ? new HeaderModel(resolvedStructure.header) : undefined,
      pages,
      elements: elementModels,
      settings: new SettingsModel(resolvedStructure.settings),
      dataSources: dataSources,
      localization: resolvedStructure.localization,
    });
    this.creatorStructureService.setStructure(sructureModel);
    this.applyDataSources();
  }

  override mapToModel(
    elements: Record<string, any>,
    _pages?: IStructure['pages'],
  ): Record<string, ElementBaseModel> {
    const modelElements: Record<string, ElementBaseModel> = {};
    Object.keys(elements).forEach((key) => {
      const raw = elements[key];
      const elementPath = key;
      const defaultValue = this.defaultValueFor(raw);
      const mainInstance = this.modelService.createModel(raw.type, {
        ...raw,
        dataPath: elementPath,
        schemaPath: key,
        dependsOn: [],
        errors: [],
        value: defaultValue,
      });
      this.creatorStructureService.flatModelMap[elementPath] = mainInstance;
      if (isTemplateContainerType(raw.type) && raw.template && typeof raw.template === 'object') {
        this.convertTemplateToModels(raw.template, mainInstance, elementPath, elementPath);
      }
      if (raw.type === 'dynamicTable' && raw.columns && Array.isArray(raw.columns)) {
        this.convertColumnsToModels(raw.columns, mainInstance, elementPath);
      }
      modelElements[key] = mainInstance;
    });
    return modelElements;
  }

  /** Repeaters start as an empty list, an object panel as an empty object. */
  private defaultValueFor(raw: any): unknown {
    if (isTemplateContainerType(raw?.type)) {
      return raw.value ?? emptyTemplateContainerValue(raw?.type);
    }
    return raw?.type === 'dynamicTable' ? (raw.value ?? []) : null;
  }

  override convertTemplateToModels(
    templateObj: any,
    parentInstance: any,
    parentPath: string,
    templateElementParentDataPath?: string,
  ): void {
    Object.keys(templateObj).forEach((key) => {
      const raw = templateObj[key];
      const elementName = raw?.name ?? key;
      const dataPath = `${templateRowPath(parentPath, 0, parentInstance?.type)}.${elementName}`;
      const schemaPath = `${parentPath}.template.${key}`;
      const defaultValue = this.defaultValueFor(raw);
      const instance = this.modelService.createModel(raw.type, {
        ...raw,
        dataPath,
        schemaPath,
        dependsOn: [],
        errors: [],
        value: defaultValue,
        parentElement: parentInstance,
        isTemplateElement: true,
        templateElementParentDataPath: templateElementParentDataPath,
      });
      this.creatorStructureService.flatModelMap[dataPath] = instance;
      templateObj[key] = instance;
      if (raw.template) {
        this.convertTemplateToModels(
          raw.template,
          instance,
          dataPath,
          templateElementParentDataPath ?? parentPath,
        );
      }
      if (raw.columns) {
        this.convertColumnsToModels(
          raw.columns,
          instance,
          dataPath,
          true,
          templateElementParentDataPath ?? parentPath,
        );
      }
    });
  }

  override convertColumnsToModels(
    columns: IBaseElement[],
    parentInstance: any,
    parentPath: string,
    isTemplateElement?: boolean,
    templateElementParentDataPath?: string,
  ): void {
    columns.forEach((column, index) => {
      const raw: any = column as any;
      const elementName = raw?.name ?? `column${index + 1}`;
      const dataPath = `${parentPath}[0].${elementName}`;
      const schemaPath = `${parentPath}.columns[${index}]`;
      const defaultValue = this.defaultValueFor(raw);
      const instance = this.modelService.createModel(column.type, {
        ...column,
        dataPath,
        schemaPath,
        index: 0,
        dependsOn: [],
        errors: [],
        value: defaultValue,
        parentElement: parentInstance,
        isTemplateElement: isTemplateElement,
        templateElementParentDataPath: templateElementParentDataPath,
      });
      this.creatorStructureService.flatModelMap[dataPath] = instance;
      columns[index] = instance as any;
      if (raw?.template) {
        this.convertTemplateToModels(
          raw.template,
          instance,
          dataPath,
          templateElementParentDataPath ?? parentPath,
        );
      }
      if (raw?.columns) {
        this.convertColumnsToModels(
          raw.columns,
          instance,
          dataPath,
          true,
          templateElementParentDataPath ?? parentPath,
        );
      }
    });
  }

  applyDataSources(): void {
    const dataSources = this.creatorStructureService._structure()?.dataSources ?? [];
    Object.values(this.creatorStructureService?.flatModelMap).forEach((element) => {
      if (element?.dataSource) {
        (element?.dataSource as IElementDataSource).source =
          dataSources.find((src) => src.name === element?.dataSource.name) ?? null;
      }
    });
  }
}
