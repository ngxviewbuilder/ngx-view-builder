import { createRecentIndexMarker } from '../../utils/recent-index-marker';
import {
  ChangeDetectorRef,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  Type,
  ChangeDetectionStrategy,
  untracked,
} from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { ModelService } from '../../services/model.service';
import { DynamicTableColumn } from '../dynamic-table-column/dynamic-table-column';
import { DynamicTableModel } from '../../models/elements/dynamic-table.model';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { ITableStatusRule, TableStatusTone } from '../../interfaces/element/table.interface';
import { ComponentRegistryService } from '../../registries/component-registry.service';
import { DataService } from '../../services/data.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';

import { RendererService } from '../../services/renderer.service';
import { PreviewRendererService } from '../../services/preview-renderer.service';

import { StateService } from '../../services/state.service';

import { StructureService } from '../../services/structure.service';

import { ValidatorService } from '../../services/validator.service';

import { InputMaskService } from '../../services/input-mask.service';

import { LocaleFormatService } from '../../services/locale-format.service';

import { ConfirmDialogService } from '../../services/confirm-dialog.service';

import { UiTranslationService } from '../../services/ui-translation.service';

import { NgxViewBuilderApiService } from '../../services/ngx-view-builder-api.service';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { NvbIcon } from '../../components/nvb-icon/nvb-icon';

import { resolveEffectiveLockState } from '../../utils/parent-interaction-state';
import { evaluateRowCondition, readRowCondition, rowConditionContext } from '../../utils/row-conditions';

interface IDynamicTableHeaderGroup {
  label: string;

  colspan: number;
}

interface IDynamicTableVisibleRow {
  row: Record<string, unknown>;

  sourceIndex: number;
}

/**
 * Which table publishes each `<table>.<column>-total` key, per data store. A table
 * inside a dynamic panel changes its key when an entry above it is deleted, and
 * the key it leaves behind may already belong to the table that moved into that
 * index, so a table only ever removes a key it still owns.
 */
const totalKeyOwners = new WeakMap<DataService, Map<string, DynamicTableElement>>();

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

@Component({
  selector: 'lib-dynamic-table-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [DynamicTextPipe, ElementWrapper, NgComponentOutlet, DynamicTableColumn, UiTranslatePipe, NvbIcon],

  templateUrl: './dynamic-table-element.html',

  styleUrl: './dynamic-table-element.scss',

  standalone: true,
})
export class DynamicTableElement implements OnInit, OnDestroy {
  model = input.required<DynamicTableModel>();

  columns = signal<ElementBaseModel[]>([]);

  tableData = signal<Record<string, unknown>[]>([]);

  visibleRows = signal<IDynamicTableVisibleRow[]>([]);

  dataSourceLoaded = signal<boolean>(true);

  isEditor = signal<boolean>(false);

  private tableTotalsCache = new Map<string, number>();

  private cellToneCache = new Map<string, TableStatusTone | null>();

  private onDataSourceLoadedHandler: (() => void) | null = null;

  private onElementChangingHandler: ((event: any) => void) | null = null;

  private onDataMutatedHandler: ((event: any) => void) | null = null;

  private onValueChangedHandler: (() => void) | null = null;

  /**
   * Bumped when a cell's `visibleIf` or `requireIf` lands. The columns and the header
   * marks are read from the cells, which are plain objects, so this is what tells an
   * OnPush table to look at them again.
   */
  private readonly cellStateVersion = signal(0);

  private readonly onPropertyChangedHandler = (event: any): void => {
    const payload = event?.payload as { propertyKey?: string; elementNameOrPath?: string } | null;
    if (!payload) {
      return;
    }
    if (payload.propertyKey === 'hidden' || payload.propertyKey === 'required') {
      const arrayPath = String(this.model()?.dataPath ?? '').trim();
      if (arrayPath && String(payload.elementNameOrPath ?? '').startsWith(`${arrayPath}[`)) {
        this.cellStateVersion.update((version) => version + 1);
        this.cdr.markForCheck();
      }
      return;
    }
    if (payload.propertyKey !== 'disabled' && payload.propertyKey !== 'readOnly') {
      return;
    }
    // Don't filter by *which* element changed: resolveEffectiveLockState() walks the whole
    // ancestor chain fresh every time, so it doesn't matter whether the notification is about
    // this table, a distant ancestor, or a sibling further up - just recompute. This also fires
    // reliably at the *right* time (after ExpressionService's async disableIf/readonlyIf
    // evaluation actually lands), unlike a plain onValueChanged tick, which can run before it.
    this.reapplyRowsInteractionState();
    this.cdr.markForCheck();
  };

