import { inject, Injectable } from '@angular/core';
import { isTemplateContainerType } from '../utils/template-container';

import { IElementRef } from '../interfaces/element-ref.interface';

import { EventService } from './event.service';

import { IBaseElement } from '../interfaces/structure.interface';

import { RowModel } from '../models/structure/row.model';

import { ModelService } from './model.service';

import { ColumnModel } from '../models/structure/column.model';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { CreatorStructureService } from './creator-structure.service';
import { createUuid } from '../utils/create-uuid';
import {
  describeDragEvent,
  describeEventTarget,
  isDragDebugEnabled,
  logDragDebug,
  logDragDebugThrottled,
} from '../utils/drag-debug';
import { cloneValue } from '../utils/value-utils';
import { collectElementNames, nextCopyName, NO_LABEL_ELEMENT_TYPES } from '../utils/element-naming';
import { ElementsService } from './elements.service';
import { UiTranslationService } from './ui-translation.service';
import type {
  IElementDefinitionOwner,
  IElementLayoutSegment,
  IElementLocation,
  IPreparedDropInsert,
  ITemplateDropTransfer,
} from './drag-and-drop.types';

/** Fields that hold text for people rather than expressions or paths. */
const DISPLAY_TEXT_KEY = /(label|title|description|placeholder|tooltip|message|caption|text)$/i;

/** Live model fields that must not travel into a copy: links, services and callbacks. */
const SNAPSHOT_SKIP_KEYS = new Set<string>([
  'dataService',
  'modelService',
  'onElementChanging',
  'onElementChanged',
  'onOptionChanged',
  'onDataSourceChanged',
  'afterDataSourceLoad',
  'parentElement',
  'structureService',
  'errors',
  '_structure',
  '_previewStructure',
  'onStructureChanged',
]);

@Injectable({
  providedIn: 'root',
})
export class DragAndDropService {
  eventObject: {
    event: DragEvent;

    elementRef: IElementRef;
  };

  modelService = inject(ModelService);

  private elementsService = inject(ElementsService);

  private uiTranslationService = inject(UiTranslationService);

  constructor(
    private creatorStructureService: CreatorStructureService,
    private eventService: EventService,
  ) {
    this.attachGlobalDebugListeners();
  }

  onRowDrop(
    event: DragEvent,
    parentElement: ElementBaseModel,
    rowIndex?: number,
    rows?: RowModel[],
    position?: 'top' | 'bottom',
  ): void {
    logDragDebug('drag-and-drop', 'row-drop-enter', {
      parentElementName: String(parentElement?.name ?? '').trim(),
      rowIndex: Number.isFinite(rowIndex) ? rowIndex : null,
      position: position ?? null,
      ...describeDragEvent(event),
    });
    const transferElement = this.getTransferData(event) as
      | IBaseElement
      | IElementRef
      | ITemplateDropTransfer;
    const existingElementName = this.resolveDraggedElementName(transferElement);
    if (existingElementName) {
      if (!this.canDropToParent(existingElementName, parentElement)) {
        this.eventService.onDrop.fire({
          payload: this.resolveExistingElement(existingElementName),
        });
        return;
      }
      const sourceLocation = this.findElementLocation(existingElementName);
      const moveWholeSourceRow = this.shouldMoveWholeSourceRow(sourceLocation);
      const existingLayout = sourceLocation
        ? this.cloneLayoutFromColumn(sourceLocation.column)
        : this.extractExistingLayoutSegment(existingElementName);
      this.relocateExistingElementDefinition(
        existingElementName,
        parentElement,
        sourceLocation?.definitionOwner,
        existingLayout,
      );
      if (
        sourceLocation &&
        moveWholeSourceRow &&
        Array.isArray(rows) &&
        rows === sourceLocation.parentRows
      ) {
        const insertIndex = this.resolveRowInsertIndex(
          rows,
          rowIndex,
          position,
          sourceLocation,
          true,
        );
        this.reorderRowsInPlace(rows, sourceLocation.rowIndex, insertIndex);
        this.normalizeRowsLayout(rows);
        this.eventService.onDrop.fire({
          payload: this.resolveExistingElement(existingElementName),
        });
        return;
      }
      const insertIndex = this.resolveRowInsertIndex(
        rows,
        rowIndex,
        position,
        sourceLocation,
        moveWholeSourceRow,
      );
      if (!this.removeFromLocation(sourceLocation)) {
        this.creatorStructureService.removeFromPage(existingElementName);
      }
      this.addNewRow(
        rows,
        insertIndex,
        existingElementName,
        existingLayout.rows,
        existingLayout.tabRows,
      );
      this.normalizeRowsLayout(rows);
      this.normalizeRowsLayout(sourceLocation?.parentRows);
      this.eventService.onDrop.fire({ payload: this.resolveExistingElement(existingElementName) });
      return;
    }
    const preparedInsert = this.prepareDropInsert(transferElement);

    if (!preparedInsert) {
      this.eventService.onDrop.fire({ payload: null });

      return;
    }

    this.attachNewElements(parentElement, preparedInsert.allElements);

    const insertIndex = this.resolveRowInsertIndex(rows, rowIndex, position);

    this.addNewRow(
      rows,
      insertIndex,
      preparedInsert.rootElement.name,
      preparedInsert.nestedRows,
      preparedInsert.nestedTabRows,
    );
    this.normalizeRowsLayout(rows);
    this.eventService.onDrop.fire({
      payload:
        this.resolveExistingElement(preparedInsert.rootElement.name) ?? preparedInsert.rootElement,
    });
  }

