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

import { AccordionModel, IAccordionItem } from '../../models/elements/accordion.model';

import { ColumnModel } from '../../models/structure/column.model';

import { RowModel } from '../../models/structure/row.model';

import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';

import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';

import { DataService } from '../../services/data.service';

import { ElementActionService } from '../../services/element-action.service';

import { EventService } from '../../services/event.service';

import { NgxViewBuilderApiService } from '../../services/ngx-view-builder-api.service';

import { ExpressionService } from '../../services/expression.service';
import { TemplateEngineService } from '../../services/template-engine.service';
import { hasRenderableRows } from '../../utils/has-renderable-rows';
import { NvbStyleOutlet } from '../../components/nvb-style-outlet/nvb-style-outlet';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../components/element-wrapper/element-identity-host';

import { createElementTestId } from '../../utils/element-test-id';
import { NvbTemplateHtmlPipe } from '../../pipes/template-html.pipe';

@Component({
  selector: 'accordion-element',

  changeDetection: ChangeDetectionStrategy.OnPush,

  imports: [NvbTemplateHtmlPipe, NgClass, NgTemplateOutlet, DynamicTextPipe, UiTranslatePipe, NvbStyleOutlet],

  templateUrl: './accordion-element.html',

  styleUrl: './accordion-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class AccordionElement implements OnInit, OnDestroy {
  readonly itemTemplateScopeId = `nvb-accordion-template-${Math.random().toString(36).slice(2, 11)}`;

  readonly itemTemplateScopeSelector = `[data-nvb-template-scope="${this.itemTemplateScopeId}"]`;

  model = input.required<AccordionModel>();


  /** Test ids for this element, namespaced by its data path or name. */

  protected readonly tid = createElementTestId(this.model, 'nvb-accordion', 'accordion');

  column = input<ColumnModel>();

  rowsTemplate = input<TemplateRef<unknown> | null>(null);

  templateContext = input<Record<string, unknown> | null>(null);

  isMobileView = input<boolean>(false);

  isEditor = signal<boolean>(false);

  dropOverlay = signal<boolean>(false);

  activeItemValue = signal<string>('');

  private dataVersion = signal<number>(0);

  hoveredElementName: string | null = null;

  private dragAutoScrollService = inject(DragAutoScrollService);

  private dataService = inject(DataService);

  private eventService = inject(EventService);

  private expressionService = inject(ExpressionService);

  private dragAndDropService = inject(DragAndDropService);

  private elementActionService = inject(ElementActionService);

  private ngxViewBuilderApiService = inject(NgxViewBuilderApiService);

  private templateEngineService = inject(TemplateEngineService);

  visibleItems = computed<IAccordionItem[]>(() => {
    this.dataVersion();
    return this.computeVisibleItems();
  });

  readonly itemTemplateSource = computed<string | null>(() => {
    this.dataVersion();

    const source = this.templateEngineService.resolveTemplateContentByName(
      String(this.model()?.itemTemplateName ?? '').trim(),

      String(this.model()?.itemTemplate ?? '').trim(),
    );

    return this.normalizeTemplate(source);
  });

  readonly hasItemTemplate = computed<boolean>(() => this.itemTemplateSource() !== null);

  readonly itemTemplateCss = computed<string>(() => {
    const template = this.itemTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.resolveTemplateCss(template, this.itemTemplateScopeSelector);
  });

  readonly itemTemplateStyleKey = computed<string>(() => {
    const elementName = String(this.model()?.name ?? '').trim();

    return `accordion:${elementName || this.itemTemplateScopeId}:item-template-css`;
  });
  private readonly onDragStartHandler = (): void => {
    this.dropOverlay.set(true);
  };
  private readonly onDragEndHandler = (): void => {
    this.dropOverlay.set(false);
  };
  private readonly onDropHandler = (): void => {
    this.dropOverlay.set(false);
    this.dataVersion.update((value) => value + 1);
  };
  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);
    this.ensureValidActiveItem();
  };
  private readonly propertyChangedHandler = (): void => {
    this.dataVersion.update((value) => value + 1);
    this.ensureValidActiveItem();
  };

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());
    this.dropOverlay.set(this.dragAutoScrollService.isDragging());
    this.initializeItemRowsStorage();
    this.initializeActiveItem();
    this.eventService.onDragStart.add(this.onDragStartHandler);
    this.eventService.onDragEnd.add(this.onDragEndHandler);
    this.eventService.onDrop.add(this.onDropHandler);
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.propertyChangedHandler);
  }
  ngOnDestroy(): void {
    this.eventService.onDragStart.remove(this.onDragStartHandler);
    this.eventService.onDragEnd.remove(this.onDragEndHandler);
    this.eventService.onDrop.remove(this.onDropHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.propertyChangedHandler);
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

  resolveItemIdentity(item: IAccordionItem, index: number): string {
    const value = this.resolveItemValue(item, index);

    return value || `section-${index + 1}`;
  }

  resolveItemButtonId(item: IAccordionItem, index: number): string {
    return this.buildDomId('nvb-accordion-button', this.resolveItemIdentity(item, index), index);
  }

  resolveItemPanelId(item: IAccordionItem, index: number): string {
    return this.buildDomId('nvb-accordion-panel', this.resolveItemIdentity(item, index), index);
  }

  resolveItemLabel(item: IAccordionItem, index: number): string {
    const label = String(item?.label ?? '').trim();

    if (label) {
      return label;
    }

    return `Section ${index + 1}`;
  }

  resolveItemValue(item: IAccordionItem, index: number): string {
    const rawId = String(item?.id ?? '').trim();

    if (rawId) {
      return rawId;
    }

    const rawValue = String(item?.value ?? '').trim();

    if (rawValue) {
      return rawValue;
    }

    return `section${index + 1}`;
  }

  isActiveItem(item: IAccordionItem, index: number): boolean {
    return this.activeItemValue() === this.resolveItemValue(item, index);
  }

  renderItemTemplate(item: IAccordionItem, index: number): string {
    const template = this.itemTemplateSource();

    if (!template) {
      return '';
    }

    return this.templateEngineService.renderTemplate(
      template,

      this.buildItemTemplateContext(item, index),
    );
  }

  isItemDisabled(item: IAccordionItem): boolean {
    return this.evaluateCondition(item?.disabledIf, false);
  }

  onItemClick(item: IAccordionItem, index: number, event: Event): void {
    event.preventDefault();

    event.stopPropagation();

    if (this.isInteractionLocked()) {
      return;
    }

    if (this.isItemDisabled(item)) {
      return;
    }

    const nextValue = this.resolveItemValue(item, index);

    const previousValue = this.activeItemValue();

    if (!nextValue) {
      return;
    }

    if (previousValue === nextValue) {
      if (!this.model().allowMultiple) {
        return;
      }

      this.persistRowsForItem(previousValue);

      this.activeItemValue.set('');

      if (this.column()) {
        this.column().rows = [];
      }

      if (!this.isEditor()) {
        this.syncActiveItemToData('');
      }

      this.ngxViewBuilderApiService.notifyAccordionItemToggled({
        elementName: String(this.model().name ?? ''),

        elementDataPath: String(this.model().dataPath ?? ''),

        element: this.model(),

        itemIndex: index,

        itemValue: previousValue,

        expanded: false,
      });

      return;
    }

    this.persistRowsForItem(previousValue);

    this.activeItemValue.set(nextValue);

    this.activateRowsForItem(nextValue);

    if (!this.isEditor()) {
      this.syncActiveItemToData(nextValue);
    }

    this.ngxViewBuilderApiService.notifyAccordionItemToggled({
      elementName: String(this.model().name ?? ''),

      elementDataPath: String(this.model().dataPath ?? ''),

      element: this.model(),

      itemIndex: index,

      itemValue: nextValue,

      expanded: true,
    });

    const runtimeContext: Record<string, unknown> = {
      previousValue,

      value: nextValue,

      index,

      item,
    };

    const elementName = String(this.model().name ?? '').trim();

    if (elementName) {
      runtimeContext[elementName] = nextValue;
    }

    if (!this.isEditor()) {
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

    this.ensureActiveItemRowsReference();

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

  private initializeActiveItem(): void {
    const dataValue = this.dataService.getValue(this.resolveActiveItemPath());

    if (typeof dataValue === 'string' && dataValue.trim()) {
      this.activeItemValue.set(dataValue.trim());
    }

    this.ensureValidActiveItem();
  }

  private buildItemTemplateContext(
    item: IAccordionItem,

    index: number,
  ): Record<string, unknown> {
    const itemValue = this.resolveItemValue(item, index);

    const context: Record<string, unknown> = {
      ...(this.dataService.getData() ?? {}),

      item,

      row: item,

      value: item,

      itemValue,

      label: this.resolveItemLabel(item, index),

      description: String(item?.value ?? '').trim(),

      index,

      active: this.isActiveItem(item, index),

      selected: this.isActiveItem(item, index),

      disabled: this.isItemDisabled(item),

      element: this.model(),
    };

    const elementName = String(this.model()?.name ?? '').trim();

    if (elementName) {
      context[elementName] = itemValue;
    }

    return this.templateEngineService.applyTemplateFieldMap(
      context,

      this.resolveItemTemplateFieldMap(),
    );
  }

  private resolveItemTemplateFieldMap(): Record<string, unknown> | null {
    const target = this.model() as unknown as Record<string, unknown>;

    const itemFieldMap = target['itemTemplateFieldMap'];

    if (itemFieldMap && typeof itemFieldMap === 'object' && !Array.isArray(itemFieldMap)) {
      return itemFieldMap as Record<string, unknown>;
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

  private ensureValidActiveItem(): void {
    const items = this.computeVisibleItems();

    if (!items.length) {
      this.persistRowsForItem(this.activeItemValue());

      this.activeItemValue.set('');

      if (!this.isEditor()) {
        this.syncActiveItemToData('');
      }

      return;
    }

    const allowedValues = items.map((item, index) => this.resolveItemValue(item, index));

    const current = this.activeItemValue();

    if (current && allowedValues.includes(current)) {
      this.activateRowsForItem(current);

      return;
    }

    if (!current && !this.model().openFirst && !this.isEditor()) {
      if (this.column()) {
        this.column().rows = [];
      }

      if (!this.isEditor()) {
        this.syncActiveItemToData('');
      }

      return;
    }

    const firstEnabledIndex = items.findIndex((item) => !this.isItemDisabled(item));

    const targetIndex = firstEnabledIndex >= 0 ? firstEnabledIndex : 0;

    const targetValue = this.resolveItemValue(items[targetIndex], targetIndex);

    this.persistRowsForItem(current);

    this.activeItemValue.set(targetValue);

    this.activateRowsForItem(targetValue);

    if (!this.isEditor()) {
      this.syncActiveItemToData(targetValue);
    }
  }

  private initializeItemRowsStorage(): void {
    const column = this.column();

    if (!column) {
      return;
    }

    const allItems = this.getAllItems();

    const itemRows = this.ensureItemRowsStorage();

    const currentRows = Array.isArray(column.rows) ? column.rows : [];

    const hasAnySavedRows = Object.values(itemRows).some((rows) => hasRenderableRows(rows));

    if (!hasAnySavedRows && allItems.length > 0 && hasRenderableRows(currentRows)) {
      const firstItemValue = this.resolveItemValue(allItems[0], 0);

      itemRows[firstItemValue] = currentRows;
    }

    allItems.forEach((item, index) => {
      const itemValue = this.resolveItemValue(item, index);

      if (!Array.isArray(itemRows[itemValue])) {
        itemRows[itemValue] = [];
      }
    });
  }

  private ensureActiveItemRowsReference(): void {
    const currentItemValue = String(this.activeItemValue() ?? '').trim();

    if (!currentItemValue) {
      return;
    }

    this.activateRowsForItem(currentItemValue);
  }

  private ensureItemRowsStorage(): Record<string, RowModel[]> {
    const column = this.column();

    if (!column) {
      return {};
    }

    if (!column.tabRows || typeof column.tabRows !== 'object') {
      column.tabRows = {};
    }

    return column.tabRows;
  }

  private persistRowsForItem(itemValue: string): void {
    const column = this.column();

    const normalizedItemValue = String(itemValue ?? '').trim();

    if (!column || !normalizedItemValue) {
      return;
    }

    const itemRows = this.ensureItemRowsStorage();

    itemRows[normalizedItemValue] = Array.isArray(column.rows) ? column.rows : [];
  }

  private activateRowsForItem(itemValue: string): void {
    const column = this.column();

    const normalizedItemValue = String(itemValue ?? '').trim();

    if (!column || !normalizedItemValue) {
      return;
    }

    const itemRows = this.ensureItemRowsStorage();

    if (!Array.isArray(itemRows[normalizedItemValue])) {
      itemRows[normalizedItemValue] = [];
    }

    column.rows = itemRows[normalizedItemValue];
  }

  private getAllItems(): IAccordionItem[] {
    return Array.isArray(this.model()?.items) ? this.model().items : [];
  }

  private computeVisibleItems(): IAccordionItem[] {
    const items = Array.isArray(this.model()?.items) ? this.model().items : [];

    return items.filter((item) => this.evaluateCondition(item?.visibleIf, true));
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

  private resolveActiveItemPath(): string {
    const elementName = String(this.model()?.name ?? 'accordion').trim() || 'accordion';

    return `__accordion.${elementName}.active`;
  }

  private syncActiveItemToData(value: string): void {
    void this.dataService.setValue(this.resolveActiveItemPath(), value);
  }

  private buildDomId(prefix: string, value: string, index: number): string {
    const slug = String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `${prefix}-${slug || index + 1}`;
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
