import { NgClass, NgTemplateOutlet } from '@angular/common';
import { isTemplateContainerType } from '../../utils/template-container';
import {
  Component,
  computed,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  TemplateRef,
  ChangeDetectionStrategy,
} from '@angular/core';

import { DragAndDropService } from '../../services/drag-and-drop.service';

import { DragAutoScrollService } from '../../services/drag-auto-scroll.service';

import { StateService } from '../../services/state.service';

import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';

import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';

import { IValueChangedEvent } from '../../interfaces/event.interface';

import { IProgressFlowItem, ProgressFlowModel } from '../../models/elements/progress-flow.model';

import { ColumnModel } from '../../models/structure/column.model';

import { RowModel } from '../../models/structure/row.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DataService } from '../../services/data.service';

import { ElementActionService } from '../../services/element-action.service';

import { EventService } from '../../services/event.service';

import { ExpressionService } from '../../services/expression.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { hasRenderableRows } from '../../utils/has-renderable-rows';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'progress-flow-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbTemplateHtmlPipe, 
    ElementWrapper,
    NgClass,
    NgTemplateOutlet,
    DynamicTextPipe,
    UiTranslatePipe,
    NvbStyleOutlet,
  ],

  templateUrl: './progress-flow-element.html',

  styleUrl: './progress-flow-element.scss',
})
export class ProgressFlowElement implements OnInit, OnDestroy {
  readonly stepTemplateScopeId = `nvb-progress-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly stepTemplateScopeSelector = `[data-nvb-template-scope="${this.stepTemplateScopeId}"]`;

  model = input.required<ProgressFlowModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-progress-flow', 'progress-flow');

  column = input<ColumnModel>();

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  isMobileView = input<boolean>(false);

  isEditor = signal<boolean>(StateService.isEditor());

  readonly loadingPlaceholderItems = [0, 1, 2];

  dropOverlay = signal<boolean>(false);

  activeStepValue = signal<string>('');

  private dataVersion = signal<number>(0);

  hoveredElementName: string | null = null;

  private dragAutoScrollService = inject(DragAutoScrollService);

  private dataChangedHandler: ((event: IValueChangedEvent) => void) | null = null;

  private dragStartHandler: ((event: unknown) => void) | null = null;

  private dragEndHandler: ((event: unknown) => void) | null = null;

  private dropHandler: ((event: unknown) => void) | null = null;

  private readonly dataSourceLoadedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.initializeStepRowsStorage();

    this.ensureValidActiveStep();
  };

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private expressionService = inject(ExpressionService);

  private dragAndDropService = inject(DragAndDropService);

  private elementActionService = inject(ElementActionService);

  private templateEngineService = inject(TemplateEngineService);

  readonly stepTemplateSource = computed<string | null>(() => {
    this.dataVersion();

    const source = this.templateEngineService.resolveTemplateContentByName(
      String(this.model()?.stepTemplateName ?? '').trim(),

      String(this.model()?.stepTemplate ?? '').trim(),
    );

    return this.normalizeTemplate(source);
  });

  readonly hasStepTemplate = computed<boolean>(() => this.stepTemplateSource() !== null);

  readonly stepTemplateCss = computed<string>(() => {
    const template = this.stepTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.resolveTemplateCss(template, this.stepTemplateScopeSelector);
  });

  readonly stepTemplateStyleKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();

    return `progress-flow:${elementName || this.stepTemplateScopeId}:step-template-css`;
  });

  mode = computed<'stepper' | 'timeline'>(() => {
    const value = String(this.model()?.mode ?? 'stepper').trim().toLowerCase();
    return value === 'timeline' ? 'timeline' : 'stepper';
  });

  variant = computed<'default' | 'soft' | 'underline' | 'plain' | 'accordion' | 'side'>(() => {
    const value = String(this.model()?.variant ?? 'default').trim().toLowerCase();
    if (['soft', 'underline', 'plain', 'accordion', 'side'].includes(value)) {
      return value as 'soft' | 'underline' | 'plain' | 'accordion' | 'side';
    }
    return 'default';
  });

  shellClass = computed(() => {
    return [
      this.variant() === 'plain' ? 'nvb-progress-shell--plain' : '',
      // The two-column rail only makes sense when the content really is a
      // separate panel. Timeline and accordion put their content inside the
      // step itself, and the second column then stayed empty while the steps -
      // dropzone included - were squeezed into the width of their own text.
      this.variant() === 'side' && !this.isInlineContentMode()
        ? 'nvb-progress-shell--side'
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  });

  modeClass = computed(() => {
    const baseClass = this.mode() === 'timeline' ? 'nvb-progress--timeline' : 'nvb-progress--stepper';
    return [baseClass, `nvb-progress--variant-${this.variant()}`].join(' ');
  });

  visibleItems = computed<IProgressFlowItem[]>(() => {
    this.dataVersion();

    return this.computeVisibleItems();
  });

  dataSourceLoading = computed<boolean>(() => {
    this.dataVersion();

    return (
      Boolean(this.model()?.dataSource) &&
      !Boolean((this.model() as unknown as Record<string, unknown>)['dataSourceLoaded']) &&
      !this.isEditor()
    );
  });

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());

    this.dropOverlay.set(this.dragAutoScrollService.isDragging());

    this.initializeStepRowsStorage();

    this.initializeActiveStep();

    this.dataChangedHandler = (event: IValueChangedEvent) => {
      this.dataVersion.update((value) => value + 1);

      this.ensureValidActiveStep(event);
    };

    this.dataService.onValueChanged.add(this.dataChangedHandler);

    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);

    this.model().afterDataSourceLoad?.add(this.dataSourceLoadedHandler);

    this.dragStartHandler = () => {
      this.dropOverlay.set(true);
    };

    this.eventService.onDragStart.add(this.dragStartHandler);

    this.dragEndHandler = () => {
      this.dropOverlay.set(false);
    };

    this.eventService.onDragEnd.add(this.dragEndHandler);

    this.dropHandler = () => {
      this.dropOverlay.set(false);
      this.dataVersion.update((value) => value + 1);
    };

    this.eventService.onDrop.add(this.dropHandler);
  }

  ngOnDestroy(): void {
    if (this.dataChangedHandler) {
      this.dataService.onValueChanged.remove(this.dataChangedHandler);

      this.dataChangedHandler = null;
    }

    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);

    this.model().afterDataSourceLoad?.remove(this.dataSourceLoadedHandler);

    if (this.dragStartHandler) {
      this.eventService.onDragStart.remove(this.dragStartHandler);

      this.dragStartHandler = null;
    }

    if (this.dragEndHandler) {
      this.eventService.onDragEnd.remove(this.dragEndHandler);

      this.dragEndHandler = null;
    }

    if (this.dropHandler) {
      this.eventService.onDrop.remove(this.dropHandler);

      this.dropHandler = null;
    }
  }

  isTimelineMode(): boolean {
    return this.mode() === 'timeline';
  }

  isAccordionVariant(): boolean {
    return this.variant() === 'accordion';
  }

  isInlineContentMode(): boolean {
    return this.isAccordionVariant() || this.isTimelineMode();
  }

  hasContentRows(): boolean {
    this.dataVersion();

    return hasRenderableRows(this.column()?.rows);
  }

  buildRowsTemplateContext(): Record<string, unknown> {
    const baseContext = this.templateContext();

    return {
      ...(baseContext ?? {}),

      rows: Array.isArray(this.column()?.rows) ? this.column()!.rows : [],

      parentElement: baseContext?.['parentElement'] ?? this.model(),
    };
  }

  shouldRenderContent(): boolean {
    return this.model().showContent !== false;
  }

  resolveItemIdentity(item: IProgressFlowItem, index: number): string {
    const value = this.resolveItemValue(item, index);

    return value || `step-${index + 1}`;
  }

  resolveItemLabel(item: IProgressFlowItem, index: number): string {
    const label = String(item?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Step ${index + 1}`;
  }

  resolveItemValue(item: IProgressFlowItem, index: number): string {
    const rawId = String(item?.id ?? '').trim();

    if (rawId) {
      return rawId;
    }

    const rawValue = String(item?.value ?? '').trim();

    if (rawValue) {
      return rawValue;
    }

    return `step${index + 1}`;
  }

  isStepActive(item: IProgressFlowItem, index: number): boolean {
    return this.activeStepValue() === this.resolveItemValue(item, index);
  }

  itemClass(item: IProgressFlowItem, index: number): Record<string, boolean> {
    return {
      'nvb-progress__item--completed': this.isStepCompleted(item, index),

      'nvb-progress__item--active': this.isStepActive(item, index),

      'nvb-progress__item--disabled': this.isStepDisabled(item),
    };
  }

  isStepCompleted(item: IProgressFlowItem, index: number): boolean {
    const completedExpression = String(item?.completedIf ?? '').trim();

    if (completedExpression) {
      return this.evaluateCondition(completedExpression, false);
    }

    const activeIndex = this.resolveActiveVisibleIndex();

    return activeIndex >= 0 && index < activeIndex;
  }

  isStepDisabled(item: IProgressFlowItem): boolean {
    const disabledByCondition = this.evaluateCondition(
      String(item?.disabledIf ?? '').trim(),

      false,
    );

    if (disabledByCondition) {
      return true;
    }

    if (this.isEditor()) {
      return false;
    }

    return this.model().allowManualNavigation === false;
  }

  activeStepDescription(): string | null {
    const activeValue = String(this.activeStepValue() ?? '').trim();

    if (!activeValue) {
      return null;
    }

    const items = this.visibleItems();

    const activeIndex = items.findIndex(
      (item, index) => this.resolveItemValue(item, index) === activeValue,
    );

    if (activeIndex < 0) {
      return null;
    }

    const value = String(items[activeIndex]?.value ?? '').trim();

    return value || null;
  }

  renderStepTemplate(item: IProgressFlowItem, index: number): string {
    const template = this.stepTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.renderTemplate(
      template,

      this.buildStepTemplateContext(item, index),
    );
  }

  onItemClick(item: IProgressFlowItem, index: number, event: Event): void {
    event.preventDefault();

    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isStepDisabled(item)) {
      return;
    }

    const nextValue = this.resolveItemValue(item, index);

    const previousValue = this.activeStepValue();
    const actionValue = this.resolveStepActionValue(item, index);
    const runtimeContext: Record<string, unknown> = {
      previousValue,
      value: actionValue,
      activeValue: nextValue,

      index,

      item,

      row: item,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = this.buildRuntimeStatePayload(
        nextValue,
        actionValue,
        item,
        index,
      );
    }

    if (!this.isEditor()) {
      void this.elementActionService.runActions(
        this.model(),
        this.model().events ?? [],
        'click',
        runtimeContext,
      );
    }

    if (!nextValue || previousValue === nextValue) {
      return;
    }

    this.persistRowsForStep(previousValue);

    this.activeStepValue.set(nextValue);

    this.activateRowsForStep(nextValue);

    this.model().activeIndex = index;

    if (!this.isEditor()) {
      this.syncActiveStepToData(nextValue, index, actionValue, item);
      void this.elementActionService.runActions(
        this.model(),
        this.model().events ?? [],
        'change',
        runtimeContext,
      );
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = this.model().name;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();

    this.hoveredElementName = null;
  }

  onDrop(event: DragEvent): void {
    if (!this.isEditor() && this.isInteractionLocked()) {
      return;
    }

    event.preventDefault();

    this.ensureActiveStepRowsReference();

    if (!Array.isArray(this.column()?.rows)) {
      this.column().rows = [];
    }

    if (this.column().rows.length === 0) {
      this.column().rows.push(
        new RowModel({
          columns: [],
        }),
      );
    }

    const targetRow = this.column().rows[0];

    const dragParent =
      isTemplateContainerType(this.model()?.parentElement?.type)
        ? this.model().parentElement
        : this.model();

    this.dragAndDropService.onColumnDrop(event, dragParent, -1, targetRow.columns, 'right');

    this.hoveredElementName = null;
  }

  private initializeActiveStep(): void {
    const dataValue = this.dataService.getValue(this.resolveActiveStepPath());

    const items = this.getAllItems();

    const restoredValue = this.resolveActiveStepValueFromUnknown(dataValue, items);

    if (restoredValue) {
      this.activeStepValue.set(restoredValue);
    } else {
      const activeIndex = Number(this.model()?.activeIndex ?? 0);

      if (Number.isFinite(activeIndex) && activeIndex >= 0 && activeIndex < items.length) {
        this.activeStepValue.set(this.resolveItemValue(items[activeIndex], activeIndex));
      }
    }

    this.ensureValidActiveStep();
  }

  private readonly propertyChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);

    this.ensureValidActiveStep();
  };

  private buildStepTemplateContext(
    item: IProgressFlowItem,

    index: number,
  ): Record<string, unknown> {
    const itemValue = this.resolveItemValue(item, index);

    const context: Record<string, unknown> = {
      ...(this.dataService.getData() ?? {}),

      item,

      row: item,

      value: item,

      step: item,

      itemValue,

      stepValue: itemValue,

      label: this.resolveItemLabel(item, index),

      description: String(item?.value ?? '').trim(),

      index,

      active: this.isStepActive(item, index),

      selected: this.isStepActive(item, index),

      completed: this.isStepCompleted(item, index),

      disabled: this.isStepDisabled(item),

      element: this.model(),
    };

    const elementName = String(this.model()?.name ?? '').trim();

    if (elementName) {
      context[elementName] = itemValue;
    }

    return this.templateEngineService.applyTemplateFieldMap(
      context,

      this.resolveStepTemplateFieldMap(),
    );
  }

  private resolveStepTemplateFieldMap(): Record<string, unknown> | null {
    const target = this.model() as unknown as Record<string, unknown>;

    const stepFieldMap = target['stepTemplateFieldMap'];

    if (stepFieldMap && typeof stepFieldMap === 'object' && !Array.isArray(stepFieldMap)) {
      return stepFieldMap as Record<string, unknown>;
    }

    const fieldMap = target['templateFieldMap'];

    return fieldMap && typeof fieldMap === 'object' && !Array.isArray(fieldMap)
      ? (fieldMap as Record<string, unknown>)
      : null;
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

    return lowered === 'null' || lowered === 'undefined' ? null : normalized;
  }

  private ensureValidActiveStep(event?: IValueChangedEvent): void {
    const items = this.computeVisibleItems();

    if (!items.length) {
      this.persistRowsForStep(this.activeStepValue());

      this.activeStepValue.set('');

      if (this.column()) {
        this.column().rows = [];
      }

      this.model().activeIndex = 0;

      if (!this.isEditor()) {
        this.syncActiveStepToData('', 0);
      }

      return;
    }

    const logicValue = this.resolveLogicDrivenActiveStepValue(items);

    if (logicValue) {
      const logicIndex = this.resolveItemIndexByValue(items, logicValue);

      if (logicIndex >= 0) {
        this.applyActiveStep(logicValue, logicIndex);

        return;
      }
    }

    const current = this.activeStepValue();

    const currentIndex = this.resolveItemIndexByValue(items, current);

    if (current && currentIndex >= 0 && !this.isItemConditionDisabled(items[currentIndex])) {
      this.activateRowsForStep(current);

      this.model().activeIndex = currentIndex;

      if (!this.isEditor()) {
        this.syncActiveStepToData(current, currentIndex);
      }

      return;
    }

    const firstEnabledIndex = items.findIndex((item) => !this.isItemConditionDisabled(item));

    const targetIndex = firstEnabledIndex >= 0 ? firstEnabledIndex : 0;

    const targetValue = this.resolveItemValue(items[targetIndex], targetIndex);

    this.applyActiveStep(targetValue, targetIndex);

    if (event && event.trigger === 'load') {
      return;
    }
  }

  private applyActiveStep(nextValue: string, nextIndex: number): void {
    const previousValue = this.activeStepValue();

    if (previousValue !== nextValue) {
      this.persistRowsForStep(previousValue);

      this.activeStepValue.set(nextValue);
    }

    this.activateRowsForStep(nextValue);

    this.model().activeIndex = nextIndex;

    if (!this.isEditor()) {
      this.syncActiveStepToData(nextValue, nextIndex);
    }
  }

  private resolveLogicDrivenActiveStepValue(items: IProgressFlowItem[]): string | null {
    const expression = this.normalizeConditionExpression(
      String(this.model()?.['activeStepExpression'] ?? ''),
    );

    if (expression) {
      try {
        const contextualExpression = this.expressionService.applyContextToExpression(
          expression,

          this.model(),
        );

        const result = this.expressionService.runPropertyConditionSync(
          this.dataService.getData() ?? {},

          contextualExpression,
        );

        const resolvedValue = this.resolveActiveStepValueFromUnknown(result, items);

        if (resolvedValue) {
          return resolvedValue;
        }
      } catch {}
    }

    const dataPath = String(this.model()?.['activeStepDataPath'] ?? '').trim();

    if (dataPath) {
      const pathValue = this.dataService.getValue(dataPath);

      const resolvedPathValue = this.resolveActiveStepValueFromUnknown(pathValue, items);

      if (resolvedPathValue) {
        return resolvedPathValue;
      }
    }

    const activeByConditionIndex = items.findIndex((item) =>
      this.evaluateCondition(String(item?.activeIf ?? ''), false),
    );

    if (activeByConditionIndex >= 0) {
      return this.resolveItemValue(items[activeByConditionIndex], activeByConditionIndex);
    }

    return null;
  }

  private resolveActiveStepValueFromUnknown(
    rawValue: unknown,

    items: IProgressFlowItem[],
  ): string | null {
    if (!items.length) {
      return null;
    }

    if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
      const index = Math.floor(rawValue);

      if (index >= 0 && index < items.length) {
        return this.resolveItemValue(items[index], index);
      }
    }

    const normalized = String(rawValue ?? '').trim();

    if (!normalized) {
      return null;
    }

    const directMatchIndex = this.resolveItemIndexByValue(items, normalized);

    if (directMatchIndex >= 0) {
      return this.resolveItemValue(items[directMatchIndex], directMatchIndex);
    }

    if (/^\d+$/.test(normalized)) {
      const numericIndex = Number(normalized);

      if (Number.isFinite(numericIndex) && numericIndex >= 0 && numericIndex < items.length) {
        return this.resolveItemValue(items[numericIndex], numericIndex);
      }
    }

    const byLabelIndex = items.findIndex(
      (item, index) => this.resolveItemLabel(item, index) === normalized,
    );

    if (byLabelIndex >= 0) {
      return this.resolveItemValue(items[byLabelIndex], byLabelIndex);
    }

    return null;
  }

  private resolveActiveVisibleIndex(): number {
    return this.resolveItemIndexByValue(this.visibleItems(), this.activeStepValue());
  }

  private resolveItemIndexByValue(items: IProgressFlowItem[], value: unknown): number {
    const normalized = String(value ?? '').trim();

    if (!normalized) {
      return -1;
    }

    return items.findIndex((item, index) => this.resolveItemValue(item, index) === normalized);
  }

  private initializeStepRowsStorage(): void {
    const column = this.column();

    if (!column) {
      return;
    }

    const allItems = this.getAllItems();

    const stepRows = this.ensureStepRowsStorage();

    const currentRows = Array.isArray(column.rows) ? column.rows : [];

    const hasAnySavedRows = Object.values(stepRows).some((rows) => hasRenderableRows(rows));

    if (!hasAnySavedRows && allItems.length > 0 && hasRenderableRows(currentRows)) {
      const firstStepValue = this.resolveItemValue(allItems[0], 0);

      stepRows[firstStepValue] = currentRows;
    }

    allItems.forEach((item, index) => {
      const stepValue = this.resolveItemValue(item, index);

      if (!Array.isArray(stepRows[stepValue])) {
        stepRows[stepValue] = [];
      }
    });
  }

  private ensureActiveStepRowsReference(): void {
    const currentStepValue = String(this.activeStepValue() ?? '').trim();

    if (!currentStepValue) {
      return;
    }

    this.activateRowsForStep(currentStepValue);
  }

  private ensureStepRowsStorage(): Record<string, RowModel[]> {
    const column = this.column();

    if (!column) {
      return {};
    }

    if (!column.tabRows || typeof column.tabRows !== 'object') {
      column.tabRows = {};
    }

    return column.tabRows;
  }

  private persistRowsForStep(stepValue: string): void {
    const column = this.column();

    const normalizedStepValue = String(stepValue ?? '').trim();

    if (!column || !normalizedStepValue) {
      return;
    }

    const stepRows = this.ensureStepRowsStorage();

    stepRows[normalizedStepValue] = Array.isArray(column.rows) ? column.rows : [];
  }

  private activateRowsForStep(stepValue: string): void {
    const column = this.column();

    const normalizedStepValue = String(stepValue ?? '').trim();

    if (!column || !normalizedStepValue) {
      return;
    }

    const stepRows = this.ensureStepRowsStorage();

    if (!Array.isArray(stepRows[normalizedStepValue])) {
      stepRows[normalizedStepValue] = [];
    }

    column.rows = stepRows[normalizedStepValue];
  }

  private getAllItems(): IProgressFlowItem[] {
    return Array.isArray(this.model()?.items) ? this.model().items : [];
  }

  private computeVisibleItems(): IProgressFlowItem[] {
    const items = Array.isArray(this.model()?.items) ? this.model().items : [];

    return items.filter((item) => this.evaluateCondition(String(item?.visibleIf ?? ''), true));
  }

  private evaluateCondition(expression: string | undefined, fallback: boolean): boolean {
    const normalized = this.normalizeConditionExpression(expression);

    if (!normalized) {
      return fallback;
    }

    try {
      const contextualExpression = this.expressionService.applyContextToExpression(
        normalized,

        this.model(),
      );

      const result = this.expressionService.runPropertyConditionSync(
        this.dataService.getData() ?? {},

        contextualExpression,
      );

      return Boolean(result);
    } catch {
      return fallback;
    }
  }

  private normalizeConditionExpression(expression: string | undefined): string {
    return String(expression ?? '')
      .replace(/\{([^}]+)\}/g, (_: string, token: string) => String(token ?? '').trim())

      .trim();
  }

  private isItemConditionDisabled(item: IProgressFlowItem): boolean {
    return this.evaluateCondition(String(item?.disabledIf ?? ''), false);
  }

  private resolveActiveStepPath(): string {
    const elementName = String(this.model()?.name ?? 'progressFlow').trim() || 'progressFlow';

    return `__progressFlow.${elementName}.active`;
  }

  private resolveActiveStepIndexPath(): string {
    const elementName = String(this.model()?.name ?? 'progressFlow').trim() || 'progressFlow';

    return `__progressFlow.${elementName}.activeIndex`;
  }

  private syncActiveStepToData(
    value: string,
    index: number,
    selectedValue?: unknown,
    item?: IProgressFlowItem | null,
  ): void {
    const resolvedState = this.resolveRuntimeState(value, index, selectedValue, item);

    void this.dataService.setValue(this.resolveActiveStepPath(), value);

    void this.dataService.setValue(this.resolveActiveStepIndexPath(), index);

    void this.dataService.setValue(
      `__progressFlow.${resolvedState.elementName}.selectedStep`,
      resolvedState.selectedValue,
    );

    void this.dataService.setValue(`__progressFlow.${resolvedState.elementName}.activeStep`, value);

    void this.dataService.setValue(
      `__progressFlow.${resolvedState.elementName}.selectedStepItem`,
      resolvedState.item,
    );

    void this.dataService.setValue(
      `__progressFlow.${resolvedState.elementName}.selectedStepIndex`,
      resolvedState.index,
    );

    const externalPath = String(this.model()?.activeStepDataPath ?? '').trim();
    if (externalPath) {
      void this.dataService.setValue(externalPath, value);
    }
  }

  private resolveStepActionValue(item: IProgressFlowItem, index: number): unknown {
    const configuredValueKey =
      String(this.model()?.stepValueKey ?? '').trim() ||
      String(this.model()?.dataSource?.optionValue ?? '').trim();
    if (!configuredValueKey) {
      return item;
    }
    const rawMappedValue = this.readPath(
      item as unknown as Record<string, unknown>,
      configuredValueKey,
    );
    return rawMappedValue ?? this.resolveItemValue(item, index);
  }

  private buildRuntimeStatePayload(
    activeValue: string,
    selectedValue: unknown,
    item: IProgressFlowItem,
    index: number,
  ): Record<string, unknown> {
    return {
      selectedStep: selectedValue,
      activeStep: activeValue,
      selectedStepItem: item,
      selectedStepIndex: index,
      value: selectedValue,
      item,
      index,
    };
  }

  private resolveRuntimeState(
    activeValue: string,
    index: number,
    selectedValue?: unknown,
    item?: IProgressFlowItem | null,
  ): {
    elementName: string;
    selectedValue: unknown;
    item: IProgressFlowItem | null;
    index: number;
  } {
    const elementName = String(this.model()?.name ?? 'progressFlow').trim() || 'progressFlow';

    if (item && index >= 0) {
      return {
        elementName,
        selectedValue: selectedValue ?? this.resolveStepActionValue(item, index),
        item,
        index,
      };
    }

    const items = this.computeVisibleItems();
    const resolvedIndex = items.findIndex(
      (candidate, candidateIndex) =>
        this.resolveItemValue(candidate, candidateIndex) === activeValue,
    );
    if (resolvedIndex >= 0) {
      const resolvedItem = items[resolvedIndex];
      return {
        elementName,
        selectedValue: selectedValue ?? this.resolveStepActionValue(resolvedItem, resolvedIndex),
        item: resolvedItem,
        index: resolvedIndex,
      };
    }

    return {
      elementName,
      selectedValue: selectedValue ?? (activeValue || null),
      item: null,
      index,
    };
  }

  private readPath(source: Record<string, unknown> | null | undefined, path: string): unknown {
    const segments = String(path ?? '')
      .trim()
      .split('.')
      .filter((segment) => segment.length > 0);
    if (!segments.length || !source) {
      return undefined;
    }
    let current: unknown = source;
    for (const segment of segments) {
      if (!current || typeof current !== 'object' || Array.isArray(current)) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[segment];
    }
    return current;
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
}