  onColumnDrop(
    event: DragEvent,
    parentElement: ElementBaseModel,
    columnIndex?: number,
    columns?: ColumnModel[],
    position?: 'left' | 'right',
  ): void {
    logDragDebug('drag-and-drop', 'column-drop-enter', {
      parentElementName: String(parentElement?.name ?? '').trim(),
      columnIndex: Number.isFinite(columnIndex) ? columnIndex : null,
      position: position ?? null,
      ...describeDragEvent(event),
    });
    const transferElement = this.getTransferData(event) as
      | IBaseElement
      | IElementRef
      | ITemplateDropTransfer;
    const existingElementName = this.resolveDraggedElementName(transferElement);
    if (existingElementName) {
      if (!this.canDropToParent(existingElementName, parentElement)) {
        this.eventService.onDrop.fire({
          payload: this.resolveExistingElement(existingElementName),
        });
        return;
      }
      const sourceLocation = this.findElementLocation(existingElementName);
      const existingLayout = sourceLocation
        ? this.cloneLayoutFromColumn(sourceLocation.column)
        : this.extractExistingLayoutSegment(existingElementName);
      this.relocateExistingElementDefinition(
        existingElementName,
        parentElement,
        sourceLocation?.definitionOwner,
        existingLayout,
      );
      if (sourceLocation && Array.isArray(columns) && columns === sourceLocation.parentColumns) {
        const insertIndex = this.resolveColumnInsertIndex(
          columns,
          columnIndex,
          position,
          sourceLocation,
        );
        this.reorderColumnsInPlace(columns, sourceLocation.columnIndex, insertIndex);
        this.rebalanceHorizontalColumnWidths(columns);
        this.normalizeRowsLayout(sourceLocation.parentRows);
        this.eventService.onDrop.fire({
          payload: this.resolveExistingElement(existingElementName),
        });
        return;
      }
      if (!this.removeFromLocation(sourceLocation)) {
        this.creatorStructureService.removeFromPage(existingElementName);
      }
      const insertIndex = this.resolveColumnInsertIndex(
        columns,
        columnIndex,
        position,
        sourceLocation,
      );
      this.addNewColumn(
        columns,
        insertIndex,
        existingElementName,
        existingLayout.rows,
        existingLayout.tabRows,
      );
      this.rebalanceHorizontalColumnWidths(columns);
      this.rebalanceHorizontalColumnWidths(sourceLocation?.parentColumns);
      this.normalizeRowsLayout(sourceLocation?.parentRows);
      this.eventService.onDrop.fire({ payload: this.resolveExistingElement(existingElementName) });
      return;
    }
    const preparedInsert = this.prepareDropInsert(transferElement);

    if (!preparedInsert) {
      this.eventService.onDrop.fire({ payload: null });

      return;
    }

    this.attachNewElements(parentElement, preparedInsert.allElements);

    const insertIndex = this.resolveColumnInsertIndex(columns, columnIndex, position);

    this.addNewColumn(
      columns,
      insertIndex,
      preparedInsert.rootElement.name,
      preparedInsert.nestedRows,
      preparedInsert.nestedTabRows,
    );
    this.rebalanceHorizontalColumnWidths(columns);
    this.normalizeRowsLayout(this.findRowsByColumns(columns));
    this.eventService.onDrop.fire({
      payload:
        this.resolveExistingElement(preparedInsert.rootElement.name) ?? preparedInsert.rootElement,
    });
  }

  getTransferData(event: DragEvent): unknown {
    if (!event?.dataTransfer) {
      logDragDebug('drag-and-drop', 'transfer-missing-datatransfer', {
        ...describeDragEvent(event),
      });
      return null;
    }
    const raw = this.readTransferPayload(event.dataTransfer);
    if (!raw) {
      logDragDebug('drag-and-drop', 'transfer-empty', {
        ...describeDragEvent(event),
      });
      return null;
    }
    try {
      const parsed = JSON.parse(raw);
      logDragDebug('drag-and-drop', 'transfer-parsed', {
        raw,
        parsedType: typeof parsed,
        elementName: String((parsed as Record<string, unknown>)?.['name'] ?? '').trim() || null,
        elementType: String((parsed as Record<string, unknown>)?.['type'] ?? '').trim() || null,
      });
      return parsed;
    } catch {
      logDragDebug('drag-and-drop', 'transfer-invalid-json', {
        raw,
        ...describeDragEvent(event),
      });
      return null;
    }
  }

  /**
   * Moves an element one step without a drag, for touch screens: next to a neighbour in
   * its row it trades places with it, alone in its row the row trades places with the one
   * above or below, and at the edge of a shared row it leaves for a row of its own. It
   * stays inside its parent. Returns false when there is nowhere to go.
   */
  moveElementBy(elementName: string, direction: -1 | 1): boolean {
    const name = String(elementName ?? '').trim();
    const location = this.findElementLocation(name);
    if (!location || !Array.isArray(location.parentRows)) {
      return false;
    }
    const { parentRows, parentColumns, rowIndex, columnIndex } = location;
    if (parentColumns.length > 1) {
      const target = columnIndex + direction;
      if (target >= 0 && target < parentColumns.length) {
        this.reorderColumnsInPlace(parentColumns, columnIndex, target);
        this.rebalanceHorizontalColumnWidths(parentColumns);
      } else {
        const layout = this.cloneLayoutFromColumn(location.column);
        this.removeFromLocation(location);
        this.rebalanceHorizontalColumnWidths(parentColumns);
        this.addNewRow(parentRows, direction < 0 ? rowIndex : rowIndex + 1, name, layout.rows, layout.tabRows);
      }
    } else {
      const target = rowIndex + direction;
      if (target < 0 || target >= parentRows.length) {
        return false;
      }
      this.reorderRowsInPlace(parentRows, rowIndex, target);
    }
    this.normalizeRowsLayout(parentRows);
    this.eventService.onDrop.fire({ payload: this.resolveExistingElement(name) });
    return true;
  }

  /**
   * Puts a copy of an element, with everything laid out inside it, right after the
   * original: as the next column when it shares a row, otherwise as the next row. The
   * copy gets free names the same way a dropped copy from the library does.
   */
  duplicateElement(elementName: string): ElementBaseModel | null {
    const name = String(elementName ?? '').trim();
    const location = this.findElementLocation(name);
    if (!location) {
      return null;
    }
    const owner = location.definitionOwner;
    const element = owner?.map?.[name] ?? this.resolveExistingElement(name);
    if (!element) {
      return null;
    }
    const layout = this.cloneLayoutFromColumn(location.column);
    // A template container carries its children inside its own `template`, under names
    // that only mean something there, so the copy keeps them as they are.
    const names = new Set<string>([name]);
    if (!isTemplateContainerType(element.type)) {
      this.collectElementRefsFromRows(layout.rows, names);
      Object.values(layout.tabRows ?? {}).forEach((rows) =>
        this.collectElementRefsFromRows(rows ?? [], names),
      );
    }
    const segmentElements: Record<string, Partial<IBaseElement>> = {};
    names.forEach((entry) => {
      const definition = owner?.map?.[entry] ?? this.resolveExistingElement(entry);
      if (definition) {
        segmentElements[entry] = this.createElementSnapshot(definition);
      }
    });
    const prepared = this.prepareFromTemplateTransfer({
      templateElement: segmentElements[name],
      segmentRows: layout.rows,
      segmentTabRows: layout.tabRows,
      segmentElements,
      source: 'copy',
    });
    if (!prepared) {
      return null;
    }
    this.attachNewElements(owner?.kind === 'template' ? owner.ownerElement : null, prepared.allElements);
    this.placeAfter(location, prepared);
    return this.finishInsert(prepared);
  }

