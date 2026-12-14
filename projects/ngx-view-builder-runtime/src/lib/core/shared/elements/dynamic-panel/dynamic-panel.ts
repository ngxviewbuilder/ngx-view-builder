import { createRecentIndexMarker } from '../../utils/recent-index-marker';
import {
  Component,
  computed,
  forwardRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  Type,
  ChangeDetectionStrategy,
  effect,
  untracked,
} from '@angular/core';
import { JsonPipe, NgComponentOutlet, NgStyle, NgTemplateOutlet } from '@angular/common';

import { ElementContentBox } from '../../components/column/column';

import { ElementContentRow } from '../../components/row/row';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { ElementFocusService } from '../../services/element-focus.service';

import { ModelService } from '../../services/model.service';

import { ElementActionButton } from '../../components/element-action-button/element-action-button';

import { ElementTypesEnum } from '../../enums/element-types.enum';

import { ColumnModel } from '../../models/structure/column.model';

import { ElementBaseModel } from '../../models/structure/element-base.model';


import { ComponentRegistryService } from '../../registries/component-registry.service';
import { DataService } from '../../services/data.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';
import { hasRenderableRows } from '../../utils/has-renderable-rows';

import { RendererService } from '../../services/renderer.service';
import { PreviewRendererService } from '../../services/preview-renderer.service';

import { ConfirmDialogService } from '../../services/confirm-dialog.service';

import { StateService } from '../../services/state.service';

import { StructureService } from '../../services/structure.service';

import { UiTranslationService } from '../../services/ui-translation.service';

import { NgxViewBuilderApiService } from '../../services/ngx-view-builder-api.service';

import { ValidatorService } from '../../services/validator.service';

import { PanelElement } from '../panel-element/panel-element';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { applyDynamicPanelRowNumberingContext } from '../../utils/runtime-numbering-context';

import { EmptyBlockElement } from '../empty-block-element/empty-block-element';

import { TabsElement } from '../tabs-element/tabs-element';

import { DialogElement } from '../dialog-element/dialog-element';

import { ProgressFlowElement } from '../progress-flow-element/progress-flow-element';
import { SplitterElement } from '../splitter-element/splitter-element';
import { NvbIcon } from '../../components/nvb-icon/nvb-icon';
import { buildFocusKey } from '../../utils/focus-key';
import { buildResponsiveColumnStyle } from '../../utils/responsive-width';
import { TemplateEngineService } from '../../services/template-engine.service';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';
import {
  isMobileViewport as isMobileViewportWidth,
  isTabletViewport as isTabletViewportWidth,
} from '../../utils/viewport-breakpoints';

