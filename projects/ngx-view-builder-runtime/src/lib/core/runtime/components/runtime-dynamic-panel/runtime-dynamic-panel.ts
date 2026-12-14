import { createRecentIndexMarker } from '../../../shared/utils/recent-index-marker';
import { createElementTestId } from '../../../shared/utils/element-test-id';
import {
  ChangeDetectorRef,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
  effect,
  untracked,
} from '@angular/core';

import { JsonPipe, NgStyle, NgTemplateOutlet } from '@angular/common';

import { ElementContentBox } from '../../../shared/components/column/column';

import { ElementContentRow } from '../../../shared/components/row/row';

import { DragAndDropService } from '../../../shared/services/drag-and-drop.service';

import { DragAutoScrollService } from '../../../shared/services/drag-auto-scroll.service';

import { ElementFocusService } from '../../../shared/services/element-focus.service';

import { ModelService } from '../../../shared/services/model.service';

import { ElementActionButton } from '../../../shared/components/element-action-button/element-action-button';

import { ElementTypesEnum } from '../../../shared/enums/element-types.enum';

import { ColumnModel } from '../../../shared/models/structure/column.model';

import { ElementBaseModel } from '../../../shared/models/structure/element-base.model';
import { DynamicPanelModel } from '../../../shared/models/elements/dynamic-panel.model';


import { DataService } from '../../../shared/services/data.service';

import { EventService } from '../../../shared/services/event.service';

import { ExpressionService } from '../../../shared/services/expression.service';

import { RendererService } from '../../../shared/services/renderer.service';
import { PreviewRendererService } from '../../../shared/services/preview-renderer.service';

import { ConfirmDialogService } from '../../../shared/services/confirm-dialog.service';

import { StateService } from '../../../shared/services/state.service';

import { StructureService } from '../../../shared/services/structure.service';

import { UiTranslationService } from '../../../shared/services/ui-translation.service';

import { NgxViewBuilderApiService } from '../../../shared/services/ngx-view-builder-api.service';

import { ValidatorService } from '../../../shared/services/validator.service';

import { PanelElement } from '../../../shared/elements/panel-element/panel-element';

import { UiTranslatePipe } from '../../../shared/pipes/ui-translate.pipe';

import { DynamicTextPipe } from '../../../shared/pipes/dynamic-text.pipe';
import { applyDynamicPanelRowNumberingContext } from '../../../shared/utils/runtime-numbering-context';
import {
  isSingleObjectContainerType,
  isTemplateContainerType,
  rowIndexOfCellPath,
  templateRowPath,
} from '../../../shared/utils/template-container';

import { EmptyBlockElement } from '../../../shared/elements/empty-block-element/empty-block-element';

import { TabsElement } from '../../../shared/elements/tabs-element/tabs-element';

import { DialogElement } from '../../../shared/elements/dialog-element/dialog-element';

import { ProgressFlowElement } from '../../../shared/elements/progress-flow-element/progress-flow-element';

import { SplitterElement } from '../../../shared/elements/splitter-element/splitter-element';

import { NvbIcon } from '../../../shared/components/nvb-icon/nvb-icon';
import { NvbStyleOutlet } from '../../../shared/components/nvb-style-outlet/nvb-style-outlet';
import { TemplateEngineService } from '../../../shared/services/template-engine.service';
import { NvbTemplateHtmlPipe } from '../../../shared/pipes/template-html.pipe';
import { buildFocusKey } from '../../../shared/utils/focus-key';
import { resolveInheritedParentLockState } from '../../../shared/utils/parent-interaction-state';
import { RuntimeLazyElementOutlet } from '../runtime-lazy-element-outlet/runtime-lazy-element-outlet';
import { buildResponsiveColumnStyle } from '../../../shared/utils/responsive-width';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../../shared/components/element-wrapper/element-identity-host';
import {
  isMobileViewport as isMobileViewportWidth,
  isTabletViewport as isTabletViewportWidth,
} from '../../../shared/utils/viewport-breakpoints';
import { evaluateRowCondition, readRowCondition, rowConditionContext } from '../../../shared/utils/row-conditions';