  /**
   * Copies a page with everything on it and puts the copy right after it. Element names
   * are made free the same way as for any copy; the page label gets " copy".
   */
  duplicatePage(pageName: string): string | null {
    const structure = this.creatorStructureService.getStructure();
    const pages = structure?.pages ?? [];
    const index = pages.findIndex((page) => page.name === pageName);
    const pageElement = structure?.elements?.[pageName] as ElementBaseModel | undefined;
    if (index < 0 || !pageElement) {
      return null;
    }
    const rows = this.clonePlainValue(pages[index].rows ?? []) as RowModel[];
    // Only top-level definitions: a template container brings its children along inside
    // its own template, under names that only mean something there.
    const names = new Set<string>([pageName]);
    const collect = (list: RowModel[]): void => {
      (list ?? []).forEach((row) =>
        (row?.columns ?? []).forEach((column) => {
          const ref = String(column?.elementRef ?? '').trim();
          if (!ref) {
            return;
          }
          names.add(ref);
          if (!isTemplateContainerType(structure.elements?.[ref]?.type)) {
            collect(column.rows ?? []);
            Object.values(column.tabRows ?? {}).forEach((tabRows) => collect(tabRows ?? []));
          }
        }),
      );
    };
    collect(rows);
    const segmentElements: Record<string, Partial<IBaseElement>> = {};
    names.forEach((name) => {
      const definition = structure.elements?.[name] as ElementBaseModel | undefined;
      if (definition) {
        segmentElements[name] = this.createElementSnapshot(definition);
      }
    });
    const label = String(pageElement.label ?? '').trim();
    if (label) {
      segmentElements[pageName] = { ...segmentElements[pageName], label: `${label} copy` };
    }
    const prepared = this.prepareFromTemplateTransfer({
      templateElement: segmentElements[pageName],
      segmentRows: rows,
      segmentElements,
      source: 'copy',
    });
    if (!prepared) {
      return null;
    }
    this.attachNewElements(null, prepared.allElements);
    structure.pages.splice(index + 1, 0, { name: prepared.rootElement.name, rows: prepared.nestedRows });
    this.eventService.onDrop.fire({ payload: null });
    return prepared.rootElement.name;
  }

  /**
   * Adds a new element without a drag: after `afterName`, as the last child of
   * `insideName`, or at the end of `rows` when neither is known. Returns the new model.
   */
  insertElement(
    transfer: IElementRef | ITemplateDropTransfer,
    target: {
      afterName?: string | null;
      insideName?: string | null;
      rows?: RowModel[] | null;
      parentElement?: ElementBaseModel | null;
    },
  ): ElementBaseModel | null {
    const prepared = this.prepareDropInsert(transfer);
    if (!prepared) {
      return null;
    }
    const insideName = String(target.insideName ?? '').trim();
    const insideLocation = insideName ? this.findElementLocation(insideName) : null;
    if (insideLocation) {
      const container =
        insideLocation.definitionOwner?.map?.[insideName] ?? this.resolveExistingElement(insideName);
      if (!Array.isArray(insideLocation.column.rows)) {
        insideLocation.column.rows = [];
      }
      const rows = insideLocation.column.rows;
      this.attachNewElements(container, prepared.allElements);
      this.addNewRow(rows, rows.length, prepared.rootElement.name, prepared.nestedRows, prepared.nestedTabRows);
      this.normalizeRowsLayout(rows);
      return this.finishInsert(prepared);
    }
    const afterName = String(target.afterName ?? '').trim();
    const afterLocation = afterName ? this.findElementLocation(afterName) : null;
    if (afterLocation) {
      const owner = afterLocation.definitionOwner;
      this.attachNewElements(owner?.kind === 'template' ? owner.ownerElement : null, prepared.allElements);
      this.placeAfter(afterLocation, prepared, true);
      return this.finishInsert(prepared);
    }
    if (!Array.isArray(target.rows)) {
      return null;
    }
    this.attachNewElements(target.parentElement ?? null, prepared.allElements);
    this.addNewRow(
      target.rows,
      target.rows.length,
      prepared.rootElement.name,
      prepared.nestedRows,
      prepared.nestedTabRows,
    );
    this.normalizeRowsLayout(target.rows);
    return this.finishInsert(prepared);
  }

  private placeAfter(
    location: IElementLocation,
    prepared: IPreparedDropInsert,
    alwaysNewRow = false,
  ): void {
    const { rootElement, nestedRows, nestedTabRows } = prepared;
    if (!alwaysNewRow && location.parentColumns.length > 1) {
      this.addNewColumn(
        location.parentColumns,
        location.columnIndex + 1,
        rootElement.name,
        nestedRows,
        nestedTabRows,
      );
      this.rebalanceHorizontalColumnWidths(location.parentColumns);
    } else {
      this.addNewRow(
        location.parentRows,
        location.rowIndex + 1,
        rootElement.name,
        nestedRows,
        nestedTabRows,
      );
    }
    this.normalizeRowsLayout(location.parentRows);
  }

  private finishInsert(prepared: IPreparedDropInsert): ElementBaseModel {
    const inserted =
      this.resolveExistingElement(prepared.rootElement.name) ?? prepared.rootElement;
    this.eventService.onDrop.fire({ payload: inserted });
    return inserted;
  }

  /** A plain copy of a live element model, without parent links, services or callbacks. */
  private createElementSnapshot(element: ElementBaseModel): Partial<IBaseElement> {
    const visited = new WeakSet<object>();
    const copy = (value: unknown): unknown => {
      if (value === null || value === undefined || typeof value !== 'object') {
        return typeof value === 'function' ? undefined : value;
      }
      if (visited.has(value)) {
        return undefined;
      }
      visited.add(value);
      if (Array.isArray(value)) {
        return value.map((item) => copy(item)).filter((item) => item !== undefined);
      }
      const output: Record<string, unknown> = {};
      Object.entries(value as Record<string, unknown>).forEach(([key, entry]) => {
        if (SNAPSHOT_SKIP_KEYS.has(key)) {
          return;
        }
        const next = copy(entry);
        if (next !== undefined) {
          output[key] = next;
        }
      });
      return output;
    };
    return (copy(element) as Partial<IBaseElement>) ?? {};
  }

  private addNewRow(
    rows: RowModel[],

    insertIndex: number,

    name: string,

    nestedRows: RowModel[] = [],

    nestedTabRows?: Record<string, RowModel[]>,
  ): void {
    if (!Array.isArray(rows)) {
      return;
    }

    rows.splice(
      this.clampInsertIndex(insertIndex, rows.length),

      0,
      new RowModel({
        uuid: createUuid(),
        columns: [
          new ColumnModel({
            elementRef: name,

            rows: nestedRows,

            tabRows: nestedTabRows,
          }),
        ],
      }),
    );
  }

  private addNewColumn(
    columns: ColumnModel[],

    insertIndex: number,

    name: string,

    nestedRows: RowModel[] = [],

    nestedTabRows?: Record<string, RowModel[]>,
  ): void {
    if (!Array.isArray(columns)) {
      return;
    }

    columns.splice(
      this.clampInsertIndex(insertIndex, columns.length),

      0,

      new ColumnModel({
        elementRef: name,

        rows: nestedRows,

        tabRows: nestedTabRows,
      }),
    );
  }

  private prepareDropInsert(
    transferElement: IBaseElement | IElementRef | ITemplateDropTransfer | null,
  ): IPreparedDropInsert | null {
    if (!transferElement || typeof transferElement !== 'object') {
      return null;
    }

    if (this.isTemplateTransfer(transferElement)) {
      return this.prepareFromTemplateTransfer(transferElement);
    }
    const elementRef = transferElement as IElementRef;
    const type = String(elementRef?.type ?? '').trim();
    if (!type) {
      return null;
    }
    const name = this.creatorStructureService.getNextElementName(type);
    const typeLabel = this.resolveTypeLabel(type) || name;
    // A button, a badge or an image shows its own text; a label row above it would only
    // repeat the type name. A button takes that name as its caption instead.
    const showsOwnText = NO_LABEL_ELEMENT_TYPES.has(type);
    const model = this.modelService.createModel(type, {
      // "Text input", not the code name: the label is what people read on the form.
      label: showsOwnText ? '' : typeLabel,
      ...(type === 'button' ? { text: typeLabel } : {}),
      name,
      type,
      value: null,
    }) as ElementBaseModel;
    return {
      rootElement: model,

      nestedRows: [],

      allElements: {
        [model.name]: model,
      },
    };
  }