import { createElementTestId } from '../../utils/element-test-id';
import {
  isSingleObjectContainerType,
  isTemplateContainerType,
  rowIndexOfCellPath,
  templateRowPath,
} from '../../utils/template-container';
import { evaluateRowCondition, readRowCondition, rowConditionContext } from '../../utils/row-conditions';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'dynamic-panel',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbTemplateHtmlPipe, 
    NgTemplateOutlet,

    NgComponentOutlet,

    NgStyle,

    ElementContentBox,

    ElementContentRow,

    PanelElement,

    EmptyBlockElement,

    TabsElement,

    ProgressFlowElement,

    SplitterElement,

    DialogElement,

    forwardRef(() => DynamicPanel),
    JsonPipe,

    ElementActionButton,

    UiTranslatePipe,

    DynamicTextPipe,

    NvbIcon,

    NvbStyleOutlet,
  ],

  templateUrl: './dynamic-panel.html',

  styleUrl: './dynamic-panel.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class DynamicPanel implements OnInit, OnDestroy {
  readonly templateScopeId = `nvb-dynamic-panel-header-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly templateScopeSelector = `[data-nvb-template-scope="${this.templateScopeId}"]`;

  model = input.required<ElementBaseModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-dynamic-panel', 'dynamic-panel');

  column = input<ColumnModel>();

  private dragAutoScrollService = inject(DragAutoScrollService);

  recursiveData = input<Record<string, unknown>[] | null>(null);

  isMobileView = input<boolean>(false);

  builderLayerDepth = input<number>(1);

  data = signal<Record<string, unknown>[]>([]);

  dataSourceLoaded = signal<boolean>(true);

  isEditor = signal<boolean>(false);

  dropOverlay = signal<boolean>(false);

  focusedElementName = signal<string>(null);

  private renderVersion = signal<number>(0);

  hoveredElementName: string = null;

  private onDataSourceLoadedHandler: (() => void) | null = null;

  private onElementFocusHandler: ((event: any) => void) | null = null;

  private onElementChangingHandler: ((event: any) => void) | null = null;

  private onDataMutatedHandler: ((event: any) => void) | null = null;

  private onDragStartHandler: (() => void) | null = null;

  private onDragEndHandler: (() => void) | null = null;

  private onDropHandler: (() => void) | null = null;

  private readonly valueChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  private readonly propertyChangedHandler = (): void => {
    this.bumpRenderVersion();
  };

  private structureService = inject(StructureService);

  private componentRegistryService = inject(ComponentRegistryService);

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

  private templateEngineService = inject(TemplateEngineService);

  private elementFocusService = inject(ElementFocusService);

  private expressionService = inject(ExpressionService);

  private validatorService = inject(ValidatorService);

  eventService = inject(EventService);

  private confirmDialogService = inject(ConfirmDialogService);

  private uiTranslationService = inject(UiTranslationService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  readonly normalizedHeaderTemplate = computed<string | null>(() => {
    this.renderVersion();
    return this.normalizeTemplate(
      this.templateEngineService.resolveTemplateContentByName(
        this.resolveHeaderTemplateName(),
        this.resolveHeaderTemplateMarkupFallback(),
      ),
    );
  });

  readonly hasHeaderContent = computed<boolean>(() => {
    if (Boolean((this.model() as Record<string, unknown>)['hideHeader'])) {
      return false;
    }
    const label = String(this.model()?.label ?? '').trim();
    const description = String(this.model()?.description ?? '').trim();
    return label.length > 0 || description.length > 0 || this.normalizedHeaderTemplate() !== null;
  });

  readonly renderedHeaderTemplate = computed<{ html: string; cssText: string }>(() => {
    this.renderVersion();
    const template = this.normalizedHeaderTemplate();
    if (!template) {
      return {
        html: '',
        cssText: '',
      };
    }
    return this.templateEngineService.renderTemplateWithCss(
      template,
      this.buildHeaderTemplateRuntimeContext(),
    );
  });

  readonly headerTemplateHtml = computed<string>(() => this.renderedHeaderTemplate().html);

  readonly headerTemplateCss = computed<string>(() => {
    const template = this.normalizedHeaderTemplate();
    if (!template) {
      return '';
    }
    return this.templateEngineService.resolveTemplateCss(template, this.templateScopeSelector);
  });

  readonly styleOutletKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();
    return `dynamic-panel:${elementName || this.templateScopeId}:header-template-css`;
  });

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
    this.onElementChangingHandler = (event) => {
      if (event.sender?.parentElement && event.sender?.parentElement.name === this.model().name) {
        this.loadPanelData();
      }
    };
    this.structureService.onElementChanging.add(this.onElementChangingHandler);
    this.onDataMutatedHandler = (event) => {
      this.reloadIfPanelPathChanged(event?.dataPath);
      this.bumpRenderVersion();
    };
    this.dataService.onDataMutated.add(this.onDataMutatedHandler);
    this.onDragStartHandler = () => {
      this.dropOverlay.set(true);
    };
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.onDragEndHandler = () => {
      this.dropOverlay.set(false);
    };
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.onDropHandler = () => {
      this.dropOverlay.set(false);
      this.bumpRenderVersion();
    };
    this.eventService.onDrop.add(this.onDropHandler);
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
    this.dataService.onValueChanged.add(this.valueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);
    this.onElementFocusHandler = (event) => {
      this.focusedElementName.set(this.resolveFocusKey(event?.payload));
    };

    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.bumpRenderVersion();
  }

  ngOnDestroy(): void {
    if (this.cellReloadTimer !== null) {
      clearTimeout(this.cellReloadTimer);
      this.cellReloadTimer = null;
    }
    if (this.onDataSourceLoadedHandler) {
      this.model()['afterDataSourceLoad']?.remove(this.onDataSourceLoadedHandler);

      this.onDataSourceLoadedHandler = null;
    }

    if (this.onElementFocusHandler) {
      this.eventService.onElementFocus.remove(this.onElementFocusHandler);
      this.onElementFocusHandler = null;
    }
    if (this.onElementChangingHandler) {
      this.structureService.onElementChanging.remove(this.onElementChangingHandler);
      this.onElementChangingHandler = null;
    }
    if (this.onDataMutatedHandler) {
      this.dataService.onDataMutated.remove(this.onDataMutatedHandler);
      this.onDataMutatedHandler = null;
    }
    this.dataService.onValueChanged.remove(this.valueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);
    if (this.onDragStartHandler) {
      this.eventService.onDragStart.remove(this.onDragStartHandler);
      this.onDragStartHandler = null;
    }
    if (this.onDragEndHandler) {
      this.eventService.onDragEnd.remove(this.onDragEndHandler);
      this.onDragEndHandler = null;
    }
    if (this.onDropHandler) {
      this.eventService.onDrop.remove(this.onDropHandler);
      this.onDropHandler = null;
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
    event.stopPropagation();
    ElementContentBox.clearActiveDragOverlay();

    this.hoveredElementName = this.model().name;
  }

  onDragLeav(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();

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
    event.stopPropagation();

    this.dragAndDropService.onRowDrop(event, this.model(), 0, this.column().rows, 'top');

    this.hoveredElementName = null;
    this.bumpRenderVersion();
  }

  hasTemplateRows(): boolean {
    this.renderVersion();

    return hasRenderableRows(this.column()?.rows);
  }

  async onHeaderTemplateClick(event: MouseEvent): Promise<void> {
    await this.templateEngineService.handleTemplateClickEvent(
      event,
      this.buildHeaderTemplateRuntimeContext(),
      this.model(),
    );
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
    if (this.isObjectMode() && !this.isEditor()) {
      const objectPath = this.model().dataPath;
      const fromData = objectPath ? this.dataService.getValue(objectPath) : undefined;
      const pick = (candidate: unknown): Record<string, unknown> | null =>
        candidate && typeof candidate === 'object' && !Array.isArray(candidate)
          ? (candidate as Record<string, unknown>)
          : null;
      const record = pick(fromData) ?? pick(this.model().value) ?? {};
      if (this.hasDataSource() && !this.dataSourceLoaded()) {
        this.markDataSourceLoaded();
      }
      this.model().value = record;
      this.data.set([record]);
      if (this.model().template && typeof this.model().template === 'object') {
        this.syncRowModels([record]);
      }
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
      const normalizedRows = this.normalizePanelRows(rows, this.data());
      this.model().value = normalizedRows;
      this.data.set(normalizedRows);
      syncRows(normalizedRows);
      return;
    }
    const pathData = this.dataService.getValue(arrayPath) as Record<string, unknown>[];
    if (Array.isArray(pathData)) {
      if (this.hasDataSource() && !this.dataSourceLoaded()) {
        this.markDataSourceLoaded();
      }
      const normalizedRows = this.normalizePanelRows(pathData, this.data());
      this.model().value = normalizedRows;
      this.data.set(normalizedRows);
      syncRows(normalizedRows);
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
    const normalizedRows = this.normalizePanelRows(rows, this.data());
    this.model().value = normalizedRows;
    this.data.set(normalizedRows);
    syncRows(normalizedRows);
  }

  private normalizePanelRows(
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

    if (rowIndex < 0 || rowIndex >= data.length) return;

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
          element.type === 'dynamicPanel' || element.type === 'dynamicTable'
            ? []
            : this.hasMeaningfulValue(element.defaultValue)
              ? element.defaultValue
              : undefined,
      });

      this.structureService.flatModelMap[dataPath] = rowElement;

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
        const existingModel = this.structureService.flatModelMap[dataPath] as
          | ElementBaseModel
          | undefined;
        const rawValue = this.resolveTemplateValue(
          row,
          elementName,
          templateKey,
          templateElement,
          templateIndex,
        );
        const hasResolvedValue = this.hasResolvableTemplateValue(
          row,
          elementName,
          templateKey,
          templateElement,
          templateIndex,
        );
        const isNestedArrayElement =
          templateElement.type === 'dynamicPanel' || templateElement.type === 'dynamicTable';
        const nextValue = isSingleObjectContainerType(templateElement.type)
          ? rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
            ? rawValue
            : {}
          : isNestedArrayElement
          ? Array.isArray(rawValue)
            ? rawValue
            : !hasResolvedValue && Array.isArray(existingModel?.value)
              ? existingModel.value
              : []
          : rawValue;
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

  private hasResolvableTemplateValue(
    row: Record<string, unknown>,
    elementName: string,
    templateKey: string,
    templateElement: ElementBaseModel,
    templateIndex: number,
  ): boolean {
    const rowRecord = (row ?? {}) as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(rowRecord, elementName)) {
      return true;
    }
    if (templateKey && Object.prototype.hasOwnProperty.call(rowRecord, templateKey)) {
      return true;
    }
    const templateLabel = String(templateElement?.label ?? '').trim();
    if (templateLabel && Object.prototype.hasOwnProperty.call(rowRecord, templateLabel)) {
      return true;
    }
    if (Array.isArray(row as unknown)) {
      return templateIndex >= 0 && templateIndex < (row as unknown as unknown[]).length;
    }
    return false;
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

  getColumnElementTrackKey(column: { elementRef?: string } | null | undefined): string {
    const elementRef = String(column?.elementRef ?? '').trim();
    if (!elementRef) {
      return '';
    }
    const elementType = String(this.getElement(elementRef)?.type ?? '').trim();
    return `${elementRef}:${elementType}`;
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

  getElementComponent(type: ElementTypesEnum): Type<any> {
    return this.componentRegistryService.getElementComponent(type);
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
    const isGridLayout = this.isGridLayout();
    return {
      display: isGridLayout ? 'grid' : 'flex',
      'grid-template-columns': isGridLayout ? this.buildGridTemplateColumns() : null,
      'justify-content': this.normalizeJustify(this.model()?.['contentJustify']),
      'align-items': this.normalizeAlign(this.model()?.['contentAlign']),
      'align-content': isGridLayout ? 'start' : null,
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

  resolvePreviewColumnStyle(
    parentElement: ElementBaseModel | null | undefined,
    element: ElementBaseModel,
  ): Record<string, string | null> {
    const source = parentElement ?? this.model();
    const isVerticalFlexLayout =
      this.normalizeContentDisplay(source?.['contentDisplay']) === 'flex' &&
      this.normalizeFlexDirection(source?.['flexDirection']) === 'column';
    return buildResponsiveColumnStyle({
      width: element?.width,
      tabletWidth: element?.['tabletWidth'],
      mobileWidth: element?.['mobileWidth'],
      fitContent: Boolean(element?.fitContent),
      isTablet: !this.isMobileView() && this.isRealTabletViewport(),
      isMobile: this.isMobileView() || this.isRealMobileViewport(),
      isVerticalFlexLayout,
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

  private isGridLayout(): boolean {
    return (
      this.normalizeContentDisplay((this.model() as Record<string, unknown>)['contentDisplay']) ===
      'grid'
    );
  }

  private buildGridTemplateColumns(): string {
    const columnCount = this.resolveResponsiveGridColumnCount();
    const minColumnWidth = this.normalizeCssSize(
      (this.model() as Record<string, unknown>)['gridMinColumnWidth'],
    );
    if (minColumnWidth) {
      return `repeat(${columnCount}, minmax(min(100%, ${minColumnWidth}), 1fr))`;
    }
    return `repeat(${columnCount}, minmax(0, 1fr))`;
  }

  private resolveResponsiveGridColumnCount(): number {
    const configuredCount = Number((this.model() as Record<string, unknown>)['gridColumnCount']);
    const normalizedCount =
      Number.isFinite(configuredCount) && configuredCount > 0 ? Math.floor(configuredCount) : 2;
    if (this.isMobileView() || this.isRealMobileViewport()) {
      return 1;
    }
    if (this.isRealTabletViewport()) {
      return Math.min(normalizedCount, 2);
    }
    return normalizedCount;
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
    if (this.isInteractionLocked() || this.isObjectMode()) {
      return false;
    }

    return !Boolean((this.model() as Record<string, unknown>)['disallowAddRows']);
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

  resolveEmptyMessage(): string {
    const configured = String(
      (this.model() as Record<string, unknown>)['emptyMessage'] ?? '',
    ).trim();

    if (configured) {
      return configured;
    }

    return this.uiTranslationService.translate('dynamicPanel.empty', 'Panel is empty, add a row');
  }

  private buildHeaderTemplateRuntimeContext(): Record<string, unknown> {
    const model = this.model();
    const rows = Array.isArray(this.data()) ? this.data() : [];
    const value = Array.isArray(model?.value) ? model.value : rows;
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
    return this.templateEngineService.applyTemplateFieldMap(
      context,
      this.resolveHeaderTemplateFieldMap(),
    );
  }

  private resolveHeaderTemplateFieldMap(): Record<string, unknown> | null {
    const source = this.model() as Record<string, unknown> | undefined;
    const fieldMap = source?.['headerTemplateFieldMap'];
    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
  }

  private resolveHeaderTemplateName(): string {
    const source = this.model() as Record<string, unknown> | undefined;
    return String(source?.['headerTemplateName'] ?? source?.['headerTemplateRef'] ?? '').trim();
  }

  private resolveHeaderTemplateMarkupFallback(): string {
    const source = this.model() as Record<string, unknown> | undefined;
    return String(
      source?.['headerTemplate'] ??
        source?.['headerTemplateHtml'] ??
        source?.['headerTemplateMarkup'] ??
        '',
    ).trim();
  }

  private normalizeTemplate(source: unknown): string | null {
    if (typeof source !== 'string') {
      return null;
    }
    const normalized = source.trim();
    if (!normalized) {
      return null;
    }
    const lowered = normalized.toLowerCase();
    if (lowered === 'null' || lowered === 'undefined') {
      return null;
    }
    return normalized;
  }

  private bumpRenderVersion(): void {
    this.renderVersion.update((value) => value + 1);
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