  private structureService = inject(StructureService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private cdr = inject(ChangeDetectorRef);

  private modelService = inject(ModelService);

  private rendererService = inject(RendererService);

  private readonly previewRendererService = inject(PreviewRendererService);

  /** Rows are created after the preview loaded its data sources; see `loadDataSourceFor`. */
  private loadRowDataSource(rowElement: ElementBaseModel): void {
    if (!StateService.isEditor()) {
      this.previewRendererService.loadDataSourceFor(rowElement);
    }
  }

  private componentRegistryService = inject(ComponentRegistryService);

  private expressionService = inject(ExpressionService);

  private validatorService = inject(ValidatorService);

  private inputMaskService = inject(InputMaskService);

  private localeFormatService = inject(LocaleFormatService);

  private confirmDialogService = inject(ConfirmDialogService);

  private uiTranslationService = inject(UiTranslationService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  constructor() {
    // The panel row that holds this table can rebuild its models (a sync that briefly
    // saw fewer entries, a refresh after a property change) and hand this component a new
    // model object. Its rows were only synced on init and on a change of its own data, so
    // the new model never got its row models: nothing computed the rows' expressions any
    // more and Submit sent their old values (a nested table's `message` still said
    // "Bob / ALPHA" after Carol and BETA were typed). Sync again whenever the model changes.
    effect(() => {
      const model = this.model();
      untracked(() => {
        if (this.syncedModel && model !== this.syncedModel) {
          this.loadTableData();
        }
      });
    });
    // The preview rebuilds its models on a language switch (and on every structure change)
    // and hands this same component the new model. The header columns were only read in
    // loadTableData, so they kept the old model's labels.
    effect(() => {
      const columns = this.model()?.columns;
      untracked(() => this.columns.set(columns || []));
    });
    this.onElementChangingHandler = (event) => {
      if (event.sender?.parentElement && event.sender?.parentElement.name === this.model().name) {
        if (String(event.key ?? '').trim() === 'type') {
          this.rebuildColumnTypeModels(event.sender as ElementBaseModel);
        }
        this.loadTableData();
      }
    };
    this.structureService.onElementChanging.add(this.onElementChangingHandler);
    this.onDataMutatedHandler = (event) => {
      this.clearCellToneCache();
      this.reloadIfTablePathChanged(event?.dataPath);
    };
    this.dataService.onDataMutated.add(this.onDataMutatedHandler);
    this.onValueChangedHandler = () => {
      this.clearCellToneCache();
      // Safety net: the targeted afterPropertyChanged notification chain requires every
      // ancestor container in a nested chain to correctly detect a change and re-fire, hop
      // by hop. Re-checking against the model's *current* disabled/readOnly on every value
      // change (same pattern already used by checkbox/select elements) can't miss a hop.
      this.reapplyRowsInteractionState();
      if (!this.visibleRows().length) {
        // An empty table's header reads the form directly; see columnShownWithoutRows.
        this.cellStateVersion.update((version) => version + 1);
      }
      this.cdr.markForCheck();
      if (!this.hasHideRowCondition()) {
        return;
      }
      this.refreshVisibleRows();
    };
    this.dataService.onValueChanged.add(this.onValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnInit(): void {
    this.dataSourceLoaded.set(this.resolveInitialDataSourceLoadedState());
    this.onDataSourceLoadedHandler = () => {
      this.markDataSourceLoaded();
      this.loadTableData();
    };
    this.model().afterDataSourceLoad?.add(this.onDataSourceLoadedHandler);
    this.loadTableData();
    this.isEditor.set(StateService.isEditor());
  }

  ngOnDestroy(): void {
    if (this.onDataSourceLoadedHandler) {
      this.model().afterDataSourceLoad?.remove(this.onDataSourceLoadedHandler);
      this.onDataSourceLoadedHandler = null;
    }
    if (this.onElementChangingHandler) {
      this.structureService.onElementChanging.remove(this.onElementChangingHandler);
      this.onElementChangingHandler = null;
    }
    if (this.onDataMutatedHandler) {
      this.dataService.onDataMutated.remove(this.onDataMutatedHandler);
      this.onDataMutatedHandler = null;
    }
    if (this.onValueChangedHandler) {
      this.dataService.onValueChanged.remove(this.onValueChangedHandler);
      this.onValueChangedHandler = null;
    }
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    this.releaseTotalsOfRemovedTable();
  }

  /**
   * A table whose dynamic panel entry was deleted takes its totals with it, or they
   * stay in the data and the submitted JSON under an index that now names another
   * entry. A table that is only scrolled off with its page keeps them: its model is
   * still the one registered at its path.
   */
  /**
   * What a screen reader calls a cell's control: the column and the row number,
   * as the row is now. The column header is not a <label>, so without this the
   * control was named after its test id, with the index it had when first drawn.
   */
  resolveCellAccessibleLabel(
    resolvedLabel: unknown,
    column: ElementBaseModel,
    rowIndex: number,
  ): string {
    // The label as the header shows it, references resolved (`Item {source}` -> `Item BETA`).
    const columnLabel = String(resolvedLabel || column?.name || '').trim();
    const rowText = `${this.uiTranslationService.translate('dynamicTable.row', 'row')} ${rowIndex + 1}`;
    return columnLabel ? `${columnLabel}, ${rowText}` : rowText;
  }

  private releaseTotalsOfRemovedTable(): void {
    const model = this.model();
    const tableKey = String(model?.dataPath ?? '').trim();
    if (!tableKey || this.structureService.flatModelMap?.[tableKey] === model) {
      return;
    }
    const owners = this.totalKeyOwners();
    this.tableTotalsCache.forEach((_value, key) => {
      if (owners.get(key) === this) {
        owners.delete(key);
        this.dataService.removeValue(key);
      }
    });
    this.tableTotalsCache.clear();
  }

  private totalKeyOwners(): Map<string, DynamicTableElement> {
    let owners = totalKeyOwners.get(this.dataService);
    if (!owners) {
      owners = new Map();
      totalKeyOwners.set(this.dataService, owners);
    }
    return owners;
  }

  /** The model whose rows were synced last; see the constructor. */
  private syncedModel: unknown = null;

  loadTableData(): void {
    this.syncedModel = this.model();
    const arrayPath = this.model().dataPath;
    this.columns.set(this.model().columns || []);
    const pathData = this.dataService.getValue(arrayPath) as Record<string, unknown>[];
    let rows: Record<string, unknown>[] = [];
    if (Array.isArray(pathData)) {
      rows = pathData;
    } else {
      const valueData = this.model().value as Record<string, unknown>[] | undefined;
      rows = Array.isArray(valueData) ? valueData : [];
    }
    if (
      this.hasDataSource() &&
      !this.dataSourceLoaded() &&
      (Array.isArray(pathData) || Array.isArray(this.model().value) || StateService.isEditor())
    ) {
      this.markDataSourceLoaded();
    }
    const normalizedRows = this.normalizeTableRows(rows, this.tableData());
    this.clearCellToneCache();
    this.model().value = normalizedRows;
    this.tableData.set(normalizedRows);
    this.visibleRows.set(this.buildVisibleRows(normalizedRows));
    this.syncRowModels(normalizedRows);
    void this.syncTotalsToData();
  }

  private normalizeTableRows(
    rows: Record<string, unknown>[],
    fallbackRows: Record<string, unknown>[],
  ): Record<string, unknown>[] {
    if (!Array.isArray(rows)) {
      return [];
    }
    return rows.map((row, index) => {
      if (row !== null && typeof row === 'object') {
        return row;
      }
      const fallback = fallbackRows[index];
      if (fallback !== null && typeof fallback === 'object') {
        return fallback;
      }
      return {};
    });
  }

  private refreshVisibleRows(): void {
    this.visibleRows.set(this.buildVisibleRows(this.tableData()));
  }

  private buildVisibleRows(rows: Record<string, unknown>[]): IDynamicTableVisibleRow[] {
    if (!Array.isArray(rows) || rows.length === 0) {
      return [];
    }

    return rows

      .map((row, sourceIndex) => ({
        row,

        sourceIndex,
      }))

      .filter((entry) => !this.shouldHideRow(entry.row, entry.sourceIndex));
  }

  private hasHideRowCondition(): boolean {
    return String((this.model() as Record<string, unknown>)['hideRowIf'] ?? '').trim().length > 0;
  }

  private shouldHideRow(row: Record<string, unknown>, rowIndex: number): boolean {
    return evaluateRowCondition(
      this.expressionService,
      readRowCondition(this.model(), 'hideRowIf'),
      rowConditionContext(this.dataService.getData(), this.tableData(), row, rowIndex),
    );
  }

  /** `disallowAddRowsIf`: while it holds, the Add row button is disabled. */
  private isAddRowBlockedByLogic(): boolean {
    return evaluateRowCondition(
      this.expressionService,
      readRowCondition(this.model(), 'disallowAddRowsIf'),
      rowConditionContext(this.dataService.getData(), this.tableData()),
    );
  }

  /** Whether this row shows a delete button: `disallowDeleteRowsIf` is judged per row. */
  canDeleteRow(row: Record<string, unknown> | null | undefined, rowIndex: number): boolean {
    if (!this.canDeleteRows()) {
      return false;
    }

    return !evaluateRowCondition(
      this.expressionService,
      readRowCondition(this.model(), 'disallowDeleteRowsIf'),
      rowConditionContext(this.dataService.getData(), this.tableData(), row ?? {}, rowIndex),
    );
  }

  private resolveMaxRows(): number | null {
    const parsed = Number((this.model() as Record<string, unknown>)['maxRows']);

    if (!Number.isFinite(parsed)) {
      return null;
    }

    const normalized = Math.floor(parsed);

    return normalized > 0 ? normalized : null;
  }

  private hasReachedMaxRows(): boolean {
    const maxRows = this.resolveMaxRows();

    if (maxRows === null) {
      return false;
    }

    return this.tableData().length >= maxRows;
  }

  canAddRow(): boolean {
    if (this.isInteractionLocked()) {
      return false;
    }

    if (Boolean((this.model() as Record<string, unknown>)['disallowAddRows'])) {
      return false;
    }

    if (this.isAddRowBlockedByLogic()) {
      return false;
    }

    return !this.hasReachedMaxRows();
  }

  isAddRowControlVisible(): boolean {
    if (this.isInteractionLocked()) {
      return false;
    }

    return !Boolean((this.model() as Record<string, unknown>)['disallowAddRows']);
  }

  canDeleteRows(): boolean {
    if (this.isInteractionLocked()) {
      return false;
    }

    return !Boolean((this.model() as Record<string, unknown>)['disallowDeleteRows']);
  }

  resolveAddRowButtonText(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['addRowButtonText'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicTable.addRow', 'Add');
  }

  resolveEmptyMessage(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['emptyMessage'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicTable.empty', 'No rows yet');
  }

  private async ensureDeleteConfirmed(): Promise<boolean> {
    if (!Boolean((this.model() as Record<string, unknown>)['confirmRowDeletion'])) {
      return true;
    }

    return this.confirmDialogService.open({
      title: this.resolveDeleteConfirmText(
        'confirmDeleteTitle',

        this.uiTranslationService.translate('dynamicTable.deleteRowTitle', 'Delete row'),
      ),

      message: this.resolveDeleteConfirmText(
        'confirmDeleteMessage',

        this.uiTranslationService.translate(
          'confirm.message',
          'Are you sure you want to continue?',
        ),
      ),

      confirmLabel: this.resolveDeleteConfirmText(
        'confirmDeleteConfirmLabel',

        this.uiTranslationService.translate('confirm.confirm', 'Continue'),
      ),

      cancelLabel: this.resolveDeleteConfirmText(
        'confirmDeleteCancelLabel',

        this.uiTranslationService.translate('confirm.cancel', 'Cancel'),
      ),
    });
  }

  private resolveDeleteConfirmText(key: string, fallback: string): string {
    const configured = String((this.model() as Record<string, unknown>)[key] ?? '').trim();

    return configured || fallback;
  }

  async deleteRow(rowIndex: number): Promise<void> {
    if (this.isInteractionLocked() || !this.canDeleteRow(this.tableData()[rowIndex], rowIndex)) {
      return;
    }

    const confirmed = await this.ensureDeleteConfirmed();

    if (!confirmed) {
      return;
    }

    const arrayPath = this.model().dataPath;

    if (!arrayPath) return;

    this.removeFlatMapBranch(`${arrayPath}[${rowIndex}]`);

    const currentValue = this.dataService.getValue(arrayPath);

    const data = Array.isArray(currentValue)
      ? [...currentValue]
      : Array.isArray(this.model().value)
        ? [...(this.model().value as Record<string, unknown>[])]
        : [];

    if (rowIndex < 0 || rowIndex >= data.length) return;

    const removedRow = (data[rowIndex] ?? null) as Record<string, unknown> | null;

    data.splice(rowIndex, 1);

    this.updatePathsAfterDelete(arrayPath, rowIndex);

    this.dataService.setValue(arrayPath, data).then(() => {
      this.loadTableData();

      this.rendererService.applyDependencies();

      this.rendererService.applyExpressions();

      this.validatorService.evaluateAllValidators();

      this.ngxViewBuilderApiService.notifyDynamicTableRowRemoved({
        elementName: this.model().name,

        elementDataPath: arrayPath,

        elementType: this.model().type,

        element: this.model(),

        rowIndex,

        row: removedRow,

        rows: data,

        total: data.length,
      });
    });
  }

  /** The row a person just added, for its entrance; see createRecentIndexMarker. */
  readonly addedRow = createRecentIndexMarker();

  addRow(): void {
    if (this.isInteractionLocked() || !this.canAddRow()) {
      return;
    }

    const newObject: Record<string, unknown> = {};

    this.model().columns?.forEach((column) => {
      if (column.type === 'dynamicPanel' || column.type === 'dynamicTable') {
        newObject[column.name] = [];
      } else {
        newObject[column.name] = this.hasMeaningfulValue(column.defaultValue)
          ? column.defaultValue
          : undefined;
      }
    });

    const arrayPath = this.model().dataPath;

    const currentValue = this.dataService.getValue(arrayPath);

    const data = Array.isArray(currentValue)
      ? [...currentValue]
      : Array.isArray(this.model().value)
        ? [...(this.model().value as Record<string, unknown>[])]
        : [];

    data.push(newObject);

    this.addedRow.mark(data.length - 1);

    this.dataService.setValue(arrayPath, data).then(() => {
      this.createNewModels(data);

      this.loadTableData();

      this.rendererService.applyDependencies();

      this.rendererService.applyExpressions();

      this.validatorService.evaluateAllValidators();

      this.ngxViewBuilderApiService.notifyDynamicTableRowAdded({
        elementName: this.model().name,

        elementDataPath: arrayPath,

        elementType: this.model().type,

        element: this.model(),

        rowIndex: data.length - 1,

        row: newObject,

        rows: data,

        total: data.length,
      });
    });
  }

  private createNewModels(data: Record<string, unknown>[]): void {
    const lastIndex = data.length - 1;

    const arrayPath = this.model().dataPath;

    this.model().columns?.forEach((column, columnIndex) => {
      const dataPath = `${arrayPath}[${lastIndex}].${column.name}`;

      const schemaPath = `${this.model().schemaPath}.columns[${columnIndex}]`;

      const rowColumn = this.modelService.createModel(column.type, {
        ...column,

        dataPath,

        schemaPath,

        dependsOn: [],

        index: lastIndex,

        parentElement: this.model(),

        isTemplateElement: this.model()?.isTemplateElement,

        templateElementParentDataPath: this.model()?.isTemplateElement
          ? this.model().templateElementParentDataPath
          : null,

        value:
          column.type === 'dynamicPanel' || column.type === 'dynamicTable'
            ? []
            : this.hasMeaningfulValue(column.defaultValue)
              ? column.defaultValue
              : undefined,
      });

      this.structureService.flatModelMap[dataPath] = rowColumn;

      this.applyParentInteractionStateToRowColumn(rowColumn);

      this.rendererService.applyElementDependencies(rowColumn);

      this.expressionService.evaluateStartingElement(rowColumn);
      this.loadRowDataSource(rowColumn);
    });
  }

  private syncRowModels(rows: Record<string, unknown>[]): void {
    const arrayPath = String(this.model()?.dataPath ?? '').trim();

    if (!arrayPath) {
      return;
    }

    const columns = Array.isArray(this.model()?.columns) ? this.model().columns : [];

    const existingIndexes = this.collectExistingRowIndexes(arrayPath);

    existingIndexes.forEach((rowIndex) => {
      if (rowIndex < rows.length) {
        return;
      }

      this.removeFlatMapBranch(`${arrayPath}[${rowIndex}]`);
    });

    rows.forEach((row, rowIndex) => {
      const allowedColumnNames = new Set<string>();
      columns.forEach((column, columnIndex) => {
        const columnName = String(column?.name ?? '').trim();
        if (!columnName) {
          return;
        }

        allowedColumnNames.add(columnName);
        const dataPath = `${arrayPath}[${rowIndex}].${columnName}`;
        const schemaPath = `${this.model().schemaPath}.columns[${columnIndex}]`;
        const existingModel = this.structureService.flatModelMap[dataPath] as
          | ElementBaseModel
          | undefined;
        const rawValue = this.resolveRowValue(row, columnName, column, columnIndex);
        const hasResolvedValue = this.hasResolvableRowValue(row, columnName, column, columnIndex);
        const isNestedArrayElement =
          column.type === 'dynamicPanel' || column.type === 'dynamicTable';
        const nextValue = isNestedArrayElement
          ? Array.isArray(rawValue)
            ? rawValue
            : !hasResolvedValue && Array.isArray(existingModel?.value)
              ? existingModel.value
              : []
          : rawValue;
        if (
          existingModel &&
          String(existingModel.type ?? '').trim() === String(column.type ?? '').trim()
        ) {
          existingModel.value = nextValue;

          existingModel.index = rowIndex;

          existingModel.parentElement = this.model();

          existingModel.dataPath = dataPath;

          existingModel.schemaPath = schemaPath;

          this.applyParentInteractionStateToRowColumn(existingModel);

          return;
        }

        const model = this.modelService.createModel(column.type, {
          ...column,

          dataPath,

          schemaPath,

          dependsOn: [],

          index: rowIndex,

          parentElement: this.model(),

          isTemplateElement: this.model()?.isTemplateElement,

          templateElementParentDataPath: this.model()?.isTemplateElement
            ? this.model().templateElementParentDataPath
            : null,

          value: nextValue,
        });

        this.structureService.flatModelMap[dataPath] = model;

        this.applyParentInteractionStateToRowColumn(model);

        this.rendererService.applyElementDependencies(model);

        this.expressionService.evaluateStartingElement(model);
        this.loadRowDataSource(model);
      });

      this.removeStaleRowColumnModels(arrayPath, rowIndex, allowedColumnNames);
    });
  }

  private resolveRowValue(
    row: Record<string, unknown>,

    columnName: string,

    column: ElementBaseModel,

    columnIndex: number,
  ): unknown {
    const rowRecord = (row ?? {}) as Record<string, unknown>;

    if (Object.prototype.hasOwnProperty.call(rowRecord, columnName)) {
      return rowRecord[columnName];
    }

    const columnLabel = String(column?.label ?? '').trim();

    if (columnLabel && Object.prototype.hasOwnProperty.call(rowRecord, columnLabel)) {
      return rowRecord[columnLabel];
    }

    if (Array.isArray(row as unknown)) {
      return (row as unknown as unknown[])[columnIndex];
    }

    const rowEntries = Object.entries(rowRecord);

    if (columnIndex < 0 || columnIndex >= rowEntries.length) {
      return undefined;
    }

    return rowEntries[columnIndex][1];
  }

  private hasResolvableRowValue(
    row: Record<string, unknown>,
    columnName: string,
    column: ElementBaseModel,
    columnIndex: number,
  ): boolean {
    const rowRecord = (row ?? {}) as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(rowRecord, columnName)) {
      return true;
    }
    const columnLabel = String(column?.label ?? '').trim();
    if (columnLabel && Object.prototype.hasOwnProperty.call(rowRecord, columnLabel)) {
      return true;
    }
    if (Array.isArray(row as unknown)) {
      return columnIndex >= 0 && columnIndex < (row as unknown as unknown[]).length;
    }
    return false;
  }

  private reapplyRowsInteractionState(): void {
    const arrayPath = String(this.model()?.dataPath ?? '').trim();
    const columns = Array.isArray(this.model()?.columns) ? this.model().columns : [];
    if (!arrayPath || columns.length === 0) {
      return;
    }
    const rowIndexes = this.collectExistingRowIndexes(arrayPath);
    rowIndexes.forEach((rowIndex) => {
      columns.forEach((column) => {
        const columnName = String(column?.name ?? '').trim();
        if (!columnName) {
          return;
        }
        const dataPath = `${arrayPath}[${rowIndex}].${columnName}`;
        const existingModel = this.structureService.flatModelMap[dataPath] as
          | ElementBaseModel
          | undefined;
        if (existingModel) {
          this.applyParentInteractionStateToRowColumn(existingModel);
        }
      });
    });
  }

  private applyParentInteractionStateToRowColumn(rowElement: ElementBaseModel): void {
    if (!rowElement) {
      return;
    }

    // DynamicTable cells always fully mirror the table itself - there's no per-column
    // inheritParentState opt-out. Resolve the table's own effective lock state (its own
    // disabled/readOnly plus whatever IT inherits from its own ancestors) and apply it
    // unconditionally, rather than reading the cell's own parentElement chain.
    const inherited = resolveEffectiveLockState(this.model());
    const parentReadonly = inherited.readOnly;
    const parentDisabled = inherited.disabled;

    if (typeof rowElement['__pfBaseReadOnly'] !== 'boolean') {
      rowElement['__pfBaseReadOnly'] = Boolean(rowElement.readOnly) && !rowElement['__pfLogicReadOnly'];
    }

    if (typeof rowElement['__pfBaseDisabled'] !== 'boolean') {
      // A `disableIf` result is not the element's own state.
      rowElement['__pfBaseDisabled'] = Boolean(rowElement.disabled) && !rowElement['__pfLogicDisabled'];
    }

    const previousReadOnly = Boolean(rowElement.readOnly);
    const previousDisabled = Boolean(rowElement.disabled);

    rowElement.readOnly =
      Boolean(rowElement['__pfBaseReadOnly']) ||
      Boolean(rowElement['__pfLogicReadOnly']) ||
      parentReadonly;
    rowElement.disabled =
      Boolean(rowElement['__pfBaseDisabled']) ||
      Boolean(rowElement['__pfLogicDisabled']) ||
      parentDisabled;
    rowElement['__pfInteractionReadonly'] = Boolean(rowElement.readOnly);
    rowElement['__pfInteractionDisabled'] = Boolean(rowElement.disabled);
    rowElement['__pfInteractionLocked'] =
      Boolean(rowElement.readOnly) || Boolean(rowElement.disabled);

    if (previousReadOnly !== Boolean(rowElement.readOnly)) {
      this.notifyRowElementPropertyChanged(rowElement, 'readOnly', rowElement.readOnly);
    }
    if (previousDisabled !== Boolean(rowElement.disabled)) {
      this.notifyRowElementPropertyChanged(rowElement, 'disabled', rowElement.disabled);
    }
  }

  private notifyRowElementPropertyChanged(
    rowElement: ElementBaseModel,
    propertyKey: string,
    value: unknown,
  ): void {
    const dataPath = String(rowElement?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    this.eventService.afterPropertyChanged.fire({
      payload: {
        elementNameOrPath: dataPath,
        propertyKey,
        value,
      },
    });
  }

  private collectExistingRowIndexes(arrayPath: string): number[] {
    const escapedPath = this.escapeRegex(arrayPath);

    const rowRegex = new RegExp(`^${escapedPath}\\[(\\d+)\\]`);

    const indexes = new Set<number>();

    Object.keys(this.structureService.flatModelMap).forEach((path) => {
      const match = path.match(rowRegex);

      if (!match) {
        return;
      }

      indexes.add(Number(match[1]));
    });

    return Array.from(indexes.values());
  }

  private removeStaleRowColumnModels(
    arrayPath: string,

    rowIndex: number,

    allowedColumnNames: Set<string>,
  ): void {
    const rowPrefix = `${arrayPath}[${rowIndex}].`;

    Object.keys(this.structureService.flatModelMap).forEach((path) => {
      if (!path.startsWith(rowPrefix)) {
        return;
      }

      const remainder = path.slice(rowPrefix.length);

      const firstSegment = remainder.match(/^([^[.\]]+)/)?.[1] ?? '';

      if (!firstSegment || allowedColumnNames.has(firstSegment)) {
        return;
      }

      delete this.structureService.flatModelMap[path];
    });
  }

  private removeFlatMapBranch(rootPath: string): void {
    Object.keys(this.structureService.flatModelMap).forEach((path) => {
      if (path === rootPath || path.startsWith(`${rootPath}.`) || path.startsWith(`${rootPath}[`)) {
        delete this.structureService.flatModelMap[path];
      }
    });
  }

  private hasMeaningfulValue(value: unknown): boolean {
    if (value === undefined || value === null) {
      return false;
    }

    if (typeof value === 'string') {
      return value.trim().length > 0;
    }

    return true;
  }

  getElementComponent(type: string): Type<any> {
    return this.componentRegistryService.getElementComponent(type);
  }

  getElementModel(rowIndex: number, column: ElementBaseModel): ElementBaseModel | null {
    const arrayPath = this.model().dataPath;
    const dataPath = `${arrayPath}[${rowIndex}].${column.name}`;
    return this.structureService.flatModelMap[dataPath] || null;
  }

  resolveCellTone(
    row: Record<string, unknown>,
    rowIndex: number,
    column: ElementBaseModel,
  ): TableStatusTone | null {
    const columnName = String(column?.name ?? '').trim();
    if (!columnName) {
      return null;
    }
    const cacheKey = `${rowIndex}:${columnName}`;
    if (this.cellToneCache.has(cacheKey)) {
      return this.cellToneCache.get(cacheKey) ?? null;
    }
    const tone = this.computeCellTone(row, rowIndex, column);
    this.cellToneCache.set(cacheKey, tone);
    return tone;
  }

  private computeCellTone(
    row: Record<string, unknown>,
    rowIndex: number,
    column: ElementBaseModel,
  ): TableStatusTone | null {
    const rules = this.resolveColumnStatusRules(column);
    if (rules.length === 0) {
      return null;
    }
    const cellValue = this.resolveCellStatusValue(row, column);
    const context = this.resolveCellStatusRuleContext(row, rowIndex, column, cellValue);
    for (const rule of rules) {
      if (!this.matchesCellStatusRule(rule, context)) {
        continue;
      }
      return this.normalizeStatusTone(rule?.tone);
    }
    return null;
  }

  private resolveColumnStatusRules(column: ElementBaseModel): ITableStatusRule[] {
    const rules = (column as Record<string, unknown>)['statusRules'];
    return Array.isArray(rules) ? (rules as ITableStatusRule[]) : [];
  }

  private resolveCellStatusValue(row: Record<string, unknown>, column: ElementBaseModel): unknown {
    const columnName = String(column?.name ?? '').trim();
    const columns = Array.isArray(this.model()?.columns) ? this.model().columns : [];
    const columnIndex = columns.findIndex(
      (candidate) => candidate === column || String(candidate?.name ?? '').trim() === columnName,
    );
    return this.resolveRowValue(row, columnName, column, columnIndex);
  }

  private resolveCellStatusRuleContext(
    row: Record<string, unknown>,
    rowIndex: number,
    column: ElementBaseModel,
    cellValue: unknown,
  ): Record<string, unknown> {
    return {
      ...(this.dataService.getData() ?? {}),
      row,
      item: row,
      panel: row,
      value: cellValue,
      cellValue,
      index: rowIndex,
      rowIndex,
      column,
      parentRow: this.resolveParentRowContext(),
    };
  }

  private resolveParentRowContext(): Record<string, unknown> {
    const parentPath = String(this.model()?.templateElementParentDataPath ?? '').trim();
    if (!parentPath) {
      return {};
    }
    const parentValue = this.dataService.getValue(parentPath);
    if (!parentValue || typeof parentValue !== 'object' || Array.isArray(parentValue)) {
      return {};
    }
    return parentValue as Record<string, unknown>;
  }

  private matchesCellStatusRule(
    rule: ITableStatusRule | undefined,
    context: Record<string, unknown>,
  ): boolean {
    const condition = String(rule?.condition ?? '').trim();
    if (!condition) {
      return true;
    }
    const expression = condition.replace(/\{([^}]+)\}/g, (_match: string, token: string) =>
      String(token ?? '').trim(),
    );
    try {
      return Boolean(this.expressionService.runPropertyConditionSync(context, expression));
    } catch {
      return false;
    }
  }

  private clearCellToneCache(): void {
    this.cellToneCache.clear();
  }

  private normalizeStatusTone(tone: unknown): TableStatusTone {
    const normalized = String(tone ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'success') {
      return 'success';
    }
    if (normalized === 'warning' || normalized === 'warn') {
      return 'warning';
    }
    if (normalized === 'risk' || normalized === 'danger' || normalized === 'error') {
      return 'risk';
    }
    if (normalized === 'info') {
      return 'info';
    }
    if (normalized === 'primary') {
      return 'primary';
    }
    return 'neutral';
  }

  private updatePathsAfterDelete(arrayPath: string, deletedIndex: number): void {
    const flatMap = this.structureService.flatModelMap;

    const prefix = `${arrayPath}[`;

    const escapedArrayPath = this.escapeRegex(arrayPath);

    const entriesToMove: {
      oldPath: string;

      newPath: string;

      model: ElementBaseModel;
    }[] = [];

    for (const oldPath in flatMap) {
      if (!oldPath.startsWith(prefix)) continue;

      const model = flatMap[oldPath];

      const indexMatch = oldPath.match(new RegExp(`^${escapedArrayPath}\\[(\\d+)\\]`));

      if (!indexMatch) continue;

      const currentIndex = parseInt(indexMatch[1], 10);

      if (currentIndex === deletedIndex) continue;

      let newPath = oldPath;

      let shouldUpdatePath = false;

      if (currentIndex > deletedIndex) {
        const newIndex = currentIndex - 1;

        newPath = oldPath.replace(`${arrayPath}[${currentIndex}]`, `${arrayPath}[${newIndex}]`);

        shouldUpdatePath = true;

        model.dataPath = newPath;

        if (typeof model.templateElementParentDataPath === 'string') {
          model.templateElementParentDataPath = model.templateElementParentDataPath.replace(
            `${arrayPath}[${currentIndex}]`,

            `${arrayPath}[${newIndex}]`,
          );
        }

        if (typeof (model as any).index === 'number') {
          (model as any).index = newIndex;
        }
      }

      if (Array.isArray(model.dependsOn) && model.dependsOn.length > 0) {
        const uniqueDeps = new Set<string>();

        for (const dep of model.dependsOn) {
          if (typeof dep !== 'string') continue;

          const depIndexMatch = dep.match(new RegExp(`(${escapedArrayPath}\\[)(\\d+)(\\])`));

          if (!depIndexMatch) {
            uniqueDeps.add(dep);

            continue;
          }

          const depIndex = parseInt(depIndexMatch[2], 10);

          if (depIndex === deletedIndex) {
            continue;
          }

          if (depIndex > deletedIndex) {
            const newDepIndex = depIndex - 1;

            uniqueDeps.add(
              dep.replace(`${arrayPath}[${depIndex}]`, `${arrayPath}[${newDepIndex}]`),
            );
          } else {
            uniqueDeps.add(dep);
          }
        }

        model.dependsOn = Array.from(uniqueDeps);
      }

      if (shouldUpdatePath) {
        entriesToMove.push({ oldPath, newPath, model });
      }
    }

    for (const { oldPath, newPath, model } of entriesToMove) {
      delete flatMap[oldPath];

      flatMap[newPath] = model;
    }

    if (entriesToMove.length > 0) {
      this.structureService.notifyRowPathsChanged();
    }
  }

  private rebuildColumnTypeModels(columnModel: ElementBaseModel): void {
    const tableDataPath = String(this.model()?.dataPath ?? '').trim();

    const columnName = String(columnModel?.name ?? '').trim();

    if (!tableDataPath || !columnName) {
      return;
    }

    const rows = this.tableData();

    const columnIndex = this.model().columns.findIndex((column) => column.name === columnName);

    if (columnIndex < 0) {
      return;
    }

    rows.forEach((_, rowIndex) => {
      const dataPath = `${tableDataPath}[${rowIndex}].${columnName}`;

      const currentValue = this.dataService.getValue(dataPath);

      const convertedModel = this.modelService.createModel(String(columnModel.type ?? ''), {
        ...columnModel,

        dataPath,

        schemaPath: `${this.model().schemaPath}.columns[${columnIndex}]`,

        dependsOn: [],

        index: rowIndex,

        parentElement: this.model(),

        value: currentValue,
      });

      this.structureService.flatModelMap[dataPath] = convertedModel;
    });
  }

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private reloadIfTablePathChanged(changedDataPath: unknown): void {
    const tableDataPath = String(this.model()?.dataPath ?? '').trim();

    if (!tableDataPath) {
      return;
    }

    const changedPath = String(changedDataPath ?? '').trim();

    if (!changedPath) {
      return;
    }

    // An entry above this table deleted or added in a dynamic panel replaces the
    // whole array the table sits in, and may have moved the table to a new index.
    const isAncestorPath =
      tableDataPath.startsWith(`${changedPath}[`) || tableDataPath.startsWith(`${changedPath}.`);
    if (
      changedPath === tableDataPath ||
      changedPath.startsWith(`${tableDataPath}[`) ||
      isAncestorPath
    ) {
      this.loadTableData();
    }
  }

  private isInteractionLocked(): boolean {
    const model = this.model();

    if (!model) {
      return false;
    }

    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) {
      return true;
    }

    return Boolean(model.disabled) || Boolean(model.readOnly);
  }

  hasDataSource(): boolean {
    return String(this.model()?.dataSource?.name ?? '').trim().length > 0;
  }

  private resolveInitialDataSourceLoadedState(): boolean {
    if (!this.hasDataSource()) {
      return true;
    }
    if (Boolean((this.model() as Record<string, unknown>)['dataSourceLoaded'])) {
      return true;
    }
    if (StateService.isEditor()) {
      return true;
    }
    return this.hasPersistedRowsSnapshot();
  }

  private hasPersistedRowsSnapshot(): boolean {
    const arrayPath = String(this.model()?.dataPath ?? '').trim();
    if (arrayPath) {
      const valueAtDataPath = this.dataService.getValue(arrayPath);
      if (Array.isArray(valueAtDataPath)) {
        return true;
      }
    }
    return Array.isArray(this.model()?.value);
  }

  private markDataSourceLoaded(): void {
    this.dataSourceLoaded.set(true);
    (this.model() as Record<string, unknown>)['dataSourceLoaded'] = true;
  }

  visibleColumnsCount(): number {
    return this.getVisibleColumns().length;
  }

  /**
   * A column's `visibleIf` is worked out per row, on the cells, because it may read the
   * row (`{row.status}`). The column shows while at least one row shows its cell; with no
   * rows yet, the column's own state decides. The column template's `hidden` alone was
   * evaluated once and never again, so a column hidden at load stayed hidden.
   */
  getVisibleColumns(): ElementBaseModel[] {
    if (this.isEditor()) {
      return this.columns();
    }
    this.cellStateVersion();
    const rows = this.visibleRows();
    return this.columns().filter((column) => {
      if (!rows.length) {
        return this.columnShownWithoutRows(column);
      }
      return rows.some((row) => {
        const cell = this.getElementModel(row.sourceIndex, column);
        return cell ? !cell.hidden : !column.hidden;
      });
    });
  }

  /** The header's required mark: the cell is required in at least one shown row. */
  isColumnRequired(column: ElementBaseModel): boolean {
    this.cellStateVersion();
    const rows = this.visibleRows();
    if (this.isEditor()) {
      return Boolean(column.required);
    }
    if (!rows.length) {
      const requireIf = readRowCondition(column, 'requireIf');
      return requireIf ? this.evaluateWithoutRow(requireIf) : Boolean(column.required);
    }
    return rows.some((row) => {
      const cell = this.getElementModel(row.sourceIndex, column);
      return Boolean(cell ? cell.required && !cell.hidden : column.required);
    });
  }

  /**
   * An empty table still has a header. With no row to judge, the column's own
   * `visibleIf` / `hiddenIf` is read against the form, `{row.…}` reading as empty.
   */
  private columnShownWithoutRows(column: ElementBaseModel): boolean {
    const visibleIf = readRowCondition(column, 'visibleIf');
    if (visibleIf) {
      return this.evaluateWithoutRow(visibleIf);
    }
    const hiddenIf = readRowCondition(column, 'hiddenIf');
    if (hiddenIf) {
      return !this.evaluateWithoutRow(hiddenIf);
    }
    return !column.hidden;
  }

  private evaluateWithoutRow(condition: string): boolean {
    return evaluateRowCondition(
      this.expressionService,
      condition,
      rowConditionContext(this.dataService.getData(), this.tableData(), {}, -1),
    );
  }

  /**
   * Instance token for this table's test ids - the data path, falling back to the
   * name. Without it two dynamic tables on one page, or the same one rendered per
   * row of an outer repeater, would answer to the very same ids.
   */
  readonly instanceTestId = computed<string>(() => {
    const model = this.model();
    return (
      String(model?.dataPath ?? '').trim() ||
      String(model?.name ?? '').trim() ||
      'dynamic-table'
    );
  });

  /** Builds `nvb-dynamic-table-<part>-<instance>[-<index>...]`. */
  tid(part: string, ...segments: Array<string | number | null | undefined>): string {
    const tail = segments
      .map((segment) => String(segment ?? '').trim())
      .filter((segment) => segment.length > 0);

    return [`nvb-dynamic-table-${part}`, this.instanceTestId(), ...tail].join('-');
  }

  resolveHeaderCellTestId(column: ElementBaseModel, columnIndex: number): string {
    return this.tid('header-cell', this.resolveColumnTestToken(column, columnIndex));
  }

  resolveBodyRowTestId(rowIndex: number): string {
    return this.tid('row', rowIndex);
  }

  resolveBodyCellTestId(rowIndex: number, column: ElementBaseModel, columnIndex: number): string {
    return this.tid('cell', rowIndex, this.resolveColumnTestToken(column, columnIndex));
  }

  resolveFooterCellTestId(column: ElementBaseModel, columnIndex: number): string {
    return this.tid('footer-cell', this.resolveColumnTestToken(column, columnIndex));
  }

  showActionsColumn(): boolean {
    return !this.isEditor() && this.visibleRows().length > 0 && this.canDeleteRows();
  }

  getEmptyStateColspan(): number {
    const visibleColumnsCount = this.visibleColumnsCount();

    const actionColumnsCount = this.showActionsColumn() ? 1 : 0;

    return Math.max(1, visibleColumnsCount + actionColumnsCount);
  }

  hasHeaderGroupingRow(): boolean {
    return this.getHeaderGroups().some((group) => group.label.length > 0);
  }

  getHeaderGroups(): IDynamicTableHeaderGroup[] {
    const visibleColumns = this.getVisibleColumns();

    if (visibleColumns.length === 0) {
      return [];
    }

    const groups: IDynamicTableHeaderGroup[] = [];

    let activeLabel = '';

    let activeColspan = 0;

    const flushActiveGroup = () => {
      if (activeColspan > 0) {
        groups.push({
          label: activeLabel,

          colspan: activeColspan,
        });
      }

      activeLabel = '';

      activeColspan = 0;
    };

    visibleColumns.forEach((column) => {
      const groupLabel = this.resolveHeaderGroupLabel(column);

      if (!groupLabel) {
        flushActiveGroup();

        groups.push({
          label: '',

          colspan: 1,
        });

        return;
      }

      if (!activeLabel) {
        activeLabel = groupLabel;

        activeColspan = 1;

        return;
      }

      if (activeLabel === groupLabel) {
        activeColspan += 1;

        return;
      }

      flushActiveGroup();

      activeLabel = groupLabel;

      activeColspan = 1;
    });

    flushActiveGroup();

    return groups;
  }

  hasTotalsFooter(): boolean {
    return this.getVisibleColumns().some((column) => this.columnUsesTotals(column));
  }

  getFooterCellText(column: ElementBaseModel): string {
    if (!this.columnUsesTotals(column)) {
      return '';
    }

    const totalValue = this.calculateColumnTotal(column);

    const formattedTotal = this.formatTotalValue(column, totalValue);

    const rawTemplate = String((column as Record<string, unknown>)['totalTemplate'] ?? '').trim();

    const template =
      rawTemplate ||
      this.uiTranslationService.translate('dynamicTable.totalTemplateDefault', 'Total: {total}');

    if (!template.includes('{total}')) {
      return `${template} ${formattedTotal}`.trim();
    }

    return template.replace(/\{total\}/gi, formattedTotal);
  }

  private columnUsesTotals(column: ElementBaseModel): boolean {
    return Boolean((column as Record<string, unknown>)['useTotals']);
  }

  /**
   * Showing a total in the footer and handing it to the rest of the view are two
   * different wishes: a column can publish `<table>.<column>-total` for
   * expressions and the data JSON without a footer row, and a footer total keeps
   * publishing as it always did.
   */
  private columnPublishesTotal(column: ElementBaseModel): boolean {
    return (
      this.columnUsesTotals(column) ||
      Boolean((column as Record<string, unknown>)['totalToData'])
    );
  }

  private resolveHeaderGroupLabel(column: ElementBaseModel): string {
    return String((column as Record<string, unknown>)['headerGroup'] ?? '').trim();
  }

  private resolveColumnTestToken(column: ElementBaseModel, columnIndex: number): string {
    const explicitName = String(column?.name ?? '').trim();

    if (explicitName) {
      return this.slugify(explicitName);
    }

    const explicitLabel = String(column?.label ?? '').trim();

    if (explicitLabel) {
      return this.slugify(explicitLabel);
    }

    return `col-${columnIndex}`;
  }

  private slugify(value: string): string {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return normalized || 'item';
  }

  private calculateColumnTotal(column: ElementBaseModel): number {
    const columnName = String(column?.name ?? '').trim();

    if (!columnName) {
      return 0;
    }

    const parseLocale = this.resolveColumnNumericLocale(column);

    return this.tableData().reduce((total, row) => {
      const rowValue = row?.[columnName];

      return total + this.normalizeNumericValue(rowValue, parseLocale);
    }, 0);
  }

  private formatTotalValue(column: ElementBaseModel, totalValue: number): string {
    const normalizedTotal = Number.isFinite(totalValue) ? totalValue : 0;

    const localeFormattedTotal = this.formatTotalWithLocale(column, normalizedTotal);

    const maskType = String((column as Record<string, unknown>)['totalMaskType'] ?? 'none').trim();

    if (!maskType || maskType === 'none') {
      return localeFormattedTotal;
    }

    const totalString = this.stringifyTotalValue(normalizedTotal);

    const maskPattern = String(
      (column as Record<string, unknown>)['totalMaskPattern'] ?? '',
    ).trim();

    const maskedValue = this.inputMaskService.applyMask(totalString, maskType, maskPattern);

    return maskedValue || localeFormattedTotal;
  }

  private normalizeNumericValue(value: unknown, preferredLocale?: string): number {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : 0;
    }

    const parsedLocalizedValue = this.localeFormatService.parseNumber(value, preferredLocale);

    if (parsedLocalizedValue !== null) {
      return Number.isFinite(parsedLocalizedValue) ? parsedLocalizedValue : 0;
    }

    if (typeof value !== 'string') {
      return 0;
    }

    const normalized = value.trim();

    if (!normalized) {
      return 0;
    }

    const sanitized = normalized.replace(/[^0-9,.\-]/g, '');

    if (!sanitized) {
      return 0;
    }

    const hasDot = sanitized.includes('.');

    const hasComma = sanitized.includes(',');

    const dotCount = (sanitized.match(/\./g) || []).length;

    const commaCount = (sanitized.match(/,/g) || []).length;

    let candidate = sanitized;

    if (hasDot && hasComma) {
      candidate =
        sanitized.lastIndexOf(',') > sanitized.lastIndexOf('.')
          ? sanitized.replace(/\./g, '').replace(',', '.')
          : sanitized.replace(/,/g, '');
    } else if (hasComma && !hasDot) {
      if (commaCount === 1) {
        const splitParts = sanitized.split(',');

        const isThousandSeparator = splitParts[0].length > 3 && splitParts[1].length === 3;

        candidate = isThousandSeparator ? sanitized.replace(',', '') : sanitized.replace(',', '.');
      } else {
        candidate = sanitized.replace(/,/g, '');
      }
    } else if (hasDot && !hasComma) {
      if (dotCount === 1) {
        const splitParts = sanitized.split('.');

        const isThousandSeparator = splitParts[0].length > 3 && splitParts[1].length === 3;

        candidate = isThousandSeparator ? sanitized.replace('.', '') : sanitized;
      } else {
        candidate = sanitized.replace(/\./g, '');
      }
    }

    const parsedNumber = Number(candidate);

    return Number.isFinite(parsedNumber) ? parsedNumber : 0;
  }

  private stringifyTotalValue(value: number): string {
    if (!Number.isFinite(value)) {
      return '0';
    }

    if (Number.isInteger(value)) {
      return String(value);
    }

    const rounded = Number(value.toFixed(12));

    return String(rounded)
      .replace(/(\.\d*?)0+$/, '$1')

      .replace(/\.$/, '');
  }

  private formatTotalWithLocale(column: ElementBaseModel, totalValue: number): string {
    const configuredLocale = this.resolveTotalLocale(column);

    const useGrouping = this.resolveTotalUseGrouping(column);

    const fixedFractionDigits = this.resolveTotalFractionDigits(
      (column as Record<string, unknown>)['totalFractionDigits'],
    );

    const visualMinFractionDigits = this.resolveVisualFractionDigits(
      column,

      'visualFormatMinFractionDigits',
    );

    const visualMaxFractionDigits = this.resolveVisualFractionDigits(
      column,

      'visualFormatMaxFractionDigits',
    );

    if (fixedFractionDigits === null) {
      let minimumFractionDigits = visualMinFractionDigits;

      let maximumFractionDigits = visualMaxFractionDigits;

      if (
        minimumFractionDigits !== null &&
        maximumFractionDigits !== null &&
        minimumFractionDigits > maximumFractionDigits
      ) {
        minimumFractionDigits = maximumFractionDigits;
      }

      return this.localeFormatService.formatNumber(totalValue, {
        locale: configuredLocale,

        useGrouping,

        minimumFractionDigits: minimumFractionDigits === null ? undefined : minimumFractionDigits,

        maximumFractionDigits: maximumFractionDigits === null ? undefined : maximumFractionDigits,
      });
    }

    return this.localeFormatService.formatNumber(totalValue, {
      locale: configuredLocale,

      useGrouping,

      minimumFractionDigits: fixedFractionDigits,

      maximumFractionDigits: fixedFractionDigits,
    });
  }

  private resolveTotalLocale(column: ElementBaseModel): string {
    const totalLocale = String((column as Record<string, unknown>)['totalLocale'] ?? '').trim();

    if (totalLocale) {
      return totalLocale;
    }

    if (!this.isVisualNumberFormattingEnabled(column)) {
      return '';
    }

    return String((column as Record<string, unknown>)['visualFormatLocale'] ?? '').trim();
  }

  private resolveTotalUseGrouping(column: ElementBaseModel): boolean {
    const totalGroupingRaw = (column as Record<string, unknown>)['totalUseGrouping'];

    if (totalGroupingRaw !== undefined && totalGroupingRaw !== null) {
      return Boolean(totalGroupingRaw);
    }

    if (!this.isVisualNumberFormattingEnabled(column)) {
      return false;
    }

    const visualGroupingRaw = (column as Record<string, unknown>)['visualFormatUseGrouping'];

    return visualGroupingRaw === undefined || visualGroupingRaw === null
      ? true
      : Boolean(visualGroupingRaw);
  }

  private resolveVisualFractionDigits(
    column: ElementBaseModel,

    key: 'visualFormatMinFractionDigits' | 'visualFormatMaxFractionDigits',
  ): number | null {
    if (!this.isVisualNumberFormattingEnabled(column)) {
      return null;
    }

    return this.resolveTotalFractionDigits((column as Record<string, unknown>)[key]);
  }

  private resolveColumnNumericLocale(column: ElementBaseModel): string {
    if (this.isVisualNumberFormattingEnabled(column)) {
      return String((column as Record<string, unknown>)['visualFormatLocale'] ?? '').trim();
    }

    return String((column as Record<string, unknown>)['totalLocale'] ?? '').trim();
  }

  private isVisualNumberFormattingEnabled(column: ElementBaseModel): boolean {
    const type = String((column as Record<string, unknown>)['type'] ?? '').trim();

    if (type !== 'number') {
      return false;
    }

    return Boolean((column as Record<string, unknown>)['visualFormatEnabled']);
  }

  private resolveTotalFractionDigits(value: unknown): number | null {
    const parsed = Number(value);

    if (!Number.isFinite(parsed)) {
      return null;
    }

    return Math.max(0, Math.min(20, Math.floor(parsed)));
  }

  private async syncTotalsToData(): Promise<void> {
    const tableKey = String(this.model()?.dataPath ?? this.model()?.name ?? '').trim();

    if (!tableKey) {
      return;
    }

    const columns = Array.isArray(this.model()?.columns) ? this.model().columns : [];

    const totalsColumns = columns.filter((column) => this.columnPublishesTotal(column));

    const nextTotalsMap = new Map<string, number>();

    totalsColumns.forEach((column) => {
      const columnName = String(column?.name ?? '').trim();

      if (!columnName) {
        return;
      }

      const totalKey = this.buildTotalDataKey(tableKey, columnName);

      const totalValue = this.calculateColumnTotal(column);

      nextTotalsMap.set(totalKey, Number.isFinite(totalValue) ? totalValue : 0);
    });

    const payload: Record<string, unknown> = {};

    let hasValueChanges = false;

    nextTotalsMap.forEach((value, key) => {
      const previousValue = this.tableTotalsCache.get(key);

      if (previousValue === value) {
        return;
      }

      payload[key] = value;

      hasValueChanges = true;
    });

    const existingTotalKeys = Object.keys(this.dataService.getData() ?? {}).filter(
      (key) => key.startsWith(`${tableKey}.`) && key.endsWith('-total'),
    );

    const nextTotalKeys = new Set<string>(Array.from(nextTotalsMap.keys()));

    const owners = this.totalKeyOwners();

    // Keys this table published under its previous path, before an entry above it
    // was deleted. One that the table now at that index has taken over stays.
    const movedKeys = Array.from(this.tableTotalsCache.keys()).filter(
      (key) => !nextTotalKeys.has(key) && owners.get(key) === this,
    );

    const staleKeys = Array.from(
      new Set([
        ...existingTotalKeys.filter((key) => !nextTotalKeys.has(key) && !owners.has(key)),
        ...movedKeys,
      ]),
    );

    nextTotalKeys.forEach((key) => owners.set(key, this));

    if (!hasValueChanges && staleKeys.length === 0) {
      return;
    }

    if (Object.keys(payload).length > 0) {
      await this.dataService.setElementValue(payload);
    }

    staleKeys.forEach((key) => {
      owners.delete(key);
      this.dataService.removeValue(key);
    });

    this.tableTotalsCache = nextTotalsMap;

    this.rendererService.applyDependencies();

    this.rendererService.applyExpressions();

    this.validatorService.evaluateAllValidators();
  }

  private buildTotalDataKey(tableKey: string, columnName: string): string {
    return `${tableKey}.${columnName}-total`;
  }
}