  private prepareFromTemplateTransfer(transfer: ITemplateDropTransfer): IPreparedDropInsert | null {
    const segmentElements = transfer.segmentElements;

    const hasSegmentElements =
      segmentElements &&
      typeof segmentElements === 'object' &&
      Object.keys(segmentElements).length > 0;

    if (!hasSegmentElements) {
      const root = this.createElementModelFromTemplate(transfer.templateElement);

      if (!root) {
        return null;
      }

      return {
        rootElement: root,

        nestedRows: this.clonePlainValue(transfer.segmentRows ?? []),

        nestedTabRows: transfer.segmentTabRows
          ? this.clonePlainValue(transfer.segmentTabRows)
          : undefined,

        allElements: {
          [root.name]: root,
        },
      };
    }

    const rootOldName = String(transfer.templateElement?.name ?? '').trim();

    if (!rootOldName) {
      return null;
    }

    const segmentMap = this.clonePlainValue(segmentElements) as Record<
      string,
      Partial<IBaseElement>
    >;

    if (!segmentMap[rootOldName]) {
      segmentMap[rootOldName] = this.clonePlainValue(transfer.templateElement);
    }

    const oldNames = Object.keys(segmentMap);

    const reservedNames = this.collectReservedNames();

    const renameMap: Record<string, string> = {};

    oldNames.forEach((oldName) => {
      renameMap[oldName] = nextCopyName(oldName, reservedNames);
    });

    const modeledElements: Record<string, ElementBaseModel> = {};

    oldNames.forEach((oldName) => {
      const rawElement = this.clonePlainValue(segmentMap[oldName]) as Record<string, unknown>;

      this.replaceNameReferencesDeep(rawElement, renameMap);

      rawElement['name'] = renameMap[oldName];

      const type = String(rawElement['type'] ?? '').trim();

      if (!type) {
        return;
      }

      const oldLabel = String(rawElement['label'] ?? '').trim();

      if (!oldLabel || oldLabel === oldName) {
        rawElement['label'] = renameMap[oldName];
      }

      const model = this.modelService.createModel(type, rawElement) as ElementBaseModel;

      modeledElements[model.name] = model;
    });

    const rootNewName = renameMap[rootOldName];

    const rootModel = modeledElements[rootNewName];

    if (!rootModel) {
      return null;
    }

    const clonedRows = this.clonePlainValue(transfer.segmentRows ?? []);

    const clonedTabRows = transfer.segmentTabRows
      ? this.clonePlainValue(transfer.segmentTabRows)
      : undefined;

    const nestedRows = this.remapRowsElementRefs(clonedRows, renameMap);

    const nestedTabRows = clonedTabRows
      ? this.remapTabRowsElementRefs(clonedTabRows, renameMap)
      : undefined;

    return {
      rootElement: rootModel,

      nestedRows,

      nestedTabRows,

      allElements: modeledElements,
    };
  }

  private resolveDraggedElementName(
    transferElement: IBaseElement | IElementRef | ITemplateDropTransfer | null,
  ): string | null {
    if (!transferElement || typeof transferElement !== 'object') {
      return null;
    }

    if (this.isTemplateTransfer(transferElement)) {
      return null;
    }

    const maybeName = String((transferElement as IBaseElement)?.name ?? '').trim();

    return maybeName || null;
  }

  private createElementModelFromTemplate(
    templateElement: Partial<IBaseElement>,
  ): ElementBaseModel | null {
    const rawTemplate = this.clonePlainValue(templateElement) as Record<string, unknown>;

    const type = String(rawTemplate?.['type'] ?? '').trim();

    if (!type) {
      return null;
    }

    const oldName = String(rawTemplate?.['name'] ?? '').trim();

    const newName = oldName
      ? nextCopyName(oldName, this.collectReservedNames())
      : this.creatorStructureService.getNextElementName(type);

    rawTemplate['name'] = newName;

    const label = String(rawTemplate?.['label'] ?? '').trim();

    if (!label || label === oldName) {
      rawTemplate['label'] = newName;
    }

    return this.modelService.createModel(type, rawTemplate) as ElementBaseModel;
  }

  private attachNewElements(
    parentElement: ElementBaseModel,
    elements: Record<string, ElementBaseModel>,
  ): void {
    if (!elements || Object.keys(elements).length === 0) {
      return;
    }
    const targetOwner = this.resolveTargetDefinitionOwner(parentElement);
    if (targetOwner.kind === 'template') {
      Object.values(elements).forEach((element) => {
        if (!element) {
          return;
        }
        element.parentElement = targetOwner.ownerElement;
        element.isTemplateElement = true;
        element.templateElementParentDataPath = String(
          targetOwner.ownerElement?.dataPath ?? '',
        ).trim();
      });
      targetOwner.ownerElement.template = {
        ...(targetOwner.ownerElement.template ?? {}),
        ...elements,
      };
      return;
    }
    this.creatorStructureService.structure.elements = {
      ...this.creatorStructureService.structure.elements,
      ...elements,
    };
  }

  private extractExistingLayoutSegment(elementName: string): {
    rows: RowModel[];

    tabRows?: Record<string, RowModel[]>;
  } {
    const sourceLocation = this.findElementLocation(elementName);

    if (sourceLocation) {
      return this.cloneLayoutFromColumn(sourceLocation.column);
    }

    const structure = this.creatorStructureService.getStructure();

    const pages = structure?.pages ?? [];

    const targetColumn = this.findColumnByElementRefInRows(
      pages.flatMap((page) => page.rows ?? []),

      elementName,
    );

    if (!targetColumn) {
      return { rows: [] };
    }

    return {
      rows: this.clonePlainValue(Array.isArray(targetColumn.rows) ? targetColumn.rows : []),

      tabRows:
        targetColumn.tabRows && typeof targetColumn.tabRows === 'object'
          ? this.clonePlainValue(targetColumn.tabRows)
          : undefined,
    };
  }

  private findColumnByElementRefInRows(rows: RowModel[], elementName: string): ColumnModel | null {
    if (!Array.isArray(rows) || !elementName) {
      return null;
    }

    for (const row of rows) {
      const columns = Array.isArray(row?.columns) ? row.columns : [];

      for (const column of columns) {
        if (String(column?.elementRef ?? '').trim() === elementName) {
          return column;
        }

        const inChildRows = this.findColumnByElementRefInRows(column?.rows ?? [], elementName);

        if (inChildRows) {
          return inChildRows;
        }

        const tabRows = column?.tabRows;

        if (tabRows && typeof tabRows === 'object') {
          for (const tabKey of Object.keys(tabRows)) {
            const inTabRows = this.findColumnByElementRefInRows(tabRows[tabKey] ?? [], elementName);

            if (inTabRows) {
              return inTabRows;
            }
          }
        }
      }
    }

    return null;
  }