@Component({
  selector: 'runtime-dynamic-panel',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [
    NgTemplateOutlet,

    NgStyle,

    ElementContentBox,

    ElementContentRow,

    PanelElement,

    EmptyBlockElement,

    TabsElement,

    ProgressFlowElement,

    SplitterElement,

    DialogElement,

    forwardRef(() => RuntimeDynamicPanel),

    JsonPipe,

    ElementActionButton,

    UiTranslatePipe,

    DynamicTextPipe,

    NvbIcon,

    NvbStyleOutlet,

    NvbTemplateHtmlPipe,

    RuntimeLazyElementOutlet,
  ],

  templateUrl: './runtime-dynamic-panel.html',

  styleUrl: '../../../shared/elements/dynamic-panel/dynamic-panel.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class RuntimeDynamicPanel implements OnInit, OnDestroy {
  model = input.required<ElementBaseModel>();

  /** `nvb-dynamic-panel-row-orders-2`: rows of two repeaters on one page never share an id. */
  protected readonly tid = createElementTestId(this.model, 'nvb-dynamic-panel', 'dynamic-panel');

  column = input<ColumnModel>();

  private dragAutoScrollService = inject(DragAutoScrollService);

  recursiveData = input<Record<string, unknown>[] | null>(null);

  isMobileView = input<boolean>(false);

  data = signal<Record<string, unknown>[]>([]);

  dataSourceLoaded = signal<boolean>(true);

  isEditor = signal<boolean>(false);

  dropOverlay = signal<boolean>(false);

  focusedElementName = signal<string>(null);

  hoveredElementName: string = null;

  private onDataSourceLoadedHandler: (() => void) | null = null;

  private onElementFocusHandler: ((event: any) => void) | null = null;
  private readonly onStructureElementChangingHandler = (event: any): void => {
    if (event.sender?.parentElement && event.sender?.parentElement.name === this.model().name) {
      this.loadPanelData();
    }
  };
  private readonly onDataMutatedHandler = (event: any): void => {
    this.reloadIfPanelPathChanged(event?.dataPath);
  };
  private readonly onPropertyChangedHandler = (event: any): void => {
    const payload = event?.payload as { propertyKey?: string } | null;
    if (!payload) {
      return;
    }
    if (payload.propertyKey === 'itemsFilter' || payload.propertyKey === 'showQuickSearch') {
      this.filterVersion.update((version) => version + 1);
      this.cdr.markForCheck();
      return;
    }
    // `hidden` and `required` are per-row conditions living on the row's own model, so the
    // panel only has to re-read `getElementModel()` once the async evaluation lands - without
    // this the row keeps rendering the model it was handed before.
    if (payload.propertyKey === 'hidden' || payload.propertyKey === 'required') {
      this.cdr.markForCheck();
      return;
    }
    if (payload.propertyKey !== 'disabled' && payload.propertyKey !== 'readOnly') {
      return;
    }
    // Don't filter by *which* element changed: resolveInheritedParentLockState() walks the
    // whole ancestor chain fresh every time, so it doesn't matter whether the notification is
    // about this panel, a distant ancestor, or a sibling further up - just recompute. This also
    // fires reliably at the *right* time (after ExpressionService's async disableIf/readonlyIf
    // evaluation actually lands), unlike a plain onValueChanged tick, which can run before it.
    this.reapplyRowsInteractionState();
    this.cdr.markForCheck();
  };
  private readonly onDragStartHandler = (): void => {
    this.dropOverlay.set(true);
  };
  private readonly onDragEndHandler = (): void => {
    this.dropOverlay.set(false);
  };
  private readonly onDropHandler = (): void => {
    this.dropOverlay.set(false);
  };
  // Safety net: the targeted afterPropertyChanged notification chain above requires every
  // ancestor panel in a nested chain to correctly detect a change and re-fire, hop by hop.
  // Re-checking against the model's *current* disabled/readOnly on every value change (same
  // pattern already used by checkbox/select elements) is more expensive but can't miss a hop.
  private readonly onAnyValueChangedHandler = (): void => {
    this.reapplyRowsInteractionState();
    if (this.hasRowFilter()) {
      this.filterVersion.update((version) => version + 1);
    }
    if (this.normalizedHeaderTemplate() !== null) {
      this.headerTemplateVersion.update((version) => version + 1);
    }
    this.cdr.markForCheck();
  };

  // ---------------------------------------------------------------------------
  // Header template. The builder canvas renders panels with DynamicPanel, which
  // has always drawn `headerTemplate` / `headerTemplateName`; the runtime renders
  // them here and drew neither, so a header picked in the builder never showed.
  // ---------------------------------------------------------------------------

  private templateEngineService = inject(TemplateEngineService);

  private readonly headerTemplateVersion = signal<number>(0);

  readonly templateScopeId = `nvb-dynamic-panel-header-template-${Math.random().toString(36).slice(2, 11)}`;

  private readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  readonly normalizedHeaderTemplate = computed<string | null>(() => {
    const source = this.model() as Record<string, unknown> | undefined;
    const templateName = String(
      source?.['headerTemplateName'] ?? source?.['headerTemplateRef'] ?? '',
    ).trim();
    const fallback = String(
      source?.['headerTemplate'] ??
        source?.['headerTemplateHtml'] ??
        source?.['headerTemplateMarkup'] ??
        '',
    ).trim();
    const markup = String(
      this.templateEngineService.resolveTemplateContentByName(templateName, fallback) ?? '',
    ).trim();
    const lowered = markup.toLowerCase();
    return markup && lowered !== 'null' && lowered !== 'undefined' ? markup : null;
  });

  readonly headerTemplateHtml = computed<string>(() => {
    this.headerTemplateVersion();
    this.data();
    const template = this.normalizedHeaderTemplate();
    return template
      ? this.templateEngineService.renderTemplate(template, this.buildHeaderTemplateContext())
      : '';
  });

  readonly headerTemplateCss = computed<string>(() => {
    const template = this.normalizedHeaderTemplate();
    return template
      ? this.templateEngineService.resolveTemplateCss(template, this.templateScopeSelector)
      : '';
  });

  readonly headerStyleKey = computed<string>(
    () =>
      `dynamic-panel:${String(this.model()?.name ?? '').trim() || this.templateScopeId}:header-template-css`,
  );

  async onHeaderTemplateClick(event: MouseEvent): Promise<void> {
    await this.templateEngineService.handleTemplateClickEvent(
      event,
      this.buildHeaderTemplateContext(),
      this.model(),
    );
  }

  private buildHeaderTemplateContext(): Record<string, unknown> {
    const model = this.model();
    const rows = Array.isArray(this.data()) ? this.data() : [];
    const value = model?.value ?? rows;
    const context = {
      ...(this.dataService.getData() ?? {}),
      value,
      item: {},
      rows,
      items: rows,
      count: rows.length,
      element: model,
      panel: model,
      label: model?.label ?? '',
      description: model?.description ?? '',
      canAddRows: this.canAddRows(),
      canDeleteRows: this.canDeleteRows(),
    } as Record<string, unknown>;
    const elementName = String(model?.name ?? '').trim();
    if (elementName) {
      context[elementName] = value;
    }
    const fieldMap = (model as Record<string, unknown> | undefined)?.['headerTemplateFieldMap'];
    return this.templateEngineService.applyTemplateFieldMap(
      context,
      fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
        ? (fieldMap as Record<string, unknown>)
        : null,
    );
  }

  private structureService = inject(StructureService);

  private dataService = inject(DataService);

  private modelService = inject(ModelService);

  private rendererService = inject(RendererService);

  private readonly previewRendererService = inject(PreviewRendererService);

  /** Rows are created after the preview loaded its data sources; see `loadDataSourceFor`. */
  private loadRowDataSource(rowElement: ElementBaseModel): void {
    if (!StateService.isEditor()) {
      this.previewRendererService.loadDataSourceFor(rowElement);
    }
  }

  private elementFocusService = inject(ElementFocusService);

  private expressionService = inject(ExpressionService);

  private validatorService = inject(ValidatorService);

  eventService = inject(EventService);

  private cdr = inject(ChangeDetectorRef);

  private confirmDialogService = inject(ConfirmDialogService);

  private uiTranslationService = inject(UiTranslationService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  constructor(private dragAndDropService: DragAndDropService) {
    // The panel row that holds this panel can rebuild its models (a sync that briefly
    // saw fewer entries, a refresh after a property change) and hand this component a new
    // model object. Its rows were only synced on init and on a change of its own data, so
    // the new model never got its row models: nothing computed the rows' expressions any
    // more and Submit sent their old values (a nested table's `message` still said
    // "Bob / ALPHA" after Carol and BETA were typed). Sync again whenever the model changes.
    effect(() => {
      const model = this.model();
      untracked(() => {
        if (this.syncedModel && model !== this.syncedModel) {
          this.loadPanelData();
        }
      });
    });
    this.structureService.onElementChanging.add(this.onStructureElementChangingHandler);
    this.dataService.onDataMutated.add(this.onDataMutatedHandler);
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
    this.dataService.onValueChanged.add(this.onAnyValueChangedHandler);
  }

  ngOnInit(): void {
    this.dropOverlay.set(this.dragAutoScrollService.isDragging());
    this.dataSourceLoaded.set(this.resolveInitialDataSourceLoadedState());
    this.onDataSourceLoadedHandler = () => {
      this.markDataSourceLoaded();
      this.loadPanelData();
    };
    this.model()['afterDataSourceLoad']?.add(this.onDataSourceLoadedHandler);
    this.loadPanelData();
    this.isEditor.set(StateService.isEditor());
    this.onElementFocusHandler = (event) => {
      this.focusedElementName.set(this.resolveFocusKey(event?.payload));
    };

    this.eventService.onElementFocus.add(this.onElementFocusHandler);
  }

  ngOnDestroy(): void {
    if (this.cellReloadTimer !== null) {
      clearTimeout(this.cellReloadTimer);
      this.cellReloadTimer = null;
    }
    this.structureService.onElementChanging.remove(this.onStructureElementChangingHandler);
    this.dataService.onDataMutated.remove(this.onDataMutatedHandler);
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
    this.dataService.onValueChanged.remove(this.onAnyValueChangedHandler);
    if (this.onDataSourceLoadedHandler) {
      this.model()['afterDataSourceLoad']?.remove(this.onDataSourceLoadedHandler);
      this.onDataSourceLoadedHandler = null;
    }

    if (this.onElementFocusHandler) {
      this.eventService.onElementFocus.remove(this.onElementFocusHandler);

      this.onElementFocusHandler = null;
    }
  }

  onFocus(name: string): void {
    if (!this.isEditor()) return;

    this.elementFocusService.setFocus(this.model());

    this.focusedElementName.set(this.resolveFocusKey(this.model()));
  }

  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = this.model().name;
  }

  onDragLeav(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    if (!this.isEditor() && this.isInteractionLocked()) {
      return;
    }

    // An empty container starts from no rows: a placeholder row here would stay behind
    // without columns once the dropped row lands above it.
    this.column().rows = [];

    event.preventDefault();

    this.dragAndDropService.onRowDrop(event, this.model(), 0, this.column().rows, 'top');

    this.hoveredElementName = null;
  }

  /** An objectPanel: the template is rendered once and its values form one object. */
  isObjectMode(): boolean {
    return isSingleObjectContainerType(this.model()?.type);
  }

  /** Where row `rowIndex` lives: `items[2]`, or the panel's own path in object mode. */
  private rowPath(arrayPath: string, rowIndex: number): string {
    return templateRowPath(arrayPath, rowIndex, this.model()?.type);
  }

  /** The model whose rows were synced last; see the constructor. */
  private syncedModel: unknown = null;

  loadPanelData(): void {
    this.syncedModel = this.model();
    if (this.isObjectMode()) {
      this.loadObjectData();
      return;
    }
    const arrayPath = this.model().dataPath;
    const template = this.model().template;
    const hasTemplate = template && typeof template === 'object';
    const syncRows = (rows: Record<string, unknown>[]) => {
      if (hasTemplate) {
        this.syncRowModels(rows);
      }
    };

    if (this.recursiveData()) {
      const rows = Array.isArray(this.recursiveData()) ? this.recursiveData() : [];
      if (this.hasDataSource() && !this.dataSourceLoaded()) {
        this.markDataSourceLoaded();
      }
      this.model().value = rows;
      this.data.set(rows);
      syncRows(rows);
      return;
    }

    const pathData = this.dataService.getValue(arrayPath) as Record<string, unknown>[];
    if (Array.isArray(pathData)) {
      if (this.hasDataSource() && !this.dataSourceLoaded()) {
        this.markDataSourceLoaded();
      }
      this.model().value = pathData;
      this.data.set(pathData);
      syncRows(pathData);
      return;
    }

    const valueData = this.model().value as Record<string, unknown>[] | undefined;
    const rows = Array.isArray(valueData) ? valueData : [];
    if (
      this.hasDataSource() &&
      !this.dataSourceLoaded() &&
      (Array.isArray(valueData) || StateService.isEditor())
    ) {
      this.markDataSourceLoaded();
    }
    this.model().value = rows;
    this.data.set(rows);
    syncRows(rows);
  }

  /** Object mode: exactly one row, the object at the panel's path (created empty when missing). */
  private loadObjectData(): void {
    const objectPath = this.model().dataPath;
    const fromData = objectPath ? this.dataService.getValue(objectPath) : undefined;
    const fromValue = this.model().value;
    const pick = (candidate: unknown): Record<string, unknown> | null =>
      candidate && typeof candidate === 'object' && !Array.isArray(candidate)
        ? (candidate as Record<string, unknown>)
        : null;
    const record = pick(fromData) ?? pick(fromValue) ?? {};
    if (this.hasDataSource() && !this.dataSourceLoaded()) {
      this.markDataSourceLoaded();
    }
    this.model().value = record;
    this.data.set([record]);
    if (this.model().template && typeof this.model().template === 'object') {
      this.syncRowModels([record]);
    }
  }

  async deleteRow(rowIndex: number): Promise<void> {
    if (this.isInteractionLocked() || !this.canDeleteRow(this.data()[rowIndex], rowIndex)) {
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

    if (!Array.isArray(data)) return;

    const removedRow = (data[rowIndex] ?? null) as Record<string, unknown> | null;

    data.splice(rowIndex, 1);

    this.updatePathsAfterDelete(arrayPath, rowIndex);

    this.dataService.setValue(arrayPath, data).then(() => {
      this.loadPanelData();

      this.rendererService.applyDependencies();

      this.rendererService.applyExpressions();

      this.validatorService.evaluateAllValidators();

      this.ngxViewBuilderApiService.notifyDynamicPanelItemRemoved({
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

  onDelete(): void {
    if (this.isInteractionLocked()) {
      return;
    }

    this.structureService.removeFromElement(this.model().name);

    this.structureService.removeFromPage(this.model().name);

    this.eventService.onDrop.fire({ payload: null });
  }

  /** The row a person just added, for its entrance; see createRecentIndexMarker. */
  readonly addedRow = createRecentIndexMarker();

  addRow(): void {
    if (this.isInteractionLocked() || !this.canAddRows()) {
      return;
    }

    const newObject: Record<string, unknown> = {};

    const template = this.model().template;

    this.createDefaultObject(template, newObject);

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

      this.loadPanelData();

      this.rendererService.applyDependencies();

      this.rendererService.applyExpressions();

      this.validatorService.evaluateAllValidators();

      this.ngxViewBuilderApiService.notifyDynamicPanelItemAdded({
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

  private createDefaultObject(
    template: Record<string, ElementBaseModel>,

    target: Record<string, unknown>,
  ): void {
    Object.keys(template).forEach((key) => {
      const element = template[key];

      if (isTemplateContainerType(element.type) || element.type === 'dynamicTable') {
        target[element.name] = isSingleObjectContainerType(element.type) ? {} : [];

        return;
      }

      target[element.name] = this.hasMeaningfulValue(element.defaultValue)
        ? element.defaultValue
        : undefined;
    });
  }

  private createNewModels(data: Record<string, unknown>[]): void {
    const lastIndex = data.length - 1;

    const arrayPath = this.model().dataPath;

    const template = this.model().template;

    this.createModelsRecursive(template, arrayPath, lastIndex, this.model().schemaPath);
  }

  private createModelsRecursive(
    template: Record<string, ElementBaseModel>,

    arrayPath: string,

    rowIndex: number,

    baseSchemaPath: string,
  ): void {
    Object.keys(template).forEach((key) => {
      const element = template[key];

      const dataPath = `${this.rowPath(arrayPath, rowIndex)}.${element.name}`;

      const schemaPath = `${baseSchemaPath}.template.${key}`;

      const rowElement = this.modelService.createModel(element.type, {
        ...element,

        dataPath,

        schemaPath,

        dependsOn: [],

        index: rowIndex,

        parentElement: this.model(),

        isTemplateElement: true,

        templateElementParentDataPath: this.model().dataPath,

        value:
          isSingleObjectContainerType(element.type)
            ? {}
            : element.type === 'dynamicPanel' || element.type === 'dynamicTable'
              ? []
              : this.hasMeaningfulValue(element.defaultValue)
              ? element.defaultValue
              : undefined,
      });

      this.structureService.flatModelMap[dataPath] = rowElement;

      this.applyParentInteractionStateToTemplateModel(rowElement);

      this.rendererService.applyElementDependencies(rowElement);

      this.expressionService.evaluateStartingElement(rowElement);
      this.loadRowDataSource(rowElement);
    });
  }

  private syncRowModels(rows: Record<string, unknown>[]): void {
    const arrayPath = String(this.model()?.dataPath ?? '').trim();

    const template = this.model().template;

    if (!arrayPath || !template || typeof template !== 'object') {
      return;
    }

    const templateEntries = Object.entries(template);

    const existingIndexes = this.collectExistingRowIndexes(arrayPath);

    existingIndexes.forEach((rowIndex) => {
      if (rowIndex < rows.length) {
        return;
      }

      this.removeFlatMapBranch(`${arrayPath}[${rowIndex}]`);
    });

    rows.forEach((row, rowIndex) => {
      const allowedElementNames = new Set<string>();

      templateEntries.forEach(([templateKey, templateElement], templateIndex) => {
        const elementName = String(templateElement?.name ?? templateKey).trim();

        if (!elementName) {
          return;
        }

        allowedElementNames.add(elementName);

        const dataPath = `${this.rowPath(arrayPath, rowIndex)}.${elementName}`;

        const schemaPath = `${this.model().schemaPath}.template.${templateKey}`;

        const rawValue = this.resolveTemplateValue(
          row,

          elementName,

          templateKey,

          templateElement,

          templateIndex,
        );

        const nextValue = isSingleObjectContainerType(templateElement.type)
          ? rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
            ? rawValue
            : {}
          : templateElement.type === 'dynamicPanel' || templateElement.type === 'dynamicTable'
            ? Array.isArray(rawValue)
              ? rawValue
              : []
            : rawValue;

        const existingModel = this.structureService.flatModelMap[dataPath] as
          | ElementBaseModel
          | undefined;

        if (
          existingModel &&
          String(existingModel.type ?? '').trim() === String(templateElement.type ?? '').trim()
        ) {
          existingModel.value = nextValue;

          existingModel.index = rowIndex;

          existingModel.parentElement = this.model();

          existingModel.dataPath = dataPath;

          existingModel.schemaPath = schemaPath;

          existingModel.isTemplateElement = true;

          existingModel.templateElementParentDataPath = this.model().dataPath;

          this.syncTemplateOverridableFlags(existingModel, templateElement);

          this.applyParentInteractionStateToTemplateModel(existingModel);

          applyDynamicPanelRowNumberingContext(existingModel, this.model(), rowIndex, rows.length);

          return;
        }

        const rowElement = this.modelService.createModel(templateElement.type, {
          ...templateElement,

          dataPath,

          schemaPath,

          dependsOn: [],

          index: rowIndex,

          parentElement: this.model(),

          isTemplateElement: true,

          templateElementParentDataPath: this.model().dataPath,

          value: nextValue,
        });

        this.structureService.flatModelMap[dataPath] = rowElement;

        this.applyParentInteractionStateToTemplateModel(rowElement);

        applyDynamicPanelRowNumberingContext(rowElement, this.model(), rowIndex, rows.length);

        this.rendererService.applyElementDependencies(rowElement);

        this.expressionService.evaluateStartingElement(rowElement);
        this.loadRowDataSource(rowElement);
      });

      this.removeStaleRowTemplateModels(arrayPath, rowIndex, allowedElementNames);
    });
  }

  private resolveTemplateValue(
    row: Record<string, unknown>,

    elementName: string,

    templateKey: string,

    templateElement: ElementBaseModel,

    templateIndex: number,
  ): unknown {
    const rowRecord = (row ?? {}) as Record<string, unknown>;

    if (Object.prototype.hasOwnProperty.call(rowRecord, elementName)) {
      return rowRecord[elementName];
    }

    if (templateKey && Object.prototype.hasOwnProperty.call(rowRecord, templateKey)) {
      return rowRecord[templateKey];
    }

    const templateLabel = String(templateElement?.label ?? '').trim();

    if (templateLabel && Object.prototype.hasOwnProperty.call(rowRecord, templateLabel)) {
      return rowRecord[templateLabel];
    }

    if (Array.isArray(row as unknown)) {
      return (row as unknown as unknown[])[templateIndex];
    }

    const rowEntries = Object.entries(rowRecord);

    if (templateIndex < 0 || templateIndex >= rowEntries.length) {
      return undefined;
    }

    return rowEntries[templateIndex][1];
  }

  private reapplyRowsInteractionState(): void {
    const arrayPath = String(this.model()?.dataPath ?? '').trim();
    const template = this.model()?.template;
    if (!arrayPath || !template || typeof template !== 'object') {
      return;
    }
    const templateEntries = Object.entries(template);
    const rowIndexes = this.collectExistingRowIndexes(arrayPath);
    rowIndexes.forEach((rowIndex) => {
      templateEntries.forEach(([templateKey, templateElement]) => {
        const elementName = String(templateElement?.name ?? templateKey).trim();
        if (!elementName) {
          return;
        }
        const dataPath = `${this.rowPath(arrayPath, rowIndex)}.${elementName}`;
        const existingModel = this.structureService.flatModelMap[dataPath] as
          | ElementBaseModel
          | undefined;
        if (existingModel) {
          this.syncTemplateOverridableFlags(existingModel, templateElement);
          this.applyParentInteractionStateToTemplateModel(existingModel);
        }
      });
    });
  }

  private syncTemplateOverridableFlags(
    rowElement: ElementBaseModel,
    templateElement: ElementBaseModel,
  ): void {
    // The template definition (inheritParentState/ignoreParentState) can change after row
    // instances already exist (e.g. the builder user toggles it later) - re-copy it onto the
    // reused instance so resolveInheritParentState() reflects the current template, not
    // whatever value happened to be captured when the row was first created.
    if (templateElement?.['inheritParentState'] !== undefined) {
      rowElement['inheritParentState'] = templateElement['inheritParentState'];
    } else {
      delete rowElement['inheritParentState'];
    }
    if (templateElement?.['ignoreParentState'] !== undefined) {
      rowElement['ignoreParentState'] = templateElement['ignoreParentState'];
    } else {
      delete rowElement['ignoreParentState'];
    }
  }

  private applyParentInteractionStateToTemplateModel(rowElement: ElementBaseModel): void {
    if (!rowElement) {
      return;
    }

    // Walk the parentElement chain directly instead of trusting the parent's already-cascaded
    // `.disabled`/`.readOnly` - that field is only correct if the parent's own cascade already
    // ran first, which isn't guaranteed for deeper nesting (grandparent -> parent -> this row).
    const inherited = resolveInheritedParentLockState(rowElement);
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

    // Cascading the state directly mutates the row model without going through
    // ExpressionService, so OnPush leaf components (and any nested dynamic panel
    // managing its own rows) would never learn about the change and stay stale
    // until an unrelated event happened to mark them dirty. Notify explicitly.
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
    if (this.isObjectMode()) {
      const prefix = `${arrayPath}.`;
      return Object.keys(this.structureService.flatModelMap).some((path) => path.startsWith(prefix)) ? [0] : [];
    }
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

  private removeStaleRowTemplateModels(
    arrayPath: string,

    rowIndex: number,

    allowedElementNames: Set<string>,
  ): void {
    const rowPrefix = `${this.rowPath(arrayPath, rowIndex)}.`;

    Object.keys(this.structureService.flatModelMap).forEach((path) => {
      if (!path.startsWith(rowPrefix)) {
        return;
      }

      const remainder = path.slice(rowPrefix.length);

      const firstSegment = remainder.match(/^([^[.\]]+)/)?.[1] ?? '';

      if (!firstSegment || allowedElementNames.has(firstSegment)) {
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

  getElement(name: string): ElementBaseModel {
    const normalizedName = String(name ?? '').trim();

    if (!normalizedName) {
      return null;
    }

    const templateElement = this.model()?.template?.[normalizedName];

    if (templateElement) {
      return templateElement;
    }

    const nestedTemplateElement = this.findTemplateElementDeep(
      this.model()?.template as Record<string, ElementBaseModel>,

      normalizedName,
    );

    if (nestedTemplateElement) {
      return nestedTemplateElement;
    }

    return this.structureService.getElement(normalizedName) ?? null;
  }

  getElementModel(rowIndex: number, elementRef: string): ElementBaseModel | null {
    const arrayPath = this.model().dataPath;

    const element = this.getElement(elementRef);

    if (!element) return null;

    const dataPath = `${this.rowPath(arrayPath, rowIndex)}.${element.name}`;

    return this.structureService.flatModelMap[dataPath] || null;
  }

  private findTemplateElementDeep(
    template: Record<string, ElementBaseModel> | null | undefined,

    elementName: string,
  ): ElementBaseModel | null {
    if (!template || typeof template !== 'object' || !elementName) {
      return null;
    }

    if (template[elementName]) {
      return template[elementName];
    }

    for (const entry of Object.values(template)) {
      const nestedTemplate =
        entry?.template && typeof entry.template === 'object'
          ? (entry.template as Record<string, ElementBaseModel>)
          : null;

      if (!nestedTemplate) {
        continue;
      }

      const found = this.findTemplateElementDeep(nestedTemplate, elementName);

      if (found) {
        return found;
      }
    }

    return null;
  }

  private updatePathsAfterDelete(arrayPath: string, deletedIndex: number): void {
    const flatMap = this.structureService.flatModelMap;

    const prefix = `${arrayPath}[`;

    const entriesToMove: {
      oldPath: string;

      newPath: string;

      model: ElementBaseModel;
    }[] = [];

    for (const oldPath in flatMap) {
      if (!oldPath.startsWith(prefix)) continue;

      const model = flatMap[oldPath];

      const indexMatch = oldPath.match(new RegExp(`^${this.escapeRegex(arrayPath)}\\[(\\d+)\\]`));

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

          const depIndexMatch = dep.match(
            new RegExp(`(${this.escapeRegex(arrayPath)}\\[)(\\d+)(\\])`),
          );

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

            const newDep = dep.replace(`${arrayPath}[${depIndex}]`, `${arrayPath}[${newDepIndex}]`);

            uniqueDeps.add(newDep);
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

  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  panelStyle(): Record<string, string | null> {
    const borderWidth = this.normalizeCssSize(this.model()?.['panelBorderWidth']);
    const borderColor = this.normalizeCssColor(this.model()?.['panelBorderColor']);
    const basePadding = this.normalizeCssSize(this.model()?.['panelPadding']);
    const mobilePadding = this.normalizeCssSize(this.model()?.['mobilePadding']);
    const useMobileOverride = this.isMobileView() || this.isRealMobileViewport();
    return {
      width: '100%',
      padding: useMobileOverride ? mobilePadding || basePadding : basePadding,
      'border-radius': this.normalizeCssSize(this.model()?.['panelRadius']),
      'box-shadow': this.normalizeCssShadow(this.model()?.['panelShadow']),
      'background-color': this.normalizeCssColor(this.model()?.['panelBackgroundColor']),

      'border-width': borderWidth,

      'border-style': borderWidth ? 'solid' : null,

      'border-color': borderColor,
    };
  }

  bodyStyle(): Record<string, string | null> {
    return {
      'justify-content': this.normalizeJustify(this.model()?.['contentJustify']),

      'align-items': this.normalizeAlign(this.model()?.['contentAlign']),

      gap: this.normalizeCssSize(this.model()?.['contentGap']),
    };
  }

  previewRowStyle(parentElement?: ElementBaseModel | null): Record<string, string | null> {
    const source = parentElement ?? this.model();

    const display = this.normalizeContentDisplay(source?.['contentDisplay']);

    const useGrid = display === 'grid';

    return {
      display,

      'flex-direction': useGrid ? null : this.normalizeFlexDirection(source?.['flexDirection']),

      'flex-wrap': useGrid ? null : 'wrap',

      'justify-content': this.normalizeJustify(source?.['contentJustify']),

      'align-items': this.normalizeAlign(source?.['contentAlign']),

      gap: this.normalizeCssSize(source?.['contentGap']),

      // When the container carries its own contentGap it owns the spacing between rows, so the default gap is not needed.
      'margin-top': this.normalizeCssSize(source?.['contentGap']) ? '0px' : null,

      'grid-template-columns': useGrid
        ? this.normalizeCssTemplate(source?.['gridTemplateColumns'])
        : null,

      'grid-auto-rows': useGrid ? this.normalizeCssTemplate(source?.['gridAutoRows']) : null,
    };
  }

  resolvePreviewColumnStyle(element: ElementBaseModel): Record<string, string | null> {
    return buildResponsiveColumnStyle({
      width: element?.width,
      tabletWidth: element?.['tabletWidth'],
      mobileWidth: element?.['mobileWidth'],
      fitContent: Boolean(element?.fitContent),
      isTablet: !this.isMobileView() && this.isRealTabletViewport(),
      isMobile: this.isMobileView() || this.isRealMobileViewport(),
    });
  }

  private normalizeCssColor(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeCssShadow(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeJustify(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeAlign(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeContentDisplay(value: unknown): 'flex' | 'grid' {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    return normalized === 'grid' ? 'grid' : 'flex';
  }

  private normalizeFlexDirection(value: unknown): 'row' | 'column' {
    const normalized = String(value ?? '')
      .trim()

      .toLowerCase();

    return normalized === 'column' ? 'column' : 'row';
  }

  private normalizeCssTemplate(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    return normalized || null;
  }

  private normalizeCssSize(value: unknown): string | null {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return null;
    }

    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }

    return normalized;
  }

  private reloadIfPanelPathChanged(changedDataPath: unknown): void {
    const panelDataPath = String(this.model()?.dataPath ?? '').trim();

    if (!panelDataPath) {
      return;
    }

    const changedPath = String(changedDataPath ?? '').trim();

    if (!changedPath) {
      return;
    }

    if (changedPath !== panelDataPath && !changedPath.startsWith(`${panelDataPath}[`)) {
      return;
    }

    // A value inside a row that is already rendered does not add or remove rows. An
    // expression cascade writes one such cell per row, and resyncing every row on each
    // of those writes cost seconds on a panel with a hundred rows, so these wait for
    // the burst to end and resync once.
    if (
      rowIndexOfCellPath(changedPath, panelDataPath) !== null &&
      this.structureService.flatModelMap?.[changedPath]
    ) {
      this.scheduleCellReload();
      return;
    }

    this.loadPanelData();
  }

  private cellReloadTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleCellReload(): void {
    if (this.cellReloadTimer !== null) {
      return;
    }
    this.cellReloadTimer = setTimeout(() => {
      this.cellReloadTimer = null;
      this.loadPanelData();
    }, 0);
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

    return this.data().length >= maxRows;
  }

  canAddRows(): boolean {
    if (this.isInteractionLocked() || this.isObjectMode()) {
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
    return !this.isObjectMode() && !Boolean((this.model() as Record<string, unknown>)['disallowAddRows']);
  }

  canDeleteRows(): boolean {
    if (this.isInteractionLocked() || this.isObjectMode()) {
      return false;
    }

    return !Boolean((this.model() as Record<string, unknown>)['disallowDeleteRows']);
  }

  /** Whether this row shows its delete button: `disallowDeleteRowsIf` is judged per row. */
  canDeleteRow(row: Record<string, unknown> | null | undefined, rowIndex: number): boolean {
    if (!this.canDeleteRows()) {
      return false;
    }

    return !evaluateRowCondition(
      this.expressionService,
      readRowCondition(this.model(), 'disallowDeleteRowsIf'),
      rowConditionContext(this.dataService.getData(), this.data(), row ?? {}, rowIndex),
    );
  }

  /** `disallowAddRowsIf`: while it holds, the Add button is disabled. */
  private isAddRowBlockedByLogic(): boolean {
    return evaluateRowCondition(
      this.expressionService,
      readRowCondition(this.model(), 'disallowAddRowsIf'),
      rowConditionContext(this.dataService.getData(), this.data()),
    );
  }

  resolveAddRowButtonText(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['addRowButtonText'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicPanel.addRow', 'Add');
  }

  resolveRemoveRowButtonText(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['removeRowButtonText'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicPanel.deleteRow', 'Delete');
  }

  // ---------------------------------------------------------------------------
  // Row filter. Opt-in: nothing here runs unless the panel has `itemsFilter` or
  // `showQuickSearch`. A filtered-out row is only not drawn; its data, its index and
  // the data paths of its elements stay exactly as they were.
  // ---------------------------------------------------------------------------

  readonly quickSearchText = signal('');

  private readonly filterVersion = signal(0);

  showQuickSearch(): boolean {
    return !this.isEditor() && Boolean((this.model() as DynamicPanelModel).showQuickSearch);
  }

  resolveQuickSearchPlaceholder(): string {
    const configured = String((this.model() as DynamicPanelModel).quickSearchPlaceholder ?? '').trim();
    return configured || this.uiTranslationService.translate('dynamicPanel.quickSearch', 'Search');
  }

  onQuickSearchInput(value: string): void {
    this.quickSearchText.set(String(value ?? ''));
  }

  /** One flag per row in `data()`, or null when no filter applies and every row shows. */
  readonly rowShownFlags = computed<boolean[] | null>(() => {
    this.filterVersion();
    const rows = this.data();
    const condition = this.resolveItemsFilter();
    const search = this.showQuickSearch() ? foldSearchText(this.quickSearchText()) : '';
    if ((!condition && !search) || this.isEditor()) {
      return null;
    }
    const viewData = untracked(() => this.dataService.getData()) ?? {};
    return rows.map(
      (row, index) =>
        (!condition || this.rowPassesFilter(condition, row, index, viewData)) &&
        (!search || rowContainsText(row, search)),
    );
  });

  readonly shownRowCount = computed(() => {
    const flags = this.rowShownFlags();
    return flags ? flags.filter(Boolean).length : this.data().length;
  });

  isRowShown(rowIndex: number): boolean {
    const flags = this.rowShownFlags();
    return !flags || flags[rowIndex] !== false;
  }

  resolveNoMatchesMessage(): string {
    const configured = String((this.model() as DynamicPanelModel).noMatchesMessage ?? '').trim();
    return configured || this.uiTranslationService.translate('dynamicPanel.noMatches', 'No matching items');
  }

  private hasRowFilter(): boolean {
    return Boolean(this.resolveItemsFilter()) || this.showQuickSearch();
  }

  private resolveItemsFilter(): string {
    // `{search}` and `search` mean the same in a condition, as in every other *If property.
    return String((this.model() as DynamicPanelModel).itemsFilter ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())
      .trim();
  }

  private rowPassesFilter(
    condition: string,
    row: Record<string, unknown>,
    index: number,
    viewData: Record<string, unknown>,
  ): boolean {
    // The row sits on top of the view's data, so `row.stage`, `index` and any view field
    // (a search box elsewhere on the page) all resolve, without copying the data per row.
    const context = Object.assign(Object.create(viewData) as Record<string, unknown>, {
      row,
      item: row,
      index,
    });
    try {
      return Boolean(this.expressionService.runPropertyConditionSync(context, condition));
    } catch {
      return true;
    }
  }

  resolveEmptyMessage(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['emptyMessage'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicPanel.empty', 'Panel is empty, add a row');
  }

  private async ensureDeleteConfirmed(): Promise<boolean> {
    if (!Boolean((this.model() as Record<string, unknown>)['confirmRowDeletion'])) {
      return true;
    }

    return this.confirmDialogService.open({
      title: this.resolveDeleteConfirmText(
        'confirmDeleteTitle',

        this.uiTranslationService.translate('dynamicPanel.deleteTitle', 'Delete row'),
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

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isMobileViewportWidth();
  }

  private isRealTabletViewport(): boolean {
    if (this.isRealMobileViewport()) {
      return false;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isTabletViewportWidth();
  }
}

/** Lower case without accents, so `zalgiris` finds `Žalgiris`. */
function foldSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Whether any text or number in the row, two levels deep, contains the search. */
function rowContainsText(row: unknown, foldedSearch: string, depth = 0): boolean {
  if (row === null || row === undefined) {
    return false;
  }
  if (typeof row === 'string' || typeof row === 'number') {
    return foldSearchText(row).includes(foldedSearch);
  }
  if (depth > 2 || typeof row !== 'object') {
    return false;
  }
  const values = Array.isArray(row)
    ? row
    : Object.entries(row as Record<string, unknown>)
        .filter(([key]) => !key.startsWith('__'))
        .map(([, value]) => value);
  return values.some((value) => rowContainsText(value, foldedSearch, depth + 1));
}