  private cloneLayoutFromColumn(column: ColumnModel | null | undefined): {
    rows: RowModel[];

    tabRows?: Record<string, RowModel[]>;
  } {
    if (!column) {
      return { rows: [] };
    }

    return {
      rows: this.clonePlainValue(Array.isArray(column.rows) ? column.rows : []),

      tabRows:
        column.tabRows && typeof column.tabRows === 'object'
          ? this.clonePlainValue(column.tabRows)
          : undefined,
    };
  }

  private resolveRowInsertIndex(
    rows: RowModel[] | undefined,
    rowIndex: number | undefined,
    position: 'top' | 'bottom' | undefined,
    sourceLocation?: IElementLocation | null,
    sourceRowWillBeRemoved: boolean = true,
  ): number {
    if (!Array.isArray(rows)) {
      return 0;
    }
    const baseIndex = Number.isFinite(rowIndex as number) ? (rowIndex as number) : rows.length;
    const requestedIndex = position === 'bottom' ? baseIndex + 1 : baseIndex;

    let resolvedIndex = requestedIndex;
    if (
      sourceLocation &&
      sourceRowWillBeRemoved &&
      rows === sourceLocation.parentRows &&
      sourceLocation.rowIndex < requestedIndex
    ) {
      resolvedIndex -= 1;
    }
    return this.clampInsertIndex(resolvedIndex, rows.length);
  }
  private shouldMoveWholeSourceRow(sourceLocation: IElementLocation | null | undefined): boolean {
    if (!sourceLocation) {
      return false;
    }
    const sourceColumns = Array.isArray(sourceLocation.parentColumns)
      ? sourceLocation.parentColumns
      : [];
    return sourceColumns.length <= 1;
  }

  private resolveColumnInsertIndex(
    columns: ColumnModel[] | undefined,

    columnIndex: number | undefined,

    position: 'left' | 'right' | undefined,

    sourceLocation?: IElementLocation | null,
  ): number {
    if (!Array.isArray(columns)) {
      return 0;
    }

    const baseIndex = Number.isFinite(columnIndex as number)
      ? (columnIndex as number)
      : columns.length;

    const requestedIndex = position === 'right' ? baseIndex + 1 : baseIndex;

    let resolvedIndex = requestedIndex;

    if (
      sourceLocation &&
      columns === sourceLocation.parentColumns &&
      sourceLocation.columnIndex < requestedIndex
    ) {
      resolvedIndex -= 1;
    }

    return this.clampInsertIndex(resolvedIndex, columns.length);
  }

  private clampInsertIndex(index: number, length: number): number {
    if (!Number.isFinite(index)) {
      return Math.max(0, length);
    }

    if (index < 0) {
      return 0;
    }

    if (index > length) {
      return length;
    }

    return index;
  }
  private rebalanceHorizontalColumnWidths(columns: ColumnModel[] | undefined): void {
    if (!Array.isArray(columns) || columns.length < 2) {
      return;
    }
    const elements = columns
      .map((column) => this.resolveExistingElement(String(column?.elementRef ?? '').trim()))
      .filter((element): element is ElementBaseModel => Boolean(element));
    if (elements.length !== columns.length) {
      return;
    }
    const widthStates = elements.map((element) => this.resolveHorizontalWidthState(element?.width));
    const unsupportedWidth = widthStates.some((state) => state.kind === 'fixed');
    if (unsupportedWidth) {
      return;
    }
    // A width that says "take the row" (empty, auto, 100%) means nothing once a field
    // shares the row, so it goes. Tablet and mobile widths are always a person's choice
    // (the builder never writes them), and 100% there is the usual way to stack a row
    // on a phone, so they stay.
    elements.forEach((element) => {
      if (this.isAutoColumnWidth(element?.width)) {
        element.width = undefined;
      }
      this.clearEmptyResponsiveWidths(element);
    });
    if (!this.shouldClearLegacyManagedRow(widthStates, columns.length)) {
      return;
    }
    elements.forEach((element) => {
      element.width = undefined;
    });
  }
  private normalizeRowsLayout(rows: RowModel[] | undefined): void {
    if (!Array.isArray(rows)) {
      return;
    }
    rows.forEach((row) => {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      if (columns.length === 1) {
        const elementRef = String(columns[0]?.elementRef ?? '').trim();
        const element = this.resolveExistingElement(elementRef);
        if (element) {
          if (this.isAutoColumnWidth(element?.width)) {
            element.width = undefined;
          }
          // A field alone in its row keeps its tablet and mobile widths: they matter
          // again the moment another field joins the row.
          this.clearEmptyResponsiveWidths(element);
        }
        return;
      }
      this.rebalanceHorizontalColumnWidths(columns);
    });
  }
  private findRowsByColumns(columns: ColumnModel[] | undefined): RowModel[] | undefined {
    if (!Array.isArray(columns)) {
      return undefined;
    }
    const structure = this.creatorStructureService.getStructure();
    const pages = structure?.pages ?? [];
    for (const page of pages) {
      const found = this.findRowsByColumnsInRows(page?.rows ?? [], columns);
      if (found) {
        return found;
      }
    }
    return undefined;
  }
  private findRowsByColumnsInRows(
    rows: RowModel[],
    targetColumns: ColumnModel[],
  ): RowModel[] | undefined {
    if (!Array.isArray(rows)) {
      return undefined;
    }
    for (const row of rows) {
      if (row?.columns === targetColumns) {
        return rows;
      }
      const rowColumns = Array.isArray(row?.columns) ? row.columns : [];
      for (const column of rowColumns) {
        const nestedRows = this.findRowsByColumnsInRows(column?.rows ?? [], targetColumns);
        if (nestedRows) {
          return nestedRows;
        }
        const tabRows = column?.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          for (const tabKey of Object.keys(tabRows)) {
            const nestedTabRows = this.findRowsByColumnsInRows(
              tabRows[tabKey] ?? [],
              targetColumns,
            );
            if (nestedTabRows) {
              return nestedTabRows;
            }
          }
        }
      }
    }
    return undefined;
  }
  private resolveHorizontalWidthState(
    width: unknown,
  ): { kind: 'auto' } | { kind: 'percentage'; value: number } | { kind: 'fixed' } {
    const normalized = String(width ?? '')
      .trim()
      .toLowerCase();
    if (!normalized || normalized === 'auto') {
      return { kind: 'auto' };
    }
    const percentageMatch = normalized.match(/^(-?\d+(?:\.\d+)?)%$/);
    if (percentageMatch) {
      const parsed = Number(percentageMatch[1]);
      if (Number.isFinite(parsed)) {
        if (parsed >= 99.999) {
          return { kind: 'auto' };
        }
        return { kind: 'percentage', value: parsed };
      }
    }
    return { kind: 'fixed' };
  }
  private shouldClearLegacyManagedRow(
    widthStates: Array<
      { kind: 'auto' } | { kind: 'percentage'; value: number } | { kind: 'fixed' }
    >,
    columnsLength: number,
  ): boolean {
    if (!Array.isArray(widthStates) || columnsLength < 2) {
      return false;
    }
    if (widthStates.some((state) => state.kind === 'fixed')) {
      return false;
    }
    // Only a row the builder itself once shared out (equal percentages that add up to
    // 100%, with or without a field added since) goes back to automatic widths. A width
    // a person chose, such as 38% next to a field without one, stays: dropping another
    // field into the same container must not undo it.
    const percentageWidths = widthStates.filter(
      (state): state is { kind: 'percentage'; value: number } => state.kind === 'percentage',
    );
    if (percentageWidths.length === 0) {
      return false;
    }
    const percentageSum = percentageWidths.reduce((sum, state) => sum + state.value, 0);
    if (percentageSum > 100.001 || percentageSum < 99.999) {
      return false;
    }
    const expected = 100 / percentageWidths.length;
    return percentageWidths.every((state) => Math.abs(state.value - expected) <= 0.2);
  }
  /** Drops tablet and mobile widths that say nothing (empty or `auto`); keeps every real value. */
  private clearEmptyResponsiveWidths(element: ElementBaseModel): void {
    (['tabletWidth', 'mobileWidth'] as const).forEach((key) => {
      const value = String(element?.[key] ?? '').trim().toLowerCase();
      if (element?.[key] !== undefined && (!value || value === 'auto')) {
        element[key] = undefined;
      }
    });
  }

  private isAutoColumnWidth(width: unknown): boolean {
    const normalized = String(width ?? '')
      .trim()
      .toLowerCase();
    return (
      !normalized ||
      normalized === 'auto' ||
      normalized === '100%' ||
      normalized === '100.0%' ||
      normalized === '100.00%' ||
      normalized === '100.000%' ||
      normalized === '100.0000%'
    );
  }

  private findElementLocation(elementName: string): IElementLocation | null {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return null;
    }
    const structure = this.creatorStructureService.getStructure();
    const pages = structure?.pages ?? [];
    const rootMap = (structure?.elements ?? {}) as Record<string, ElementBaseModel>;
    const rootOwner: IElementDefinitionOwner = {
      kind: 'root',
      map: rootMap,
    };
    for (const page of pages) {
      const found = this.findElementLocationInRows(page?.rows ?? [], normalizedName, rootOwner);
      if (found) {
        return found;
      }
    }
    return null;
  }

  private findElementLocationInRows(
    rows: RowModel[],
    elementName: string,
    currentOwner: IElementDefinitionOwner,
  ): IElementLocation | null {
    if (!Array.isArray(rows) || !elementName) {
      return null;
    }
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];

      const columns = Array.isArray(row?.columns) ? row.columns : [];

      for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
        const column = columns[columnIndex];
        const currentRef = String(column?.elementRef ?? '').trim();
        const currentElement = this.resolveElementInOwner(currentRef, currentOwner);
        const childOwner = this.resolveChildRowsOwner(currentElement, currentOwner);
        if (String(column?.elementRef ?? '').trim() === elementName) {
          return {
            parentRows: rows,
            parentColumns: columns,
            rowIndex,
            columnIndex,
            column,
            definitionOwner: currentOwner?.map?.[elementName] ? currentOwner : null,
          };
        }
        const inChildRows = this.findElementLocationInRows(
          column?.rows ?? [],
          elementName,
          childOwner,
        );
        if (inChildRows) {
          return inChildRows;
        }
        const tabRows = column?.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          for (const tabKey of Object.keys(tabRows)) {
            const inTabRows = this.findElementLocationInRows(
              tabRows[tabKey] ?? [],
              elementName,
              childOwner,
            );
            if (inTabRows) {
              return inTabRows;
            }
          }
        }
      }
    }
    return null;
  }
  private resolveElementInOwner(
    elementRef: string,
    owner: IElementDefinitionOwner,
  ): ElementBaseModel | null {
    const normalizedRef = String(elementRef ?? '').trim();
    if (!normalizedRef) {
      return null;
    }
    const direct = owner?.map?.[normalizedRef];
    if (direct) {
      return direct;
    }
    return this.resolveExistingElement(normalizedRef);
  }
  private resolveChildRowsOwner(
    element: ElementBaseModel | null,
    currentOwner: IElementDefinitionOwner,
  ): IElementDefinitionOwner {
    if (!element || !isTemplateContainerType(element.type)) {
      return currentOwner;
    }
    if (!element.template || typeof element.template !== 'object') {
      element.template = {};
    }
    return {
      kind: 'template',
      map: element.template as Record<string, ElementBaseModel>,
      ownerElement: element,
    };
  }

  private remapRowsElementRefs(rows: RowModel[], renameMap: Record<string, string>): RowModel[] {
    return (rows ?? []).map((row) => {
      const clonedRow = row as RowModel;

      const columns = Array.isArray(clonedRow.columns) ? clonedRow.columns : [];

      clonedRow.columns = columns.map((column) => {
        const clonedColumn = column as ColumnModel;

        const currentRef = String(clonedColumn.elementRef ?? '').trim();

        if (currentRef && renameMap[currentRef]) {
          clonedColumn.elementRef = renameMap[currentRef];
        }

        clonedColumn.rows = this.remapRowsElementRefs(clonedColumn.rows ?? [], renameMap);

        clonedColumn.tabRows = clonedColumn.tabRows
          ? this.remapTabRowsElementRefs(clonedColumn.tabRows, renameMap)
          : undefined;

        return clonedColumn;
      });

      return clonedRow;
    });
  }

  private remapTabRowsElementRefs(
    tabRows: Record<string, RowModel[]>,

    renameMap: Record<string, string>,
  ): Record<string, RowModel[]> {
    return Object.keys(tabRows ?? {}).reduce(
      (accumulator: Record<string, RowModel[]>, tabKey: string) => {
        accumulator[tabKey] = this.remapRowsElementRefs(tabRows[tabKey] ?? [], renameMap);

        return accumulator;
      },

      {},
    );
  }

  private replaceNameReferencesDeep(
    value: unknown,

    renameMap: Record<string, string>,

    visited: WeakSet<object> = new WeakSet(),
  ): void {
    if (!value || typeof value !== 'object') {
      return;
    }

    if (visited.has(value as object)) {
      return;
    }

    visited.add(value as object);

    if (Array.isArray(value)) {
      value.forEach((item) => this.replaceNameReferencesDeep(item, renameMap, visited));

      return;
    }

    const target = value as Record<string, unknown>;

    Object.keys(target).forEach((key) => {
      const entry = target[key];

      if (typeof entry === 'function') {
        return;
      }

      if (typeof entry === 'string') {
        // Text a person reads ("Work email") only refers to fields through {tokens}; the
        // words around them stay, or copying `email` would turn the label into "Work el1".
        target[key] = DISPLAY_TEXT_KEY.test(key)
          ? entry.replace(/\{[^{}]*\}/g, (token) => this.replaceNamesInString(token, renameMap))
          : this.replaceNamesInString(entry, renameMap);

        return;
      }

      this.replaceNameReferencesDeep(entry, renameMap, visited);
    });
  }

  private replaceNamesInString(value: string, renameMap: Record<string, string>): string {
    return Object.keys(renameMap).reduce(
      (current, oldName) => {
        const newName = renameMap[oldName];

        if (!oldName || !newName || oldName === newName) {
          return current;
        }

        if (current === oldName) {
          return newName;
        }

        const escapedOldName = this.escapeRegExp(oldName);

        const tokenRegex = new RegExp(
          `(^|[.\\[{(\\s,:'"=+\\-/*%!<>|&])${escapedOldName}(?=([.\\]}\\)\\s,:'"=+\\-/*%!<>|&]|$))`,

          'g',
        );

        return current.replace(tokenRegex, `$1${newName}`);
      },

      String(value ?? ''),
    );
  }

  private resolveExistingElement(elementName: string): ElementBaseModel | null {
    const structure = this.creatorStructureService.getStructure();

    if (!structure) {
      return null;
    }

    if (structure.elements?.[elementName]) {
      return structure.elements[elementName] as ElementBaseModel;
    }

    const searchInTemplate = (element: unknown): ElementBaseModel | null => {
      if (!element || typeof element !== 'object') {
        return null;
      }

      const node = element as Record<string, unknown>;

      const template = node['template'];

      if (template && typeof template === 'object') {
        const map = template as Record<string, unknown>;

        if (map[elementName] && typeof map[elementName] === 'object') {
          return map[elementName] as ElementBaseModel;
        }

        for (const key of Object.keys(map)) {
          const found = searchInTemplate(map[key]);

          if (found) {
            return found;
          }
        }
      }

      return null;
    };

    for (const key of Object.keys(structure.elements ?? {})) {
      const found = searchInTemplate(structure.elements[key]);

      if (found) {
        return found;
      }
    }

    return null;
  }

  /** Every name in use, panel templates and pages included, so a new one never clashes. */
  private collectReservedNames(): Set<string> {
    const structure = this.creatorStructureService.getStructure();
    const reserved = collectElementNames(structure?.elements as Record<string, unknown>);
    (structure?.pages ?? []).forEach((page) => reserved.add(String(page?.name ?? '')));
    return reserved;
  }

  private resolveTypeLabel(type: string): string {
    const fallback = String(this.elementsService.getElementByType(type)?.label ?? '').trim();
    return this.uiTranslationService.translate(`element.${type}`, fallback || type);
  }

  private isTemplateTransfer(value: unknown): value is ITemplateDropTransfer {
    if (!value || typeof value !== 'object') {
      return false;
    }

    const templateElement = (value as ITemplateDropTransfer).templateElement;

    return Boolean(templateElement && typeof templateElement === 'object');
  }

  private clonePlainValue<T>(value: T): T {
    return cloneValue(value);
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  private readTransferPayload(dataTransfer: DataTransfer): string {
    if (!dataTransfer) {
      return '';
    }
    const formats = ['application/json', 'text/plain', 'text'];
    for (const format of formats) {
      const raw = String(dataTransfer.getData(format) ?? '').trim();
      if (raw) {
        return raw;
      }
    }
    return '';
  }

  private attachGlobalDebugListeners(): void {
    if (!isDragDebugEnabled() || typeof window === 'undefined') {
      return;
    }
    const dragEvents: Array<'dragstart' | 'dragenter' | 'dragover' | 'drop' | 'dragend'> = [
      'dragstart',
      'dragenter',
      'dragover',
      'drop',
      'dragend',
    ];
    dragEvents.forEach((eventName) => {
      window.addEventListener(
        eventName,
        (event) => {
          const dragEvent = event as DragEvent;
          const details = {
            ...describeDragEvent(dragEvent),
            target: describeEventTarget(dragEvent.target),
          };
          if (eventName === 'dragover' || eventName === 'dragenter') {
            logDragDebugThrottled('window', eventName, details, 180);
            return;
          }
          logDragDebug('window', eventName, details);
        },
        true,
      );
    });
    logDragDebug('window', 'drag-debug-attached', {
      events: dragEvents,
    });
  }

  private canDropToParent(
    draggedElementName: string,
    parentElement: ElementBaseModel | null | undefined,
  ): boolean {
    const normalizedDraggedName = String(draggedElementName ?? '').trim();
    if (!normalizedDraggedName || !parentElement) {
      return true;
    }
    let current: ElementBaseModel | null | undefined = parentElement;
    while (current) {
      const currentName = String(current?.name ?? '').trim();
      if (currentName && currentName === normalizedDraggedName) {
        return false;
      }
      current = (current as Record<string, unknown>)['parentElement'] as
        | ElementBaseModel
        | undefined;
    }
    return true;
  }
  private reorderRowsInPlace(rows: RowModel[], sourceIndex: number, targetIndex: number): void {
    if (!Array.isArray(rows) || rows.length === 0) {
      return;
    }
    if (
      !Number.isInteger(sourceIndex) ||
      sourceIndex < 0 ||
      sourceIndex >= rows.length ||
      !Number.isInteger(targetIndex)
    ) {
      return;
    }
    if (sourceIndex === targetIndex) {
      return;
    }
    const [movedRow] = rows.splice(sourceIndex, 1);
    if (!movedRow) {
      return;
    }
    rows.splice(this.clampInsertIndex(targetIndex, rows.length), 0, movedRow);
  }
  private reorderColumnsInPlace(
    columns: ColumnModel[],
    sourceIndex: number,
    targetIndex: number,
  ): void {
    if (!Array.isArray(columns) || columns.length === 0) {
      return;
    }
    if (
      !Number.isInteger(sourceIndex) ||
      sourceIndex < 0 ||
      sourceIndex >= columns.length ||
      !Number.isInteger(targetIndex)
    ) {
      return;
    }
    if (sourceIndex === targetIndex) {
      return;
    }
    const [movedColumn] = columns.splice(sourceIndex, 1);
    if (!movedColumn) {
      return;
    }
    columns.splice(this.clampInsertIndex(targetIndex, columns.length), 0, movedColumn);
  }
  private removeFromLocation(sourceLocation: IElementLocation | null | undefined): boolean {
    if (!sourceLocation) {
      return false;
    }
    const parentColumns = sourceLocation.parentColumns;
    if (
      !Array.isArray(parentColumns) ||
      sourceLocation.columnIndex < 0 ||
      sourceLocation.columnIndex >= parentColumns.length
    ) {
      return false;
    }
    parentColumns.splice(sourceLocation.columnIndex, 1);
    if (parentColumns.length === 0 && Array.isArray(sourceLocation.parentRows)) {
      const parentRows = sourceLocation.parentRows;
      if (sourceLocation.rowIndex >= 0 && sourceLocation.rowIndex < parentRows.length) {
        parentRows.splice(sourceLocation.rowIndex, 1);
      }
    }
    return true;
  }
  private relocateExistingElementDefinition(
    elementName: string,
    targetParent: ElementBaseModel | null | undefined,
    sourceOwnerHint?: IElementDefinitionOwner | null,
    sourceLayout?: IElementLayoutSegment,
  ): void {
    const normalizedName = String(elementName ?? '').trim();
    if (!normalizedName) {
      return;
    }
    const sourceOwner = this.resolveSourceDefinitionOwner(normalizedName, sourceOwnerHint);
    if (!sourceOwner) {
      return;
    }
    const targetOwner = this.resolveTargetDefinitionOwner(targetParent);
    if (sourceOwner.map === targetOwner.map) {
      this.removeDuplicateElementDefinitions(normalizedName, sourceOwner.map);
      return;
    }
    const existingElement = sourceOwner.map[normalizedName];
    if (!existingElement) {
      return;
    }
    const definitionNames = this.resolveDefinitionNamesForMove(
      normalizedName,
      sourceOwner.map,
      sourceLayout,
    );
    const definitionsToMove = definitionNames.reduce(
      (accumulator: Record<string, ElementBaseModel>, name: string) => {
        const definition = sourceOwner.map[name];
        if (definition) {
          accumulator[name] = definition;
        }
        return accumulator;
      },
      {},
    );
    if (sourceOwner.map !== targetOwner.map) {
      definitionNames.forEach((name) => {
        if (Object.prototype.hasOwnProperty.call(sourceOwner.map, name)) {
          delete sourceOwner.map[name];
        }
      });
    }
    definitionNames.forEach((name) => {
      const definition = name === normalizedName ? existingElement : definitionsToMove[name];
      if (!definition) {
        return;
      }
      targetOwner.map[name] = definition;
      this.applyDefinitionOwner(definition, targetOwner);
      this.removeDuplicateElementDefinitions(name, targetOwner.map);
    });
  }
  private resolveDefinitionNamesForMove(
    rootElementName: string,
    sourceMap: Record<string, ElementBaseModel>,
    sourceLayout?: IElementLayoutSegment,
  ): string[] {
    const names = new Set<string>();
    const normalizedRootName = String(rootElementName ?? '').trim();
    if (!normalizedRootName) {
      return [];
    }
    names.add(normalizedRootName);
    this.collectElementRefsFromRows(sourceLayout?.rows ?? [], names);
    if (sourceLayout?.tabRows && typeof sourceLayout.tabRows === 'object') {
      Object.keys(sourceLayout.tabRows).forEach((tabKey) => {
        this.collectElementRefsFromRows(sourceLayout.tabRows?.[tabKey] ?? [], names);
      });
    }
    return Array.from(names).filter((name) => Boolean(sourceMap?.[name]));
  }
  private collectElementRefsFromRows(rows: RowModel[], output: Set<string>): void {
    if (!Array.isArray(rows)) {
      return;
    }
    rows.forEach((row) => {
      const columns = Array.isArray(row?.columns) ? row.columns : [];
      columns.forEach((column) => {
        const elementRef = String(column?.elementRef ?? '').trim();
        if (elementRef) {
          output.add(elementRef);
        }
        this.collectElementRefsFromRows(column?.rows ?? [], output);
        const tabRows = column?.tabRows;
        if (tabRows && typeof tabRows === 'object') {
          Object.keys(tabRows).forEach((tabKey) => {
            this.collectElementRefsFromRows(tabRows[tabKey] ?? [], output);
          });
        }
      });
    });
  }
  private applyDefinitionOwner(
    element: ElementBaseModel,
    targetOwner: IElementDefinitionOwner,
  ): void {
    if (!element) {
      return;
    }
    if (targetOwner.kind === 'template') {
      element.parentElement = targetOwner.ownerElement;
      element.isTemplateElement = true;
      element.templateElementParentDataPath = String(
        targetOwner.ownerElement?.dataPath ?? '',
      ).trim();
      return;
    }
    element.isTemplateElement = false;
    element.parentElement = undefined;
    element.templateElementParentDataPath = undefined;
  }
  private resolveSourceDefinitionOwner(
    elementName: string,
    sourceOwnerHint?: IElementDefinitionOwner | null,
  ): IElementDefinitionOwner | null {
    if (sourceOwnerHint?.map?.[elementName]) {
      return sourceOwnerHint;
    }
    return this.resolveElementDefinitionOwner(elementName);
  }
  private resolveElementDefinitionOwner(elementName: string): IElementDefinitionOwner | null {
    const structure = this.creatorStructureService.getStructure();
    const rootMap = (structure?.elements ?? {}) as Record<string, ElementBaseModel>;
    const templateOwner = this.findElementDefinitionInTemplates(elementName, rootMap);
    if (templateOwner) {
      return templateOwner;
    }
    if (rootMap[elementName]) {
      return {
        kind: 'root',
        map: rootMap,
      };
    }
    return null;
  }
  private resolveTargetDefinitionOwner(
    parentElement: ElementBaseModel | null | undefined,
  ): IElementDefinitionOwner {
    const structure = this.creatorStructureService.getStructure();
    const rootMap = (structure?.elements ?? {}) as Record<string, ElementBaseModel>;
    let currentParent = parentElement;
    while (currentParent) {
      if (isTemplateContainerType(currentParent.type)) {
        if (!currentParent.template || typeof currentParent.template !== 'object') {
          currentParent.template = {};
        }
        return {
          kind: 'template',
          map: currentParent.template as Record<string, ElementBaseModel>,
          ownerElement: currentParent,
        };
      }
      currentParent = currentParent.parentElement;
    }
    return {
      kind: 'root',
      map: rootMap,
    };
  }
  private findElementDefinitionInTemplates(
    elementName: string,
    elementsMap: Record<string, ElementBaseModel>,
  ): IElementDefinitionOwner | null {
    if (!elementsMap || typeof elementsMap !== 'object') {
      return null;
    }
    const elementEntries = Object.values(elementsMap);
    for (const element of elementEntries) {
      if (!element || typeof element !== 'object') {
        continue;
      }
      const templateMap =
        element.template && typeof element.template === 'object'
          ? (element.template as Record<string, ElementBaseModel>)
          : null;
      if (!templateMap) {
        continue;
      }
      if (templateMap[elementName]) {
        return {
          kind: 'template',
          map: templateMap,
          ownerElement: element,
        };
      }
      const nestedOwner = this.findElementDefinitionInTemplates(elementName, templateMap);
      if (nestedOwner) {
        return nestedOwner;
      }
    }
    return null;
  }
  private removeDuplicateElementDefinitions(
    elementName: string,
    keepMap: Record<string, ElementBaseModel>,
  ): void {
    const structure = this.creatorStructureService.getStructure();
    const rootMap = (structure?.elements ?? {}) as Record<string, ElementBaseModel>;
    const removeFromMap = (map: Record<string, ElementBaseModel>): void => {
      if (!map || typeof map !== 'object') {
        return;
      }
      if (map !== keepMap && Object.prototype.hasOwnProperty.call(map, elementName)) {
        delete map[elementName];
      }
      Object.values(map).forEach((entry) => {
        const templateMap =
          entry?.template && typeof entry.template === 'object'
            ? (entry.template as Record<string, ElementBaseModel>)
            : null;
        if (templateMap) {
          removeFromMap(templateMap);
        }
      });
    };
    removeFromMap(rootMap);
  }
}
